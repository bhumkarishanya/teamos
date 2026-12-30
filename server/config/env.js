import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const SERVER_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
dotenv.config({ path: path.join(SERVER_ROOT, '.env'), quiet: true });

const e = process.env;
export const env = {
  production: e.NODE_ENV === 'production',
  port: Number(e.PORT) || 5000,
  mongoUri: e.MONGODB_URI || 'mongodb://127.0.0.1:27017/teamos',
  jwtSecret: e.JWT_SECRET || '',
  jwtExpiresIn: e.JWT_EXPIRES_IN || '7d',
  clientUrl: (e.CLIENT_URL || 'http://localhost:5173').replace(/\/$/, ''),
  groqKey: (e.GROQ_API_KEY || '').trim(),
  groqModel: e.GROQ_MODEL || 'openai/gpt-oss-120b',
  groqFallbackModel: e.GROQ_FALLBACK_MODEL ?? 'openai/gpt-oss-20b',
  groqBaseUrl: e.GROQ_BASE_URL || undefined,
  uploadDir: path.resolve(SERVER_ROOT, e.UPLOAD_DIR || 'uploads'),
  trustProxy: Number(e.TRUST_PROXY) || 0,
  smtp: { host: e.SMTP_HOST, port: Number(e.SMTP_PORT) || 587, user: e.SMTP_USER, pass: e.SMTP_PASS, from: e.MAIL_FROM || 'TeamOS <no-reply@teamos.local>' },
};

if (env.jwtSecret.length < 32) {
  console.error('\nJWT_SECRET is missing or shorter than 32 characters.\nCopy server/.env.example to server/.env and set it. "npm run setup" does this for you.\n');
  process.exit(1);
}
