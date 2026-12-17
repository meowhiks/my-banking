import type pg from 'pg';
import { Database } from './Database.js';
import { TransactionContext, TransactionStore } from './TransactionContext.js';

export type Propagation = 'REQUIRED' | 'REQUIRES_NEW';

export interface TransactionOptions {
    propagation?: Propagation;
    isolationLevel?:
        | 'READ COMMITTED'
        | 'REPEATABLE READ'
        | 'SERIALIZABLE';
    retries?: number;
}

const RETRYABLE = new Set(['40001', '40P01']);

export class TransactionManager {
    constructor(private readonly database: Database) {}

    public async run<T>(
        fn: () => Promise<T>,
        options: TransactionOptions = {}
    ): Promise<T> {
        const propagation = options.propagation ?? 'REQUIRED';
        const existing = TransactionContext.get();

        if (existing && propagation === 'REQUIRED') {
            existing.depth += 1;
            try {
                await this.database.query('SAVEPOINT fw_sp_' + existing.depth);
                const result = await fn();
                await this.database.query(
                    'RELEASE SAVEPOINT fw_sp_' + existing.depth
                );
                return result;
            } catch (error) {
                await this.database.query(
                    'ROLLBACK TO SAVEPOINT fw_sp_' + existing.depth
                );
                throw error;
            } finally {
                existing.depth -= 1;
            }
        }

        const retries = options.retries ?? 2;
        let attempt = 0;
        while (true) {
            try {
                return await this.runNew(fn, options);
            } catch (error) {
                const code =
                    error && typeof error === 'object' && 'code' in error
                        ? String((error as { code: unknown }).code)
                        : '';
                if (!RETRYABLE.has(code) || attempt >= retries) {
                    throw error;
                }
                attempt += 1;
            }
        }
    }

    private async runNew<T>(
        fn: () => Promise<T>,
        options: TransactionOptions
    ): Promise<T> {
        const client = await this.database.acquireClient();
        const store: TransactionStore = {
            client,
            depth: 0,
            afterCommit: [],
        };

        try {
            await client.query('BEGIN');
            if (options.isolationLevel) {
                await client.query(
                    `SET TRANSACTION ISOLATION LEVEL ${options.isolationLevel}`
                );
            }
            // shortcut: таймауты TX пока фиксированные, вынести в конфиг в фазе hardening
            await client.query('SET LOCAL statement_timeout = 30000');
            await client.query(
                'SET LOCAL idle_in_transaction_session_timeout = 60000'
            );

            const result = await TransactionContext.run(store, fn);
            await client.query('COMMIT');

            for (const hook of store.afterCommit) {
                await hook();
            }
            return result;
        } catch (error) {
            try {
                await client.query('ROLLBACK');
            } catch {
                // ignore rollback errors
            }
            throw error;
        } finally {
            client.release();
        }
    }
}
