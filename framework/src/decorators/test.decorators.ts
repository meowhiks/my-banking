import 'reflect-metadata';

export const TEST_METHODS_KEY = Symbol('framework:test-methods');
export const BEFORE_EACH_METHODS_KEY = Symbol('framework:before-each');
export const AFTER_EACH_METHODS_KEY = Symbol('framework:after-each');

function pushMethod(
    key: symbol,
    target: object,
    propertyKey: string | symbol
): void {
    const methods: Array<string | symbol> =
        Reflect.getMetadata(key, target) ?? [];
    if (!methods.includes(propertyKey)) {
        methods.push(propertyKey);
    }
    Reflect.defineMetadata(key, methods, target);
}

/** Marks a method as a test case for Framework.runTests(). */
export function Test(): MethodDecorator {
    return (target, propertyKey) => {
        pushMethod(TEST_METHODS_KEY, target, propertyKey);
    };
}

/** Runs before each @Test in the same class. */
export function BeforeEach(): MethodDecorator {
    return (target, propertyKey) => {
        pushMethod(BEFORE_EACH_METHODS_KEY, target, propertyKey);
    };
}

/** Runs after each @Test in the same class. */
export function AfterEach(): MethodDecorator {
    return (target, propertyKey) => {
        pushMethod(AFTER_EACH_METHODS_KEY, target, propertyKey);
    };
}
