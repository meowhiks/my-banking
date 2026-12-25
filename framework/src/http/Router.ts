import { EndpointRegistry, RouteDefinition } from './EndpointRegistry.js';
import { RequestEntity, RouteParams } from './RequestEntity.js';
import { ResponseEntity } from './ResponseEntity.js';

interface CompiledRoute {
    definition: RouteDefinition;
    paramNames: string[];
    pattern: RegExp;
}

export class Router {
    private compiled: CompiledRoute[] = [];

    public register(registry: EndpointRegistry): void {
        this.compiled = registry.getRoutes().map((definition) => {
            const paramNames: string[] = [];
            const regexSource = definition.path
                .split('/')
                .map((segment) => {
                    if (segment.startsWith(':')) {
                        paramNames.push(segment.slice(1));
                        return '([^/]+)';
                    }
                    return segment.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
                })
                .join('/');

            return {
                definition,
                paramNames,
                pattern: new RegExp(`^${regexSource}$`),
            };
        });
    }

    /**
     * Ищет подходящий маршрут, вызывает хендлер и возвращает его ResponseEntity.
     * Если маршрут не найден — возвращает null.
     */
    public async handle(req: RequestEntity): Promise<ResponseEntity | null> {
        for (const route of this.compiled) {
            if (route.definition.method !== req.method) continue;

            const match = req.path.match(route.pattern);
            if (!match) continue;

            const params: RouteParams = {};
            route.paramNames.forEach((name, index) => {
                params[name] = decodeURIComponent(match[index + 1]);
            });
            req.params = params;

            return await route.definition.handler(req);
        }

        return null;
    }
}
