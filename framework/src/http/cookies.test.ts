import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { parseCookies, serializeCookie } from './cookies.js';

describe('cookies', () => {
    it('parses cookie header', () => {
        const cookies = parseCookies('a=1; b=hello%20world');
        assert.equal(cookies.a, '1');
        assert.equal(cookies.b, 'hello world');
    });

    it('serializes cookie with flags', () => {
        const value = serializeCookie('__Host-sid', 'abc', {
            path: '/',
            secure: true,
            httpOnly: true,
            sameSite: 'Strict',
            maxAge: 3600,
        });
        assert.match(value, /^__Host-sid=abc;/);
        assert.match(value, /Path=\//);
        assert.match(value, /Secure/);
        assert.match(value, /HttpOnly/);
        assert.match(value, /SameSite=Strict/);
        assert.match(value, /Max-Age=3600/);
    });
});
