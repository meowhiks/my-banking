import fs from 'node:fs';
import path from 'node:path';
import { FrameworkConfig } from '../types/config.types.js';

const BASE_CONFIG_FILE = 'application.json';

export class ConfigLoader {
    /**
     * Loads application.json, optional application-{profile}.json, then env overrides.
     */
    public static load(startDir?: string): FrameworkConfig {
        const rootDir = this.findProjectRoot(startDir ?? process.cwd());
        let fromFile = this.readJsonFile(
            path.join(rootDir, BASE_CONFIG_FILE),
            rootDir,
            true
        );

        const profile = this.resolveProfile();
        if (profile) {
            const profilePath = path.join(
                rootDir,
                `application-${profile}.json`
            );
            if (fs.existsSync(profilePath)) {
                const overlay = this.readJsonFile(profilePath, rootDir, false);
                console.log(`[Framework] Active profile: ${profile}`);
                fromFile = this.deepMerge(fromFile, overlay);
            } else {
                console.log(
                    `[Framework] Profile "${profile}" set but ${path.basename(profilePath)} not found, using base config only`
                );
            }
        }

        return this.applyEnvOverrides(fromFile);
    }

    public static resolveProfile(): string | undefined {
        const explicit = process.env.FRAMEWORK_PROFILE?.trim();
        if (explicit) return explicit;
        if (process.env.NODE_ENV === 'test') return 'test';
        return undefined;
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

    private static readJsonFile(
        configPath: string,
        rootDir: string,
        warnIfMissing: boolean
    ): FrameworkConfig {
        if (!fs.existsSync(configPath)) {
            if (warnIfMissing) {
                console.log(
                    `[Framework] ${path.basename(configPath)} not found in ${rootDir}, using defaults`
                );
            }
            return {};
        }

        const raw = fs.readFileSync(configPath, 'utf-8');
        try {
            const parsed = JSON.parse(raw) as FrameworkConfig;
            console.log(`[Framework] Configuration loaded from ${configPath}`);
            return parsed;
        } catch (error) {
            throw new Error(
                `[Framework] Failed to parse ${configPath}: ${(error as Error).message}`
            );
        }
    }

    private static deepMerge(
        base: FrameworkConfig,
        overlay: FrameworkConfig
    ): FrameworkConfig {
        return {
            ...base,
            ...overlay,
            db: { ...base.db, ...overlay.db },
            cors: { ...base.cors, ...overlay.cors },
            http: { ...base.http, ...overlay.http },
            logging: { ...base.logging, ...overlay.logging },
            security: { ...base.security, ...overlay.security },
        };
    }

    /** Env overrides the file; DB password should not live only in git. */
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
                type:
                    (process.env.DB_TYPE as 'postgres' | 'sqlite' | undefined) ??
                    config.db?.type,
                host: process.env.DB_HOST ?? config.db?.host,
                port: process.env.DB_PORT
                    ? Number(process.env.DB_PORT)
                    : config.db?.port,
                database: process.env.DB_DATABASE ?? config.db?.database,
                user: process.env.DB_USER ?? config.db?.user,
                password: process.env.DB_PASSWORD ?? config.db?.password,
                path: process.env.DB_PATH ?? config.db?.path,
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
                requests:
                    process.env.LOG_REQUESTS !== undefined
                        ? process.env.LOG_REQUESTS === 'true'
                        : config.logging?.requests,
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
