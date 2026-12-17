import 'reflect-metadata';
import path from 'node:path';
import http from 'node:http';
import { Container } from './Container.js';
import { Scanner } from './Scanner.js';
import { RequestContext } from './RequestContext.js';
import { FrameworkConfig } from '../types/config.types.js';
import { ConfigLoader } from '../config/ConfigLoader.js';
import { validateConfig } from '../config/validateConfig.js';
import { Database } from '../db/Database.js';
import { RepositoryBinder } from '../db/RepositoryBinder.js';
import { TransactionManager } from '../db/TransactionManager.js';
import { bindTransactionManager } from '../decorators/transactional.decorator.js';
import { EndpointRegistry } from '../http/EndpointRegistry.js';
import { Router } from '../http/Router.js';
import { Request } from '../http/Request.js';
import { ResponseEntity } from '../http/ResponseEntity.js';
import { RouteConfigurer } from '../http/RouteConfigurer.js';
import {
    ExceptionController,
    ExceptionResolver,
} from '../http/exceptions.js';
import {
    HttpProblemError,
    problemResponse,
    toProblemDetail,
} from '../http/ProblemDetail.js';
import { applyCors, handleCorsPreflight } from '../http/cors.js';
import {
    Guard,
    Interceptor,
    Middleware,
    runPipeline,
} from '../http/pipeline.js';
import { registerHealthRoutes } from '../health/HealthRoutes.js';
import { Logger } from '../observability/Logger.js';
import { ClassType } from '../decorators/di.decorators.js';

export abstract class Framework {
    protected container = new Container();
    protected config: FrameworkConfig;
    protected database = new Database();
    protected transactionManager: TransactionManager | null = null;
    protected logger: Logger;
    private router = new Router();
    private exceptionResolver = new ExceptionResolver();
    private middlewares: Middleware[] = [];
    private guards: Guard[] = [];
    private interceptors: Interceptor[] = [];
    private server: http.Server | null = null;
    private acceptingTraffic = true;
    private live = true;
    private activeRequests = 0;

    constructor(configOverrides: FrameworkConfig = {}) {
        const fromFile = ConfigLoader.load(this.resolveStartDir());
        this.config = this.mergeConfig(fromFile, configOverrides);
        validateConfig(this.config);
        this.logger = new Logger({
            level: this.config.logging?.level ?? 'info',
            json: this.config.logging?.json ?? true,
            service: 'framework',
        });
    }

    /** Глобальный middleware (до роута). */
    protected use(middleware: Middleware): void {
        this.middlewares.push(middleware);
    }

    protected useGuard(guard: Guard): void {
        this.guards.push(guard);
    }

    protected useInterceptor(interceptor: Interceptor): void {
        this.interceptors.push(interceptor);
    }

    public async start(): Promise<void> {
        const rootDir = this.resolveStartDir();
        this.logger.info('Scanning components', { rootDir });

        await Scanner.scanDirectory(rootDir, this.container);

        if (this.config.db?.status === 'enable') {
            await this.database.connect(this.config.db);
            this.container.registerInstance(Database, this.database);
            this.transactionManager = new TransactionManager(this.database);
            this.container.registerInstance(
                TransactionManager,
                this.transactionManager
            );
            bindTransactionManager(this.transactionManager);

            for (const RepoClass of this.container.getByRole('repository')) {
                const proxy = RepositoryBinder.createInstance(
                    RepoClass,
                    this.database
                );
                this.container.registerInstance(RepoClass, proxy);
            }
        } else {
            this.logger.info('Database disabled', { status: 'disable' });
        }

        this.registerExceptionControllers();
        this.registerEndpoints();

        const server = http.createServer((incoming, outgoing) => {
            void this.handleIncoming(incoming, outgoing);
        });

        const headersTimeout =
            this.config.http?.headersTimeoutMs ?? 60_000;
        const requestTimeout =
            this.config.http?.requestTimeoutMs ?? 120_000;
        const keepAliveTimeout =
            this.config.http?.keepAliveTimeoutMs ?? 65_000;

        server.headersTimeout = headersTimeout;
        server.requestTimeout = requestTimeout;
        server.keepAliveTimeout = keepAliveTimeout;
        // keepAlive должен переживать idle timeout типичного LB (~60s)
        if (keepAliveTimeout <= 60_000) {
            this.logger.warn(
                'keepAliveTimeoutMs should exceed load balancer idle timeout',
                { keepAliveTimeoutMs: keepAliveTimeout }
            );
        }

        this.server = server;
        this.installSignalHandlers();

        await new Promise<void>((resolve, reject) => {
            server.once('error', reject);
            server.listen(this.config.port, () => {
                server.off('error', reject);
                this.logger.info('Server listening', {
                    port: this.config.port,
                });
                resolve();
            });
        });
    }

    public async stop(): Promise<void> {
        await this.shutdown('manual');
    }

    private async handleIncoming(
        incoming: http.IncomingMessage,
        outgoing: http.ServerResponse
    ): Promise<void> {
        this.activeRequests += 1;
        const baseUrl = `http://${incoming.headers.host ?? 'localhost'}`;
        const incomingRequestId = incoming.headers['x-request-id'];
        const requestId =
            typeof incomingRequestId === 'string' && incomingRequestId.length > 0
                ? incomingRequestId
                : undefined;

        const store = RequestContext.createStore({ requestId });
        const log = this.logger.child({ requestId: store.requestId });

        await RequestContext.run(store, async () => {
            let request: Request | null = null;
            try {
                request = await Request.from(incoming, baseUrl, {
                    bodyLimitBytes: this.config.bodyLimitBytes,
                });
                store.path = request.path;
                store.method = request.method;

                const preflight = handleCorsPreflight(request, this.config.cors);
                if (preflight) {
                    applyCors(request, preflight, this.config.cors);
                    preflight.setHeader('X-Request-Id', store.requestId);
                    preflight.commit(outgoing);
                    return;
                }

                const response = await runPipeline({
                    req: request,
                    middlewares: this.middlewares,
                    guards: this.guards,
                    interceptors: this.interceptors,
                    handler: async () => {
                        const handled = await this.router.handle(request!);
                        return (
                            handled ??
                            problemResponse(
                                404,
                                'NOT_FOUND',
                                'Not Found',
                                `No route for ${request!.method} ${request!.path}`
                            )
                        );
                    },
                });

                applyCors(request, response, this.config.cors);
                response.setHeader('X-Request-Id', store.requestId);
                response.commit(outgoing);

                log.info('request completed', {
                    method: request.method,
                    path: request.path,
                    status: response.getStatus(),
                    durationMs: Date.now() - store.startedAt,
                });
            } catch (error) {
                log.error('request failed', {
                    method: request?.method,
                    path: request?.path,
                    err:
                        error instanceof Error
                            ? { name: error.name, message: error.message }
                            : { message: String(error) },
                });

                if (outgoing.headersSent) {
                    return;
                }

                const handledByAdvice =
                    request !== null
                        ? await this.exceptionResolver.resolve(error, request)
                        : null;

                let response: ResponseEntity;
                if (handledByAdvice) {
                    response = handledByAdvice;
                } else if (error instanceof HttpProblemError) {
                    const problem = toProblemDetail(error, error.status);
                    response = ResponseEntity.status(problem.status)
                        .setHeader(
                            'Content-Type',
                            'application/problem+json; charset=utf-8'
                        )
                        .send(JSON.stringify(problem));
                } else {
                    const problem = toProblemDetail(error, 500);
                    response = ResponseEntity.status(problem.status)
                        .setHeader(
                            'Content-Type',
                            'application/problem+json; charset=utf-8'
                        )
                        .send(JSON.stringify(problem));
                }

                if (request) {
                    applyCors(request, response, this.config.cors);
                }
                response.setHeader('X-Request-Id', store.requestId);
                response.commit(outgoing);
            } finally {
                this.activeRequests -= 1;
            }
        });
    }

    private registerEndpoints(): void {
        const registry = new EndpointRegistry();

        registerHealthRoutes(registry, {
            isLive: () => this.live,
            isAcceptingTraffic: () => this.acceptingTraffic,
            checkDependencies: async () => {
                if (this.config.db?.status !== 'enable') {
                    return { ready: true, status: 'ok' as const };
                }
                const ok = await this.database.ping();
                if (!ok) {
                    return {
                        ready: false,
                        status: 'not_ready' as const,
                        details: { postgres: 'down' },
                    };
                }
                return {
                    ready: true,
                    status: 'ok' as const,
                    details: { postgres: 'up' },
                };
            },
        });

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
        this.logger.info('Registered endpoints', {
            count: registry.getRoutes().length,
        });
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

        this.logger.info('Registered exception controllers', { count });
    }

    private isSubclassOf(provider: ClassType, base: ClassType): boolean {
        return provider === base || provider.prototype instanceof base;
    }

    private resolveStartDir(): string {
        return path.dirname(path.resolve(process.argv[1] ?? process.cwd()));
    }

    private installSignalHandlers(): void {
        const onSignal = (signal: string) => {
            void this.shutdown(signal);
        };
        process.once('SIGTERM', () => onSignal('SIGTERM'));
        process.once('SIGINT', () => onSignal('SIGINT'));
    }

    private async shutdown(reason: string): Promise<void> {
        if (!this.acceptingTraffic && this.server === null) {
            return;
        }

        this.logger.info('Shutdown started', { reason });
        this.acceptingTraffic = false;

        const drainMs = this.config.shutdownDrainMs ?? 10_000;
        const deadline = Date.now() + drainMs;

        while (this.activeRequests > 0 && Date.now() < deadline) {
            await new Promise((r) => setTimeout(r, 50));
        }

        if (this.activeRequests > 0) {
            this.logger.warn('Shutdown drain timed out', {
                activeRequests: this.activeRequests,
            });
        }

        const server = this.server;
        this.server = null;
        if (server) {
            await new Promise<void>((resolve) => {
                server.close(() => resolve());
            });
        }

        await this.database.close();
        this.live = false;
        this.logger.info('Shutdown complete', { reason });
    }

    private mergeConfig(
        fromFile: FrameworkConfig,
        overrides: FrameworkConfig
    ): FrameworkConfig {
        return {
            port: overrides.port ?? fromFile.port ?? 3000,
            bodyLimitBytes:
                overrides.bodyLimitBytes ??
                fromFile.bodyLimitBytes ??
                1_048_576,
            shutdownDrainMs:
                overrides.shutdownDrainMs ?? fromFile.shutdownDrainMs ?? 10_000,
            db: {
                status: overrides.db?.status ?? fromFile.db?.status ?? 'disable',
                host: overrides.db?.host ?? fromFile.db?.host ?? 'localhost',
                port: overrides.db?.port ?? fromFile.db?.port ?? 5432,
                database:
                    overrides.db?.database ??
                    fromFile.db?.database ??
                    'postgres',
                user: overrides.db?.user ?? fromFile.db?.user ?? 'postgres',
                password:
                    overrides.db?.password ?? fromFile.db?.password ?? '',
            },
            cors: {
                origins: overrides.cors?.origins ?? fromFile.cors?.origins ?? [],
                methods: overrides.cors?.methods ?? fromFile.cors?.methods,
                headers: overrides.cors?.headers ?? fromFile.cors?.headers,
                credentials:
                    overrides.cors?.credentials ??
                    fromFile.cors?.credentials ??
                    false,
                maxAgeSeconds:
                    overrides.cors?.maxAgeSeconds ??
                    fromFile.cors?.maxAgeSeconds,
            },
            http: {
                headersTimeoutMs:
                    overrides.http?.headersTimeoutMs ??
                    fromFile.http?.headersTimeoutMs ??
                    60_000,
                requestTimeoutMs:
                    overrides.http?.requestTimeoutMs ??
                    fromFile.http?.requestTimeoutMs ??
                    120_000,
                keepAliveTimeoutMs:
                    overrides.http?.keepAliveTimeoutMs ??
                    fromFile.http?.keepAliveTimeoutMs ??
                    65_000,
            },
            logging: {
                level:
                    overrides.logging?.level ?? fromFile.logging?.level ?? 'info',
                json: overrides.logging?.json ?? fromFile.logging?.json ?? true,
            },
            security: {
                trustProxy:
                    overrides.security?.trustProxy ??
                    fromFile.security?.trustProxy ??
                    false,
            },
        };
    }
}
