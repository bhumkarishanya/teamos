// The "Launch Studio" sample workspace. Dates are relative to the day it is created,
// so the sample always looks current. Used by `npm run seed` and by the browser demo.
import { addDays, dayOf, zonedToIso } from './dates.js';
import { DEFAULT_NOTIFICATION_PREFS } from './constants.js';
import { samplePdf } from './samplePdf.js';

export const DEMO_PASSWORD = 'Demo@1234';
/** Stable 24-character hex ids, valid as MongoDB ObjectIds. */
export const demoId = (kind, n) => `d0${kind}${String(n).padStart(20, '0')}`;
const U = (n) => demoId('a1', n); const P = (n) => demoId('b1', n); const T = (n) => demoId('c1', n);
const CH = (n) => demoId('d1', n); const MT = (n) => demoId('e1', n);
export const DEMO_ORG = demoId('01', 1);
export const DEMO_WS = demoId('02', 1);

export function buildDemoData(tz = 'Asia/Kolkata', now = Date.now()) {
  const today = dayOf(now, tz);
  const day = (n) => addDays(today, n);
  const ago = (h) => new Date(now - h * 3600000).toISOString();
  /** A clock time in the workspace time zone, n days from today. */
  const at = (n, hh, mm = 0) => zonedToIso(day(n), `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`, tz);
  const base = (by, h) => ({ organizationId: DEMO_ORG, workspaceId: DEMO_WS, createdBy: by, createdAt: ago(h), updatedAt: ago(Math.min(h, 5)) });

  const users = [
    ['Ishanya Bhumkar', 'admin', 'admin', 'Founder', '#5eead4'],
    ['Rohan Mehta', 'manager', 'manager', 'Project manager', '#5cc8e8'],
    ['Priya Nair', 'frontend', 'member', 'Frontend developer', '#f0b75e'],
    ['Arjun Verma', 'backend', 'member', 'Backend developer', '#b0a6ff'],
    ['Meera Iyer', 'designer', 'member', 'UI/UX designer', '#f59a86'],
  ].map(([name, mail, role, title, color], i) => ({
    _id: U(i + 1), name, email: `${mail}@launchstudio.demo`, role, title, color, active: true,
    organizationId: DEMO_ORG, notificationPrefs: { ...DEFAULT_NOTIFICATION_PREFS }, createdAt: ago(1400), updatedAt: ago(1400),
  }));
  const everyone = users.map((u) => u._id);

  const project = (n, name, description, managerId, members, s, e, priority, status) => ({ _id: P(n), name, description, managerId, members, startDate: day(s), endDate: day(e), priority, status, ...base(U(1), -s * 24) });
  const projects = [
    project(1, 'Website Development', 'New marketing site and customer portal with sign-in, billing and a self-serve help centre.', U(2), everyone, -34, 12, 'high', 'active'),
    project(2, 'Mobile Application', 'iOS and Android companion app: task updates, chat and push notifications on the go.', U(2), [U(2), U(3), U(4), U(5)], -18, 48, 'medium', 'active'),
    project(3, 'Marketing Campaign', 'Launch campaign for the spring release across email, social and partner channels.', U(1), [U(1), U(2), U(5)], -6, 27, 'medium', 'planning'),
  ];

  let n = 0;
  const task = (p, title, who, status, priority, due, extra = {}) => {
    n += 1;
    const created = extra.created ?? 200 + n * 11;
    const doneH = extra.done;
    const creator = p === 3 ? U(1) : U(2);
    return {
      _id: T(n), title, description: extra.description || '', projectId: P(p), assigneeId: who ? U(who) : null, status, priority,
      dueDate: due === null ? null : day(due), completedAt: status === 'completed' ? ago(doneH) : null, blockedReason: extra.blocked || '',
      subtasks: (extra.sub || []).map(([t, done], i) => ({ _id: demoId('c2', n * 100 + i), title: t, done })),
      comments: (extra.comments || []).map(([u, text, h], i) => ({ _id: demoId('c3', n * 100 + i), userId: U(u), text, createdAt: ago(h) })),
      attachments: [],
      history: [{ _id: demoId('c4', n * 100), userId: creator, field: 'created', from: '', to: '', at: ago(created) },
        ...(status !== 'todo' ? [{ _id: demoId('c4', n * 100 + 1), userId: who ? U(who) : creator, field: 'status', from: 'todo', to: status, at: ago(doneH ?? Math.max(3, created / 6)) }] : [])],
      ...base(creator, created),
    };
  };
  const tasks = [
    task(1, 'Build the login page', 3, 'completed', 'high', -3, { done: 4, description: 'Email and password sign-in with inline validation and a forgot-password link.', sub: [['Form layout', true], ['Validation messages', true], ['Connect to the auth API', true]], comments: [[2, 'Tested on mobile and desktop, looks good.', 3]] }),
    task(1, 'Design system and components', 5, 'completed', 'high', -12, { done: 290 }),
    task(1, 'Database schema for customers', 4, 'completed', 'high', -10, { done: 250 }),
    task(1, 'Homepage layout', 3, 'completed', 'medium', -6, { done: 150 }),
    task(1, 'Pricing page copy', 1, 'completed', 'low', -1, { done: 28 }),
    task(1, 'Payment gateway API integration', 4, 'in_progress', 'urgent', -2, { description: 'Create orders, handle webhooks and record the payment result against the invoice.', sub: [['Create order endpoint', true], ['Webhook signature check', false], ['Refund flow', false]], comments: [[4, 'The sandbox keeps rejecting webhook signatures. I have raised a ticket with the provider.', 20], [2, 'Thanks. This holds up checkout testing, so please post an update by this evening.', 18]] }),
    task(1, 'Checkout end-to-end testing', 3, 'blocked', 'high', 2, { blocked: 'waiting for the payment gateway API', description: 'Cover success, failure and timeout paths.' }),
    task(1, 'Customer portal dashboard', 3, 'in_progress', 'high', 3, { sub: [['Invoices list', true], ['Usage chart', false]] }),
    task(1, 'Accessibility review of all pages', 5, 'in_review', 'medium', 1),
    task(1, 'SEO metadata and sitemap', 3, 'todo', 'low', 8),
    task(1, 'Production deployment checklist', 4, 'todo', 'high', 9, { sub: [['Backups', false], ['Monitoring', false], ['Rollback plan', false]] }),
    task(2, 'User research interviews', 5, 'completed', 'medium', -8, { done: 200 }),
    task(2, 'App navigation prototype', 5, 'completed', 'high', -1, { done: 30 }),
    task(2, 'Push notification service', 4, 'in_progress', 'high', 5),
    task(2, 'Offline task sync', 4, 'todo', 'high', 14, { description: 'Queue edits made without a connection and merge them when the app is back online.' }),
    task(2, 'Chat screen UI', 3, 'todo', 'medium', 10),
    task(2, 'App icon and splash screen', 5, 'in_progress', 'low', 6),
    task(2, 'App store listings', null, 'todo', 'low', 32),
    task(3, 'Campaign brief', 1, 'completed', 'high', -2, { done: 52, created: 120 }),
    task(3, 'Social media calendar', 5, 'todo', 'medium', 4, { created: 96 }),
    task(3, 'Email launch sequence', 2, 'in_progress', 'medium', 6, { created: 90, sub: [['Teaser', true], ['Launch day', false], ['Follow-up', false]] }),
    task(3, 'Partner outreach list', 2, 'todo', 'low', -1, { created: 80 }),
    task(1, 'Finalise pricing tiers', 1, 'in_progress', 'high', 1, { created: 70, description: 'Confirm the three plans and the annual discount before billing is configured.' }),
    task(3, 'Approve launch announcement', 1, 'todo', 'medium', 5, { created: 60 }),
  ];

  const channel = (i, type, name, members, projectId = null, h = 2) => ({ _id: CH(i), type, name, members, projectId, reads: members.map((u) => ({ userId: u, lastReadAt: ago(u === U(1) ? 5 : 1) })), lastMessageAt: ago(h), ...base(U(1), 800) });
  const channels = [
    channel(1, 'group', 'general', everyone, null, 2),
    channel(2, 'project', 'website-development', everyone, P(1), 1),
    channel(3, 'project', 'mobile-application', projects[1].members, P(2), 26),
    channel(4, 'project', 'marketing-campaign', projects[2].members, P(3), 30),
    channel(5, 'direct', '', [U(1), U(2)], null, 3),
    channel(6, 'direct', '', [U(3), U(4)], null, 7),
  ];
  let mi = 0;
  const msg = (c, u, text, h, replyTo = null) => { mi += 1; return { _id: demoId('f1', mi), channelId: CH(c), senderId: U(u), text, attachments: [], mentions: [], replyTo, ...base(U(u), h), updatedAt: ago(h) }; };
  const messages = [
    msg(1, 1, 'Good morning everyone. The website goes live in under two weeks, so please keep your tasks up to date.', 27),
    msg(1, 5, 'Accessibility review is nearly finished. I will share the list of fixes today.', 25),
    msg(1, 2, 'Great. Sprint planning is on the calendar, and the agenda is in the invite.', 2),
    msg(2, 4, 'The payment sandbox is still rejecting webhook signatures. I have a ticket open with the provider.', 20),
    msg(2, 3, 'Checkout testing is blocked until that is fixed. I will continue with the customer portal in the meantime.', 19),
    msg(2, 2, 'Agreed. Arjun, can we use recorded webhook events to test the rest of the flow today?', 18),
    msg(2, 4, 'Yes, that works. I will set up the recorded events and share the steps here.', 6),
    msg(2, 3, 'The login page is done and merged.', 4),
    msg(2, 4, 'Recorded events are ready. The order endpoint passes, and refunds are next.', 1),
    msg(3, 5, 'The navigation prototype is approved. Five tabs, with chat in the centre.', 30),
    msg(3, 4, 'I have started on push notifications. Android first, then iOS.', 26),
    msg(4, 1, 'The campaign brief is final. Main message: one workspace for every task and conversation.', 50),
    msg(4, 2, 'I am drafting the teaser email now.', 30),
    msg(5, 2, 'The payment integration is the main risk to the launch date. Can we review it in tomorrow\'s meeting?', 4),
    msg(5, 1, 'Yes, please add it to the agenda.', 3.5),
    msg(5, 2, 'Added. I also moved partner outreach down the list for now.', 3),
    msg(6, 3, 'Could you review my portal pull request when you have a minute?', 8),
    msg(6, 4, 'Will do after lunch.', 7),
  ];
  messages[5].replyTo = messages[3]._id;

  const meeting = (i, title, start, mins, participants, projectId, status, extra = {}) => ({
    _id: MT(i), title, start, end: new Date(Date.parse(start) + mins * 60000).toISOString(), participants, projectId, status,
    description: '', agenda: '', location: '', notes: '', summary: '', decisions: [], actionItems: [], reminderMinutes: 15, ...base(U(2), 60), ...extra,
  });
  const meetings = [
    meeting(1, 'Sprint planning', at(1, 10, 30), 60, everyone, P(1), 'scheduled', { description: 'Plan the final sprint before the website launch.', agenda: '1. Payment integration status\n2. Checkout testing plan\n3. Launch checklist owners', location: 'https://meet.example.com/sprint' }),
    meeting(2, 'Mobile design review', at(2, 15), 45, [U(2), U(3), U(5)], P(2), 'scheduled', { agenda: 'App icon options\nChat screen layout' }),
    meeting(3, 'Campaign check-in', at(5, 11), 30, [U(1), U(2), U(5)], P(3), 'scheduled'),
    meeting(4, 'Website weekly sync', at(-1, 11), 45, everyone, P(1), 'completed', {
      agenda: 'Progress, blockers, launch date',
      notes: 'Login page is finished and will be merged today.\nPayment webhooks are failing in the sandbox.\nDecided to keep the launch date and test with recorded webhook events.\nAgreed to move the blog section to a later release.\nArjun will prepare the rollback plan before the deployment.\nMeera needs to send the accessibility fixes list to Priya.',
    }),
  ];

  const events = [];
  const ev = (o) => events.push({ _id: demoId('e2', events.length + 1), description: '', allDay: false, date: null, start: null, end: null, projectId: null, participants: [], sourceType: null, sourceId: null, reminderMinutes: 0, reminded: false, ...base(U(2), 60), ...o });
  meetings.forEach((m) => ev({ title: m.title, category: 'meeting', start: m.start, end: m.end, projectId: m.projectId, participants: m.participants, sourceType: 'meeting', sourceId: m._id, reminderMinutes: 15 }));
  projects.forEach((p) => ev({ title: `${p.name} deadline`, category: 'project_deadline', allDay: true, date: p.endDate, projectId: p._id, participants: p.members, sourceType: 'project', sourceId: p._id }));
  tasks.filter((t) => t.dueDate).forEach((t) => ev({ title: t.title, category: 'task_deadline', allDay: true, date: t.dueDate, projectId: t.projectId, participants: t.assigneeId ? [t.assigneeId] : [], sourceType: 'task', sourceId: t._id }));
  ev({ title: 'Team lunch', category: 'team', start: at(3, 13), end: at(3, 14, 30), participants: everyone, createdBy: U(1), description: 'Celebrating the design system release.' });
  ev({ title: 'Demo day', category: 'team', start: at(8, 16), end: at(8, 17), participants: everyone, createdBy: U(1) });
  ev({ title: 'Prepare investor update', category: 'personal', start: at(1, 16), end: at(1, 17), participants: [U(1)], createdBy: U(1), reminderMinutes: 30 });

  let ai = 0;
  const act = (u, action, entityType, entityId, summary, projectId, h) => { ai += 1; return { _id: demoId('a2', ai), userId: U(u), action, entityType, entityId, summary, projectId, ...base(U(u), h), updatedAt: ago(h) }; };
  const activity = [
    act(4, 'message', 'channel', CH(2), 'sent a message in #website-development', P(1), 1),
    act(3, 'task_completed', 'task', T(1), 'completed "Build the login page"', P(1), 4),
    act(2, 'meeting_scheduled', 'meeting', MT(1), 'scheduled "Sprint planning"', P(1), 6),
    act(2, 'task_assigned', 'task', T(9), 'assigned "Accessibility review of all pages" to Meera Iyer', P(1), 9),
    act(3, 'task_updated', 'task', T(7), 'moved "Checkout end-to-end testing" to Blocked', P(1), 19),
    act(1, 'task_completed', 'task', T(5), 'completed "Pricing page copy"', P(1), 28),
    act(5, 'task_completed', 'task', T(13), 'completed "App navigation prototype"', P(2), 30),
    act(1, 'task_completed', 'task', T(19), 'completed "Campaign brief"', P(3), 52),
    act(1, 'task_created', 'task', T(20), 'created "Social media calendar"', P(3), 96),
    act(1, 'project_created', 'project', P(3), 'created the project "Marketing Campaign"', P(3), 144),
  ];

  let ni = 0;
  const note = (u, type, title, body, link, h, read = false) => { ni += 1; return { _id: demoId('a3', ni), userId: U(u), type, title, body, link, read, ...base(U(2), h) }; };
  const notifications = [
    note(1, 'task_overdue', 'Task overdue', '"Payment gateway API integration" was due two days ago', `/tasks?task=${T(6)}`, 3),
    note(1, 'message', 'Rohan Mehta', 'Added. I also moved partner outreach down the list for now.', `/messenger/${CH(5)}`, 3),
    note(1, 'meeting', 'Meeting scheduled', 'Sprint planning, tomorrow at 10:30', `/meetings/${MT(1)}`, 6),
    note(1, 'task_comment', 'New comment', 'Rohan commented on "Build the login page"', `/tasks?task=${T(1)}`, 27, true),
    note(2, 'task_overdue', 'Task overdue', '"Partner outreach list" was due yesterday', `/tasks?task=${T(22)}`, 5),
    note(3, 'task_assigned', 'New task', 'Rohan assigned you "Customer portal dashboard"', `/tasks?task=${T(8)}`, 20),
    note(4, 'task_overdue', 'Task overdue', '"Payment gateway API integration" was due two days ago', `/tasks?task=${T(6)}`, 3),
    note(4, 'task_comment', 'New comment', 'Rohan commented on "Payment gateway API integration"', `/tasks?task=${T(6)}`, 18),
    note(5, 'task_due_soon', 'Due tomorrow', '"Accessibility review of all pages"', `/tasks?task=${T(9)}`, 2),
  ];

  /** `content` is the file itself; it is written to storage, not to the database. */
  const doc = (i, u, name, description, projectId, h, lines) => {
    const content = samplePdf(name.replace('.pdf', ''), lines);
    return { _id: demoId('f2', i), name, extension: 'pdf', mimeType: 'application/pdf', size: content.length, description, projectId, taskId: null, channelId: null, content, ...base(U(u), h) };
  };
  const documents = [
    doc(1, 2, 'Website launch plan.pdf', 'Milestones and owners for the go-live', P(1), 210, ['Go-live: see the project deadline in TeamOS', 'Owner: Rohan Mehta', '', '1. Payment gateway integration', '2. Checkout testing', '3. Accessibility fixes', '4. Production deployment']),
    doc(2, 5, 'Design system guide.pdf', 'Colours, type and component rules', P(1), 288, ['Spacing follows a 4 px grid.', 'Primary actions use the mint accent.', 'Every component has a keyboard state.']),
    doc(3, 1, 'Campaign brief.pdf', 'Audience, message and channels', P(3), 52, ['Audience: small product teams', 'Message: one workspace for every task and conversation', 'Channels: email, social, partners']),
    doc(4, 1, 'Team handbook.pdf', 'Working hours, leave and tools', null, 900, ['Core hours: 10:00 to 17:00', 'Stand-up: in the general channel', 'Leave: ask your manager a week ahead']),
  ];

  return {
    organization: { _id: DEMO_ORG, name: 'Launch Studio', createdBy: U(1), createdAt: ago(1500), updatedAt: ago(1500) },
    workspaces: [{ _id: DEMO_WS, name: 'Launch Studio HQ', description: 'Product, design and engineering', timezone: tz, members: everyone, organizationId: DEMO_ORG, createdBy: U(1), createdAt: ago(1500), updatedAt: ago(1500) }],
    users, projects, tasks, channels, messages, meetings, events, activity, notifications, documents,
  };
}
