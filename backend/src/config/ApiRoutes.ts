import {
    Application,
    EndpointRegistry,
    Request,
    ResponseEntity,
    RouteConfigurer,
} from 'framework';
import {
    BadRequestError,
    ForbiddenError,
    NotFoundError,
} from '../errors/HttpErrors.js';
import { UserService } from '../service/UserService.js';

export class ApiRoutes extends RouteConfigurer {
    constructor(private readonly users: UserService) {
        super();
    }

    configure(registry: EndpointRegistry): void {
        // /health/live and /health/ready are registered by the framework

        registry.post('/auth/login', async (req: Request) => {
            const body = req.body as { userId?: string } | null;
            if (!body?.userId) {
                throw new BadRequestError('userId is required');
            }
            return ResponseEntity.json({ ok: true }).setCookie(
                'accessToken',
                body.userId,
                { httpOnly: true, path: '/', maxAge: 3600, sameSite: 'Lax' }
            );
        });

        registry.post('/auth/logout', async (_req: Request) => {
            return ResponseEntity.json({ ok: true }).setCookie(
                'accessToken',
                '',
                { httpOnly: true, path: '/' }
            );
        });

        registry.get('/me', async (_req: Request) => {
            return ResponseEntity.json({
                id: Application.user.jwt.claims.get('id'),
                roles: Application.user.jwt.claims.get('roles'),
            });
        });

        registry.get('/users', async (_req: Request) => {
            this.requireUser();
            return ResponseEntity.json(await this.users.findAll());
        });

        registry.get('/users/:id', async (req: Request) => {
            this.requireUser();
            const id = Number(req.params.id);
            const user = await this.users.findById(id);
            if (!user) {
                throw new NotFoundError(`User ${id} not found`);
            }
            return ResponseEntity.json(user);
        });

        registry.post('/users', async (req: Request) => {
            this.requireUser();
            const body = req.body as { name?: string; email?: string } | null;
            if (!body?.name || !body?.email) {
                throw new BadRequestError('name and email are required');
            }
            const user = await this.users.create(body.name, body.email);
            return ResponseEntity.status(201).json(user);
        });
    }

    private requireUser(): void {
        if (!Application.cookies.get('accessToken')) {
            throw new ForbiddenError('Authentication required');
        }
        Application.user.jwt.claims.get('id');
    }
}
