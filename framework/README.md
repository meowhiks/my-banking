# Framework

Лёгкий TypeScript-фреймворк для backend: DI, профили конфига, PostgreSQL/SQLite `@Query`, HTTP (`RouteConfigurer`), auth (`AuthenticationProvider`), контекст `Application`, куки, исключения, **`runTests()` + `@Test`**, лог запросов, graceful shutdown.

## Документация

| Документ | Для кого |
| --- | --- |
| [docs/USAGE.md](./docs/USAGE.md) | Разработчик сервера |
| [docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md) | Автор фреймворка |

## Новое (кратко)

- **Тесты:** `runTests()`, декораторы `@Test` / `@BeforeEach` / `@AfterEach` (отдельно от `start()`)
- **Профили:** `application-{profile}.json` через `FRAMEWORK_PROFILE` или `NODE_ENV=test`
- **Лог запросов:** `logging.requests`
- **SQLite:** `db.type: "sqlite"`, `db.path`
- **Auth / куки / Application.user.jwt**
- **Shutdown** и сообщение при занятом порте (`EADDRINUSE`)
- При выключенной БД репозитории получают заглушки с явной ошибкой

## Сборка

```bash
npm install
npm run build
```
