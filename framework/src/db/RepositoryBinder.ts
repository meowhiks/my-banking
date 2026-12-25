import 'reflect-metadata';
import { ClassType, Constructor } from '../decorators/di.decorators.js';
import {
    QUERY_KEY,
    QUERY_METHODS_KEY,
    QueryMetadata,
} from '../decorators/query.decorator.js';
import { Database } from './Database.js';
import {
    extractNamedParams,
    getFunctionParamNames,
    toPositionalSql,
} from './query.utils.js';

/**
 * Создаёт proxy репозиториев и биндит методы с `@Query`.
 * Вызывайте методы у внедрённого экземпляра, а не у abstract-класса.
 */
export class RepositoryBinder {
    /**
     * Собирает proxy для (часто abstract) класса репозитория без вызова `new`.
     */
    public static createInstance(
        RepoClass: ClassType,
        database: Database
    ): object {
        const instance = Object.create(RepoClass.prototype) as object;
        this.bindInstance(instance, RepoClass, database);
        return instance;
    }

    /** Binds @Query methods that throw a clear error when DB is disabled. */
    public static createDisabledInstance(RepoClass: ClassType): object {
        const instance = Object.create(RepoClass.prototype) as object;
        const proto = RepoClass.prototype as object;
        for (const methodName of this.collectQueryMethods(proto)) {
            (instance as Record<string | symbol, unknown>)[methodName] =
                async () => {
                    throw new Error(
                        `[Framework] Database is disabled; cannot call ${RepoClass.name}.${String(methodName)}`
                    );
                };
        }
        return instance;
    }

    public static bindAll(
        providers: Iterable<Constructor>,
        instances: Map<Constructor, unknown>,
        database: Database
    ): void {
        for (const provider of providers) {
            const instance = instances.get(provider);
            if (!instance) continue;
            this.bindInstance(instance, provider, database);
        }
    }

    public static bindInstance(
        instance: object,
        RepoClass: ClassType,
        database: Database
    ): void {
        const proto = RepoClass.prototype as object;
        const methodNames = this.collectQueryMethods(proto);

        for (const methodName of methodNames) {
            const meta = Reflect.getMetadata(QUERY_KEY, proto, methodName) as
                | QueryMetadata
                | undefined;
            if (!meta) continue;

            const original = (proto as Record<string | symbol, Function>)[
                methodName
            ];
            const paramNamesFromFn =
                typeof original === 'function'
                    ? getFunctionParamNames(original)
                    : [];
            const sqlParamNames = extractNamedParams(meta.sql);

            (instance as Record<string | symbol, unknown>)[methodName] = async (
                ...args: unknown[]
            ) => {
                const argsByName: Record<string, unknown> = {};

                for (let i = 0; i < sqlParamNames.length; i++) {
                    const sqlParam = sqlParamNames[i];
                    const fnParamIndex = paramNamesFromFn.indexOf(sqlParam);
                    const argIndex = fnParamIndex >= 0 ? fnParamIndex : i;
                    argsByName[sqlParam] = args[argIndex];
                }

                const { text, values } = toPositionalSql(
                    meta.sql,
                    sqlParamNames,
                    argsByName,
                    database.getDialect()
                );

                try {
                    const rows = await database.query(text, values);

                    if (meta.options.single) {
                        return rows[0] ?? null;
                    }

                    return rows;
                } catch (error) {
                    console.error(
                        `[Framework] Query failed on ${RepoClass.name}.${String(methodName)}:`,
                        error
                    );
                    throw error;
                }
            };
        }
    }

    private static collectQueryMethods(
        proto: object
    ): Array<string | symbol> {
        const fromMeta: Array<string | symbol> =
            Reflect.getMetadata(QUERY_METHODS_KEY, proto) ?? [];
        if (fromMeta.length > 0) {
            return fromMeta;
        }

        // Запасной вариант для старых форм: сканируем собственные имена свойств
        const names: Array<string | symbol> = [];
        let current: object | null = proto;
        while (current && current !== Object.prototype) {
            for (const name of Object.getOwnPropertyNames(current)) {
                if (name === 'constructor') continue;
                if (Reflect.hasMetadata(QUERY_KEY, current, name)) {
                    names.push(name);
                }
            }
            current = Object.getPrototypeOf(current);
        }
        return names;
    }
}
