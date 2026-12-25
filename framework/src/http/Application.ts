import { AsyncLocalStorage } from 'node:async_hooks';

export class RequestContextError extends Error {
    constructor(message: string) {
        super(message);
        this.name = 'RequestContextError';
    }
}

export interface RequestStore {
    cookies: Map<string, string>;
    claims: Map<string, unknown>;
}

const storage = new AsyncLocalStorage<RequestStore>();

function requireStore(): RequestStore {
    const store = storage.getStore();
    if (!store) {
        throw new RequestContextError(
            'No request context. Application APIs are only available during an HTTP request.'
        );
    }
    return store;
}

class JwtClaimsAccessor {
    get(name: string): unknown {
        const store = requireStore();
        if (!store.claims.has(name)) {
            throw new RequestContextError(
                `JWT claim "${name}" is not present in the request context`
            );
        }
        return store.claims.get(name);
    }
}

class JwtAccessor {
    readonly claims = new JwtClaimsAccessor();

    setClaims(claims: Record<string, unknown>): void {
        const store = requireStore();
        store.claims.clear();
        for (const [key, value] of Object.entries(claims)) {
            store.claims.set(key, value);
        }
    }
}

class UserAccessor {
    readonly jwt = new JwtAccessor();
}

class CookiesAccessor {
    /** Incoming cookie by name; null if absent. */
    get(name: string): string | null {
        const store = requireStore();
        return store.cookies.get(name) ?? null;
    }
}

/**
 * Request-scoped facade. Cleared after each HTTP request finishes.
 */
export const Application = {
    user: new UserAccessor(),
    cookies: new CookiesAccessor(),
};

export class ApplicationContext {
    public static run<T>(
        cookies: Record<string, string>,
        fn: () => Promise<T>
    ): Promise<T> {
        const store: RequestStore = {
            cookies: new Map(Object.entries(cookies)),
            claims: new Map(),
        };
        return storage.run(store, fn);
    }
}
