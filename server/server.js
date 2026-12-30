import http from 'node:http';
import mongoose from 'mongoose';
import { env } from './config/env.js';
import { connectDb } from './config/db.js';
import app from './app.js';
import { attachSockets } from './sockets/index.js';
import { startScheduler } from './services/scheduler.js';
import { groqReady } from './services/groqClient.js';

try { await connectDb(); } catch (err) {
  console.error(`\nCould not connect to MongoDB at ${env.mongoUri.replace(/\/\/.*@/, '//***@')}\n${err.message}\nStart MongoDB, or set MONGODB_URI in server/.env.\n`);
  process.exit(1);
}
const server = http.createServer(app);
const io = attachSockets(server, env.clientUrl);
const timer = startScheduler();
server.on('error', (err) => { console.error(err.code === 'EADDRINUSE' ? `Port ${env.port} is already in use. Set PORT in server/.env.` : err); process.exit(1); });
server.listen(env.port, () => console.log(`TeamOS API on http://localhost:${env.port}  |  AI: ${groqReady() ? `Groq (${env.groqModel})` : 'built-in answers, add GROQ_API_KEY for Groq'}`));

const stop = () => { clearInterval(timer); io.close(); server.close(async () => { await mongoose.disconnect(); process.exit(0); }); setTimeout(() => process.exit(0), 5000).unref(); };
process.on('SIGINT', stop); process.on('SIGTERM', stop);
