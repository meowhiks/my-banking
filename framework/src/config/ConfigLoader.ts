import fs from 'node:fs';
import path from 'node:path';
import { FrameworkConfig } from '../types/config.types.js';

const CONFIG_FILE_NAME = 'application.json';

export class ConfigLoader {
    /**
     * Finds the project root (directory containing package.json)
     * and loads application.json from that directory.
     */
    public static load(startDir?: string): FrameworkConfig {
        const rootDir = this.findProjectRoot(startDir ?? process.cwd());
        const configPath = path.join(rootDir, CONFIG_FILE_NAME);

        if (!fs.existsSync(configPath)) {
            console.log(
                `[Framework] ${CONFIG_FILE_NAME} not found in ${rootDir}, using defaults`
            );
            return {};
        }

        const raw = fs.readFileSync(configPath, 'utf-8');
        try {
            const parsed = JSON.parse(raw) as FrameworkConfig;
            console.log(`[Framework] Configuration loaded from ${configPath}`);
            return parsed;
        } catch (error) {
            throw new Error(
                `[Framework] Failed to parse ${configPath}: ${(error as Error).message}`
            );
        }
    }

    public static findProjectRoot(startDir: string): string {
        let current = path.resolve(startDir);

        while (true) {
            if (fs.existsSync(path.join(current, 'package.json'))) {
                return current;
            }

            const parent = path.dirname(current);
            if (parent === current) {
                return path.resolve(startDir);
            }
            current = parent;
        }
    }
}
