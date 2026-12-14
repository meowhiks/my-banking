export interface DatabaseConfig {
    status?: 'enable' | 'disable';
    host?: string;
    port?: number;
    database?: string;
    user?: string;
    password?: string;
}

export interface FrameworkConfig {
    port?: number;
    db?: DatabaseConfig;
}
