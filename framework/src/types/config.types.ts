export type DatabaseType = 'postgres' | 'sqlite';

export interface DatabaseConfig {
    status?: 'enable' | 'disable';
    /** Database engine. Default: postgres */
    type?: DatabaseType;
    host?: string;
    port?: number;
    database?: string;
    user?: string;
    password?: string;
    /**
     * SQLite file path (absolute or relative to project root).
     * Use ":memory:" for an in-memory database.
     */
    path?: string;
}

export interface CorsConfig {
    origins?: string[];
    methods?: string[];
    headers?: string[];
    credentials?: boolean;
    maxAgeSeconds?: number;
}

export interface HttpTimeoutsConfig {
    headersTimeoutMs?: number;
    requestTimeoutMs?: number;
    keepAliveTimeoutMs?: number;
}

export interface LoggingConfig {
    level?: 'debug' | 'info' | 'warn' | 'error';
    json?: boolean;
    /** Also log method/path/status/duration (in addition to Logger) */
    requests?: boolean;
}

export interface SecurityConfig {
    trustProxy?: boolean;
}

export interface FrameworkConfig {
    port?: number;
    bodyLimitBytes?: number;
    db?: DatabaseConfig;
    cors?: CorsConfig;
    http?: HttpTimeoutsConfig;
    logging?: LoggingConfig;
    security?: SecurityConfig;
    shutdownDrainMs?: number;
}
