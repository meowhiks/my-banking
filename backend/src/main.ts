import 'reflect-metadata';
import { Framework } from 'framework';

class Application extends Framework {}

const app = new Application();
app.start().catch((error) => {
    console.error('[Application] Failed to start server:', error);
    process.exit(1);
});
