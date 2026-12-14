import { RequestContext } from '../core/RequestContext.js';
import { ResponseEntity } from './ResponseEntity.js';

export interface ProblemDetail {
    type: string;
    title: string;
    status: number;
    detail?: string;
    instance?: string;
    code: string;
    requestId?: string;
    [key: string]: unknown;
}

export class HttpProblemError extends Error {
    public readonly status: number;
    public readonly code: string;
    public readonly title: string;
    public readonly type: string;
    public readonly extras: Record<string, unknown>;

    constructor(options: {
        status: number;
        code: string;
        title: string;
        detail?: string;
        type?: string;
        extras?: Record<string, unknown>;
    }) {
        super(options.detail ?? options.title);
        this.name = 'HttpProblemError';
        this.status = options.status;
        this.code = options.code;
        this.title = options.title;
        this.type = options.type ?? `about:blank`;
        this.extras = options.extras ?? {};
    }
}

export function toProblemDetail(
    error: unknown,
    fallbackStatus = 500
): ProblemDetail {
    const requestId = RequestContext.requestId();
    const isProd = process.env.NODE_ENV === 'production';

    if (error instanceof HttpProblemError) {
        return {
            type: error.type,
            title: error.title,
            status: error.status,
            detail: error.message,
            code: error.code,
            requestId,
            ...error.extras,
        };
    }

    if (error instanceof Error) {
        return {
            type: 'about:blank',
            title:
                fallbackStatus >= 500
                    ? 'Internal Server Error'
                    : error.name || 'Error',
            status: fallbackStatus,
            detail: isProd && fallbackStatus >= 500 ? undefined : error.message,
            code:
                fallbackStatus >= 500
                    ? 'INTERNAL_ERROR'
                    : error.name.toUpperCase(),
            requestId,
        };
    }

    return {
        type: 'about:blank',
        title: 'Internal Server Error',
        status: fallbackStatus,
        code: 'INTERNAL_ERROR',
        requestId,
    };
}

export function problemResponse(
    status: number,
    code: string,
    title: string,
    detail?: string,
    extras?: Record<string, unknown>
): ResponseEntity {
    const body: ProblemDetail = {
        type: 'about:blank',
        title,
        status,
        detail,
        code,
        requestId: RequestContext.requestId(),
        ...extras,
    };
    return ResponseEntity.status(status)
        .setHeader('Content-Type', 'application/problem+json; charset=utf-8')
        .send(JSON.stringify(body));
}
