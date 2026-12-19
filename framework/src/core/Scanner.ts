import fs from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { Container } from './Container.js';
import { ClassType, INJECTABLE_KEY } from '../decorators/di.decorators.js';
import { RouteConfigurer } from '../http/RouteConfigurer.js';
import { ExceptionController } from '../http/exceptions.js';
import { AuthenticationProvider } from '../http/AuthenticationProvider.js';

export class Scanner {
    public static async scanDirectory(
        dirPath: string,
        container: Container
    ): Promise<void> {
        const entryPoint = process.argv[1] ? path.resolve(process.argv[1]) : null;
        await this.scan(dirPath, container, entryPoint);
    }

    private static async scan(
        dirPath: string,
        container: Container,
        entryPoint: string | null
    ): Promise<void> {
        const entries = await fs.readdir(dirPath, { withFileTypes: true });

        for (const entry of entries) {
            const fullPath = path.join(dirPath, entry.name);

            if (entry.isDirectory()) {
                if (
                    entry.name === 'node_modules' ||
                    entry.name === 'dist' ||
                    entry.name.startsWith('.')
                ) {
                    continue;
                }
                await this.scan(fullPath, container, entryPoint);
            } else if (entry.isFile()) {
                const isCodeFile =
                    (entry.name.endsWith('.ts') || entry.name.endsWith('.js')) &&
                    !entry.name.endsWith('.d.ts');

                if (!isCodeFile) continue;

                if (entryPoint && path.resolve(fullPath) === entryPoint) {
                    continue;
                }
                if (
                    entry.name === 'main.ts' ||
                    entry.name === 'main.js' ||
                    entry.name.endsWith('-runner.ts') ||
                    entry.name.endsWith('-runner.js')
                ) {
                    continue;
                }

                const fileUrl = pathToFileURL(fullPath).href;
                const moduleExports = await import(fileUrl);

                for (const exportedItem of Object.values(moduleExports)) {
                    if (this.shouldRegister(exportedItem)) {
                        container.register(exportedItem as ClassType);
                    }
                }
            }
        }
    }

    private static shouldRegister(exportedItem: unknown): boolean {
        if (typeof exportedItem !== 'function') {
            return false;
        }

        if (Reflect.hasMetadata(INJECTABLE_KEY, exportedItem)) {
            return true;
        }

        return (
            this.isSubclassOf(exportedItem as ClassType, RouteConfigurer) ||
            this.isSubclassOf(exportedItem as ClassType, ExceptionController) ||
            this.isSubclassOf(exportedItem as ClassType, AuthenticationProvider)
        );
    }

    private static isSubclassOf(
        candidate: ClassType,
        base: ClassType
    ): boolean {
        return (
            candidate !== base &&
            typeof candidate === 'function' &&
            candidate.prototype instanceof base
        );
    }
}
