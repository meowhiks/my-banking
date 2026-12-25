import 'reflect-metadata';

process.env.FRAMEWORK_PROFILE ??= 'test';
process.env.JWT_SECRET ??= 'test-secret';
process.env.AUTH_ACCESS_TOKEN_NAME ??= 'Authorization';

import { Framework } from 'framework';

class Application extends Framework {}

new Application()
    .runTests()
    .then((code) => process.exit(code))
    .catch((error) => {
        console.error('[Application] Test run failed:', error);
        process.exit(1);
    });
