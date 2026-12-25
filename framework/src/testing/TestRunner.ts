import 'reflect-metadata';
import { ClassType, INJECTABLE_KEY } from '../decorators/di.decorators.js';
import {
    AFTER_EACH_METHODS_KEY,
    BEFORE_EACH_METHODS_KEY,
    TEST_METHODS_KEY,
} from '../decorators/test.decorators.js';
import { Container } from '../core/Container.js';

type HookFn = () => void | Promise<void>;

interface CollectedTest {
    className: string;
    methodName: string;
    run: () => Promise<void>;
}

export class TestRunner {
    public static async run(container: Container): Promise<number> {
        const tests = this.collect(container);
        if (tests.length === 0) {
            console.log('[Framework] No @Test methods found');
            return 0;
        }

        let passed = 0;
        let failed = 0;

        console.log(`[Framework] Running ${tests.length} test(s)...`);

        for (const test of tests) {
            const label = `${test.className}.${test.methodName}`;
            try {
                await test.run();
                console.log(`[PASS] ${label}`);
                passed += 1;
            } catch (error) {
                failed += 1;
                console.error(`[FAIL] ${label}`);
                console.error(error);
            }
        }

        console.log(
            `[Framework] Tests finished: ${passed} passed, ${failed} failed, ${tests.length} total`
        );
        return failed > 0 ? 1 : 0;
    }

    private static collect(container: Container): CollectedTest[] {
        const results: CollectedTest[] = [];

        for (const provider of container.getProviders()) {
            if (!Reflect.hasMetadata(INJECTABLE_KEY, provider)) {
                continue;
            }

            const proto = (provider as ClassType).prototype as object;
            const testMethods: Array<string | symbol> =
                Reflect.getMetadata(TEST_METHODS_KEY, proto) ?? [];
            if (testMethods.length === 0) {
                continue;
            }

            const beforeEach: Array<string | symbol> =
                Reflect.getMetadata(BEFORE_EACH_METHODS_KEY, proto) ?? [];
            const afterEach: Array<string | symbol> =
                Reflect.getMetadata(AFTER_EACH_METHODS_KEY, proto) ?? [];

            const instance = container.resolve(provider) as Record<
                string | symbol,
                HookFn
            >;

            for (const methodName of testMethods) {
                results.push({
                    className: provider.name,
                    methodName: String(methodName),
                    run: async () => {
                        for (const hook of beforeEach) {
                            await instance[hook]?.call(instance);
                        }
                        try {
                            await instance[methodName]?.call(instance);
                        } finally {
                            for (const hook of afterEach) {
                                await instance[hook]?.call(instance);
                            }
                        }
                    },
                });
            }
        }

        return results;
    }
}
