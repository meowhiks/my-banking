# Framework

TypeScript-фреймворк для backend: DI, профили конфига, PostgreSQL/SQLite `@Query`, HTTP (`RouteConfigurer`), auth (`AuthenticationProvider` + `Application`), куки, исключения, `runTests()` / `@Test`, health, graceful shutdown.

## Документация

| Документ | Для кого |
| --- | --- |
| [docs/USAGE.md](./docs/USAGE.md) | Разработчик сервера (как пользоваться) |
| [docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md) | Автор ядра (как устроено) |

В USAGE разобраны частые вопросы: `isEntry`, `.bind` хендлеров, `RequestEntity` / `ResponseEntity`, куки vs JSON body, статус ошибок, почему тесты через `tsc`+`node`, почему нет авто-DDL.

## Сборка

```bash
npm install
npm run build
```

Приложение подключает пакет как `"framework": "file:../framework"` и после изменений в ядре снова собирает `framework`.
