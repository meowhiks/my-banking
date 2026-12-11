import 'dotenv/config';
import { createServer } from 'node:http';
import cors from 'cors';

const PORT = process.env.PORT || 3000;
const CORS_ORIGIN = process.env.CORS_ORIGIN || 'http://localhost:5173';

const corsMiddleware = cors({ origin: CORS_ORIGIN });

const server = createServer((req, res) => {

    corsMiddleware(req, res, () => handle(req, res));
});

server.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});