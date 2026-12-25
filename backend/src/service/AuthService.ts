import {Component, ResponseEntity, RequestEntity} from "framework";
import {BadRequestError, UnauthorizedError} from "../errors/HttpErrors.js";
import {UserService} from "./UserService.js";
import {PasswordService} from "./PasswordService.js";
import {JwtService} from "./JwtService.js";
import {AppJwtPayload} from "./JwtService.js";


@Component()
export class AuthService {

    private readonly ACCESS_TOKEN_EXPANSIONS = Number(process.env.AUTH_ACCESS_TOKEN_EXPANSIONS) || 3600;
    private readonly ACCESS_TOKEN_NAME = process.env.AUTH_ACCESS_TOKEN_NAME || "Authorization";

    constructor(private readonly userService: UserService) {
    }


    public async login(req: RequestEntity): Promise<ResponseEntity> {

        const body = req.body as { email?: string, password?: string } | null;
        if (!body?.email || !body?.password) {
            throw new BadRequestError();
        }

        const user = await this.userService.findByEmail(body.email);

        if (!user?.passwordHash  || !(await PasswordService.verify(body.password, user.passwordHash))) {
            throw new UnauthorizedError("Uncorrected password or email");
        }

        return new ResponseEntity().setCookie(
            this.ACCESS_TOKEN_NAME,
            await JwtService.generate(
                {
                    sub: String(user.id),
                    roles: ['User'],
                },
                `${this.ACCESS_TOKEN_EXPANSIONS}s`
            ),
            {httpOnly: true, path: '/', maxAge: this.ACCESS_TOKEN_EXPANSIONS, sameSite: 'Lax'}
        ).status(200);
    }

    public async register(req: RequestEntity): Promise<ResponseEntity> {

        const body = req.body as { name?: string, email?: string; password?: string } | null;

        if (!body?.name || !body?.email || !body?.password) {
            throw new BadRequestError();
        }

        const passwordHash = await PasswordService.hash(body.password);
        const user = await this.userService.create(body.name, body.email, passwordHash);

        return ResponseEntity.status(201).setCookie(
            this.ACCESS_TOKEN_NAME,
            await JwtService.generate(
                {
                    sub: String(user.id),
                    roles: ['User'],
                },
                `${this.ACCESS_TOKEN_EXPANSIONS}s`
            ),
            {httpOnly: true, path: '/', maxAge: this.ACCESS_TOKEN_EXPANSIONS, sameSite: 'Lax'}
        );

    }

    public async logout(req: RequestEntity): Promise<ResponseEntity> {
        return new ResponseEntity().setCookie(
            this.ACCESS_TOKEN_NAME,
            '',
            {httpOnly: true, path: '/'}
        );
    }
}