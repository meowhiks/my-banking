import 'reflect-metadata';
import {
    ClassType,
    Constructor,
    INJECTABLE_KEY,
    InjectableRole,
} from '../decorators/di.decorators.js';

export class Container {
    private providers = new Set<ClassType>();
    private instances = new Map<ClassType, any>();
    private resolving = new Set<ClassType>();

    public register(target: ClassType): void {
        this.providers.add(target);
    }

    public registerInstance<T>(target: ClassType<T>, instance: T): void {
        this.providers.add(target);
        this.instances.set(target, instance);
    }

    public resolve<T>(target: ClassType<T>): T {
        if (this.instances.has(target)) {
            return this.instances.get(target);
        }

        if (!this.providers.has(target)) {
            throw new Error(
                `[Framework DI] Class "${target.name}" is not registered.`
            );
        }

        if (this.resolving.has(target)) {
            const chain = [...this.resolving, target]
                .map((ctor) => ctor.name)
                .join(' -> ');
            throw new Error(
                `[Framework DI] Circular dependency detected: ${chain}`
            );
        }

        this.resolving.add(target);

        try {
            const Concrete = target as Constructor<T>;
            const paramTypes: ClassType[] =
                Reflect.getMetadata('design:paramtypes', target) || [];

            const dependencies = paramTypes.map((dep, index) => {
                if (!dep) {
                    throw new Error(
                        `[Framework DI] Could not resolve dependency #${index} of "${target.name}". A circular dependency may be present.`
                    );
                }
                return this.resolve(dep);
            });

            const instance = new Concrete(...dependencies);
            this.instances.set(target, instance);
            return instance;
        } finally {
            this.resolving.delete(target);
        }
    }

    public getByRole(role: InjectableRole): ClassType[] {
        const result: ClassType[] = [];
        for (const provider of this.providers) {
            if (Reflect.getMetadata(INJECTABLE_KEY, provider) === role) {
                result.push(provider);
            }
        }
        return result;
    }

    public getProviders(): Iterable<ClassType> {
        return this.providers;
    }

    public getInstances(): Map<ClassType, unknown> {
        return this.instances;
    }

    public hasInstance(target: ClassType): boolean {
        return this.instances.has(target);
    }
}
