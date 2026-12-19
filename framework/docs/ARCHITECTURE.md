# Устройство фреймворка (для автора ядра)

Где и как реализовано поведение. Ориентир при доработке `framework/src`.

---

## Карта модулей

```text
framework/src/
  index.ts                      # публичный API
  types/config.types.ts
  config/
    ConfigLoader.ts             # application.json + profile + env
    validateConfig.ts
  core/
    Framework.ts                # жизненный цикл, HTTP, auth, tests, shutdown
    Container.ts                # DI + детект циклов
    Scanner.ts                  # обход файлов, регистрация
    RequestContext.ts           # ALS: requestId / path / method
  decorators/
    di.decorators.ts            # @Component, @Repository
    query.decorator.ts          # @Query
    test.decorators.ts          # @Test, @BeforeEach, @AfterEach
    transactional.decorator.ts
  db/
    Database.ts                 # pg Pool / node:sqlite
    RepositoryBinder.ts         # proxy + disabled stubs
    query.utils.ts              # :named → $n / ?
    TransactionManager.ts
  testing/
    TestRunner.ts
  http/
    Request.ts / ResponseEntity.ts / cookies.ts
    EndpointRegistry.ts / Router.ts / RouteConfigurer.ts
    exceptions.ts
    AuthenticationProvider.ts
    Application.ts              # ALS: cookies + JWT claims
    pipeline.ts / cors.ts / ProblemDetail.ts
  health/HealthRoutes.ts
  observability/Logger.ts
```

---

## Жизненный цикл

### `start`

1. ConfigLoader + validateConfig + merge defaults  
2. `bootstrap`: Scanner → DB (или disabled stubs) → TransactionManager (только postgres)  
3. `registerExceptionControllers`  
4. `registerAuthenticationProvider` (0 или 1)  
5. `registerEndpoints` (+ health)  
6. `listen`; `EADDRINUSE` → error log + `process.exit(1)`  
7. SIGTERM/SIGINT → drain → close server → `database.close`

### `runTests`

`bootstrap` → `TestRunner.run` → `database.close`. HTTP не поднимается.

### Запрос

```text
IncomingMessage
  RequestContext.run (requestId)
    Request.from (+ cookies)
    CORS preflight?
    ApplicationContext.run (cookies Map, claims Map)
      AuthenticationProvider.authenticate?
      runPipeline → Router / 404 problem
    applyCors, X-Request-Id, commit
    optional logging.requests

catch:
  ExceptionResolver / HttpProblemError / 500 problem
  commit
```

Два ALS намеренно разделены: `RequestContext` — observability; `Application` — cookies/JWT для хендлеров.

---

## Конфигурация

[`config/ConfigLoader.ts`](../src/config/ConfigLoader.ts)

- Корень: каталог с `package.json`
- Base: `application.json`
- Profile: `FRAMEWORK_PROFILE` или `NODE_ENV=test` → `application-{profile}.json` (deep merge)
- Env overrides (`PORT`, `DB_*`, `LOG_*`, `TRUST_PROXY`)
- Defaults в `Framework.mergeConfig`

---

## Scanner

Регистрирует экспорт, если:

- metadata `@Component` / `@Repository`, **или**
- `extends RouteConfigurer` / `ExceptionController` / `AuthenticationProvider`

Пропуски: `node_modules`, `dist`, dot-dirs, entrypoint, `main.ts`/`main.js`, `*-runner.ts`/`*-runner.js`.

---

## DI — Container

- Цикл конструкторов → throw `Circular dependency detected`
- Репозитории заранее через `registerInstance` (proxy или disabled stub)

---

## Репозитории и БД

- `Database.connect`: postgres (`pg`) или sqlite (`node:sqlite`)
- `RepositoryBinder.createInstance` / `createDisabledInstance`
- SQL dialect: `$n` vs `?`
- `@Transactional` только при postgres `TransactionManager`

---

## Auth / Application

- Ровно один `AuthenticationProvider` (иначе throw на старте)
- `Application.cookies.get` → `null` если нет
- `Application.user.jwt.claims.get` → throw `RequestContextError`, если claim отсутствует
- Контекст живёт только внутри `ApplicationContext.run`

---

## HTTP / ошибки / health

- Handler → `ResponseEntity`; `setCookie('')` → clear (`Max-Age=0`)
- ExceptionResolver: наиболее специфичный `instanceof`
- Health: live / ready; ready пингует БД, если `db.status === 'enable'`

---

## Тесты

`@Test` / `@BeforeEach` / `@AfterEach` на `@Component`-классах.  
`TestRunner` резолвит инстанс из Container и гоняет хуки на каждый тест.

---

## Публичный API

См. [`index.ts`](../src/index.ts). Внутренние: Scanner, RepositoryBinder, ExceptionResolver, ConfigLoader, ApplicationContext, TestRunner.

---

## Инварианты

1. ESM + NodeNext, импорты с `.js`  
2. Decorators + `emitDecoratorMetadata`  
3. Handlers / exception handlers возвращают `ResponseEntity`  
4. При `db.enable` без connect — нет listen  
5. Циклы DI — явный fail  
6. Не больше одного AuthenticationProvider  
