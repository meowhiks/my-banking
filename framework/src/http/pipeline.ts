import { RequestEntity } from './RequestEntity.js';
import { ResponseEntity } from './ResponseEntity.js';

export type Middleware = (
    req: RequestEntity,
    next: () => Promise<ResponseEntity>
) => Promise<ResponseEntity> | ResponseEntity;

export type Guard = (
    req: RequestEntity
) => Promise<ResponseEntity | void> | ResponseEntity | void;

export type Interceptor = (
    req: RequestEntity,
    next: () => Promise<ResponseEntity>
) => Promise<ResponseEntity> | ResponseEntity;

/**
 * Собирает цепочку: middleware снаружи → guards → interceptors → handler.
 */
export async function runPipeline(options: {
    req: RequestEntity;
    middlewares: Middleware[];
    guards: Guard[];
    interceptors: Interceptor[];
    handler: () => Promise<ResponseEntity>;
}): Promise<ResponseEntity> {
    const { req, middlewares, guards, interceptors, handler } = options;

    const runHandler = async (): Promise<ResponseEntity> => {
        for (const guard of guards) {
            const blocked = await guard(req);
            if (blocked) return blocked;
        }

        let index = 0;
        const dispatch = async (): Promise<ResponseEntity> => {
            if (index >= interceptors.length) {
                return handler();
            }
            const interceptor = interceptors[index++];
            return interceptor(req, dispatch);
        };
        return dispatch();
    };

    let mwIndex = 0;
    const runMiddleware = async (): Promise<ResponseEntity> => {
        if (mwIndex >= middlewares.length) {
            return runHandler();
        }
        const middleware = middlewares[mwIndex++];
        return middleware(req, runMiddleware);
    };

    return runMiddleware();
}
