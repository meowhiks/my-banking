import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { runPipeline } from './pipeline.js';
import { RequestEntity } from './RequestEntity.js';
import { ResponseEntity } from './ResponseEntity.js';
import http from 'node:http';

function fakeRequest(): RequestEntity {
    const raw = {
        method: 'GET',
        url: '/x',
        headers: {},
        on() {
            return this;
        },
    } as unknown as http.IncomingMessage;
    return new RequestEntity(raw, 'http://localhost');
}

describe('runPipeline', () => {
    it('runs middleware then guards then interceptors then handler', async () => {
        const order: string[] = [];
        const response = await runPipeline({
            req: fakeRequest(),
            middlewares: [
                async (_req, next) => {
                    order.push('mw');
                    return next();
                },
            ],
            guards: [
                async () => {
                    order.push('guard');
                },
            ],
            interceptors: [
                async (_req, next) => {
                    order.push('before');
                    const res = await next();
                    order.push('after');
                    return res;
                },
            ],
            handler: async () => {
                order.push('handler');
                return ResponseEntity.json({ ok: true });
            },
        });

        assert.deepEqual(order, ['mw', 'guard', 'before', 'handler', 'after']);
        assert.equal(response.getStatus(), 200);
    });

    it('stops when guard returns a response', async () => {
        const response = await runPipeline({
            req: fakeRequest(),
            middlewares: [],
            guards: [async () => ResponseEntity.status(401).json({ error: 'no' })],
            interceptors: [],
            handler: async () => ResponseEntity.json({ ok: true }),
        });
        assert.equal(response.getStatus(), 401);
    });
});
