import {
    TransactionManager,
    TransactionOptions,
} from '../db/TransactionManager.js';

let boundManager: TransactionManager | null = null;

export function bindTransactionManager(manager: TransactionManager): void {
    boundManager = manager;
}

/**
 * Оборачивает метод сервиса в транзакцию через глобально связанный TransactionManager.
 */
export function Transactional(
    options: TransactionOptions = {}
): MethodDecorator {
    return (
        _target: object,
        _propertyKey: string | symbol,
        descriptor: PropertyDescriptor
    ) => {
        const original = descriptor.value as (...args: unknown[]) => unknown;
        descriptor.value = async function (
            this: object,
            ...args: unknown[]
        ): Promise<unknown> {
            if (!boundManager) {
                throw new Error(
                    '[Framework] @Transactional: TransactionManager is not bound (is db enabled?)'
                );
            }
            return boundManager.run(
                () => original.apply(this, args) as Promise<unknown>,
                options
            );
        };
        return descriptor;
    };
}
