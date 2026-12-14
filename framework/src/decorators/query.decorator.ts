import 'reflect-metadata';

export const QUERY_KEY = Symbol('framework:query');
export const QUERY_METHODS_KEY = Symbol('framework:query-methods');

export interface QueryOptions {
    /** Если true — один объект или null; иначе массив объектов */
    single?: boolean;
}

export interface QueryMetadata {
    sql: string;
    options: QueryOptions;
}

/**
 * Задаёт SQL для члена репозитория.
 * Для abstract-репозиториев лучше property-сигнатуры
 * (TS запрещает декораторы на abstract-методах):
 *
 *   @Query('SELECT * FROM users WHERE id = :id', { single: true })
 *   abstract findById: (id: number) => Promise<UserRow | null>;
 *
 * На обычных методах тоже работает как method decorator.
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
