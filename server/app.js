import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import path from 'node:path';
import fs from 'node:fs';
import { env, SERVER_ROOT } from './config/env.js';
import api from './routes/index.js';
import { apiLimiter } from './middleware/rateLimit.js';
import { errorHandler, notFoundHandler } from './middleware/error.js';

const app = express();
app.set('trust proxy', env.trustProxy);
app.use(helmet({
  contentSecurityPolicy: { directives: { 'img-src': ["'self'", 'data:', 'blob:'], 'connect-src': ["'self'", 'ws:', 'wss:'], 'upgrade-insecure-requests': null } },
  strictTransportSecurity: env.production,
}));
app.use(cors({ origin: env.clientUrl, exposedHeaders: ['Content-Disposition'] }));
app.use(express.json({ limit: '200kb' }));
app.get('/api/health', (_req, res) => res.json({ ok: true }));
app.use('/api', apiLimiter, api, notFoundHandler);

// After `npm run build`, this one server also delivers the web app.
const dist = path.resolve(SERVER_ROOT, '../client/dist');
if (fs.existsSync(path.join(dist, 'index.html'))) {
  app.use(express.static(dist, { index: false, maxAge: '1h' }));
  app.get('/{*path}', (_req, res) => res.sendFile(path.join(dist, 'index.html'), { headers: { 'Cache-Control': 'no-cache' } }));
}
app.use(notFoundHandler);
app.use(errorHandler);
export default app;
