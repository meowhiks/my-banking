import {
    EndpointRegistry,
    Request,
    ResponseEntity,
    RouteConfigurer,
} from 'framework';
import { BadRequestError, NotFoundError } from '../errors/HttpErrors.js';
import { UserService } from '../service/UserService.js';

export class ApiRoutes extends RouteConfigurer {
    constructor(private readonly users: UserService) {
        super();
    }

    configure(registry: EndpointRegistry): void {
        registry.get('/health', async (_req: Request) => {
            return ResponseEntity.json({ status: 'ok' });
        });

        registry.get('/users', async (_req: Request) => {
            return ResponseEntity.json(await this.users.findAll());
        });

        registry.get('/users/:id', async (req: Request) => {
            const id = Number(req.params.id);
            const user = await this.users.findById(id);
            if (!user) {
                throw new NotFoundError(`User ${id} not found`);
            }
            return ResponseEntity.json(user);
        });

        registry.post('/users', async (req: Request) => {
            const body = req.body as { name?: string; email?: string } | null;
            if (!body?.name || !body?.email) {
                throw new BadRequestError('name and email are required');
            }
            const user = await this.users.create(body.name, body.email);
            return ResponseEntity.status(201).json(user);
        });
    }
}
