import http from 'node:http';
import { URL } from 'node:url';
import { CookieMap, parseCookies } from './cookies.js';
import { HttpProblemError } from './ProblemDetail.js';

export type RouteParams = Record<string, string>;

/**
 * Обёртка входящего HTTP-запроса.
 * В хендлерах маршрутов используйте `body`, `params` и `query`.
 */
export class RequestEntity {
    public readonly method: string;
    public readonly url: string;
    public readonly path: string;
    public readonly query: Record<string, string>;
    public readonly headers: http.IncomingHttpHeaders;
    public readonly cookies: CookieMap;
    public params: RouteParams = {};
    public body: unknown = null;

    constructor(public readonly raw: http.IncomingMessage, baseUrl: string) {
        this.method = (raw.method ?? 'GET').toUpperCase();
        this.url = raw.url ?? '/';
        this.headers = raw.headers;
        this.cookies = parseCookies(
            typeof raw.headers.cookie === 'string'
                ? raw.headers.cookie
                : undefined
        );

        const parsed = new URL(this.url, baseUrl);
        this.path = parsed.pathname;

        const query: Record<string, string> = {};
        parsed.searchParams.forEach((value, key) => {
            query[key] = value;
        });
        this.query = query;
    }

    public static async from(
        raw: http.IncomingMessage,
        baseUrl: string,
        options: { bodyLimitBytes?: number } = {}
    ): Promise<RequestEntity> {
        const request = new RequestEntity(raw, baseUrl);
        request.body = await this.readBody(
            raw,
            options.bodyLimitBytes ?? 1_048_576
        );
        return request;
    }

    private static readBody(
        raw: http.IncomingMessage,
        bodyLimitBytes: number
    ): Promise<unknown> {
        return new Promise((resolve, reject) => {
            const chunks: Buffer[] = [];
            let size = 0;
            let settled = false;

            const fail = (error: Error) => {
                if (settled) return;
                settled = true;
                raw.destroy();
                reject(error);
            };

            raw.on('data', (chunk: Buffer) => {
                size += chunk.length;
                if (size > bodyLimitBytes) {
                    fail(
                        new HttpProblemError({
                            status: 413,
                            code: 'PAYLOAD_TOO_LARGE',
                            title: 'Payload Too Large',
                            detail: `Body exceeds limit of ${bodyLimitBytes} bytes`,
                        })
                    );
                    return;
                }
                chunks.push(chunk);
            });

            raw.on('end', () => {
                if (settled) return;
                settled = true;

                if (chunks.length === 0) {
                    resolve(null);
                    return;
                }

                const text = Buffer.concat(chunks).toString('utf-8');
                const contentType = raw.headers['content-type'] ?? '';

                if (contentType.includes('application/json')) {
                    try {
                        resolve(JSON.parse(text));
                    } catch {
                        reject(
                            new HttpProblemError({
                                status: 400,
                                code: 'INVALID_JSON',
                                title: 'Bad Request',
                                detail: 'Invalid JSON body',
                            })
                        );
                    }
                    return;
                }

                resolve(text);
            });

            raw.on('error', (error) => fail(error));
        });
    }
}
