import pg from 'pg';
import { DatabaseConfig } from '../types/config.types.js';
import { TransactionContext } from './TransactionContext.js';

const { Pool } = pg;

export class Database {
    private pool: pg.Pool | null = null;

    public async connect(config: DatabaseConfig): Promise<void> {
        try {
            this.pool = new Pool({
                host: config.host,
                port: config.port,
                database: config.database,
                user: config.user,
                password: config.password,
            });

            const client = await this.pool.connect();
            client.release();
            console.log(
                `[Framework] Connected to PostgreSQL (${config.host}:${config.port}/${config.database})`
            );
        } catch (error) {
            console.error(
                `[Framework] Failed to connect to PostgreSQL (${config.host}:${config.port}/${config.database}):`,
                error
            );
            this.pool = null;
            throw error;
        }
    }

    public async acquireClient(): Promise<pg.PoolClient> {
        if (!this.pool) {
            throw new Error('[Framework] Database is not connected');
        }
        return this.pool.connect();
    }

    public async query<T = Record<string, unknown>>(
        sql: string,
        params: unknown[] = []
    ): Promise<T[]> {
        const txClient = TransactionContext.client();
        if (txClient) {
            const result = await txClient.query(sql, params);
            return result.rows as T[];
        }

        if (!this.pool) {
            throw new Error('[Framework] Database is not connected');
        }

        try {
            const result = await this.pool.query(sql, params);
            return result.rows as T[];
        } catch (error) {
            console.error('[Framework] Database query error:', error);
            throw error;
        }
    }

    public async close(): Promise<void> {
        if (this.pool) {
            await this.pool.end();
            this.pool = null;
        }
    }

    public isConnected(): boolean {
        return this.pool !== null;
    }

    /** Лёгкий ping для readiness. */
    public async ping(): Promise<boolean> {
        if (!this.pool) return false;
        try {
            await this.pool.query('SELECT 1');
            return true;
        } catch {
            return false;
        }
    }
}
