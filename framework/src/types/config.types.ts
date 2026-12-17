export interface DatabaseConfig {
    status?: 'enable' | 'disable';
    host?: string;
    port?: number;
    database?: string;
    user?: string;
    password?: string;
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
