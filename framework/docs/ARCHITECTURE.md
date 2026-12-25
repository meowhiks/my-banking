# Устройство фреймворка (для автора ядра)

Ориентир при доработке `framework/src`. Для API приложения см. [USAGE.md](./USAGE.md).

---

## Карта модулей

```text
framework/src/
  index.ts
  types/config.types.ts
  config/ConfigLoader.ts, validateConfig.ts
  core/
    Framework.ts          # start / runTests / HTTP / shutdown
    Container.ts          # DI + циклы
    Scanner.ts
    RequestContext.ts     # ALS: requestId, path, method
  decorators/
    di.decorators.ts      # @Component, @Repository
    query.decorator.ts
    test.decorators.ts
    transactional.decorator.ts
  db/
    Database.ts           # pg | node:sqlite
    RepositoryBinder.ts   # @Query proxy + disabled stubs
    query.utils.ts
    TransactionManager.ts # только postgres
  testing/TestRunner.ts
  http/
    RequestEntity.ts, ResponseEntity.ts, cookies.ts
    EndpointRegistry, Router, RouteConfigurer
    exceptions.ts
    AuthenticationProvider.ts
    Application.ts        # ALS: cookies + claims
    pipeline, cors, ProblemDetail
  health/HealthRoutes.ts
  observability/Logger.ts
```

---

## Жизненный цикл

### `start`

1. ConfigLoader + validateConfig + merge defaults  
2. `bootstrap`: Scanner → connect **или** disabled repo stubs → TransactionManager (postgres only)  
3. ExceptionControllers  
4. AuthenticationProvider (0 или 1; иначе throw)  
5. Endpoints + health  
6. `listen`; `EADDRINUSE` → log + exit  
7. SIGTERM/SIGINT → drain → close → `database.close`

### `runTests`

`bootstrap` → `TestRunner.run` → `database.close`. **Без** HTTP listen.

### Запрос

```text
IncomingMessage
  RequestContext.run
    RequestEntity.from
    CORS preflight?
    ApplicationContext.run
      AuthenticationProvider.authenticate?
      pipeline → Router / 404
    commit (+ X-Request-Id, optional logging.requests)
  catch → ExceptionResolver | HttpProblemError | 500
```

Два ALS: `RequestContext` (observability) и `Application` (cookies/JWT).  
`AuthenticationProvider` — один инстанс на процесс; store на запрос в ALS.

---

## Scanner

Регистрирует: `@Component` / `@Repository`, либо `extends RouteConfigurer | ExceptionController | AuthenticationProvider`.

Пропуски: `node_modules`, `dist`, dot-dirs, entrypoint, `main.ts`/`main.js`, `*-runner.ts`/`*-runner.js`.

---

## DI

- `design:paramtypes` + `emitDecoratorMetadata` (без этого при `tsx` deps часто `undefined`).
- Репозитории: `registerInstance` proxy до resolve сервисов.
- Цикл конструкторов → throw.

---

## БД / @Query

- `Database.connect` → postgres pool или sqlite `DatabaseSync` (WAL на файле).
- Нет Migrator в ядре: схема — ответственность приложения.
- Disabled DB → `createDisabledInstance` (методы бросают).
- `@Transactional` только с postgres `TransactionManager`.

---

## HTTP / ошибки / health

- Handler → `ResponseEntity` (`setCookie('')` → Max-Age=0; `getHeader` для отладки/тестов).
- ExceptionResolver: самый специфичный `instanceof`; иначе HttpProblemError.status или 500.
- Health live / ready; ready + ping при `db.enable`.

---

## Тесты

`TestRunner`: все `@Component` с `@Test`; на каждый тест — BeforeEach → Test → AfterEach.  
Инстанс один на класс (из Container).

---

## Инварианты

1. ESM + NodeNext, импорты с `.js`  
2. Decorators + `emitDecoratorMetadata` для DI  
3. Handlers возвращают `ResponseEntity`  
4. `db.enable` без connect → нет listen / runTests падает  
5. ≤ 1 AuthenticationProvider  
6. Request-scoped данные auth только через `Application` / ALS, не поля провайдера  
