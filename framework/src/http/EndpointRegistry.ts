import { RequestEntity } from './RequestEntity.js';
import { ResponseEntity } from './ResponseEntity.js';

export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

export type RouteHandler = (
    req: RequestEntity
) => ResponseEntity | Promise<ResponseEntity>;

export interface RouteDefinition {
    method: HttpMethod;
    path: string;
    handler: RouteHandler;
}

export class EndpointRegistry {
    private readonly routes: RouteDefinition[] = [];

    public get(path: string, handler: RouteHandler): this {
        return this.add('GET', path, handler);
    }

    public post(path: string, handler: RouteHandler): this {
        return this.add('POST', path, handler);
    }

    public put(path: string, handler: RouteHandler): this {
        return this.add('PUT', path, handler);
    }

    public patch(path: string, handler: RouteHandler): this {
        return this.add('PATCH', path, handler);
    }

    public delete(path: string, handler: RouteHandler): this {
        return this.add('DELETE', path, handler);
    }

    public add(method: HttpMethod, path: string, handler: RouteHandler): this {
        this.routes.push({
            method,
            path: this.normalizePath(path),
            handler,
        });
        return this;
    }

    public getRoutes(): readonly RouteDefinition[] {
        return this.routes;
    }

    private normalizePath(path: string): string {
        if (!path.startsWith('/')) {
            path = `/${path}`;
        }
        if (path.length > 1 && path.endsWith('/')) {
            path = path.slice(0, -1);
        }
        return path;
    }
}
