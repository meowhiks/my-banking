import { AsyncLocalStorage } from 'node:async_hooks';
import { randomUUID } from 'node:crypto';

export interface RequestContextStore {
    requestId: string;
    startedAt: number;
    path?: string;
    method?: string;
    userId?: string;
    tenantId?: string;
}

const storage = new AsyncLocalStorage<RequestContextStore>();

export class RequestContext {
    public static run<T>(
        store: RequestContextStore,
        fn: () => T
    ): T {
        return storage.run(store, fn);
    }

    public static get(): RequestContextStore | undefined {
        return storage.getStore();
    }

    public static require(): RequestContextStore {
        const store = storage.getStore();
        if (!store) {
            throw new Error('[Framework] RequestContext is not available');
        }
        return store;
    }

    public static requestId(): string | undefined {
        return storage.getStore()?.requestId;
    }

    public static createStore(
        partial: Partial<RequestContextStore> = {}
    ): RequestContextStore {
        return {
            requestId: partial.requestId ?? randomUUID(),
            startedAt: partial.startedAt ?? Date.now(),
            path: partial.path,
            method: partial.method,
            userId: partial.userId,
            tenantId: partial.tenantId,
        };
    }
}
