import { EndpointRegistry } from './EndpointRegistry.js';

/**
 * Base class for registering HTTP routes outside the application entrypoint.
 * Export a subclass — the scanner registers it by inheritance (`@Component` optional).
 * Use constructor injection for services/repositories as usual.
 *
 * @example
 * export class ApiRoutes extends RouteConfigurer {
 *   constructor(private users: UserService) {
 *     super();
 *   }
 *
 *   configure(registry: EndpointRegistry): void {
 *     registry.get('/users', async (req) => {
 *       return ResponseEntity.json(await this.users.findAll());
 *     });
 *   }
 * }
 */
export abstract class RouteConfigurer {
    abstract configure(registry: EndpointRegistry): void;
}
