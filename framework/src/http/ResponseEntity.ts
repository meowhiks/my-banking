import http from 'node:http';
import { serializeCookie, SetCookieOptions } from './cookies.js';

/**
 * Билдер исходящего HTTP-ответа.
 * Хендлеры маршрутов возвращают ResponseEntity; фреймворк вызывает `commit()`, чтобы отправить его.
 */
export class ResponseEntity {
    private statusCode = 200;
    private headers: Record<string, string | string[]> = {
        'Content-Type': 'application/json; charset=utf-8',
    };
    private body: string | Buffer = '';

    public status(code: number): this {
        this.statusCode = code;
        return this;
    }

    public getStatus(): number {
        return this.statusCode;
    }

    public setHeader(name: string, value: string): this {
        this.headers[name] = value;
        return this;
    }

    public getHeader(name: string): string | string[] | undefined {
        return this.headers[name];
    }

    /**
     * Queue Set-Cookie. Empty value clears the cookie (Max-Age=0).
     * Names never passed here are left unchanged in the browser.
     */
    public setCookie(
        name: string,
        value: string,
        options: SetCookieOptions = {}
    ): this {
        const cookie =
            value === ''
                ? serializeCookie(name, '', { ...options, maxAge: 0, path: options.path ?? '/' })
                : serializeCookie(name, value, options);
        const existing = this.headers['Set-Cookie'];
        if (!existing) {
            this.headers['Set-Cookie'] = cookie;
        } else if (Array.isArray(existing)) {
            existing.push(cookie);
        } else {
            this.headers['Set-Cookie'] = [existing, cookie];
        }
        return this;
    }

    public json(data: unknown): this {
        this.setHeader('Content-Type', 'application/json; charset=utf-8');
        this.body = JSON.stringify(data);
        return this;
    }

    public send(body: string | Buffer = ''): this {
        if (!this.headers['Content-Type']) {
            this.setHeader('Content-Type', 'text/plain; charset=utf-8');
        }
        this.body = body;
        return this;
    }

    /** Создаёт ответ с указанным статус-кодом. */
    public static status(code: number): ResponseEntity {
        return new ResponseEntity().status(code);
    }

    /** Создаёт JSON-ответ со статусом 200. */
    public static json(data: unknown): ResponseEntity {
        return new ResponseEntity().json(data);
    }

    /** Создаёт текстовый (или сырой) ответ со статусом 200. */
    public static send(body: string | Buffer = ''): ResponseEntity {
        return new ResponseEntity().send(body);
    }

    /**
     * Пишет буферизованный ответ в Node.js ServerResponse.
     * Вызывается фреймворком — из хендлеров маршрутов не вызывайте.
     */
    public commit(raw: http.ServerResponse): void {
        if (raw.headersSent) {
            return;
        }
        raw.writeHead(this.statusCode, this.headers);
        raw.end(this.body);
    }
}
