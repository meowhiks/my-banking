# Руководство для разработчика сервера

Как писать backend на этом фреймворке. Клиент ходит по HTTP; маршруты, ответы, ошибки, auth-контекст и тесты — зона фреймворка.

---

## Что берёт на себя фреймворк

- Чтение `application.json` и профиля `application-{profile}.json` — [конфигурация](#конфигурация)
- Сканирование классов и DI (конструктор) — [DI](#di)
- HTTP (`node:http`): разбор запроса, роутинг, CORS, pipeline, ответ
- PostgreSQL или SQLite при `db.status: "enable"` — [БД](#работа-с-бд)
- SQL из [`@Query`](#query) с именованными параметрами
- [`AuthenticationProvider`](#authenticationprovider) + контекст [`Application`](#application)
- [`ExceptionController`](#exceptioncontroller)
- Health: [`/health/live`](#health), [`/health/ready`](#health)
- [`runTests()`](#тесты) + `@Test` / `@BeforeEach` / `@AfterEach`
- Graceful shutdown; лог при `EADDRINUSE`
- `404` / problem+json без маршрута; `500`, если ошибка не обработана

**Не делает:** автосоздание таблиц/миграции (схему готовите сами или своим кодом), очередь записи в БД, CSRF.

Вам нужно: конфиг, `extends Framework`, маршруты, сервисы/репозитории, при желании auth, ошибки, тесты.

---

## Установка

1. Собрать фреймворк:

```bash
cd framework
npm install
npm run build
```

2. В приложении (`backend/package.json`): `"type": "module"`, зависимость `"framework": "file:../framework"`, `reflect-metadata`. Для auth/БД — свои пакеты (`pg`, `jose`, `bcrypt`, …).

3. `tsconfig` — обязательно:

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "lib": ["ES2022"],
    "module": "NodeNext",
    "moduleResolution": "NodeNext",
    "experimentalDecorators": true,
    "emitDecoratorMetadata": true,
    "strict": true
  }
}
```

- `emitDecoratorMetadata` нужен для DI по типам конструктора.
- Не добавляйте `"DOM"` в `lib`: появится глобальный Fetch `Response`. Ответ — всегда [`ResponseEntity`](#responseentity); запрос — [`RequestEntity`](#requestentity).

4. В entrypoint первым импортом: `import 'reflect-metadata';`.

---

## Конфигурация

Файл `application.json` рядом с `package.json`.

| Поле | Смысл |
| --- | --- |
| `port` | Порт HTTP |
| `db.status` | `"enable"` / `"disable"` |
| `db.type` | `"postgres"` (по умолчанию) или `"sqlite"` |
| `db.path` | SQLite: путь или `":memory:"` |
| `db.host/port/database/user/password` | PostgreSQL |
| `logging.requests` | Доп. строка method/path/status/duration |

При `"enable"` и ошибке connect — старт **прерывается**.  
При `"disable"` сервер стартует; вызов [`@Query`](#query) бросает явную ошибку (заглушки репозиториев).

Override: `new MyApp({ port: 4000 })`.

### Профили

- `FRAMEWORK_PROFILE=test` → merge `application-test.json`
- или `NODE_ENV=test`
- Env (`PORT`, `DB_*`, `LOG_LEVEL`, `JWT_SECRET`, …) перекрывает файл

---

## Запуск приложения

```ts
import 'reflect-metadata';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { Framework } from 'framework';

class App extends Framework {}

const isEntry =
  process.argv[1] != null &&
  import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;

if (isEntry) {
  new App().start().catch((error) => {
    console.error('[Application] Failed to start server:', error);
    process.exit(1);
  });
}
```

<a id="isentry"></a>

**Зачем `isEntry`:** Scanner при обходе делает `import` файлов. Без guard код `new App().start()` на верхнем уровне выполнится и при импорте `main` сканером → второй listen / конфликт порта.  
`isEntry` — аналог Python `if __name__ == "__main__"`: `start()` только если процесс запущен именно этим файлом.  
Наследование от `Framework` **не** заменяет эту проверку (subclass ≠ «точка входа процесса»).

Scanner и так пропускает `main.ts` / `*-runner.ts`; guard — страховка.

```bash
npx tsx src/main.ts
# или после сборки:
node dist/main.js
```

---

## DI

| Декоратор | Для чего |
| --- | --- |
| <a id="component"></a>`@Component()` | Сервисы, тестовые классы и пр. |
| <a id="repository"></a>`@Repository()` | Репозитории с [`@Query`](#query) |

[`RouteConfigurer`](#routeconfigurer), [`ExceptionController`](#exceptioncontroller), [`AuthenticationProvider`](#authenticationprovider) — **по наследованию**, `@Component` не обязателен.

Внедрение только через конструктор. Циклы DI → явный throw.

Тип в конструкторе должен быть **runtime-классом** (не interface): иначе `emitDecoratorMetadata` не подставит зависимость (часто получается `Object` / `undefined`). Если класс импортирован «только как тип», DI сломается — используйте значение в runtime (например `instanceof MyClass` в конструкторе) или не полагайтесь на type-only import.

---

## Регистрация эндпоинтов

<a id="routeconfigurer"></a>

Наследуйте `RouteConfigurer`, реализуйте `configure`.

<a id="health"></a>

`/health/live` и `/health/ready` регистрирует **фреймворк** (liveness / readiness). В своих маршрутах их писать не нужно.

- **live** — процесс жив (после полного shutdown → 503).
- **ready** — принимаем трафик; при drain → 503; при `db.enable` ещё `ping` БД.

```ts
export class ApiRoutes extends RouteConfigurer {
  constructor(
    private readonly users: UserService,
    private readonly authService: AuthService
  ) {
    super();
  }

  configure(registry: EndpointRegistry): void {
    // сохранить this у сервиса:
    registry.post('/api/auth/login', this.authService.login.bind(this.authService));
    // или:
    registry.post('/api/auth/register', async (req) => this.authService.register(req));
  }
}
```

<a id="bind"></a>

**Почему не `registry.post(path, this.authService.login)` без bind:** метод оторвётся от экземпляра, `this` внутри сервиса будет `undefined`.  
Варианты: `.bind(this.authService)` или стрелка `async (req) => this.authService.login(req)`.

Хендлер **возвращает** [`ResponseEntity`](#responseentity); фреймворк сам делает `commit` в сокет.

---

## Auth и `Application`

<a id="authenticationprovider"></a>
<a id="application"></a>

Не больше одного `AuthenticationProvider` — только проверка credentials/JWT и запись claims (не бизнес-логика маршрутов). Вызов на каждый запрос: после cookies, до handler.

Один экземпляр на все запросы (как singleton-сервис). Данные пользователя **не** на `this` провайдера, а в AsyncLocalStorage через `Application.*` — параллельные запросы не смешивают claims.

```ts
export class AppAuthenticationProvider extends AuthenticationProvider {
  async authenticate(_request: RequestEntity): Promise<void> {
    const token = Application.cookies.get('Authorization'); // то же имя, что в setCookie
    if (!token) return;
    // verify JWT в приложении, затем:
    Application.user.jwt.setClaims({ id: userId, roles: ['User'] });
  }
}
```

| API | Поведение |
| --- | --- |
| `Application.cookies.get(name)` | значение или `null` |
| `Application.user.jwt.setClaims({...})` | записать claims |
| `Application.user.jwt.claims.get(name)` | значение; если нет → `RequestContextError` (ошибка разработчика, обычно 500) |

Вне HTTP-запроса эти API недоступны.

Имя cookie для login/logout/provider должно **совпадать** (например `AUTH_ACCESS_TOKEN_NAME` / `Authorization`).

---

## RequestEntity и ResponseEntity

<a id="requestentity"></a>
<a id="request"></a>
<a id="responseentity"></a>

| | |
| --- | --- |
| Вход | `RequestEntity` |
| Выход | `ResponseEntity` |

Не путать с DOM/Fetch `Response`.

| Поле `RequestEntity` | Описание |
| --- | --- |
| `body` | JSON / текст / `null` |
| `params` / `query` | путь и query |
| `cookies` | входящие cookies |
| `method`, `path`, `headers` | метаданные |

### Статус и тело

- У нового `ResponseEntity` статус по умолчанию **200**.
- `ResponseEntity.json(data)` задаёт **тело** и Content-Type; статус не меняет (остаётся 200).
- `{ ok: true }` в JSON — **не** HTTP-статус, просто поле объекта.
- Нужен другой код: `ResponseEntity.status(201).json(...)` или `.status(201)` в цепочке.

### Куки

`setCookie` не требует `json()` — нужен любой экземпляр:

```ts
return new ResponseEntity().setCookie('Authorization', token, {
  httpOnly: true,
  path: '/',
  maxAge: 3600,
  sameSite: 'Lax',
}).status(200);

return ResponseEntity.status(201).setCookie('Authorization', token, { ... });
return ResponseEntity.json({ ok: true }).setCookie(...); // если нужен и JSON body
```

Пустая строка значения → очистка (`Max-Age=0`).  
`json` / `status` как **static** создают экземпляр; дальше цепочка — методы экземпляра (обычный fluent builder).

`getHeader(name)` — прочитать заголовок (удобно в тестах для `Set-Cookie`).

---

## Работа с БД

<a id="query"></a>

1. `"status": "enable"`, `"type": "postgres"` или `"sqlite"`.
2. Репозиторий: **abstract class** + `@Repository()` + `@Query` на abstract **свойствах-функциях** (не abstract methods — ограничение TypeScript).
3. Таблицы фреймворк **не создаёт** — DDL ваш (скрипт, ручной SQL, позже — миграции).

```ts
@Repository()
export abstract class UserRepository {
  @Query(
    'SELECT id, name, email, "passwordHash" FROM users WHERE id = :id',
    { single: true }
  )
  abstract findById: (id: number) => Promise<UserRow | null>;
}
```

Вызов только у внедрённого proxy: `await this.users.findById(1)`.

- Параметры: `:name` → postgres `$n`, sqlite `?`.
- `{ single: true }` — один объект или `null`; иначе массив.
- SQL пишете под свою БД. В PostgreSQL смешанный регистр колонок (`passwordHash`) нужно **кавычить** в SQL, иначе pg свернёт имя в lower-case.
- Один процесс Node + sync sqlite: запросы к файлу по сути сериализуются event loop’ом; своей очереди записи нет. `@Transactional` — только postgres.

---

## Ошибки и HTTP-статус

<a id="exceptioncontroller"></a>

У обычного `throw new NotFoundError()` **нет** поля status. Статус задаёт ваш handler:

```ts
@ExceptionHandler(NotFoundError)
handleNotFound(error: NotFoundError, _req: RequestEntity): ResponseEntity {
  return ResponseEntity.status(404).json({ message: error.message });
}
```

Порядок в фреймворке:

1. Есть `@ExceptionHandler` под тип → ответ handler’а (статус из `ResponseEntity`).
2. Иначе `HttpProblemError` → его `status`.
3. Иначе → **500** problem+json.

`claims.get` без claim → `RequestContextError` → у вас обычно handler на 500 (баг: вызвали claims на публичном/неаутентифицированном пути). Нет токена на protected-маршруте → свой `ForbiddenError` / `UnauthorizedError`, не `claims.get`.

---

## Тесты

<a id="тесты"></a>

`runTests()` **не поднимает HTTP** — только bootstrap (scan, DI, БД) и методы с `@Test`.

| Декоратор | Когда |
| --- | --- |
| `@Test` | тестовый метод |
| `@BeforeEach` | перед каждым `@Test` в классе |
| `@AfterEach` | после каждого (и при падении), в `finally` |

Тестовый класс — `@Component()`, зависимости через конструктор (как у сервисов).

### Важно: как запускать

DI опирается на `emitDecoratorMetadata`. **`tsx` его не эмитит** → зависимости в конструкторе будут `undefined`.  
Запускайте через сборку TypeScript:

```json
"test": "npm run build && node dist/test-runner.js"
```

В `test-runner` до создания `Framework` выставьте профиль и секреты:

```ts
process.env.FRAMEWORK_PROFILE ??= 'test';
process.env.JWT_SECRET ??= 'test-secret';
```

Профиль `application-test.json` — отдельный `db` (например postgres для интеграционных auth-тестов). Схему таблиц в тестах пока создаёте сами (`CREATE TABLE IF NOT EXISTS` в `@BeforeEach`), пока нет миграций фреймворка.

Можно тестировать сервисы напрямую (собрать `RequestEntity` + проверить `ResponseEntity.getStatus()` / `getHeader('Set-Cookie')`), без HTTP-клиента.

---

## Рекомендуемая структура

```text
backend/
  package.json
  application.json
  application-test.json
  src/
    main.ts
    test-runner.ts
    config/ApiRoutes.ts
    config/AppExceptionController.ts
    config/AppAuthenticationProvider.ts
    service/...
    repository/...
    test/...
    errors/...
```

---

## Чеклист

1. `framework` собран (`npm run build` в `framework/`)  
2. `application.json` (+ профиль test при тестах)  
3. Entry `extends Framework`, `start()` под [`isEntry`](#isentry)  
4. Есть [`RouteConfigurer`](#routeconfigurer); методы сервисов через [`.bind` / стрелку](#bind)  
5. Сервисы — `@Component`, репозитории — `@Repository` + abstract `@Query`  
6. При БД — `enable`, доступный движок, **таблицы созданы**  
7. Auth — один `AuthenticationProvider`, одно имя cookie  
8. Ошибки — `ExceptionController` + `@ExceptionHandler` с нужным status  
9. Тесты — `@Test` + `runTests()` через **`tsc` + `node`**, не голый `tsx`  
