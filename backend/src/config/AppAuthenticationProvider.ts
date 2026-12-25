import { Application, AuthenticationProvider, RequestEntity } from 'framework';
import {jwtVerify, errors, type JWTPayload} from 'jose'
import {Verify} from "node:crypto";
import type {VerifyResult} from '../service/JwtService.js';
import {JwtService} from '../service/JwtService.js';


const accessTokenName : string = process.env.AUTH_ACCESS_TOKEN_NAME ?? 'Authorization';
const jwtSecret = new TextEncoder().encode(process.env.JWT_SECRET ?? '');

// TODO fucking shit, i wont to sleep so finish this when u read, good night

export class AppAuthenticationProvider extends AuthenticationProvider {



    async authenticate(_request: RequestEntity): Promise<void> {
        const token = Application.cookies.get(accessTokenName);
        if (!token) {
            return;
        }

        const res : VerifyResult = await JwtService.verifyAndParseJwt(token);

        if (!res.valid) {
            return;
        }


        Application.user.jwt.setClaims({
            id: res.userId,
            roles: res.roles,
        });
    }

}



