import 'reflect-metadata';
import { RequestEntity } from './RequestEntity.js';
import { ResponseEntity } from './ResponseEntity.js';

export const EXCEPTION_HANDLERS_KEY = Symbol('framework:exception-handlers');

export type ErrorClass = new (...args: any[]) => Error;

export interface ExceptionHandlerMeta {
    errorType: ErrorClass;
    methodName: string | symbol;
}

export type ExceptionHandlerFn = (
    error: Error,
    request: RequestEntity
) => ResponseEntity | Promise<ResponseEntity>;

/**
 * Базовый класс для глобальных обработчиков исключений.
 * Экспортируйте наследника из приложения — сканер подхватит его по наследованию
 * (`@Component` не нужен). Внедрение через конструктор работает, если зависимости
 * зарегистрированы как components/repositories.
 */
export abstract class ExceptionController {}

/**
 * Помечает метод как обработчик конкретного типа ошибки.
 * В рантайме выбирается наиболее специфичный подходящий handler.
 */
export function ExceptionHandler(errorType: ErrorClass): MethodDecorator {
    return (target, propertyKey, _descriptor) => {
        const handlers: ExceptionHandlerMeta[] =
            Reflect.getMetadata(EXCEPTION_HANDLERS_KEY, target) ?? [];

        handlers.push({ errorType, methodName: propertyKey });
        Reflect.defineMetadata(EXCEPTION_HANDLERS_KEY, handlers, target);
    };
}

interface BoundExceptionHandler {
    errorType: ErrorClass;
    instance: object;
    methodName: string | symbol;
}

export class ExceptionResolver {
    private readonly handlers: BoundExceptionHandler[] = [];

    public register(controller: ExceptionController): void {
        const proto = Object.getPrototypeOf(controller);
        const metas: ExceptionHandlerMeta[] =
            Reflect.getMetadata(EXCEPTION_HANDLERS_KEY, proto) ?? [];

        for (const meta of metas) {
            this.handlers.push({
                errorType: meta.errorType,
                instance: controller,
                methodName: meta.methodName,
            });
        }
    }

    public async resolve(
        error: unknown,
        request: RequestEntity
    ): Promise<ResponseEntity | null> {
        if (!(error instanceof Error)) {
            return null;
        }

        let best: BoundExceptionHandler | null = null;
        let bestDistance = Number.POSITIVE_INFINITY;

        for (const handler of this.handlers) {
            if (!(error instanceof handler.errorType)) {
                continue;
            }

            const distance = prototypeDistance(error, handler.errorType);
            if (distance < bestDistance) {
                bestDistance = distance;
                best = handler;
            }
        }

        if (!best) {
            return null;
        }

        const method = (
            best.instance as Record<string | symbol, ExceptionHandlerFn>
        )[best.methodName];

        return await method.call(best.instance, error, request);
    }
}

function prototypeDistance(error: Error, errorType: ErrorClass): number {
    let distance = 0;
    let current: object | null = Object.getPrototypeOf(error);

    while (current && current !== Object.prototype) {
        if (current === errorType.prototype) {
            return distance;
        }
        distance += 1;
        current = Object.getPrototypeOf(current);
    }

    return distance;
}
