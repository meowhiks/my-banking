import {Application, AuthenticationProvider, RequestEntity} from "framework";
import {jwtVerify, errors, type JWTPayload, SignJWT} from 'jose'
import {Verify} from "node:crypto";



const accessTokenName : string = process.env.ACCES_TOKEN_NAME ?? 'Authorization';
const jwtSecret = new TextEncoder().encode(process.env.JWT_SECRET ?? 'Test');



export interface AppJwtPayload extends JWTPayload {
    sub: string;
    roles: string[];
}

export type VerifyResult =
    | {
    valid: true;
    userId: string;
    roles: string[];
    expiresAt: Date | null;
    payload: AppJwtPayload;
}
    | {
    valid: false;
    reason: 'EXPIRED' | 'INVALID';
    details?: string;
};


export class JwtService {


    public static async verifyAndParseJwt(token: string): Promise<VerifyResult> {
        try {
            const { payload } = await jwtVerify<AppJwtPayload>(token, jwtSecret, {
                algorithms: ['HS256'],
                requiredClaims: ['exp', 'sub'],
            });

            return {
                valid: true,
                userId: payload.sub,
                roles: Array.isArray(payload.roles) ? payload.roles : [],
                expiresAt: payload.exp ? new Date(payload.exp * 1000) : null,
                payload,
            };
        } catch (err: unknown) {
            if (err instanceof errors.JWTExpired) {
                return { valid: false, reason: 'EXPIRED' };
            }

            const message = err instanceof Error ? err.message : 'Unknown JWT error';
            return { valid: false, reason: 'INVALID', details: message };
        }
    }

    public static async generate(payload: Omit<AppJwtPayload, 'iat' | 'exp'>,
                    expiresIn: string | number = '15m') : Promise<string> {
        return await new SignJWT(payload)
            .setProtectedHeader({alg: 'HS256'})
            .setIssuedAt()
            .setExpirationTime(expiresIn)
            .sign(jwtSecret)
    }

}