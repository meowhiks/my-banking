import { FrameworkConfig } from '../types/config.types.js';

function assertNumber(
    value: unknown,
    path: string,
    opts: { min?: number; optional?: boolean } = {}
): number | undefined {
    if (value === undefined || value === null) {
        if (opts.optional) return undefined;
        throw new Error(`[Framework] Config ${path} is required`);
    }
    if (typeof value !== 'number' || !Number.isFinite(value)) {
        throw new Error(`[Framework] Config ${path} must be a finite number`);
    }
    if (opts.min !== undefined && value < opts.min) {
        throw new Error(`[Framework] Config ${path} must be >= ${opts.min}`);
    }
    return value;
}

function assertString(
    value: unknown,
    path: string,
    opts: { optional?: boolean; allowEmpty?: boolean } = {}
): string | undefined {
    if (value === undefined || value === null) {
        if (opts.optional) return undefined;
        throw new Error(`[Framework] Config ${path} is required`);
    }
    if (typeof value !== 'string') {
        throw new Error(`[Framework] Config ${path} must be a string`);
    }
    if (!opts.allowEmpty && value.length === 0) {
        throw new Error(`[Framework] Config ${path} must not be empty`);
    }
    return value;
}

/**
 * Fail-fast проверка конфига после merge с defaults.
 * Секреты не логируются — только пути полей.
 */
export function validateConfig(config: FrameworkConfig): void {
    assertNumber(config.port, 'port', { min: 1 });
    assertNumber(config.bodyLimitBytes, 'bodyLimitBytes', { min: 1 });
    assertNumber(config.shutdownDrainMs, 'shutdownDrainMs', { min: 0 });

    const level = config.logging?.level;
    if (
        level !== undefined &&
        !['debug', 'info', 'warn', 'error'].includes(level)
    ) {
        throw new Error(
            '[Framework] Config logging.level must be debug|info|warn|error'
        );
    }

    const db = config.db;
    if (!db) {
        throw new Error('[Framework] Config db is required');
    }
    if (db.status !== 'enable' && db.status !== 'disable') {
        throw new Error('[Framework] Config db.status must be enable|disable');
    }
    const dbType = db.type ?? 'postgres';
    if (dbType !== 'postgres' && dbType !== 'sqlite') {
        throw new Error('[Framework] Config db.type must be postgres|sqlite');
    }

    if (db.status === 'enable') {
        if (dbType === 'sqlite') {
            assertString(db.path, 'db.path', { allowEmpty: false });
        } else {
            assertString(db.host, 'db.host');
            assertNumber(db.port, 'db.port', { min: 1 });
            assertString(db.database, 'db.database');
            assertString(db.user, 'db.user');
            assertString(db.password, 'db.password', { allowEmpty: true });
        }
    }

    const http = config.http;
    if (http) {
        assertNumber(http.headersTimeoutMs, 'http.headersTimeoutMs', {
            min: 1,
            optional: true,
        });
        assertNumber(http.requestTimeoutMs, 'http.requestTimeoutMs', {
            min: 1,
            optional: true,
        });
        assertNumber(http.keepAliveTimeoutMs, 'http.keepAliveTimeoutMs', {
            min: 1,
            optional: true,
        });
    }

    if (config.cors?.origins) {
        if (!Array.isArray(config.cors.origins)) {
            throw new Error('[Framework] Config cors.origins must be an array');
        }
        for (const origin of config.cors.origins) {
            if (typeof origin !== 'string' || origin.length === 0) {
                throw new Error(
                    '[Framework] Config cors.origins entries must be non-empty strings'
                );
            }
        }
    }
}
