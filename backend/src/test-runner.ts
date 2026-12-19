import 'reflect-metadata';
import { Framework } from 'framework';

process.env.FRAMEWORK_PROFILE ??= 'test';

class Application extends Framework {}

new Application()
    .runTests()
    .then((code) => process.exit(code))
    .catch((error) => {
        console.error('[Application] Test run failed:', error);
        process.exit(1);
    });
