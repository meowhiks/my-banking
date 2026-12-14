import fs from 'node:fs';
import path from 'node:path';
import { FrameworkConfig } from '../types/config.types.js';

const CONFIG_FILE_NAME = 'application.json';

export class ConfigLoader {
    /**
     * Ищет корень проекта (каталог с package.json)
     * и загружает application.json из него, затем накладывает env.
     */
    public static load(startDir?: string): FrameworkConfig {
        const rootDir = this.findProjectRoot(startDir ?? process.cwd());
        const configPath = path.join(rootDir, CONFIG_FILE_NAME);

        let fromFile: FrameworkConfig = {};

        if (!fs.existsSync(configPath)) {
            console.log(
                `[Framework] ${CONFIG_FILE_NAME} not found in ${rootDir}, using defaults`
            );
        } else {
            const raw = fs.readFileSync(configPath, 'utf-8');
            try {
                fromFile = JSON.parse(raw) as FrameworkConfig;
                console.log(
                    `[Framework] Configuration loaded from ${configPath}`
                );
            } catch (error) {
                throw new Error(
                    `[Framework] Failed to parse ${configPath}: ${(error as Error).message}`
                );
            }
        }

        return this.applyEnvOverrides(fromFile);
    }

    public static findProjectRoot(startDir: string): string {
        let current = path.resolve(startDir);

        while (true) {
            if (fs.existsSync(path.join(current, 'package.json'))) {
                return current;
            }

            const parent = path.dirname(current);
            if (parent === current) {
                return path.resolve(startDir);
            }
            current = parent;
        }
    }

    /** Env перекрывает файл; пароль БД не должен жить только в git. */
    public static applyEnvOverrides(
        config: FrameworkConfig
    ): FrameworkConfig {
        const port = process.env.PORT
            ? Number(process.env.PORT)
            : config.port;
        const bodyLimitBytes = process.env.BODY_LIMIT_BYTES
            ? Number(process.env.BODY_LIMIT_BYTES)
            : config.bodyLimitBytes;

        return {
            ...config,
            port: Number.isFinite(port) ? port : config.port,
            bodyLimitBytes: Number.isFinite(bodyLimitBytes)
                ? bodyLimitBytes
                : config.bodyLimitBytes,
            db: {
                ...config.db,
                status:
                    (process.env.DB_STATUS as 'enable' | 'disable' | undefined) ??
                    config.db?.status,
                host: process.env.DB_HOST ?? config.db?.host,
                port: process.env.DB_PORT
                    ? Number(process.env.DB_PORT)
                    : config.db?.port,
                database: process.env.DB_DATABASE ?? config.db?.database,
                user: process.env.DB_USER ?? config.db?.user,
                password: process.env.DB_PASSWORD ?? config.db?.password,
            },
            logging: {
                ...config.logging,
                level:
                    (process.env.LOG_LEVEL as
                        | 'debug'
                        | 'info'
                        | 'warn'
                        | 'error'
                        | undefined) ?? config.logging?.level,
            },
            security: {
                ...config.security,
                trustProxy:
                    process.env.TRUST_PROXY !== undefined
                        ? process.env.TRUST_PROXY === 'true'
                        : config.security?.trustProxy,
            },
        };
    }
}
