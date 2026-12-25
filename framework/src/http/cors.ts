import { CorsConfig } from '../types/config.types.js';
import { RequestEntity } from './RequestEntity.js';
import { ResponseEntity } from './ResponseEntity.js';

const DEFAULT_METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'];
const DEFAULT_HEADERS = ['Content-Type', 'Authorization', 'X-Request-Id'];

export function applyCors(
    req: RequestEntity,
    response: ResponseEntity,
    cors?: CorsConfig
): ResponseEntity {
    if (!cors?.origins || cors.origins.length === 0) {
        return response;
    }

    const origin = req.headers.origin;
    if (typeof origin === 'string' && cors.origins.includes(origin)) {
        response.setHeader('Access-Control-Allow-Origin', origin);
        response.setHeader('Vary', 'Origin');
        if (cors.credentials) {
            response.setHeader('Access-Control-Allow-Credentials', 'true');
        }
    }

    return response;
}

export function handleCorsPreflight(
    req: RequestEntity,
    cors?: CorsConfig
): ResponseEntity | null {
    if (req.method !== 'OPTIONS' || !cors?.origins?.length) {
        return null;
    }

    const origin = req.headers.origin;
    if (typeof origin !== 'string' || !cors.origins.includes(origin)) {
        return ResponseEntity.status(403).json({
            error: 'CORS origin not allowed',
        });
    }

    const methods = (cors.methods ?? DEFAULT_METHODS).join(', ');
    const headers = (cors.headers ?? DEFAULT_HEADERS).join(', ');

    const response = ResponseEntity.status(204)
        .setHeader('Access-Control-Allow-Origin', origin)
        .setHeader('Access-Control-Allow-Methods', methods)
        .setHeader('Access-Control-Allow-Headers', headers)
        .setHeader('Vary', 'Origin')
        .send('');

    if (cors.credentials) {
        response.setHeader('Access-Control-Allow-Credentials', 'true');
    }
    if (cors.maxAgeSeconds !== undefined) {
        response.setHeader(
            'Access-Control-Max-Age',
            String(cors.maxAgeSeconds)
        );
    }

    return response;
}
