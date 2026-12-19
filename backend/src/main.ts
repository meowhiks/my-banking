import 'reflect-metadata';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { Framework } from 'framework';

class Application extends Framework {}

const isEntry =
    process.argv[1] != null &&
    import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;

if (isEntry) {
    const app = new Application();
    app.start().catch((error) => {
        console.error('[Application] Failed to start server:', error);
        process.exit(1);
    });
}
