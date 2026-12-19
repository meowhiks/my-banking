# Руководство для разработчика сервера

Как писать backend на этом фреймворке. Клиент общается с приложением через HTTP; маршруты, ответы и ошибки обрабатывает фреймворк.

---

## Что берёт на себя фреймворк

- Чтение `application.json` и профиля `application-{profile}.json` — [конфигурация](#конфигурация)
- Сканирование классов и DI (внедрение через конструктор) — [DI](#di)
- HTTP-сервер (`node:http`): разбор запроса, роутинг, CORS, pipeline, отправка ответа
- PostgreSQL или SQLite (если включено в конфиге) — [работа с БД](#работа-с-бд)
- Выполнение SQL из [`@Query`](#query) с параметрами (без склейки в строку)
- Auth через [`AuthenticationProvider`](#authenticationprovider) и контекст [`Application`](#application)
- Глобальные обработчики ошибок ([`ExceptionController`](#exceptioncontroller))
- Health: [`/health/live`](#health) и [`/health/ready`](#health)
- [`runTests()`](#тесты) + [`@Test`](#тесты) / [`@BeforeEach`](#тесты) / [`@AfterEach`](#тесты)
- Graceful shutdown; сообщение при занятом порте (`EADDRINUSE`)
- `404` / problem+json, если маршрут не найден; `500`, если ошибка не перехвачена

Вам нужно: конфиг, класс приложения (`extends Framework`), маршруты, сервисы/репозитории, при желании — auth, свои ошибки и handlers, тесты.

---

## Установка

1. Соберите пакет фреймворка:

```bash
cd framework
npm install
npm run build
```

2. В приложении (`backend/package.json`):

```json
{
  "type": "module",
  "dependencies": {
    "framework": "file:../framework",
    "reflect-metadata": "^0.2.2"
  }
}
```

3. `tsconfig` приложения — обязательно:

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

Не добавляйте `"DOM"` в `lib`: иначе в типах появится глобальный Fetch `Response`. Ответ хендлера — всегда класс фреймворка [`ResponseEntity`](#responseentity).

4. В точке входа первым импортом:

```ts
import 'reflect-metadata';
```

---

## Конфигурация

Файл `application.json` рядом с `package.json` приложения.

```json
{
  "port": 3000,
  "db": {
    "status": "disable",
    "type": "sqlite",
    "path": "./data/app.sqlite",
    "host": "localhost",
    "port": 5432,
    "database": "banking",
    "user": "postgres",
    "password": "postgres"
  },
  "logging": {
    "level": "info",
    "json": true,
    "requests": false
  }
}
```

| Поле | Смысл |
| --- | --- |
| `port` | Порт HTTP |
| `db.status` | `"enable"` / `"disable"` |
| `db.type` | `"postgres"` (по умолчанию) или `"sqlite"` |
| `db.path` | Путь к файлу SQLite или `":memory:"` |
| `db.*` | Параметры PostgreSQL |
| `logging.requests` | Доп. строка в консоль: method/path/status/duration |

Если `db.status` = `"enable"` и подключение не удалось — в лог пишется ошибка, приложение **не** стартует.

При `"disable"` [репозитории](#repository) получают заглушки: вызов [`@Query`](#query) бросает понятную ошибку (сервер при этом стартует).

Override из кода: `new MyApp({ port: 4000 })`.

### Профили

- `FRAMEWORK_PROFILE=test` → подмешивается `application-test.json`
- или `NODE_ENV=test` (тот же профиль `test`)
- Env (`PORT`, `DB_*`, `LOG_LEVEL`, …) перекрывает файл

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

Guard `isEntry` нужен, чтобы Scanner не импортировал `main` повторно при обходе файлов.

```bash
npx tsx src/main.ts
```

---

## DI

| Декоратор | Для чего |
| --- | --- |
| <a id="component"></a>`@Component()` | Сервисы, тестовые классы и прочие внедряемые классы |
| <a id="repository"></a>`@Repository()` | Репозитории с [`@Query`](#query) |

[`RouteConfigurer`](#routeconfigurer), [`ExceptionController`](#exceptioncontroller) и [`AuthenticationProvider`](#authenticationprovider) регистрируются **по наследованию** (декоратор не обязателен).

Внедрение — через конструктор. Циклические зависимости **не поддерживаются**.

---

## Регистрация эндпоинтов

<a id="routeconfigurer"></a>
Наследуйте `RouteConfigurer`, реализуйте `configure`.

<a id="health"></a>
`/health/live` и `/health/ready` уже регистрирует фреймворк (liveness / readiness для оркестратора; писать их в своих маршрутах не нужно).

```ts
export class ApiRoutes extends RouteConfigurer {
  constructor(private readonly users: UserService) {
    super();
  }

  configure(registry: EndpointRegistry): void {
    registry.get('/users/:id', async (req) => {
      const user = await this.users.findById(Number(req.params.id));
      if (!user) throw new NotFoundError(`User ${req.params.id} not found`);
      return ResponseEntity.json(user);
    });
  }
}
```

Хендлер **возвращает** [`ResponseEntity`](#responseentity); фреймворк сам отправляет ответ.

Куки в ответе — через [`ResponseEntity`](#responseentity): `.json({ ok: true }).setCookie('accessToken', value, { httpOnly: true, path: '/' })`.  
Пустая строка в `setCookie` очищает cookie (`Max-Age=0`).

---

## Auth и `Application`

<a id="authenticationprovider"></a>
<a id="application"></a>

Не более одного `AuthenticationProvider` в приложении — класс предназначен только для проверки credentials/JWT и записи claims (не для общей бизнес-логики). Вызывается на каждый запрос **после** разбора cookies, **до** handler.

```ts
import { Application, AuthenticationProvider, Request } from 'framework';

export class AppAuthenticationProvider extends AuthenticationProvider {
  authenticate(_request: Request): void {
    const token = Application.cookies.get('accessToken');
    if (!token) return;
    Application.user.jwt.setClaims({ id: token, roles: ['USER'] });
  }
}
```

В маршрутах (только внутри HTTP-запроса):

| API | Поведение |
| --- | --- |
| `Application.cookies.get(name)` | значение или `null` |
| `Application.user.jwt.setClaims({...})` | записать claims (обычно в provider) |
| `Application.user.jwt.claims.get(name)` | значение; если нет — `RequestContextError` |

Вне запроса эти API недоступны.

---

## Request и ResponseEntity

<a id="request"></a>
<a id="responseentity"></a>

Хендлеры и exception handlers возвращают **`ResponseEntity`** (не DOM/Fetch `Response`).

| Поле [`Request`](#request) | Описание |
| --- | --- |
| `body` | JSON / текст / `null` |
| `params` / `query` | путь и query-string |
| `cookies` | разобранные входящие cookies |
| `method`, `path`, `headers` | метаданные |

```ts
return ResponseEntity.json(data);
return ResponseEntity.status(201).json(user);
return ResponseEntity.json({ ok: true }).setCookie('accessToken', '', { path: '/' });
```

---

## Работа с БД

1. `"status": "enable"`, `"type": "postgres"` или `"sqlite"`.
2. Репозиторий — **abstract class** + [`@Repository()`](#repository) + [`@Query`](#query) на abstract **свойствах-функциях**.

<a id="query"></a>

```ts
@Repository()
export abstract class UserRepository {
  @Query('SELECT * FROM users WHERE id = :id', { single: true })
  abstract findById: (id: number) => Promise<UserRow | null>;
}
```

Вызов только у внедрённого proxy: `await this.users.findById(1)`.

Параметры SQL: `:name`; для postgres → `$1..$n`, для sqlite → `?`.  
`{ single: true }` — один объект или `null`; иначе массив.

`@Transactional` / `TransactionManager` — только для PostgreSQL.

---

## Кастомный обработчик ошибок

<a id="exceptioncontroller"></a>

Наследуйте `ExceptionController`, методы пометьте `@ExceptionHandler(ТипОшибки)`.  
[`@Component`](#component) не нужен — класс подхватывается по наследованию.

```ts
export class AppExceptionController extends ExceptionController {
  @ExceptionHandler(NotFoundError)
  handleNotFound(error: NotFoundError, _req: Request): ResponseEntity {
    return ResponseEntity.status(404).json({
      error: error.name,
      message: error.message,
    });
  }
}
```

Хендлер возвращает [`ResponseEntity`](#responseentity). Нет match — клиенту problem+json `500`.

---

## Тесты фреймворка

<a id="тесты"></a>

Отдельно от HTTP — `runTests()` (без `listen`):

- `@Test` — тестовый метод
- `@BeforeEach` — перед каждым `@Test` в том же классе
- `@AfterEach` — после каждого `@Test` (в т.ч. при падении)

```ts
process.env.FRAMEWORK_PROFILE ??= 'test';

class App extends Framework {}
new App().runTests().then((code) => process.exit(code));
```

```ts
@Component()
export class HealthLogicTest {
  @BeforeEach()
  prepare(): void { /* перед каждым @Test */ }

  @AfterEach()
  cleanup(): void { /* после каждого @Test, даже при падении */ }

  @Test()
  simpleAssertionPasses(): void {
    if ('ok' !== 'ok') throw new Error('fail');
  }
}
```

Тестовый класс — [`@Component`](#component). Скрипт: `"test": "tsx src/test-runner.ts"`. Профиль `test` обычно отключает БД.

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

1. `framework` собран  
2. Есть `application.json` (+ [профиль](#конфигурация) при необходимости)  
3. Entry `extends Framework`, `start()` под guard `isEntry`  
4. Есть [`RouteConfigurer`](#routeconfigurer)  
5. Сервисы — [`@Component`](#component), репозитории — [`@Repository`](#repository) + abstract [`@Query`](#query)  
6. При БД — `db.status: "enable"` и доступный postgres/sqlite  
7. При auth — один [`AuthenticationProvider`](#authenticationprovider)  
8. При своих ошибках — [`ExceptionController`](#exceptioncontroller) + `@ExceptionHandler`  
9. При тестах — [`@Test`](#тесты) и [`runTests()`](#тесты)  
