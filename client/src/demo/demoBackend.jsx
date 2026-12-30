// A stand-in for the API that runs in the browser, for the server-free demo build only.
// It answers the same URLs with the same shapes and uses the same shared rules as the server.
import { buildDemoData, demoId, DEMO_ORG, DEMO_PASSWORD, DEMO_WS } from '@shared/demoData.js';
import { ALLOWED_EXTENSIONS, DEFAULT_NOTIFICATION_PREFS, LABELS, MAX_FILE_MB } from '@shared/constants.js';
import { buildDashboard, buildReport, insightText, isOverdue, projectStats } from '@shared/metrics.js';
import { analyseNotes, answerQuestion } from '@shared/localAnswers.js';
import { prepareAction } from '@shared/actions.js';
import { dayOf, shortDay } from '@shared/dates.js';
import { askHost, downloads, HostControls, prepare } from './host.jsx';
import { read, write } from '../utils/storage.js';
import { localZone } from '../utils/format.js';

export const isDemo = true;
prepare();
const KEY = 'teamos.demo.v2'; const clone = (v) => JSON.parse(JSON.stringify(v)); const now = () => new Date().toISOString();
const oid = () => [...crypto.getRandomValues(new Uint8Array(12))].map((b) => b.toString(16).padStart(2, '0')).join('');
const files = new Map(); // file contents live in memory only
const bytes = (s) => new Blob([Uint8Array.from(s, (c) => c.charCodeAt(0))], { type: 'application/pdf' });

function fresh() {
  const d = buildDemoData(localZone);
  return { ...d, orgs: [d.organization], documents: d.documents, passwords: Object.fromEntries(d.users.map((u) => [u._id, DEMO_PASSWORD])), invites: [], ai: [], actions: [], made: dayOf(Date.now(), localZone) };
}
let db; try { db = JSON.parse(read(KEY)); } catch { db = null; }
if (!db || db.made !== dayOf(Date.now(), localZone)) { db = fresh(); if (!read('teamos.token')) { write('teamos.token', `demo:${demoId('a1', 1)}`); write('teamos.workspace', DEMO_WS); } }
db.documents = db.documents.filter((d) => { if (d.content) files.set(d._id, bytes(d.content)); return d.content; });
let saving; const persist = () => { clearTimeout(saving); saving = setTimeout(() => write(KEY, JSON.stringify(db)), 150); };

/* ---- a small event bus in place of Socket.IO ---- */
const sockets = new Set();
const push = (userId, event, payload) => setTimeout(() => sockets.forEach((s) => (userId === '*' || s.userId === userId) && s.fire(event, clone(payload))), 0);
export function openSocket(token) {
  const m = new Map(); const s = { userId: token.split(':')[1], fire: (e, p) => m.get(e)?.(p), on: (e, fn) => { m.set(e, fn); return s; }, emit: () => {}, disconnect: () => sockets.delete(s) };
  sockets.add(s); setTimeout(() => s.fire('connect'), 0); return s;
}
export async function saveFile(blob, name) {
  const d = await downloads();
  if (!d) throw new Error('Downloads are not available in this preview. They work in the installed app.');
  try { await d.save({ filename: name, data: blob }); } catch { throw new Error('The download was not completed.'); }
}

/* ---- helpers ---- */
class Fail extends Error { constructor(status, message, fields) { super(message); this.status = status; this.fields = fields; } }
const need = (v, field, message) => { if (!String(v ?? '').trim()) throw new Fail(400, message, { [field]: message }); };
const get = (list, id, what = 'Item') => { const x = list.find((i) => i._id === id); if (!x) throw new Fail(404, `${what} not found.`); return x; };
const manages = (u) => u.role === 'admin' || u.role === 'manager';
const allow = (ok, m = 'You do not have permission to do that.') => { if (!ok) throw new Fail(403, m); };
const base = (c) => ({ _id: oid(), organizationId: c.user.organizationId, workspaceId: c.ws?._id, createdBy: c.user._id, createdAt: now(), updatedAt: now() });
const here = (c, list) => list.filter((x) => x.workspaceId === c.ws._id);
const changed = (...entities) => push('*', 'data:changed', { entities });
const log = (c, summary, projectId = null, action = 'update') => { db.activity.unshift({ ...base(c), userId: c.user._id, action, summary, projectId }); changed('activity'); };
const notify = (c, ids, type, title, body, link) => [...new Set(ids)].filter((i) => i && i !== c.user._id).forEach((userId) => { if (db.users.find((u) => u._id === userId)?.notificationPrefs?.[type] === false) return; const n = { ...base(c), userId, type, title, body, link, read: false }; db.notifications.unshift(n); push(userId, 'notification:new', n); });
const people = (c) => db.users.filter((u) => u.organizationId === c.user.organizationId).map((u) => ({ ...u, active: u.active && (u.role === 'admin' || c.ws.members.includes(u._id)), online: u._id === c.user._id || ['a1'].includes(u._id.slice(2, 4)) && !u._id.endsWith('5') }));
const projectsOf = (c) => here(c, db.projects).filter((p) => manages(c.user) || p.members.includes(c.user._id) || p.managerId === c.user._id);
const tasksOf = (c) => { const ids = new Set(projectsOf(c).map((p) => p._id)); return here(c, db.tasks).filter((t) => ids.has(t.projectId)); };
const activityOf = (c) => { const ids = new Set(projectsOf(c).map((p) => p._id)); return here(c, db.activity).filter((a) => !a.projectId || manages(c.user) || ids.has(a.projectId)); };
const meetingsOf = (c) => { const ids = new Set(projectsOf(c).map((p) => p._id)); return here(c, db.meetings).filter((m) => manages(c.user) || m.participants.includes(c.user._id) || ids.has(m.projectId)); };
const channelsOf = (c) => here(c, db.channels).filter((x) => x.members.includes(c.user._id));
const nameOf = (id) => db.users.find((u) => u._id === id)?.name || 'nobody';
const data = (c) => { const members = people(c); const ch = channelsOf(c).filter((x) => x.type !== 'direct'); return { projects: projectsOf(c), tasks: tasksOf(c), members, activity: activityOf(c), meetings: meetingsOf(c), user: members.find((m) => m._id === c.user._id), today: c.today, tz: c.ws.timezone, discussions: db.messages.filter((m) => m.text && ch.some((x) => x._id === m.channelId)).sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)).slice(0, 40).map((m) => ({ channel: ch.find((x) => x._id === m.channelId).name, sender: nameOf(m.senderId), text: m.text, createdAt: m.createdAt })) }; };
const session = (u) => ({ user: u, organization: db.orgs.find((o) => o._id === u.organizationId) || null, workspaces: db.workspaces.filter((w) => w.organizationId === u.organizationId && (u.role === 'admin' || w.members.includes(u._id))) });
const sync = (c, sourceType, src, fields) => { const i = db.events.findIndex((e) => e.sourceId === src._id); if (!fields) { if (i >= 0) db.events.splice(i, 1); } else if (i >= 0) Object.assign(db.events[i], fields); else db.events.push({ ...base(c), description: '', allDay: false, date: null, start: null, end: null, projectId: null, participants: [], sourceType, sourceId: src._id, ...fields }); changed('events'); };
const syncTask = (c, t) => sync(c, 'task', t, t.dueDate && { title: t.title, category: 'task_deadline', allDay: true, date: t.dueDate, projectId: t.projectId, participants: t.assigneeId ? [t.assigneeId] : [] });
const syncProject = (c, p) => sync(c, 'project', p, { title: `${p.name} deadline`, category: 'project_deadline', allDay: true, date: p.endDate, projectId: p._id, participants: p.members });
const syncMeeting = (c, m) => sync(c, 'meeting', m, m.status !== 'cancelled' && { title: m.title, description: m.description, category: 'meeting', start: m.start, end: m.end, projectId: m.projectId, participants: m.participants });
const joinProject = (t) => { const p = db.projects.find((x) => x._id === t.projectId); if (t.assigneeId && p && !p.members.includes(t.assigneeId)) p.members.push(t.assigneeId); };
const slug = (n) => n.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '');
const password = (v, f = 'password') => { if (!/^(?=.*[a-zA-Z])(?=.*\d).{8,}$/.test(v || '')) { const m = 'Use at least 8 characters, with a letter and a number.'; throw new Fail(400, m, { [f]: m }); } };
const mail = (v) => { const e = String(v || '').trim().toLowerCase(); if (!/^\S+@\S+\.\S+$/.test(e)) throw new Fail(400, 'Enter a valid email address.', { email: 'Enter a valid email address.' }); return e; };

/* ---- operations also used by the assistant's approved actions ---- */
function createTask(c, b) {
  allow(manages(c.user), 'Only admins and managers can create tasks.'); need(b.title, 'title', 'Enter a task title.');
  const p = get(projectsOf(c), b.projectId, 'Project');
  const t = { description: '', status: 'todo', priority: 'medium', blockedReason: '', subtasks: [], ...b, assigneeId: b.assigneeId || null, dueDate: b.dueDate || null, comments: [], attachments: [], ...base(c), history: [{ _id: oid(), userId: c.user._id, field: 'created', from: '', to: '', at: now() }] };
  t.completedAt = t.status === 'completed' ? now() : null; db.tasks.unshift(t); joinProject(t); syncTask(c, t);
  log(c, `created "${t.title}"`, p._id); notify(c, [t.assigneeId], 'task_assigned', `New task in ${p.name}`, t.title, `/tasks?task=${t._id}`); changed('tasks', 'projects'); return t;
}
function updateTask(c, id, b) {
  const t = get(tasksOf(c), id, 'Task');
  if (!manages(c.user)) { allow(t.assigneeId === c.user._id, 'You can only update tasks that are assigned to you.'); allow(Object.keys(b).every((k) => ['status', 'blockedReason', 'subtasks'].includes(k)), 'Team members can update status and subtasks. Ask a manager to change the rest.'); }
  if (b.title !== undefined) need(b.title, 'title', 'Enter a task title.');
  const old = clone(t); Object.assign(t, b, { updatedAt: now() }); t.subtasks = t.subtasks.map((s) => ({ _id: s._id || oid(), title: s.title, done: s.done }));
  ['title', 'description', 'projectId', 'assigneeId', 'status', 'priority', 'dueDate'].filter((k) => (old[k] || '') !== (t[k] || '')).forEach((field) => {
    const show = (v) => (field === 'assigneeId' ? nameOf(v) : field === 'projectId' ? db.projects.find((p) => p._id === v)?.name : field === 'description' ? '' : v || '');
    t.history.push({ _id: oid(), userId: c.user._id, field, from: show(old[field]), to: show(t[field]), at: now() });
    if (field === 'status') { t.completedAt = t.status === 'completed' ? now() : null; if (t.status !== 'blocked') t.blockedReason = ''; log(c, t.status === 'completed' ? `completed "${t.title}"` : `moved "${t.title}" to ${LABELS[t.status]}`, t.projectId); }
    if (field === 'assigneeId') { log(c, t.assigneeId ? `assigned "${t.title}" to ${nameOf(t.assigneeId)}` : `unassigned "${t.title}"`, t.projectId); notify(c, [t.assigneeId], 'task_assigned', 'A task was assigned to you', t.title, `/tasks?task=${t._id}`); }
    if (field === 'dueDate') log(c, `changed the deadline of "${t.title}" to ${shortDay(t.dueDate)}`, t.projectId);
  });
  joinProject(t); syncTask(c, t); changed('tasks', 'projects'); return t;
}
function createMeeting(c, b) {
  allow(manages(c.user), 'Only admins and managers can schedule meetings.'); need(b.title, 'title', 'Enter a meeting title.');
  if (Date.parse(b.end) <= Date.parse(b.start)) throw new Fail(400, 'The meeting must end after it starts.', { end: 'The meeting must end after it starts.' });
  const m = { description: '', agenda: '', location: '', notes: '', summary: '', decisions: [], actionItems: [], status: 'scheduled', reminderMinutes: 15, ...b, projectId: b.projectId || null, participants: [...new Set([...(b.participants || []), c.user._id])], ...base(c) };
  db.meetings.push(m); syncMeeting(c, m); log(c, `scheduled "${m.title}"`, m.projectId); notify(c, m.participants, 'meeting', 'Meeting scheduled', m.title, `/meetings/${m._id}`); changed('meetings'); return m;
}
function post(c, channel, senderId, b) {
  const m = { ...base(c), createdBy: senderId, channelId: channel._id, senderId, text: (b.text || '').trim(), attachments: b.attachments || [], mentions: b.mentions || [], replyTo: b.replyTo || null };
  db.messages.push(m); channel.lastMessageAt = m.createdAt; const out = view(m); channel.members.forEach((u) => push(u, 'message:new', out)); persist(); return out;
}
const view = (m) => { const r = m.replyTo && db.messages.find((x) => x._id === m.replyTo); return { ...m, attachments: m.attachments.map((id) => db.documents.find((d) => d._id === id)).filter(Boolean), replyTo: r ? { _id: r._id, text: r.text, senderId: r.senderId } : null }; };
const REPLIES = ['Thanks, I will take a look.', 'Got it. I will update the task when it is done.', 'Sounds good to me.', 'Sure, give me ten minutes.'];
let replyN = 0;
/** Sample colleagues answer direct messages, to show live delivery and typing. */
function sampleReply(c, channel) {
  const other = channel.members.find((u) => u !== c.user._id); if (channel.type !== 'direct' || !other?.startsWith('d0a1')) return;
  setTimeout(() => push(c.user._id, 'typing', { channelId: channel._id, userId: other }), 900);
  setTimeout(() => post(c, channel, other, { text: REPLIES[replyN++ % REPLIES.length] }), 2700);
}
const checkEvent = (b) => { need(b.title, 'title', 'Enter an event title.'); if (b.allDay ? !b.date : !b.start || !b.end) throw new Fail(400, 'Choose when the event takes place.'); if (!b.allDay && Date.parse(b.end) <= Date.parse(b.start)) throw new Fail(400, 'The event must end after it starts.', { end: 'The event must end after it starts.' }); };

/* ---- routes: [method, pattern, handler(context, body, query, ...ids)] ---- */
const R = [];
const on = (method, path, fn, open) => R.push({ method, re: new RegExp(`^${path.replace(/:\w+/g, '([^/]+)')}$`), fn, open });

on('post', '/auth/login', (_c, b) => { const u = db.users.find((x) => x.email === String(b.email).trim().toLowerCase() && x.active); if (!u || db.passwords[u._id] !== b.password) throw new Fail(401, 'The email or password is not correct.'); return { token: `demo:${u._id}`, ...session(u) }; }, true);
on('post', '/auth/register', (_c, b) => { need(b.name, 'name', 'Enter your full name.'); const email = mail(b.email); password(b.password); if (b.password !== b.confirmPassword) throw new Fail(400, 'The passwords do not match.', { confirmPassword: 'The passwords do not match.' }); if (db.users.some((u) => u.email === email)) throw new Fail(409, 'An account with this email already exists.', { email: 'An account with this email already exists.' }); const u = { _id: oid(), name: b.name, email, title: '', color: '#9bd770', role: 'admin', organizationId: null, active: true, notificationPrefs: { ...DEFAULT_NOTIFICATION_PREFS }, createdAt: now() }; db.users.push(u); db.passwords[u._id] = b.password; return { token: `demo:${u._id}`, ...session(u) }; }, true);
on('post', '/auth/forgot-password', (_c, b) => { mail(b.email); return { message: 'If that email has an account, a reset link is on its way. (The demo does not send email.)' }; }, true);
on('post', '/auth/reset-password', () => { throw new Fail(400, 'This reset link is not valid any more. Please ask for a new one.'); }, true);
on('get', '/auth/invites/:t', () => { throw new Fail(404, 'Invitation links work in the installed app.'); }, true);
on('get', '/auth/me', (c) => session(c.user));
on('put', '/auth/profile', (c, b) => { need(b.name, 'name', 'Enter your name.'); Object.assign(c.user, { name: b.name, title: b.title, color: b.color }); changed('members'); return session(c.user); });
on('put', '/auth/preferences', (c, b) => { Object.assign(c.user.notificationPrefs, b); return session(c.user); });
on('put', '/auth/password', (c, b) => { if (db.passwords[c.user._id] !== b.currentPassword) throw new Fail(400, 'Your current password is not correct.', { currentPassword: 'Your current password is not correct.' }); password(b.newPassword, 'newPassword'); db.passwords[c.user._id] = b.newPassword; return {}; });
on('post', '/workspaces', (c, b) => { allow(c.user.role === 'admin'); if (!c.user.organizationId) { need(b.organizationName, 'organizationName', 'Enter your organization name.'); } need(b.name, 'name', 'Enter a workspace name.'); if (!c.user.organizationId) { const o = { _id: oid(), name: b.organizationName }; db.orgs.push(o); c.user.organizationId = o._id; } const w = { _id: oid(), name: b.name, description: b.description, timezone: b.timezone || localZone, members: [c.user._id], organizationId: c.user.organizationId, createdBy: c.user._id }; db.workspaces.push(w); db.channels.push({ ...base({ ...c, ws: w }), type: 'group', name: 'general', members: [c.user._id], projectId: null, reads: [], lastMessageAt: now() }); return { workspace: w, ...session(c.user) }; });
on('put', '/workspaces/current', (c, b) => { allow(c.user.role === 'admin'); need(b.name, 'name', 'Enter a workspace name.'); try { new Intl.DateTimeFormat('en', { timeZone: b.timezone }); } catch { throw new Fail(400, 'Choose a valid time zone.', { timezone: 'Choose a valid time zone.' }); } Object.assign(c.ws, { name: b.name, description: b.description, timezone: b.timezone }); db.orgs.find((o) => o._id === c.user.organizationId).name = b.organizationName; changed('tasks', 'projects'); return session(c.user); });
on('get', '/members', people);
on('put', '/members/:id', (c, b, _q, id) => { allow(c.user.role === 'admin'); Object.assign(get(db.users, id), b); changed('members'); return {}; });
on('delete', '/members/:id', (c, _b, _q, id) => { allow(c.user.role === 'admin'); get(db.users, id).active = false; db.workspaces.forEach((w) => { w.members = w.members.filter((m) => m !== id); }); db.projects.forEach((p) => { p.members = p.members.filter((m) => m !== id); if (p.managerId === id) p.managerId = c.user._id; }); db.channels.forEach((x) => { if (x.type !== 'direct') x.members = x.members.filter((m) => m !== id); }); db.tasks.forEach((t) => { if (t.assigneeId === id && t.status !== 'completed') t.assigneeId = null; }); changed('members', 'tasks', 'projects'); return {}; });
on('get', '/invites', (c) => here(c, db.invites));
on('post', '/invites', (c, b) => { allow(c.user.role === 'admin'); const rows = b.invites.map((i) => ({ email: mail(i.email), role: i.role })); changed('members'); return rows.map(({ email, role }) => { if (db.users.some((u) => u.email === email && u.active)) return { email, status: 'already_member' }; const link = `https://your-teamos-address/invite/${oid()}`; db.invites = db.invites.filter((i) => i.email !== email); db.invites.push({ ...base(c), email, role, link, expiresAt: new Date(Date.now() + 7 * 864e5).toISOString() }); return { email, status: 'invited', link }; }); });
on('delete', '/invites/:id', (_c, _b, _q, id) => { db.invites = db.invites.filter((i) => i._id !== id); return {}; });
on('get', '/dashboard', (c) => { const d = data(c); return buildDashboard({ ...d, userId: c.user._id }); });
on('get', '/reports', (c, _b, q) => buildReport({ ...data(c), ...q }));
on('get', '/activity', (c, _b, q) => activityOf(c).filter((a) => !q.projectId || a.projectId === q.projectId).slice(0, 40));
on('get', '/search', (c, _b, { q }) => { const hit = (...s) => s.some((x) => (x || '').toLowerCase().includes(q.toLowerCase())); return { projects: projectsOf(c).filter((p) => hit(p.name)).slice(0, 5), tasks: tasksOf(c).filter((t) => hit(t.title, t.description)).slice(0, 8), documents: docsOf(c).filter((d) => !d.channelId && hit(d.name, d.description)).slice(0, 5), people: people(c).filter((p) => p.active && hit(p.name)) }; });

const withStats = (c, p) => ({ ...p, stats: projectStats(p, db.tasks, c.today) });
const checkProject = (b) => { need(b.name, 'name', 'Enter a project name.'); need(b.startDate, 'startDate', 'Choose a valid date.'); need(b.endDate, 'endDate', 'Choose a valid date.'); if (b.endDate < b.startDate) throw new Fail(400, 'The end date must be on or after the start date.', { endDate: 'The end date must be on or after the start date.' }); };
on('get', '/projects', (c) => projectsOf(c).map((p) => withStats(c, p)));
on('get', '/projects/:id', (c, _b, _q, id) => withStats(c, get(projectsOf(c), id, 'Project')));
on('post', '/projects', (c, b) => { allow(manages(c.user)); checkProject(b); const p = { ...b, managerId: b.managerId || c.user._id, ...base(c) }; p.members = [...new Set([...b.members, p.managerId])]; db.projects.push(p); db.channels.push({ ...base(c), type: 'project', name: slug(p.name), projectId: p._id, members: p.members, reads: [], lastMessageAt: now() }); syncProject(c, p); log(c, `created the project "${p.name}"`, p._id); changed('projects', 'channels'); return p; });
on('put', '/projects/:id', (c, b, _q, id) => { allow(manages(c.user)); checkProject(b); const p = get(projectsOf(c), id, 'Project'); const end = p.endDate; Object.assign(p, b); p.members = [...new Set([...b.members, p.managerId])]; const ch = db.channels.find((x) => x.projectId === id && x.type === 'project'); if (ch) Object.assign(ch, { name: slug(p.name), members: p.members }); syncProject(c, p); if (end !== p.endDate) notify(c, p.members, 'project_deadline', 'Project deadline changed', `${p.name} is now due ${shortDay(p.endDate)}`, `/projects/${id}`); log(c, `updated the project "${p.name}"`, id); changed('projects', 'channels'); return p; });
on('delete', '/projects/:id', (c, _b, _q, id) => { allow(manages(c.user)); const p = get(projectsOf(c), id, 'Project'); const ids = new Set(db.tasks.filter((t) => t.projectId === id).map((t) => t._id)); db.meetings.forEach((m) => { if (m.projectId === id) m.projectId = null; }); db.events = db.events.filter((e) => e.sourceId !== id && !ids.has(e.sourceId)); db.events.forEach((e) => { if (e.projectId === id) e.projectId = null; }); db.tasks = db.tasks.filter((t) => t.projectId !== id); db.projects = db.projects.filter((x) => x !== p); db.channels = db.channels.filter((x) => x.projectId !== id); db.documents = db.documents.filter((d) => d.projectId !== id); log(c, `deleted the project "${p.name}"`); changed('projects', 'tasks', 'events', 'channels', 'documents'); return {}; });

on('get', '/tasks', (c, _b, q) => tasksOf(c).filter((t) => (!q.projectId || t.projectId === q.projectId) && (!q.overdue || isOverdue(t, c.today))));
on('get', '/tasks/:id', (c, _b, _q, id) => get(tasksOf(c), id, 'Task'));
on('post', '/tasks', createTask);
on('put', '/tasks/:id', (c, b, _q, id) => updateTask(c, id, b));
on('delete', '/tasks/:id', (c, _b, _q, id) => { allow(manages(c.user)); const t = get(tasksOf(c), id, 'Task'); db.tasks = db.tasks.filter((x) => x !== t); db.events = db.events.filter((e) => e.sourceId !== id); log(c, `deleted "${t.title}"`, t.projectId); changed('tasks', 'projects', 'events'); return {}; });
on('post', '/tasks/:id/comments', (c, b, _q, id) => { const t = get(tasksOf(c), id, 'Task'); t.comments.push({ _id: oid(), userId: c.user._id, text: b.text.trim(), createdAt: now() }); notify(c, [t.assigneeId, t.createdBy], 'task_comment', `${c.user.name} commented`, `${t.title}: ${b.text}`, `/tasks?task=${id}`); changed('tasks'); return t; });
on('delete', '/tasks/:id/comments/:cid', (c, _b, _q, id, cid) => { const t = get(tasksOf(c), id, 'Task'); t.comments = t.comments.filter((x) => x._id !== cid); changed('tasks'); return t; });

on('get', '/channels', (c) => channelsOf(c).map((x) => { const list = db.messages.filter((m) => m.channelId === x._id); const at = x.reads.find((r) => r.userId === c.user._id)?.lastReadAt || ''; return { ...x, unread: list.filter((m) => m.senderId !== c.user._id && Date.parse(m.createdAt) > (Date.parse(at) || 0)).length, last: list.at(-1) || null }; }).sort((a, b) => Date.parse(b.lastMessageAt) - Date.parse(a.lastMessageAt)));
on('post', '/channels', (c, b) => { const members = [...new Set([...b.members, c.user._id])]; if (b.type === 'direct') { if (members.length !== 2) throw new Fail(400, 'Choose one person to message.'); const old = here(c, db.channels).find((x) => x.type === 'direct' && members.every((m) => x.members.includes(m))); if (old) return old; } else need(b.name, 'name', 'Give the group a name.'); const x = { ...base(c), type: b.type, name: b.type === 'direct' ? '' : b.name, members, projectId: null, reads: [], lastMessageAt: now() }; db.channels.push(x); members.forEach((m) => push(m, 'channels:changed', {})); return x; });
on('put', '/channels/:id', (c, b, _q, id) => { need(b.name, 'name', 'Give the group a name.'); const x = get(channelsOf(c), id); x.name = b.name; x.members = [...new Set([...b.members, c.user._id])]; push('*', 'channels:changed', {}); return x; });
on('post', '/channels/:id/read', (c, _b, _q, id) => { const x = get(channelsOf(c), id); x.reads = [...x.reads.filter((r) => r.userId !== c.user._id), { userId: c.user._id, lastReadAt: now() }]; push(c.user._id, 'channels:changed', {}); return {}; });
on('get', '/messages', (c, _b, q) => { get(channelsOf(c), q.channelId, 'Conversation'); return db.messages.filter((m) => m.channelId === q.channelId && (!q.before || Date.parse(m.createdAt) < Date.parse(q.before)) && (!q.q || m.text.toLowerCase().includes(q.q.toLowerCase()))).slice(-50).map(view); });
on('post', '/messages', (c, b) => { const x = get(channelsOf(c), b.channelId, 'Conversation'); if (!b.text?.trim() && !b.attachments?.length) throw new Fail(400, 'Write a message or attach a file.'); const m = post(c, x, c.user._id, b); if (x.type === 'project') log(c, `sent a message in #${x.name}`, x.projectId); notify(c, m.mentions, 'mention', `${c.user.name} mentioned you`, m.text, `/messenger/${x._id}`); if (x.type === 'direct') notify(c, x.members, 'message', c.user.name, m.text || 'Sent a file', `/messenger/${x._id}`); sampleReply(c, x); return m; });

on('get', '/events', (c, _b, q) => { const ids = new Set(projectsOf(c).map((p) => p._id)); return here(c, db.events).filter((e) => (e.category === 'personal' ? e.createdBy === c.user._id : manages(c.user) || ids.has(e.projectId) || e.participants.includes(c.user._id) || (!e.projectId && e.category !== 'meeting')) && (!q.projectId || e.projectId === q.projectId) && (!q.memberId || e.participants.includes(q.memberId)) && (!q.from || (e.allDay ? e.date >= q.from.slice(0, 10) && e.date <= q.to.slice(0, 10) : e.start < q.to && e.end > q.from))).sort((a, b) => (a.start || '').localeCompare(b.start || '')); });
on('post', '/events', (c, b) => { checkEvent(b); const e = { ...b, projectId: b.projectId || null, participants: b.category === 'personal' ? [c.user._id] : b.participants, sourceType: null, sourceId: null, ...base(c) }; db.events.push(e); if (e.category !== 'personal') { log(c, `added "${e.title}" to the calendar`, e.projectId); notify(c, e.participants, 'meeting', 'Event invitation', e.title, '/calendar'); } changed('events'); return e; });
on('put', '/events/:id', (c, b, _q, id) => { checkEvent(b); const e = get(here(c, db.events), id, 'Event'); allow(manages(c.user) || e.createdBy === c.user._id); Object.assign(e, b, { projectId: b.projectId || null }); changed('events'); return e; });
on('delete', '/events/:id', (c, _b, _q, id) => { const e = get(here(c, db.events), id, 'Event'); allow(manages(c.user) || e.createdBy === c.user._id); db.events = db.events.filter((x) => x !== e); changed('events'); return {}; });
on('get', '/meetings', (c) => [...meetingsOf(c)].sort((a, b) => Date.parse(b.start) - Date.parse(a.start)));
on('get', '/meetings/:id', (c, _b, _q, id) => get(meetingsOf(c), id, 'Meeting'));
on('post', '/meetings', createMeeting);
on('put', '/meetings/:id', (c, b, _q, id) => { allow(manages(c.user)); const m = get(meetingsOf(c), id, 'Meeting'); if (Date.parse(b.end ?? m.end) <= Date.parse(b.start ?? m.start)) throw new Fail(400, 'The meeting must end after it starts.', { end: 'The meeting must end after it starts.' }); Object.assign(m, b); if ('projectId' in b) m.projectId = b.projectId || null; syncMeeting(c, m); changed('meetings'); return m; });
on('delete', '/meetings/:id', (c, _b, _q, id) => { allow(manages(c.user)); db.meetings = db.meetings.filter((m) => m._id !== id); db.events = db.events.filter((e) => e.sourceId !== id); changed('meetings', 'events'); return {}; });
on('post', '/meetings/:id/tasks', (c, b, _q, id) => { const m = get(meetingsOf(c), id, 'Meeting'); b.items.forEach((i) => { const a = m.actionItems.find((x) => x._id === i.itemId); if (!a || a.taskId) return; const t = createTask(c, { title: i.title, projectId: b.projectId, assigneeId: i.assigneeId, dueDate: i.dueDate, description: `From the meeting "${m.title}".` }); Object.assign(a, { title: i.title, assigneeId: i.assigneeId || null, dueDate: i.dueDate || null, taskId: t._id }); }); changed('meetings'); return m; });

const docsOf = (c) => { const ch = new Set(channelsOf(c).map((x) => x._id)); const ids = new Set(projectsOf(c).map((p) => p._id)); return here(c, db.documents).filter((d) => (d.channelId ? ch.has(d.channelId) : !d.projectId || ids.has(d.projectId))).map(({ content, ...d }) => d); };
on('get', '/documents', (c, _b, q) => docsOf(c).filter((d) => (q.taskId ? d.taskId === q.taskId : !d.channelId) && (!q.projectId || d.projectId === q.projectId)).sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)));
on('post', '/documents', (c, form) => { const file = form.get('file'); const extension = file.name.split('.').pop().toLowerCase(); if (!ALLOWED_EXTENSIONS.includes(extension)) throw new Fail(400, 'Only PDF, DOCX, XLSX, PNG and JPG files are supported.'); if (file.size > MAX_FILE_MB * 1048576) throw new Fail(400, `Files can be up to ${MAX_FILE_MB} MB.`); const task = form.get('taskId') && get(tasksOf(c), form.get('taskId'), 'Task'); const d = { ...base(c), name: file.name, extension, mimeType: file.type, size: file.size, description: form.get('description') || '', projectId: task ? task.projectId : form.get('projectId') || null, taskId: task?._id || null, channelId: form.get('channelId') || null }; files.set(d._id, file); db.documents.push(d); if (task) { task.attachments.push(d._id); changed('tasks'); } if (!d.channelId) log(c, `uploaded "${d.name}"`, d.projectId); changed('documents'); return d; });
on('put', '/documents/:id', (c, b, _q, id) => { const d = get(db.documents, id, 'Document'); d.description = b.description; if (!d.taskId) d.projectId = b.projectId || null; changed('documents'); return d; });
on('delete', '/documents/:id', (_c, _b, _q, id) => { db.documents = db.documents.filter((d) => d._id !== id); files.delete(id); db.tasks.forEach((t) => { t.attachments = t.attachments.filter((a) => a !== id); }); changed('documents', 'tasks'); return {}; });
on('get', '/documents/:id/download', (c, _b, _q, id) => { get(docsOf(c), id, 'Document'); return files.get(id); });

const notesOf = (c) => here(c, db.notifications).filter((n) => n.userId === c.user._id);
on('get', '/notifications', (c) => ({ items: notesOf(c).slice(0, 60), unread: notesOf(c).filter((n) => !n.read).length }));
on('put', '/notifications/read-all', (c) => { notesOf(c).forEach((n) => { n.read = true; }); return {}; });
on('put', '/notifications/:id', (c, b, _q, id) => { get(notesOf(c), id).read = b.read; return {}; });

const aiOf = (c) => here(c, db.ai).filter((m) => m.createdBy === c.user._id);
const aiView = (m) => ({ ...m, actions: m.actions.map((id) => db.actions.find((a) => a._id === id)) });
on('get', '/ai/history', (c) => ({ engine: 'demo', messages: aiOf(c).map(aiView) }));
on('delete', '/ai/history', (c) => { const mine = new Set(aiOf(c)); db.ai = db.ai.filter((m) => !mine.has(m)); return {}; });
on('post', '/ai/insights', (c) => ({ text: insightText(data(c)), engine: 'built-in' }));
on('post', '/ai/chat', async (c, b) => {
  const d = data(c); let engine = 'assistant'; let r = await askHost(b.message, d, aiOf(c));
  if (!r) { engine = 'built-in'; r = answerQuestion(b.message, d); await new Promise((ok) => { setTimeout(ok, 350); }); }
  let { text } = r; const actions = [];
  try { (r.proposals || []).forEach((p) => actions.push({ ...base(c), type: p.type, status: 'pending', result: '', ...prepareAction(p.type, p.params || p, d) })); } catch (e) { text = e.message; actions.length = 0; }
  db.actions.push(...actions); const q = { ...base(c), role: 'user', content: b.message, actions: [] }; const a = { ...base(c), role: 'assistant', content: text, engine, actions: actions.map((x) => x._id) }; db.ai.push(q, a);
  return { question: q, reply: aiView(a) };
});
const decide = (approve) => (c, _b, _q, id) => {
  const a = get(db.actions, id, 'Proposal'); if (a.status !== 'pending') throw new Fail(400, 'You have already answered this proposal.'); a.status = approve ? 'approved' : 'rejected'; if (!approve) return a; const p = a.params;
  try { if (a.type === 'create_task') { createTask(c, p); a.result = 'Task created.'; } else if (a.type === 'assign_task') { updateTask(c, p.taskId, { assigneeId: p.assigneeId }); a.result = 'Task assigned.'; } else if (a.type === 'update_task_status') { updateTask(c, p.taskId, { status: p.status }); a.result = 'Status updated.'; } else { createMeeting(c, { title: p.title, agenda: p.agenda, start: p.start, end: new Date(Date.parse(p.start) + p.minutes * 6e4).toISOString(), participants: p.participants, projectId: p.projectId }); a.result = 'Meeting scheduled.'; } } catch (e) { a.status = 'failed'; a.result = e.message; }
  return a;
};
on('post', '/ai/actions/:id/approve', decide(true)); on('post', '/ai/actions/:id/reject', decide(false));
on('post', '/ai/summarize', (c, b) => { const m = get(meetingsOf(c), b.meetingId, 'Meeting'); const r = analyseNotes(m.notes, people(c).filter((p) => p.active)); Object.assign(m, { summary: r.summary, decisions: r.decisions, actionItems: [...m.actionItems.filter((a) => a.taskId), ...r.actionItems.map((a) => ({ _id: oid(), taskId: null, ...a }))] }); return { meeting: m, engine: 'built-in' }; });

/** Axios adapter: same request in, same response out, no network. */
export async function adapter(config) {
  const respond = (status, body) => { const response = { data: body, status, statusText: '', headers: {}, config }; if (status < 300) return response; throw Object.assign(new Error('demo'), { response, config }); };
  await new Promise((r) => { setTimeout(r, 40); });
  try {
    const id = String(config.headers.get('Authorization') || '').split(':')[1]; const user = db.users.find((u) => u._id === id && u.active);
    const ws = user && db.workspaces.find((w) => w._id === config.headers.get('X-Workspace-Id') && w.organizationId === user.organizationId);
    const body = typeof config.data === 'string' ? JSON.parse(config.data) : config.data || {}; const q = config.params || {};
    for (const r of R) {
      const m = r.method === config.method && config.url.match(r.re); if (!m) continue;
      if (!r.open && !user) return respond(401, { message: 'Please log in to continue.' });
      if (!r.open && !ws && !/^\/(auth|workspaces$)/.test(config.url)) return respond(400, { message: 'Choose a workspace first.' });
      const out = await r.fn({ user, ws, today: ws && dayOf(Date.now(), ws.timezone) }, body, q, ...m.slice(1)); persist();
      return respond(200, out instanceof Blob ? out : clone(out ?? {}));
    }
    return respond(404, { message: 'That address does not exist.' });
  } catch (e) { if (e.response) throw e; if (!e.status) console.error(e); return respond(e.status || 500, { message: e.status ? e.message : 'Something went wrong. Please try again.', fields: e.fields }); }
}

export function DemoBar({ user, apply, home }) {
  const id = user._id; const go = (next) => { const u = db.users.find((x) => x._id === next); persist(); apply({ token: `demo:${next}`, ...clone(session(u)) }); home(); };
  const sample = db.users.filter((u) => u.organizationId === DEMO_ORG && u.active); const btn = 'h-8 rounded-lg px-2 text-sm hover:bg-hover';
  return <div className="flex min-h-10 shrink-0 flex-wrap items-center gap-x-3 border-b bg-side px-4 py-1 text-sm text-sub"><span className="text-ink">Live demo</span><span className="max-md:hidden">Sample data, saved only in this browser.</span><label className="ml-auto flex items-center gap-2">View as<select aria-label="View the demo as" value={id} onChange={(e) => go(e.target.value)} className="h-8 rounded-lg border border-line2 bg-card px-2 text-ink">{!sample.some((u) => u._id === id) && <option value={id}>Your account</option>}{sample.map((u) => <option key={u._id} value={u._id}>{u.name} ({LABELS[u.role]})</option>)}</select></label><button className={btn} onClick={() => { db = fresh(); db.documents.forEach((d) => files.set(d._id, bytes(d.content))); go(demoId('a1', 1)); changed('tasks', 'projects', 'members', 'meetings', 'events', 'channels', 'documents', 'activity'); }}>Reset</button><HostControls /></div>;
}
