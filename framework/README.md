# Framework

Лёгкий TypeScript-фреймворк для backend: DI, конфиг, PostgreSQL `@Query`, HTTP через `RouteConfigurer`, обработка ошибок через `ExceptionController`.

Клиент работает с сервером через HTTP; запросы и ответы проходят через фреймворк (`Request` / `ResponseEntity`).

## Документация

| Документ | Для кого |
| --- | --- |
| [docs/USAGE.md](./docs/USAGE.md) | Разработчик сервера: установка, конфиг, БД, маршруты, ошибки, DI, Request/ResponseEntity |
| [docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md) | Автор фреймворка: где и как всё реализовано внутри |

## Быстрый старт

```bash
npm install && npm run build
```

В приложении: `application.json`, класс `extends Framework`, `start()`, маршруты в `RouteConfigurer`, репозитории — `@Repository` + abstract `@Query`.

## Сборка

```bash
npm run build
```

Артефакты в `dist/`.
