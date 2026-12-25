import 'reflect-metadata';

export const INJECTABLE_KEY = Symbol('framework:injectable');

export type InjectableRole = 'component' | 'repository' | 'exception-controller';

export type Constructor<T = any> = new (...args: any[]) => T;

export type ClassType<T = any> = abstract new (...args: any[]) => T;

export function markInjectable(
    target: object,
    role: InjectableRole
): void {
    Reflect.defineMetadata(INJECTABLE_KEY, role, target);
}

export function Component(): ClassDecorator {
    return (target) => {
        markInjectable(target, 'component');
    };
}

export function Repository(): ClassDecorator {
    return (target) => {
        markInjectable(target, 'repository');
    };
}
