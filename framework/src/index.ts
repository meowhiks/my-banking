import 'reflect-metadata';

export { Framework } from './core/Framework.js';
export { Container } from './core/Container.js';
export { RequestContext } from './core/RequestContext.js';
export type { RequestContextStore } from './core/RequestContext.js';

export {
    Component,
    Repository,
    markInjectable,
} from './decorators/di.decorators.js';
export { Query } from './decorators/query.decorator.js';
export type { QueryOptions } from './decorators/query.decorator.js';
export { Test, BeforeEach, AfterEach } from './decorators/test.decorators.js';
export { Transactional, bindTransactionManager } from './decorators/transactional.decorator.js';

export { Database } from './db/Database.js';
export { TransactionManager } from './db/TransactionManager.js';
export type {
    TransactionOptions,
    Propagation,
} from './db/TransactionManager.js';
export { TransactionContext } from './db/TransactionContext.js';

export { TenantContext } from './tenant/TenantContext.js';
export type { TenantStore } from './tenant/TenantContext.js';
export type { AuditLog, AuditEvent } from './audit/AuditLog.js';
export type { Outbox, OutboxMessage } from './outbox/Outbox.js';

export { RouteConfigurer } from './http/RouteConfigurer.js';
export { EndpointRegistry } from './http/EndpointRegistry.js';
export type { RouteHandler, HttpMethod } from './http/EndpointRegistry.js';
export { RequestEntity } from './http/RequestEntity.js';
export { ResponseEntity } from './http/ResponseEntity.js';
export type { RouteParams } from './http/RequestEntity.js';
export {
    ExceptionController,
    ExceptionHandler,
} from './http/exceptions.js';
export type { ErrorClass } from './http/exceptions.js';
export { AuthenticationProvider } from './http/AuthenticationProvider.js';
export {
    Application,
    RequestContextError,
} from './http/Application.js';
export {
    HttpProblemError,
    problemResponse,
    toProblemDetail,
} from './http/ProblemDetail.js';
export type { ProblemDetail } from './http/ProblemDetail.js';
export type {
    Middleware,
    Guard,
    Interceptor,
} from './http/pipeline.js';
export { runPipeline } from './http/pipeline.js';
export { parseCookies, serializeCookie } from './http/cookies.js';
export type { CookieMap, SetCookieOptions } from './http/cookies.js';

export { Logger, redact } from './observability/Logger.js';
export type { LogLevel, LoggerOptions } from './observability/Logger.js';

export type {
    FrameworkConfig,
    DatabaseConfig,
    DatabaseType,
    CorsConfig,
    HttpTimeoutsConfig,
    LoggingConfig,
    SecurityConfig,
} from './types/config.types.js';
