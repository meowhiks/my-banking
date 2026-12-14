import 'reflect-metadata';

export const QUERY_KEY = Symbol('framework:query');
export const QUERY_METHODS_KEY = Symbol('framework:query-methods');

export interface QueryOptions {
    /** When true, return a single object or null; otherwise return an array of objects */
    single?: boolean;
}

export interface QueryMetadata {
    sql: string;
    options: QueryOptions;
}

/**
 * Declares SQL for a repository member.
 * Prefer property signatures on abstract repositories (TS disallows decorators on abstract methods):
 *
 *   @Query('SELECT * FROM users WHERE id = :id', { single: true })
 *   abstract findById: (id: number) => Promise<UserRow | null>;
 *
 * Also works as a method decorator on concrete methods.
 */
export function Query(
    sql: string,
    options: QueryOptions = {}
): MethodDecorator & PropertyDecorator {
    return ((target: object, propertyKey: string | symbol) => {
        Reflect.defineMetadata(
            QUERY_KEY,
            { sql, options } satisfies QueryMetadata,
            target,
            propertyKey
        );

        const methods: Array<string | symbol> =
            Reflect.getMetadata(QUERY_METHODS_KEY, target) ?? [];
        if (!methods.includes(propertyKey)) {
            methods.push(propertyKey);
        }
        Reflect.defineMetadata(QUERY_METHODS_KEY, methods, target);
    }) as MethodDecorator & PropertyDecorator;
}
