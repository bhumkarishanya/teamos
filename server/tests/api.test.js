// End-to-end tests against a real MongoDB and a running server.
// They use their own database (teamos_test) and a local stand-in for Groq.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import mongoose from 'mongoose';
import { io as connect } from 'socket.io-client';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = 5099; const GROQ = 5098; const base = `http://127.0.0.1:${PORT}/api`;
const uri = process.env.TEST_MONGODB_URI || 'mongodb://127.0.0.1:27017/teamos_test';
let server; let groq; let groqReplies = []; const groqCalls = [];

const call = async (who, method, url, body, raw) => {
  const headers = {};
  if (who?.token) headers.authorization = `Bearer ${who.token}`;
  if (who?.ws) headers['x-workspace-id'] = who.ws;
  if (body && !raw) headers['content-type'] = 'application/json';
  const r = await fetch(base + url, { method, headers, body: raw ? body : body && JSON.stringify(body) });
  const type = r.headers.get('content-type') || '';
  return { status: r.status, data: type.includes('json') ? await r.json() : Buffer.from(await r.arrayBuffer()) };
};
const ok = async (...a) => { const r = await call(...a); assert.ok(r.status < 300, `${a[1]} ${a[2]} -> ${r.status} ${JSON.stringify(r.data)}`); return r.data; };
const status = async (code, ...a) => { const r = await call(...a); assert.equal(r.status, code, `${a[1]} ${a[2]} -> ${r.status} ${JSON.stringify(r.data)}`); return r.data; };
const pw = 'Secret123';
const day = (n) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);

before(async () => {
  await mongoose.connect(uri); await mongoose.connection.dropDatabase();
  groq = http.createServer((req, res) => { let b = ''; req.on('data', (c) => { b += c; }); req.on('end', () => {
    groqCalls.push(JSON.parse(b)); let next = groqReplies.shift(); const code = next?.fail || 400; if (next?.fail) next = null;
    res.writeHead(next ? 200 : code, { 'content-type': 'application/json' });
    res.end(JSON.stringify(next ? { id: 'x', object: 'chat.completion', choices: [{ index: 0, finish_reason: 'stop', message: { role: 'assistant', ...next } }] } : { error: { message: 'no reply queued' } }));
  }); }).listen(GROQ);
  server = spawn(process.execPath, ['server.js'], { cwd: root, stdio: ['ignore', 'pipe', 'inherit'], env: { ...process.env, PORT, MONGODB_URI: uri, JWT_SECRET: 'x'.repeat(40), GROQ_API_KEY: 'test', GROQ_BASE_URL: `http://127.0.0.1:${GROQ}`, UPLOAD_DIR: '/tmp/teamos-test-uploads', NODE_ENV: 'test' } });
  await new Promise((r) => { server.stdout.on('data', (d) => String(d).includes('TeamOS API') && r()); });
});
after(async () => { server.kill(); groq.close(); await mongoose.connection.dropDatabase(); await mongoose.disconnect(); });

const A = {}; const B = {}; const mgr = {}; const mem = {}; let project; let task;

test('sign up, create an organization and workspace, and log in', async () => {
  const bad = await status(400, null, 'POST', '/auth/register', { name: '', email: 'x', password: 'short', confirmPassword: 'no' });
  assert.ok(bad.fields.email && bad.fields.password && bad.fields.name);
  for (const [who, mail, org] of [[A, 'a@one.test', 'One'], [B, 'b@two.test', 'Two']]) {
    who.token = (await ok(null, 'POST', '/auth/register', { name: `Admin ${org}`, email: mail, password: pw, confirmPassword: pw })).token;
    const s = await ok(who, 'POST', '/workspaces', { organizationName: org, name: 'Main', timezone: 'UTC' });
    who.ws = s.workspace._id; who.id = s.user._id; assert.equal(s.user.role, 'admin');
  }
  await status(409, null, 'POST', '/auth/register', { name: 'x', email: 'A@one.test', password: pw, confirmPassword: pw });
  await status(401, null, 'POST', '/auth/login', { email: 'a@one.test', password: 'wrong' });
  await status(400, null, 'POST', '/auth/login', { email: { $gt: '' }, password: 'x' });
  await ok(null, 'POST', '/auth/login', { email: 'A@One.test', password: pw });
  await status(401, null, 'GET', '/tasks');
});

test('invitations give the invited role and work once', async () => {
  const out = await ok(A, 'POST', '/invites', { invites: [{ email: 'm@one.test', role: 'manager' }, { email: 't@one.test', role: 'member' }] });
  for (const [who, i, name] of [[mgr, 0, 'Mia Manager'], [mem, 1, 'Tom Member']]) {
    const token = out[i].link.split('/').pop();
    assert.equal((await ok(null, 'GET', `/auth/invites/${token}`)).organization, 'One');
    const s = await ok(null, 'POST', `/auth/invites/${token}`, { name, password: pw });
    Object.assign(who, { token: s.token, id: s.user._id, ws: s.workspaces[0]._id });
    await status(404, null, 'POST', `/auth/invites/${token}`, { name, password: pw });
  }
  await status(403, mgr, 'POST', '/invites', { invites: [{ email: 'z@z.test' }] });
  assert.equal((await ok(A, 'GET', '/members')).length, 3);
});

test('projects and tasks: create, assign, update, history, calendar sync', async () => {
  await status(403, mem, 'POST', '/projects', { name: 'No', startDate: day(0), endDate: day(1) });
  await status(400, mgr, 'POST', '/projects', { name: 'Bad', startDate: day(5), endDate: day(1) });
  project = await ok(mgr, 'POST', '/projects', { name: 'Website', startDate: day(-5), endDate: day(20), status: 'active' });
  assert.equal((await ok(mem, 'GET', '/projects')).length, 0, 'members see only their own projects');
  task = await ok(mgr, 'POST', '/tasks', { title: 'Login page', projectId: project._id, assigneeId: mem.id, priority: 'high', dueDate: day(3) });
  assert.equal((await ok(mem, 'GET', '/projects')).length, 1, 'assignment opens the project');
  await status(403, mem, 'POST', '/tasks', { title: 'x', projectId: project._id });
  await status(403, mem, 'PUT', `/tasks/${task._id}`, { priority: 'low' });
  await ok(mgr, 'PUT', `/tasks/${task._id}`, { dueDate: day(6) });
  let ev = (await ok(mgr, 'GET', '/events')).filter((e) => e.sourceType === 'task');
  assert.deepEqual(ev.map((e) => e.date), [day(6)], 'the calendar follows the deadline');
  const done = await ok(mem, 'PUT', `/tasks/${task._id}`, { status: 'completed' });
  assert.ok(done.completedAt); assert.deepEqual(done.history.map((h) => h.field), ['created', 'dueDate', 'status']);
  assert.equal((await ok(mgr, 'GET', `/projects/${project._id}`)).stats.progress, 100);
  await ok(mem, 'PUT', `/tasks/${task._id}`, { status: 'in_progress' });
  await ok(mgr, 'PUT', `/tasks/${task._id}`, { dueDate: day(-2) });
  assert.equal((await ok(mgr, 'GET', '/tasks?overdue=true')).length, 1);
  const c = await ok(mgr, 'POST', `/tasks/${task._id}/comments`, { text: 'How is it going?' });
  assert.equal(c.comments.length, 1);
  const n = await ok(mem, 'GET', '/notifications');
  assert.ok(n.items.some((x) => x.type === 'task_assigned') && n.items.some((x) => x.type === 'task_comment'));
  await ok(mem, 'PUT', '/notifications/read-all'); assert.equal((await ok(mem, 'GET', '/notifications')).unread, 0);
  const d = await ok(mgr, 'GET', '/dashboard'); assert.equal(d.kpis.overdue, 1); assert.match(d.insight, /Website/);
  const r = await ok(mgr, 'GET', `/reports?from=${day(-30)}&to=${day(0)}`); assert.equal(r.summary.total, 1); assert.equal(r.deadlines.length, 14);
});

test('one organization can never reach another', async () => {
  assert.deepEqual(await ok(B, 'GET', '/projects'), []);
  await status(403, { token: B.token, ws: A.ws }, 'GET', '/projects');
  await status(403, { token: B.token, ws: A.ws }, 'POST', '/ai/chat', { message: 'hi' });
  await status(404, B, 'GET', `/tasks/${task._id}`);
  await status(404, B, 'PUT', `/tasks/${task._id}`, { status: 'completed' });
  await status(404, B, 'DELETE', `/projects/${project._id}`);
  await status(404, B, 'DELETE', `/members/${mem.id}`);
  const p2 = await ok(B, 'POST', '/projects', { name: 'Theirs', startDate: day(0), endDate: day(1) });
  await status(400, B, 'POST', '/tasks', { title: 'x', projectId: p2._id, assigneeId: mem.id });
  await status(400, B, 'POST', '/channels', { type: 'direct', members: [mem.id] });
});

test('chat is delivered in real time, only to members, with unread counts', async () => {
  const c = await ok(mgr, 'POST', '/channels', { type: 'direct', members: [mem.id] });
  assert.equal((await ok(mem, 'POST', '/channels', { type: 'direct', members: [mgr.id] }))._id, c._id, 'one direct chat per pair');
  const open = (who) => new Promise((res, rej) => { const s = connect(`http://127.0.0.1:${PORT}`, { auth: { token: who.token }, transports: ['websocket'] }); s.on('connect', () => { s.emit('workspace:join', who.ws); res(s); }); s.on('connect_error', rej); });
  await assert.rejects(open({ token: 'nope' }));
  const [s1, s2, s3] = await Promise.all([open(mem), open(A), open(mgr)]);
  let leaked = false; s2.on('message:new', () => { leaked = true; });
  const got = new Promise((r) => { s1.on('message:new', r); }); const typed = new Promise((r) => { s1.on('typing', r); });
  s3.emit('typing', c._id); assert.equal((await typed).userId, mgr.id);
  const m = await ok(mgr, 'POST', '/messages', { channelId: c._id, text: 'Hello Tom' });
  assert.equal((await got).text, 'Hello Tom');
  const reply = await ok(mem, 'POST', '/messages', { channelId: c._id, text: 'Hi', replyTo: m._id }); assert.equal(reply.replyTo.text, 'Hello Tom');
  await new Promise((r) => { setTimeout(r, 150); }); assert.equal(leaked, false);
  assert.ok((await ok(A, 'GET', '/members')).find((u) => u._id === mem.id).online);
  const unread = async () => (await ok(mgr, 'GET', '/channels')).find((x) => x._id === c._id).unread;
  assert.equal(await unread(), 1); await ok(mgr, 'POST', `/channels/${c._id}/read`); assert.equal(await unread(), 0);
  assert.equal((await ok(mgr, 'GET', `/messages?channelId=${c._id}&q=hello`)).length, 1);
  await status(404, A, 'GET', `/messages?channelId=${c._id}`);
  [s1, s2, s3].forEach((s) => s.close());
});

test('files: type checks, download, and access', async () => {
  const up = (who, name, bytes, extra = {}) => { const f = new FormData(); f.append('file', new Blob([bytes]), name); Object.entries(extra).forEach(([k, v]) => f.append(k, v)); return call(who, 'POST', '/documents', f, true); };
  const pdf = Buffer.from('%PDF-1.4 test');
  assert.equal((await up(mem, 'a.exe', pdf)).status, 400);
  assert.equal((await up(mem, 'fake.png', pdf)).status, 400);
  const d = await up(mem, 'Plan.pdf', pdf, { projectId: project._id, description: 'v1' }); assert.equal(d.status, 201); assert.equal(d.data.storedName, undefined);
  assert.deepEqual((await ok(mgr, 'GET', `/documents/${d.data._id}/download`)), pdf);
  await status(404, B, 'GET', `/documents/${d.data._id}/download`);
  const ch = (await ok(mgr, 'GET', '/channels')).find((x) => x.type === 'direct');
  const priv = await up(mgr, 'secret.pdf', pdf, { channelId: ch._id }); await status(404, A, 'GET', `/documents/${priv.data._id}/download`);
  await ok(mem, 'POST', '/messages', { channelId: ch._id, text: '', attachments: [priv.data._id] }).then(() => assert.fail(), () => {});
  await ok(mgr, 'POST', '/messages', { channelId: ch._id, text: '', attachments: [priv.data._id] });
  await ok(mem, 'DELETE', `/documents/${d.data._id}`);
});

test('the assistant reads real data through Groq and changes nothing without approval', async () => {
  groqReplies = [{ content: '', tool_calls: [{ id: '1', type: 'function', function: { name: 'search_tasks', arguments: '{"status":"open"}' } }] }, { content: 'One task remains: **Login page**.' }];
  let r = await ok(mgr, 'POST', '/ai/chat', { message: 'What tasks are remaining?' });
  assert.equal(r.reply.engine, 'groq');
  const toolResult = JSON.parse(groqCalls.at(-1).messages.at(-1).content);
  assert.equal(toolResult.total, 1); assert.equal(toolResult.tasks[0].assignee, 'Tom Member'); assert.equal(toolResult.tasks[0].overdue, true);

  groqReplies = [{ content: '', tool_calls: [{ id: '2', type: 'function', function: { name: 'propose_action', arguments: '{"type":"create_task","title":"Write tests","project":"Website","assignee":"Tom"}' } }] }, { content: 'Please review.' }];
  r = await ok(mgr, 'POST', '/ai/chat', { message: 'Create a task to write tests' });
  const action = r.reply.actions[0]; assert.equal(action.status, 'pending');
  assert.equal((await ok(mgr, 'GET', '/tasks')).length, 1, 'nothing changed yet');
  await status(404, A, 'POST', `/ai/actions/${action._id}/approve`);
  assert.equal((await ok(mgr, 'POST', `/ai/actions/${action._id}/approve`)).result, 'Task created.');
  await status(400, mgr, 'POST', `/ai/actions/${action._id}/approve`);
  assert.equal((await ok(mgr, 'GET', '/tasks')).length, 2);

  // Groq fails: the built-in engine answers from the same records and says so.
  r = await ok(mgr, 'POST', '/ai/chat', { message: 'Which tasks are overdue?' });
  assert.equal(r.reply.engine, 'built-in'); assert.match(r.notice, /could not process/); assert.match(r.reply.content, /Login page/);
  r = await ok(mem, 'POST', '/ai/chat', { message: 'Create a task called Sneaky in Website' }); assert.equal(r.reply.actions.length, 0);
});

test('meetings: calendar, notes analysis, and tasks only from confirmed items', async () => {
  const start = new Date(Date.now() + 3600000).toISOString(); const end = new Date(Date.now() + 7200000).toISOString();
  const m = await ok(mgr, 'POST', '/meetings', { title: 'Sync', start, end, participants: [mem.id], projectId: project._id });
  assert.ok((await ok(mem, 'GET', '/events')).some((e) => e.sourceId === m._id));
  await ok(mgr, 'PUT', `/meetings/${m._id}`, { notes: 'Decided to launch Friday. Tom will update the docs.', status: 'completed' });
  groqReplies = [{ content: JSON.stringify({ summary: 'Launch Friday.', decisions: ['Launch Friday'], actionItems: [{ title: 'Update the docs', assignee: 'Tom Member', dueDate: null }] }) }];
  const before = (await ok(mgr, 'GET', '/tasks')).length;
  const { meeting } = await ok(mgr, 'POST', '/ai/summarize', { meetingId: m._id });
  assert.equal(meeting.actionItems[0].assigneeId, mem.id);
  assert.equal((await ok(mgr, 'GET', '/tasks')).length, before);
  const items = [{ itemId: meeting.actionItems[0]._id, title: 'Update the docs', assigneeId: mem.id, dueDate: day(2) }];
  const after1 = await ok(mgr, 'POST', `/meetings/${m._id}/tasks`, { projectId: project._id, items }); assert.ok(after1.actionItems[0].taskId);
  await ok(mgr, 'POST', `/meetings/${m._id}/tasks`, { projectId: project._id, items });
  assert.equal((await ok(mgr, 'GET', '/tasks')).length, before + 1, 'never created twice');
});

test('events, search, password change, removal and deletion', async () => {
  const e = await ok(A, 'POST', '/events', { title: 'Private', category: 'personal', start: new Date().toISOString(), end: new Date(Date.now() + 1e6).toISOString() });
  assert.ok(!(await ok(mgr, 'GET', '/events')).some((x) => x._id === e._id)); await status(404, mgr, 'DELETE', `/events/${e._id}`);
  assert.equal((await ok(mgr, 'GET', '/search?q=login')).tasks.length, 1);
  await status(400, mgr, 'PUT', '/auth/password', { currentPassword: 'x', newPassword: 'Another123' });
  const old = { ...mgr }; mgr.token = (await ok(mgr, 'PUT', '/auth/password', { currentPassword: pw, newPassword: 'Another123' })).token;
  await status(401, old, 'GET', '/tasks'); await ok(mgr, 'GET', '/tasks');
  await status(400, A, 'PUT', `/members/${A.id}`, { role: 'member' });
  await ok(A, 'DELETE', `/members/${mem.id}`); await status(401, mem, 'GET', '/tasks');
  assert.ok((await ok(A, 'GET', '/tasks')).every((t) => t.assigneeId === null));
  await ok(mgr, 'DELETE', `/projects/${project._id}`);
  assert.equal((await ok(mgr, 'GET', '/tasks')).length, 0); assert.ok(!(await ok(mgr, 'GET', '/events')).some((x) => x.sourceType === 'task'));
});

test('a Groq limit is answered by the second model, and most questions need one small request', async () => {
  const p = await ok(mgr, 'POST', '/projects', { name: 'Limits', startDate: day(0), endDate: day(9) });
  await ok(mgr, 'POST', '/tasks', { title: 'Check limits', projectId: p._id, dueDate: day(1) });
  groqCalls.length = 0;
  groqReplies = [{ fail: 429 }, { content: 'One task: **Check limits**.' }];
  const r = await ok(mgr, 'POST', '/ai/chat', { message: 'What is left?' });
  assert.equal(r.reply.engine, 'groq'); assert.equal(r.notice, undefined);
  assert.deepEqual(groqCalls.map((c) => c.model), ['openai/gpt-oss-120b', 'openai/gpt-oss-20b']);
  assert.match(groqCalls[1].messages[0].content, /Check limits \| Limits \| Unassigned/);
  groqReplies = [{ fail: 429 }, { fail: 429 }];
  assert.match((await ok(mgr, 'POST', '/ai/chat', { message: 'What is left?' })).notice, /limit for this minute/);
  groqCalls.length = 0; await ok(mgr, 'POST', '/ai/insights', {}); assert.equal(groqCalls.length, 0, 'opening the dashboard costs nothing');
});
