import 'reflect-metadata';
import path from 'node:path';
import http from 'node:http';
import { Container } from './Container.js';
import { Scanner } from './Scanner.js';
import { FrameworkConfig } from '../types/config.types.js';
import { ConfigLoader } from '../config/ConfigLoader.js';
import { Database } from '../db/Database.js';
import { RepositoryBinder } from '../db/RepositoryBinder.js';
import { EndpointRegistry } from '../http/EndpointRegistry.js';
import { Router } from '../http/Router.js';
import { Request } from '../http/Request.js';
import { ResponseEntity } from '../http/ResponseEntity.js';
import { RouteConfigurer } from '../http/RouteConfigurer.js';
import {
    ExceptionController,
    ExceptionResolver,
} from '../http/exceptions.js';
import { ClassType } from '../decorators/di.decorators.js';

export abstract class Framework {
    protected container = new Container();
    protected config: FrameworkConfig;
    protected database = new Database();
    private router = new Router();
    private exceptionResolver = new ExceptionResolver();

    constructor(configOverrides: FrameworkConfig = {}) {
        const fromFile = ConfigLoader.load(this.resolveStartDir());
        this.config = this.mergeConfig(fromFile, configOverrides);
    }

    public async start(): Promise<void> {
        const rootDir = this.resolveStartDir();
        console.log(`[Framework] Scanning components in: ${rootDir}`);

        await Scanner.scanDirectory(rootDir, this.container);

        if (this.config.db?.status === 'enable') {
            // Fail-fast: connection errors are logged inside Database.connect and rethrown
            await this.database.connect(this.config.db);
            this.container.registerInstance(Database, this.database);

            for (const RepoClass of this.container.getByRole('repository')) {
                const proxy = RepositoryBinder.createInstance(
                    RepoClass,
                    this.database
                );
                this.container.registerInstance(RepoClass, proxy);
            }
        } else {
            console.log(
                '[Framework] Database is disabled (db.status = disable)'
            );
        }

        this.registerExceptionControllers();
        this.registerEndpoints();

        const server = http.createServer(async (incoming, outgoing) => {
            const baseUrl = `http://${incoming.headers.host ?? 'localhost'}`;
            let request: Request | null = null;

            try {
                request = await Request.from(incoming, baseUrl);
                const handled: ResponseEntity | null =
                    await this.router.handle(request);

                const response: ResponseEntity =
                    handled ??
                    ResponseEntity.status(404).json({ error: 'Not Found' });

                response.commit(outgoing);
            } catch (error) {
                console.error('[Framework] Request handling error:', error);

                if (outgoing.headersSent) {
                    return;
                }

                const handledByAdvice =
                    request !== null
                        ? await this.exceptionResolver.resolve(error, request)
                        : null;

                const fallback: ResponseEntity =
                    handledByAdvice ??
                    ResponseEntity.status(500).json({
                        error:
                            error instanceof Error
                                ? error.message
                                : 'Internal Server Error',
                    });

                fallback.commit(outgoing);
            }
        });

        server.listen(this.config.port, () => {
            console.log(
                `[Framework] Server listening on port ${this.config.port}`
            );
        });
    }

    private registerEndpoints(): void {
        const registry = new EndpointRegistry();

        for (const provider of this.container.getProviders()) {
            if (!this.isSubclassOf(provider, RouteConfigurer)) {
                continue;
            }

            const configurer = this.container.resolve(
                provider
            ) as RouteConfigurer;
            configurer.configure(registry);
        }

        this.router.register(registry);
        console.log(
            `[Framework] Registered endpoints: ${registry.getRoutes().length}`
        );
    }

    private registerExceptionControllers(): void {
        let count = 0;

        for (const provider of this.container.getProviders()) {
            if (!this.isSubclassOf(provider, ExceptionController)) {
                continue;
            }

            const controller = this.container.resolve(
                provider
            ) as ExceptionController;
            this.exceptionResolver.register(controller);
            count += 1;
        }

        console.log(`[Framework] Registered exception controllers: ${count}`);
    }

    private isSubclassOf(provider: ClassType, base: ClassType): boolean {
        return provider === base || provider.prototype instanceof base;
    }

    private resolveStartDir(): string {
        return path.dirname(path.resolve(process.argv[1] ?? process.cwd()));
    }

    private mergeConfig(
        fromFile: FrameworkConfig,
        overrides: FrameworkConfig
    ): FrameworkConfig {
        return {
            port: overrides.port ?? fromFile.port ?? 3000,
            db: {
                status: overrides.db?.status ?? fromFile.db?.status ?? 'disable',
                host: overrides.db?.host ?? fromFile.db?.host ?? 'localhost',
                port: overrides.db?.port ?? fromFile.db?.port ?? 5432,
                database:
                    overrides.db?.database ?? fromFile.db?.database ?? 'postgres',
                user: overrides.db?.user ?? fromFile.db?.user ?? 'postgres',
                password: overrides.db?.password ?? fromFile.db?.password ?? '',
            },
        };
    }
}
