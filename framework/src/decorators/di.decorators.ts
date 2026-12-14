import 'reflect-metadata';

export const INJECTABLE_KEY = Symbol('framework:injectable');

export type InjectableRole = 'component' | 'repository';

export type Constructor<T = any> = new (...args: any[]) => T;

/** Конструктор конкретного или abstract-класса (для instanceof / проверки наследования). */
export type ClassType<T = any> = abstract new (...args: any[]) => T;

/**
 * Помечает класс для DI и сканирования компонентов.
 * Для сервисов, route configurers (опционально) и прочих injectables.
 * Exception-контроллеры подхватываются по наследованию — этот декоратор им не нужен.
 */
export function Component(): ClassDecorator {
    return (target) => {
        Reflect.defineMetadata(
            INJECTABLE_KEY,
            'component' satisfies InjectableRole,
            target
        );
    };
}

/**
 * Помечает класс доступа к данным. Методы могут быть abstract и с `@Query`;
 * фреймворк создаёт proxy-инстанс (тела методов не обязательны).
 */
export function Repository(): ClassDecorator {
    return (target) => {
        Reflect.defineMetadata(
            INJECTABLE_KEY,
            'repository' satisfies InjectableRole,
            target
        );
    };
}
