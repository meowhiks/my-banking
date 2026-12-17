import { AsyncLocalStorage } from 'node:async_hooks';

export interface TenantStore {
    tenantId: string;
    host?: string;
}

const storage = new AsyncLocalStorage<TenantStore>();

/**
 * Контекст тенанта (полный PoolManager / registry — следующие итерации фазы 1).
 */
export class TenantContext {
    public static run<T>(store: TenantStore, fn: () => T): T {
        return storage.run(store, fn);
    }

    public static get(): TenantStore | undefined {
        return storage.getStore();
    }

    public static require(): TenantStore {
        const store = storage.getStore();
        if (!store) {
            throw new Error('[Framework] TenantContext is not available');
        }
        return store;
    }
}
