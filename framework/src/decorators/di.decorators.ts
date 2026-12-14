import 'reflect-metadata';

export const INJECTABLE_KEY = Symbol('framework:injectable');

export type InjectableRole = 'component' | 'repository';

export type Constructor<T = any> = new (...args: any[]) => T;

/** Concrete or abstract class constructor (for instanceof / inheritance checks). */
export type ClassType<T = any> = abstract new (...args: any[]) => T;

/**
 * Marks a class for dependency injection and component scanning.
 * Use for services, route configurers (optional), and other injectables.
 * Exception controllers are picked up by inheritance and do not need this.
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
 * Marks a data-access class. Methods may be abstract and annotated with `@Query`;
 * the framework creates a proxy instance (no method bodies required).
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
