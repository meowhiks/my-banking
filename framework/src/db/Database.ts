import fs from 'node:fs';
import path from 'node:path';
import pg from 'pg';
import { DatabaseSync } from 'node:sqlite';
import { ConfigLoader } from '../config/ConfigLoader.js';
import { DatabaseConfig, DatabaseType } from '../types/config.types.js';
import { TransactionContext } from './TransactionContext.js';

const { Pool } = pg;

export class Database {
    private dialect: DatabaseType = 'postgres';
    private pool: pg.Pool | null = null;
    private sqlite: DatabaseSync | null = null;

    public getDialect(): DatabaseType {
        return this.dialect;
    }

    public async connect(config: DatabaseConfig): Promise<void> {
        this.dialect = config.type ?? 'postgres';
        if (this.dialect === 'sqlite') {
            await this.connectSqlite(config);
            return;
        }
        await this.connectPostgres(config);
    }

    private async connectPostgres(config: DatabaseConfig): Promise<void> {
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

    private async connectSqlite(config: DatabaseConfig): Promise<void> {
        const rawPath = config.path ?? './data/app.sqlite';
        try {
            const filePath =
                rawPath === ':memory:'
                    ? ':memory:'
                    : path.isAbsolute(rawPath)
                      ? rawPath
                      : path.join(
                            ConfigLoader.findProjectRoot(process.cwd()),
                            rawPath
                        );

            if (filePath !== ':memory:') {
                fs.mkdirSync(path.dirname(filePath), { recursive: true });
            }

            this.sqlite = new DatabaseSync(filePath);
            if (filePath !== ':memory:') {
                this.sqlite.exec('PRAGMA journal_mode = WAL;');
            }
            console.log(`[Framework] Connected to SQLite (${filePath})`);
        } catch (error) {
            console.error(
                `[Framework] Failed to connect to SQLite (${config.path ?? './data/app.sqlite'}):`,
                error
            );
            this.sqlite = null;
            throw error;
        }
    }

    public async acquireClient(): Promise<pg.PoolClient> {
        if (this.dialect !== 'postgres' || !this.pool) {
            throw new Error(
                '[Framework] acquireClient is only available for PostgreSQL'
            );
        }
        return this.pool.connect();
    }

    public async query<T = Record<string, unknown>>(
        sql: string,
        params: unknown[] = []
    ): Promise<T[]> {
        if (this.dialect === 'sqlite') {
            return this.querySqlite<T>(sql, params);
        }
        return this.queryPostgres<T>(sql, params);
    }

    private async queryPostgres<T>(
        sql: string,
        params: unknown[]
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

    private async querySqlite<T>(
        sql: string,
        params: unknown[]
    ): Promise<T[]> {
        if (!this.sqlite) {
            throw new Error('[Framework] Database is not connected');
        }

        try {
            const stmt = this.sqlite.prepare(sql);
            return stmt.all(
                ...(params as Parameters<typeof stmt.all>)
            ) as T[];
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
        if (this.sqlite) {
            this.sqlite.close();
            this.sqlite = null;
        }
    }

    public isConnected(): boolean {
        return this.pool !== null || this.sqlite !== null;
    }

    public async ping(): Promise<boolean> {
        try {
            if (this.dialect === 'sqlite') {
                if (!this.sqlite) return false;
                this.sqlite.prepare('SELECT 1').get();
                return true;
            }
            if (!this.pool) return false;
            await this.pool.query('SELECT 1');
            return true;
        } catch {
            return false;
        }
    }
}
