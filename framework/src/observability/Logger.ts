export type LogLevel = 'debug' | 'info' | 'warn' | 'error';

const LEVEL_ORDER: Record<LogLevel, number> = {
    debug: 10,
    info: 20,
    warn: 30,
    error: 40,
};

const REDACT_KEYS = new Set([
    'password',
    'passwd',
    'secret',
    'token',
    'authorization',
    'cookie',
    'set-cookie',
    'pan',
    'cardnumber',
    'cvv',
    'ssn',
]);

function shouldRedact(key: string): boolean {
    const lower = key.toLowerCase();
    const normalized = lower.replace(/[_-]/g, '');
    if (REDACT_KEYS.has(lower) || REDACT_KEYS.has(normalized)) return true;
    return (
        normalized.includes('password') ||
        normalized.includes('secret') ||
        normalized.includes('token') ||
        normalized.includes('authorization')
    );
}

export function redact(value: unknown, depth = 0): unknown {
    if (depth > 6) return '[Truncated]';
    if (value === null || value === undefined) return value;
    if (typeof value !== 'object') return value;
    if (Array.isArray(value)) {
        return value.map((item) => redact(item, depth + 1));
    }
    const out: Record<string, unknown> = {};
    for (const [key, nested] of Object.entries(
        value as Record<string, unknown>
    )) {
        out[key] = shouldRedact(key) ? '[Redacted]' : redact(nested, depth + 1);
    }
    return out;
}

export interface LoggerOptions {
    level?: LogLevel;
    json?: boolean;
    service?: string;
    fields?: Record<string, unknown>;
}

export class Logger {
    private readonly level: LogLevel;
    private readonly json: boolean;
    private readonly service: string;
    private readonly fields: Record<string, unknown>;

    constructor(options: LoggerOptions = {}) {
        this.level = options.level ?? 'info';
        this.json = options.json ?? true;
        this.service = options.service ?? 'framework';
        this.fields = options.fields ?? {};
    }

    public child(fields: Record<string, unknown>): Logger {
        return new Logger({
            level: this.level,
            json: this.json,
            service: this.service,
            fields: { ...this.fields, ...fields },
        });
    }

    public debug(message: string, fields?: Record<string, unknown>): void {
        this.write('debug', message, fields);
    }

    public info(message: string, fields?: Record<string, unknown>): void {
        this.write('info', message, fields);
    }

    public warn(message: string, fields?: Record<string, unknown>): void {
        this.write('warn', message, fields);
    }

    public error(message: string, fields?: Record<string, unknown>): void {
        this.write('error', message, fields);
    }

    private write(
        level: LogLevel,
        message: string,
        fields?: Record<string, unknown>
    ): void {
        if (LEVEL_ORDER[level] < LEVEL_ORDER[this.level]) return;

        const payload = redact({
            ts: new Date().toISOString(),
            level,
            service: this.service,
            msg: message,
            ...this.fields,
            ...fields,
        }) as Record<string, unknown>;

        const line = this.json
            ? JSON.stringify(payload)
            : `${payload.ts} ${level.toUpperCase()} ${message}`;

        if (level === 'error') {
            console.error(line);
        } else if (level === 'warn') {
            console.warn(line);
        } else {
            console.log(line);
        }
    }
}
