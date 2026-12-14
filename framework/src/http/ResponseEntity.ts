import http from 'node:http';

/**
 * Outgoing HTTP response builder.
 * Route handlers return a ResponseEntity; the framework calls `commit()` to send it.
 */
export class ResponseEntity {
    private statusCode = 200;
    private headers: Record<string, string> = {
        'Content-Type': 'application/json; charset=utf-8',
    };
    private body: string | Buffer = '';

    public status(code: number): this {
        this.statusCode = code;
        return this;
    }

    public setHeader(name: string, value: string): this {
        this.headers[name] = value;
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

    /** Creates a response with the given status code. */
    public static status(code: number): ResponseEntity {
        return new ResponseEntity().status(code);
    }

    /** Creates a JSON response with status 200. */
    public static json(data: unknown): ResponseEntity {
        return new ResponseEntity().json(data);
    }

    /** Creates a plain-text (or raw) response with status 200. */
    public static send(body: string | Buffer = ''): ResponseEntity {
        return new ResponseEntity().send(body);
    }

    /**
     * Writes the buffered response to the Node.js ServerResponse.
     * Invoked by the framework — do not call from route handlers.
     */
    public commit(raw: http.ServerResponse): void {
        if (raw.headersSent) {
            return;
        }
        raw.writeHead(this.statusCode, this.headers);
        raw.end(this.body);
    }
}
