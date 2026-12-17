import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { TransactionContext } from './TransactionContext.js';

describe('TransactionContext', () => {
    it('is empty outside transaction', () => {
        assert.equal(TransactionContext.get(), undefined);
    });

    it('exposes store inside run', async () => {
        const fakeClient = { query: async () => ({ rows: [] }) } as never;
        await TransactionContext.run(
            { client: fakeClient, depth: 0, afterCommit: [] },
            async () => {
                assert.ok(TransactionContext.get());
                assert.equal(TransactionContext.client(), fakeClient);
            }
        );
        assert.equal(TransactionContext.get(), undefined);
    });
});
