import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { validateConfig } from './validateConfig.js';
import { FrameworkConfig } from '../types/config.types.js';

function base(): FrameworkConfig {
    return {
        port: 3000,
        bodyLimitBytes: 1024,
        shutdownDrainMs: 1000,
        db: { status: 'disable' },
        logging: { level: 'info' },
    };
}

describe('validateConfig', () => {
    it('accepts valid config', () => {
        assert.doesNotThrow(() => validateConfig(base()));
    });

    it('rejects invalid port', () => {
        const cfg = base();
        cfg.port = 0;
        assert.throws(() => validateConfig(cfg), /port/);
    });

    it('requires db fields when enabled', () => {
        const cfg = base();
        cfg.db = { status: 'enable' };
        assert.throws(() => validateConfig(cfg), /db\.host/);
    });
});
