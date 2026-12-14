# Руководство для разработчика сервера

Как писать backend на этом фреймворке. Клиент общается с приложением через HTTP; маршруты, ответы и ошибки обрабатывает фреймворк.

---

## Что берёт на себя фреймворк

- Чтение `application.json` из корня проекта
- Сканирование классов и DI (внедрение через конструктор)
- HTTP-сервер (`node:http`): разбор запроса, роутинг, отправка ответа
- Подключение к PostgreSQL (если включено в конфиге)
- Выполнение SQL из `@Query` с параметрами (без склейки в строку)
- Глобальные обработчики ошибок (`ExceptionController`)
- `404`, если маршрут не найден; `500`, если ошибка не перехвачена

Вам нужно: конфиг, класс приложения (`extends Framework`), маршруты, сервисы/репозитории, при желании — свои ошибки и handlers.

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

4. В entrypoint первым импортом:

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
    "host": "localhost",
    "port": 5432,
    "database": "banking",
    "user": "postgres",
    "password": "postgres"
  }
}
```

| Поле | Смысл |
| --- | --- |
| `port` | Порт HTTP |
| `db.status` | `"enable"` / `"disable"` |
| `db.*` | Параметры PostgreSQL |

Если `db.status` = `"enable"` и подключение не удалось — в лог пишется ошибка, приложение **не** стартует (HTTP не слушается).

Override из кода: `new Application({ port: 4000 })`.

---

## Запуск приложения

```ts
import 'reflect-metadata';
import { Framework } from 'framework';

class Application extends Framework {}

new Application().start().catch((error) => {
  console.error('[Application] Failed to start server:', error);
  process.exit(1);
});
```

В `main` только запуск. Маршруты и обработка ошибок — в отдельных классах.

```bash
npx tsx src/main.ts
```

---

## DI

| Декоратор | Для чего |
| --- | --- |
| `@Component()` | Сервисы и прочие внедряемые классы |
| `@Repository()` | Репозитории с `@Query` |

`RouteConfigurer` и `ExceptionController` регистрируются **по наследованию** (декоратор не обязателен).

Внедрение — через конструктор:

```ts
@Component()
export class UserService {
  constructor(private readonly users: UserRepository) {}
}
```

Циклические зависимости конструкторов (A нужен B, B нужен A) **не поддерживаются**: старт упадёт с явной ошибкой. Заглушек/`null` фреймворк не подставляет.

---

## Регистрация эндпоинтов

Наследуйте `RouteConfigurer`, реализуйте `configure`:

```ts
import {
  EndpointRegistry,
  Request,
  ResponseEntity,
  RouteConfigurer,
} from 'framework';

export class ApiRoutes extends RouteConfigurer {
  constructor(private readonly users: UserService) {
    super();
  }

  configure(registry: EndpointRegistry): void {
    registry.get('/health', async () => {
      return ResponseEntity.json({ status: 'ok' });
    });

    registry.get('/users/:id', async (req) => {
      const user = await this.users.findById(Number(req.params.id));
      if (!user) {
        throw new NotFoundError(`User ${req.params.id} not found`);
      }
      return ResponseEntity.json(user);
    });

    registry.post('/users', async (req) => {
      const body = req.body as { name: string; email: string };
      return ResponseEntity.status(201).json(
        await this.users.create(body.name, body.email)
      );
    });
  }
}
```

Методы: `get` / `post` / `put` / `patch` / `delete`.  
Параметры пути: `/users/:id` попадает в `req.params.id`.

Хендлер **возвращает** `ResponseEntity`; фреймворк сам отправляет ответ клиенту.

---

## Request и ResponseEntity

### Request

| Поле | Описание |
| --- | --- |
| `body` | JSON / текст / `null` |
| `params` | Параметры пути |
| `query` | Query-string |
| `method`, `path`, `url`, `headers` | Метаданные запроса |

### ResponseEntity

```ts
return ResponseEntity.json(data);
return ResponseEntity.status(404).json({ error: 'Not Found' });
return ResponseEntity.send('ok');
return new ResponseEntity().status(200).setHeader('X-Trace', '1').json(data);
```

Не вызывайте отправку в сокет сами — только возвращайте объект.

---

## Работа с БД

1. В конфиге `"status": "enable"`.
2. Репозиторий — **abstract class** + `@Repository()` + `@Query` (тел нет).

TypeScript не позволяет декораторы на `abstract` **методах**, поэтому `@Query` вешается на abstract **свойства-функции**:

```ts
import { Query, Repository } from 'framework';

@Repository()
export abstract class UserRepository {
  @Query('SELECT * FROM users WHERE id = :id', { single: true })
  abstract findById: (id: number) => Promise<UserRow | null>;

  @Query('SELECT * FROM users ORDER BY id')
  abstract findAll: () => Promise<UserRow[]>;
}
```

Как вызывать: **не у класса**, а у **внедрённого экземпляра** (proxy), который создаёт фреймворк:

```ts
// правильно — this.users это proxy-инстанс
await this.users.findById(1);

// неправильно
// UserRepository.findById(1)
```

Параметры SQL: `:name` в запросе; значения уходят в драйвер отдельно (защита от SQL-инъекций).  
Порядок аргументов при вызове должен соответствовать порядку `:params` в SQL.

`{ single: true }` — один объект или `null`; иначе массив.

Ошибки SQL пишутся в лог и пробрасываются (можно перехватить в `ExceptionController`).

---

## Кастомный обработчик ошибок

Наследуйте `ExceptionController`, методы пометьте `@ExceptionHandler(ТипОшибки)`.  
**`@Component` не нужен** — класс подхватывается по наследованию.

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

В маршруте: `throw new NotFoundError('...')`.

Если подходящего handler нет — клиенту `500` с сообщением ошибки.

---

## Рекомендуемая структура

```text
backend/
  package.json
  application.json
  src/
    main.ts
    config/ApiRoutes.ts
    config/AppExceptionController.ts
    service/UserService.ts
    repository/UserRepository.ts
    errors/HttpErrors.ts
```

Экспортируйте классы из модулей, чтобы сканер их увидел.

---

## Чеклист

1. `framework` собран  
2. Есть `application.json`  
3. `main` extends `Framework`, вызываете `start()`
4. Есть `RouteConfigurer` с маршрутами  
5. Сервисы — `@Component`, репозитории — `@Repository` + abstract `@Query`  
6. При БД — `db.status: "enable"` и доступный PostgreSQL  
7. При своих ошибках — `ExceptionController` + `@ExceptionHandler`  
