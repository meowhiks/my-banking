import { AsyncLocalStorage } from 'node:async_hooks';
import type pg from 'pg';

export interface TransactionStore {
    client: pg.PoolClient;
    depth: number;
    afterCommit: Array<() => void | Promise<void>>;
}

const storage = new AsyncLocalStorage<TransactionStore>();

export class TransactionContext {
    public static get(): TransactionStore | undefined {
        return storage.getStore();
    }

    public static client(): pg.PoolClient | undefined {
        return storage.getStore()?.client;
    }

    public static run<T>(store: TransactionStore, fn: () => Promise<T>): Promise<T> {
        return storage.run(store, fn);
    }

    public static addAfterCommit(hook: () => void | Promise<void>): void {
        const store = storage.getStore();
        if (!store) {
            throw new Error(
                '[Framework] afterCommit requires an active transaction'
            );
        }
        store.afterCommit.push(hook);
    }
}
