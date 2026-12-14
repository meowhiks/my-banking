import { EndpointRegistry } from './EndpointRegistry.js';

/**
 * Базовый класс для регистрации HTTP-маршрутов вне entrypoint приложения.
 * Экспортируйте наследника — сканер подхватит его по наследованию (`@Component` опционален).
 * Сервисы/репозитории внедряйте через конструктор как обычно.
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
