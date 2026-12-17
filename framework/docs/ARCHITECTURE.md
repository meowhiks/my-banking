# Устройство фреймворка (для автора ядра)

Где и как реализовано поведение. Ориентир при доработке `framework/src`.

---

## Карта модулей

```text
framework/src/
  index.ts                      # публичный API
  types/config.types.ts
  config/ConfigLoader.ts        # application.json
  core/
    Framework.ts                # жизненный цикл, HTTP-сервер
    Container.ts                # DI + детект циклов
    Scanner.ts                  # обход файлов, регистрация
  decorators/
    di.decorators.ts            # @Component, @Repository
    query.decorator.ts          # @Query + список методов
  db/
    Database.ts                 # pg Pool, логи ошибок
    RepositoryBinder.ts         # proxy репозиториев
    query.utils.ts              # :named в $1..$n
  http/
    Request.ts
    ResponseEntity.ts
    EndpointRegistry.ts
    Router.ts
    RouteConfigurer.ts
    exceptions.ts               # ExceptionController, @ExceptionHandler, ExceptionResolver
```

---

## Жизненный цикл `Framework.start`

Файл: [`core/Framework.ts`](../src/core/Framework.ts)

1. `ConfigLoader.load` — корень по `package.json`, чтение `application.json`, merge с overrides конструктора  
2. `Scanner.scanDirectory` — регистрация в `Container`  
3. Если `db.status === 'enable'`:
   - `Database.connect` (ошибка: log + throw, **listen не вызывается**)
   - `registerInstance(Database)`
   - для каждого `@Repository`: `RepositoryBinder.createInstance`, затем `registerInstance` (proxy, без `new`)  
4. `registerExceptionControllers` — `instanceof ExceptionController`, регистрация в `ExceptionResolver`  
5. `registerEndpoints` — `instanceof RouteConfigurer`, `configure`, сборка `Router`
6. `http.createServer` + `listen`

Запрос:

```text
IncomingMessage
  Request.from
  Router.handle (ResponseEntity | null)
  404, если null
  response.commit(ServerResponse)

catch:
  log
  ExceptionResolver.resolve
  иначе 500 + message
  commit
```

---

## Конфигурация

[`config/ConfigLoader.ts`](../src/config/ConfigLoader.ts)

- Подъём от startDir до каталога с `package.json`
- Файл: `application.json`
- Нет файла — `{}` + defaults в `Framework.mergeConfig`
- Битый JSON — throw на старте

---

## Scanner

[`core/Scanner.ts`](../src/core/Scanner.ts)

Регистрирует экспорт, если:

- есть metadata `@Component` / `@Repository`, **или**
- `prototype instanceof RouteConfigurer`, **или**
- `prototype instanceof ExceptionController`

Поэтому `ExceptionController` и `RouteConfigurer` **не требуют** `@Component`.

Пропуски: `node_modules`, `dist`, dot-dirs, entrypoint (`process.argv[1]`), не `.ts`/`.js`.

---

## DI — Container

[`core/Container.ts`](../src/core/Container.ts)

- `providers` / `instances` / `resolving`
- `resolve`: если инстанс есть — вернуть; если тип уже в `resolving` — **throw** `Circular dependency detected: A -> B -> A` (без null-заглушек и поздней подстановки полей)
- иначе: `design:paramtypes`, рекурсивный `resolve`, `new Class(...deps)`, кладём в `instances`
- Репозитории заранее кладутся через `registerInstance` (proxy), `new` по abstract class не вызывается

`@Service` / `@Controller` удалены. Роли metadata: только `component` | `repository`.

---

## Репозитории и `@Query`

[`decorators/query.decorator.ts`](../src/decorators/query.decorator.ts)  
[`db/RepositoryBinder.ts`](../src/db/RepositoryBinder.ts)  
[`db/query.utils.ts`](../src/db/query.utils.ts)

- `@Query` — `MethodDecorator & PropertyDecorator`; для abstract-репозиториев используется property-сигнатура (TS запрещает декораторы на abstract methods)
- пишет SQL metadata и имя члена в `QUERY_METHODS_KEY`
- `createInstance`: `Object.create(RepoClass.prototype)` + bind методов
- Вызов идёт по **инстансу** (proxy), внедрённому в сервис: `this.users.findById(1)`, не `UserRepository.findById`
- SQL: `:name` в `$n`, values отдельно в `pg` (анти-инъекция)
- Ошибка query: `console.error` + rethrow

[`db/Database.ts`](../src/db/Database.ts): connect/query логируют ошибки; connect при неудаче обнуляет pool и бросает дальше.

---

## HTTP

| Класс | Файл | Роль |
| --- | --- | --- |
| `Request` | `http/Request.ts` | body, params, query, … |
| `ResponseEntity` | `http/ResponseEntity.ts` | буфер ответа; `commit` только из Framework |
| `EndpointRegistry` | `http/EndpointRegistry.ts` | список маршрутов |
| `Router` | `http/Router.ts` | match + вызов handler |
| `RouteConfigurer` | `http/RouteConfigurer.ts` | API регистрации снаружи `main` |

Контракт handler: `(req) => ResponseEntity | Promise<ResponseEntity>`.

---

## Ошибки

[`http/exceptions.ts`](../src/http/exceptions.ts)

- `ExceptionController` — маркерный base
- `@ExceptionHandler(ErrorClass)` — metadata на методе
- `ExceptionResolver` — выбор наиболее специфичного `instanceof`, вызов handler
- Нет match — Framework отдаёт 500

Зачем раньше хотели `@Component`: только чтобы Scanner зарегистрировал класс. Теперь Scanner смотрит на `extends ExceptionController` — декоратор не нужен. Если у controller появятся зависимости в конструкторе, они резолвятся обычным DI (зависимости должны быть `@Component` / `@Repository`).

---

## Публичный API

[`index.ts`](../src/index.ts): `Framework`, `Container`, `Component`, `Repository`, `Query`, `Database`, `RouteConfigurer`, `EndpointRegistry`, `Request`, `ResponseEntity`, `ExceptionController`, `ExceptionHandler`, типы конфига.

Внутренние: `Scanner`, `RepositoryBinder`, `ExceptionResolver`, `ConfigLoader` — детали ядра; приложение опирается на `index`.

---

## Инварианты

1. ESM + NodeNext, импорты с `.js` в TS-исходниках  
2. У приложения включены decorators + `emitDecoratorMetadata`  
3. Хендлеры и exception handlers только возвращают `ResponseEntity`  
4. При `db.enable` без успешного connect сервер не слушает порт  
5. Циклы DI — явный fail, не partial inject  
