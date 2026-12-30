// Runs the API and the web app together. Ctrl+C stops both.
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const children = ['server', 'client'].map((dir) => spawn('npm run dev', { cwd: path.join(root, dir), stdio: 'inherit', shell: true }));
const stop = () => children.forEach((c) => c.kill());
children.forEach((c) => c.on('exit', (code) => { if (code) { stop(); process.exitCode = code; } }));
process.on('SIGINT', stop); process.on('SIGTERM', stop);
