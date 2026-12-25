import { RequestEntity } from './RequestEntity.js';

/**
 * Intended only for per-request authentication: validate credentials / JWT,
 * then write claims via Application.user.jwt.setClaims (not for general middleware).
 * Runs before every matched route handler. Throw on auth failure (e.g. 403).
 * At most one subclass may exist in the application.
 */
export abstract class AuthenticationProvider {
    abstract authenticate(request: RequestEntity): void | Promise<void>;
}
