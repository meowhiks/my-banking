import {
    Application,
    EndpointRegistry,
    RequestEntity,
    ResponseEntity,
    RouteConfigurer,
} from 'framework';
import {
    BadRequestError,
    ForbiddenError,
    NotFoundError,
} from '../errors/HttpErrors.js';
import {UserService} from '../service/UserService.js';
import {AuthService} from "../service/AuthService.js";

export class ApiRoutes extends RouteConfigurer {

    login_path: string = 'api/auth/login';
    register_path: string = 'api/auth/register';

    constructor(private readonly users: UserService, private authService: AuthService) {
        super();
    }

    configure(registry: EndpointRegistry): void {

        registry.post(this.login_path,
            async (_req: RequestEntity) => this.authService.login(_req));

        registry.post(this.register_path,
            async (_req: RequestEntity) => this.authService.register(_req));


        registry.post('/auth/logout',
            async (_req: RequestEntity) => this.authService.logout(_req));


        // TODO Delete or update all examples

        registry.get('/me', async (_req: RequestEntity) => {
            return ResponseEntity.json({
                id: Application.user.jwt.claims.get('id'),
                roles: Application.user.jwt.claims.get('roles'),
            });
        });

        registry.get('/users', async (_req: RequestEntity) => {
            this.requireUser();
            return ResponseEntity.json(await this.users.findAll());
        });

        registry.get('/users/:id', async (req: RequestEntity) => {
            this.requireUser();
            const id = Number(req.params.id);
            const user = await this.users.findById(id);
            if (!user) {
                throw new NotFoundError(`User ${id} not found`);
            }
            return ResponseEntity.json(user);
        });

        // registry.post('/users', async (req: RequestEntity) => {
        //     this.requireUser();
        //     const body = req.body as { name?: string; email?: string } | null;
        //     if (!body?.name || !body?.email) {
        //         throw new BadRequestError('name and email are required');
        //     }
        //     const user = await this.users.create(body.name, body.email);
        //     return ResponseEntity.status(201).json(user);
        // });
    }

    private requireUser(): void {
        if (!Application.cookies.get('accessToken')) {
            throw new ForbiddenError('Authentication required');
        }
        Application.user.jwt.claims.get('id');
    }
}
