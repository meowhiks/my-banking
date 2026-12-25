import http from 'node:http';
import {
    BeforeEach,
    Component,
    Database,
    RequestEntity,
    ResponseEntity,
    Test,
} from 'framework';
import { AuthService } from '../service/AuthService.js';
import { ConflictError, UnauthorizedError } from '../errors/HttpErrors.js';

const TOKEN_COOKIE = process.env.AUTH_ACCESS_TOKEN_NAME || 'Authorization';

function fakeRequest(body: unknown): RequestEntity {
    const raw = {
        method: 'POST',
        url: '/',
        headers: { 'content-type': 'application/json' },
        on() {
            return this;
        },
    } as unknown as http.IncomingMessage;
    const req = new RequestEntity(raw, 'http://localhost');
    req.body = body;
    return req;
}

function cookieHeader(response: ResponseEntity): string {
    const header = response.getHeader('Set-Cookie');
    if (Array.isArray(header)) {
        return header.join('\n');
    }
    if (typeof header === 'string') {
        return header;
    }
    throw new Error('expected Set-Cookie header');
}

function assertAuthCookie(response: ResponseEntity, emptyValue = false): void {
    const header = cookieHeader(response);
    if (!header.includes(`${TOKEN_COOKIE}=`)) {
        throw new Error(`expected cookie ${TOKEN_COOKIE} in: ${header}`);
    }
    if (emptyValue) {
        if (!header.includes('Max-Age=0')) {
            throw new Error(`expected Max-Age=0 clear cookie in: ${header}`);
        }
        return;
    }
    const match = header.match(new RegExp(`${TOKEN_COOKIE}=([^;]+)`));
    const value = match?.[1] ?? '';
    if (!value) {
        throw new Error(`expected non-empty ${TOKEN_COOKIE} value in: ${header}`);
    }
}

@Component()
export class AuthFlowTest {
    private email = '';
    private readonly password = 'TestPassword1!';
    private readonly name = 'Auth Test User';
    private readonly db: Database;

    constructor(
        private readonly auth: AuthService,
        db: Database
    ) {
        // Keep Database as a runtime value for emitDecoratorMetadata / DI.
        if (!(db instanceof Database)) {
            const got =
                db === null || db === undefined
                    ? String(db)
                    : (db as object).constructor?.name ?? typeof db;
            throw new Error(
                `Database was not injected into AuthFlowTest (got ${got})`
            );
        }
        this.db = db;
    }

    @BeforeEach()
    async prepare(): Promise<void> {
        this.email = `auth-test-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.com`;

        await this.db.query(`
            CREATE TABLE IF NOT EXISTS users (
                id SERIAL PRIMARY KEY,
                name TEXT NOT NULL,
                email TEXT NOT NULL UNIQUE,
                "passwordHash" TEXT NOT NULL
            )
        `);

        await this.db.query('DELETE FROM users WHERE email = $1', [this.email]);
    }

    @Test()
    async registerSetsCookieAnd201(): Promise<void> {
        const response = await this.auth.register(
            fakeRequest({
                name: this.name,
                email: this.email,
                password: this.password,
            })
        );

        if (response.getStatus() !== 201) {
            throw new Error(`expected 201, got ${response.getStatus()}`);
        }
        assertAuthCookie(response);
    }

    @Test()
    async loginAfterRegisterReturns200AndCookie(): Promise<void> {
        await this.auth.register(
            fakeRequest({
                name: this.name,
                email: this.email,
                password: this.password,
            })
        );

        const response = await this.auth.login(
            fakeRequest({
                email: this.email,
                password: this.password,
            })
        );

        if (response.getStatus() !== 200) {
            throw new Error(`expected 200, got ${response.getStatus()}`);
        }
        assertAuthCookie(response);
    }

    @Test()
    async loginWithBadPasswordThrowsUnauthorized(): Promise<void> {
        await this.auth.register(
            fakeRequest({
                name: this.name,
                email: this.email,
                password: this.password,
            })
        );

        try {
            await this.auth.login(
                fakeRequest({
                    email: this.email,
                    password: 'wrong-password',
                })
            );
            throw new Error('expected UnauthorizedError');
        } catch (error) {
            if (!(error instanceof UnauthorizedError)) {
                throw error;
            }
        }
    }

    @Test()
    async registerDuplicateEmailThrowsConflict(): Promise<void> {
        const body = {
            name: this.name,
            email: this.email,
            password: this.password,
        };
        await this.auth.register(fakeRequest(body));

        try {
            await this.auth.register(fakeRequest(body));
            throw new Error('expected ConflictError');
        } catch (error) {
            if (!(error instanceof ConflictError)) {
                throw error;
            }
        }
    }

    @Test()
    async logoutClearsAuthCookie(): Promise<void> {
        const response = await this.auth.logout(fakeRequest(null));
        if (response.getStatus() !== 200) {
            throw new Error(`expected 200, got ${response.getStatus()}`);
        }
        assertAuthCookie(response, true);
    }
}
