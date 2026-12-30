// Creates (or resets) the "Launch Studio" sample organization. Touches no other data.
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import fs from 'node:fs';
import { connectDb } from '../config/db.js';
import { env } from '../config/env.js';
import * as M from '../models/index.js';
import { removeUploads, uploadPath } from '../middleware/upload.js';
import { buildDemoData, DEMO_ORG, DEMO_PASSWORD } from '../../shared/demoData.js';

if (env.production && !process.argv.includes('--force')) { console.error('This adds accounts with a public password. To run it in production anyway: npm run seed -- --force'); process.exit(1); }
await connectDb();
const zone = process.env.SEED_TIMEZONE || Intl.DateTimeFormat().resolvedOptions().timeZone;
const d = buildDemoData(zone);
const org = { organizationId: DEMO_ORG };
await removeUploads(await M.Document.find(org).select('+storedName').lean());
await M.Organization.deleteOne({ _id: DEMO_ORG });
for (const model of [M.User, M.Workspace, M.Project, M.Task, M.Channel, M.Message, M.Event, M.Meeting, M.Document, M.Notification, M.ActivityLog, M.Invite, M.AiMessage, M.AiAction]) await model.deleteMany(org);
await M.User.deleteMany({ email: { $in: d.users.map((u) => u.email) } });

const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 12);
const add = (model, rows) => model.insertMany(rows, { timestamps: false });
await add(M.Organization, [d.organization]);
await add(M.User, d.users.map((u) => ({ ...u, passwordHash })));
await add(M.Workspace, d.workspaces);
await add(M.Project, d.projects);
// The sample already contains these reminders, so the scheduler must not send them again.
await add(M.Task, d.tasks.map((t) => ({ ...t, dueSoonNotifiedFor: t.dueDate, overdueNotifiedFor: t.dueDate })));
await add(M.Channel, d.channels.map((c) => (c.type === 'direct' ? { ...c, directKey: [...c.members].sort().join(':') } : c)));
await add(M.Message, d.messages);
await add(M.Meeting, d.meetings);
await add(M.Event, d.events);
await add(M.Document, d.documents.map(({ content, ...doc }) => {
  const storedName = `demo-${doc._id}.pdf`;
  fs.writeFileSync(uploadPath(storedName), content, 'latin1');
  return { ...doc, storedName };
}));
await add(M.ActivityLog, d.activity);
await add(M.Notification, d.notifications);
console.log(`\n"Launch Studio" is ready (${d.projects.length} projects, ${d.tasks.length} tasks). Log in with:\n${d.users.map((u) => `  ${u.email.padEnd(32)} ${DEMO_PASSWORD}   ${u.role} (${u.name})`).join('\n')}\n`);
await mongoose.disconnect();
