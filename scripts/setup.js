// First-time setup: installs both apps and creates server/.env with a random JWT secret.
import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const envFile = path.join(root, 'server', '.env');
if (existsSync(envFile)) console.log('server/.env already exists, so it was left alone.');
else {
  writeFileSync(envFile, readFileSync(path.join(root, 'server', '.env.example'), 'utf8').replace(/^JWT_SECRET=.*$/m, `JWT_SECRET=${randomBytes(32).toString('hex')}`));
  console.log('Created server/.env.');
}
for (const dir of ['server', 'client']) {
  console.log(`\nInstalling ${dir} packages...`);
  const r = spawnSync('npm install', { cwd: path.join(root, dir), stdio: 'inherit', shell: true });
  if (r.status) process.exit(r.status);
}
console.log('\nReady. Next:\n  1. Start MongoDB, or set MONGODB_URI in server/.env\n  2. Optional: set GROQ_API_KEY in server/.env\n  3. npm run seed   (sample data)\n  4. npm run dev    (then open http://localhost:5173)\n');
