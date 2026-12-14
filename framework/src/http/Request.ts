import http from 'node:http';
import { URL } from 'node:url';

export type RouteParams = Record<string, string>;

/**
 * Incoming HTTP request wrapper.
 * Use `body`, `params`, and `query` in route handlers.
 */
export class Request {
    public readonly method: string;
    public readonly url: string;
    public readonly path: string;
    public readonly query: Record<string, string>;
    public readonly headers: http.IncomingHttpHeaders;
    public params: RouteParams = {};
    public body: unknown = null;

    constructor(public readonly raw: http.IncomingMessage, baseUrl: string) {
        this.method = (raw.method ?? 'GET').toUpperCase();
        this.url = raw.url ?? '/';
        this.headers = raw.headers;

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
        baseUrl: string
    ): Promise<Request> {
        const request = new Request(raw, baseUrl);
        request.body = await this.readBody(raw);
        return request;
    }

    private static readBody(raw: http.IncomingMessage): Promise<unknown> {
        return new Promise((resolve, reject) => {
            const chunks: Buffer[] = [];

            raw.on('data', (chunk: Buffer) => chunks.push(chunk));
            raw.on('end', () => {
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
                        reject(new Error('Invalid JSON body'));
                    }
                    return;
                }

                resolve(text);
            });
            raw.on('error', reject);
        });
    }
}
