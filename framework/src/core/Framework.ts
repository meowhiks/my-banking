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
import { RequestEntity } from '../http/RequestEntity.js';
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
import { AuthenticationProvider } from '../http/AuthenticationProvider.js';
import { ApplicationContext } from '../http/Application.js';
import { TestRunner } from '../testing/TestRunner.js';

export abstract class Framework {
    protected container = new Container();
    protected config: FrameworkConfig;
    protected database = new Database();
    protected transactionManager: TransactionManager | null = null;
    protected logger: Logger;
    private router = new Router();
    private exceptionResolver = new ExceptionResolver();
    private authenticationProvider: AuthenticationProvider | null = null;
    private middlewares: Middleware[] = [];
    private guards: Guard[] = [];
    private interceptors: Interceptor[] = [];
    private server: http.Server | null = null;
    private acceptingTraffic = true;
    private live = true;
    private activeRequests = 0;
    private bootstrapped = false;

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
        await this.bootstrap();
        this.registerExceptionControllers();
        this.registerAuthenticationProvider();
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
        if (keepAliveTimeout <= 60_000) {
            this.logger.warn(
                'keepAliveTimeoutMs should exceed load balancer idle timeout',
                { keepAliveTimeoutMs: keepAliveTimeout }
            );
        }

        this.server = server;
        this.installSignalHandlers();

        await new Promise<void>((resolve, reject) => {
            const onError = (error: NodeJS.ErrnoException) => {
                if (error.code === 'EADDRINUSE') {
                    this.logger.error('Port already in use (EADDRINUSE)', {
                        port: this.config.port,
                    });
                } else {
                    this.logger.error('HTTP server error', {
                        message: error.message,
                        code: error.code,
                    });
                }
                reject(error);
            };
            server.once('error', onError);
            server.listen(this.config.port, () => {
                server.off('error', onError);
                this.logger.info('Server listening', {
                    port: this.config.port,
                });
                resolve();
            });
        }).catch(() => {
            process.exit(1);
        });
    }

    /** Runs @Test methods; does not start HTTP. Returns exit code. */
    public async runTests(): Promise<number> {
        await this.bootstrap();
        try {
            return await TestRunner.run(this.container);
        } finally {
            await this.database.close();
        }
    }

    private async bootstrap(): Promise<void> {
        if (this.bootstrapped) return;

        const rootDir = this.resolveStartDir();
        this.logger.info('Scanning components', { rootDir });
        await Scanner.scanDirectory(rootDir, this.container);

        const repositories = this.container.getByRole('repository');

        if (this.config.db?.status === 'enable') {
            await this.database.connect(this.config.db);
            this.container.registerInstance(Database, this.database);

            if (this.database.getDialect() === 'postgres') {
                this.transactionManager = new TransactionManager(this.database);
                this.container.registerInstance(
                    TransactionManager,
                    this.transactionManager
                );
                bindTransactionManager(this.transactionManager);
            }

            for (const RepoClass of repositories) {
                const proxy = RepositoryBinder.createInstance(
                    RepoClass,
                    this.database
                );
                this.container.registerInstance(RepoClass, proxy);
            }
        } else {
            this.logger.info('Database disabled', { status: 'disable' });
            if (repositories.length > 0) {
                const names = repositories.map((r) => r.name).join(', ');
                this.logger.warn(
                    'Database is disabled but repository class(es) are present; @Query methods will not work until db.status is enable',
                    { repositories: names }
                );
                for (const RepoClass of repositories) {
                    this.container.registerInstance(
                        RepoClass,
                        RepositoryBinder.createDisabledInstance(RepoClass)
                    );
                }
            }
        }

        this.bootstrapped = true;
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
            let request: RequestEntity | null = null;
            try {
                request = await RequestEntity.from(incoming, baseUrl, {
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

                const response = await ApplicationContext.run(
                    { ...request.cookies },
                    async () => {
                        if (this.authenticationProvider) {
                            await this.authenticationProvider.authenticate(
                                request!
                            );
                        }

                        return runPipeline({
                            req: request!,
                            middlewares: this.middlewares,
                            guards: this.guards,
                            interceptors: this.interceptors,
                            handler: async () => {
                                const handled = await this.router.handle(
                                    request!
                                );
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
                    }
                );

                applyCors(request, response, this.config.cors);
                response.setHeader('X-Request-Id', store.requestId);
                response.commit(outgoing);

                const durationMs = Date.now() - store.startedAt;
                log.info('request completed', {
                    method: request.method,
                    path: request.path,
                    status: response.getStatus(),
                    durationMs,
                });
                if (this.config.logging?.requests) {
                    console.log(
                        `[Framework] ${request.method} ${request.path} ${response.getStatus()} ${durationMs}ms`
                    );
                }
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
                const engine = this.database.getDialect();
                if (!ok) {
                    return {
                        ready: false,
                        status: 'not_ready' as const,
                        details: { [engine]: 'down' },
                    };
                }
                return {
                    ready: true,
                    status: 'ok' as const,
                    details: { [engine]: 'up' },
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

    private registerAuthenticationProvider(): void {
        const providers: ClassType[] = [];
        for (const provider of this.container.getProviders()) {
            if (this.isSubclassOf(provider, AuthenticationProvider)) {
                providers.push(provider);
            }
        }

        if (providers.length > 1) {
            const names = providers.map((p) => p.name).join(', ');
            throw new Error(
                `[Framework] Expected at most one AuthenticationProvider, found ${providers.length}: ${names}`
            );
        }

        if (providers.length === 1) {
            this.authenticationProvider = this.container.resolve(
                providers[0]
            ) as AuthenticationProvider;
            this.logger.info('Authentication provider registered', {
                name: providers[0].name,
            });
        } else {
            this.logger.info('No AuthenticationProvider registered');
        }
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
                type: overrides.db?.type ?? fromFile.db?.type ?? 'postgres',
                host: overrides.db?.host ?? fromFile.db?.host ?? 'localhost',
                port: overrides.db?.port ?? fromFile.db?.port ?? 5432,
                database:
                    overrides.db?.database ??
                    fromFile.db?.database ??
                    'postgres',
                user: overrides.db?.user ?? fromFile.db?.user ?? 'postgres',
                password:
                    overrides.db?.password ?? fromFile.db?.password ?? '',
                path:
                    overrides.db?.path ??
                    fromFile.db?.path ??
                    './data/app.sqlite',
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
                requests:
                    overrides.logging?.requests ??
                    fromFile.logging?.requests ??
                    false,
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
