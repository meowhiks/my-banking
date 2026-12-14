import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { redact } from './Logger.js';

describe('redact', () => {
    it('masks password and authorization fields', () => {
        const result = redact({
            user: 'alice',
            password: 'secret',
            nested: { token: 'abc', ok: 1 },
            Authorization: 'Bearer x',
        }) as Record<string, unknown>;

        assert.equal(result.user, 'alice');
        assert.equal(result.password, '[Redacted]');
        assert.equal(
            (result.nested as Record<string, unknown>).token,
            '[Redacted]'
        );
        assert.equal((result.nested as Record<string, unknown>).ok, 1);
        assert.equal(result.Authorization, '[Redacted]');
    });
});
