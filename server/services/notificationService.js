import { Notification, User } from '../models/index.js';
import { emitToUsers } from './realtime.js';
import { same } from '../utils/plain.js';

/** Creates and pushes one notification per person, respecting their preferences and skipping the actor. */
export async function notify({ ws, actorId, userIds, type, title, body = '', link = '/' }) {
  const ids = [...new Set(userIds.filter(Boolean).map(String))].filter((id) => !actorId || !same(id, actorId));
  if (!ids.length) return;
  const users = await User.find({ _id: { $in: ids }, organizationId: ws.organizationId, active: true }).select('notificationPrefs').lean();
  const wanted = users.filter((u) => u.notificationPrefs?.[type] !== false);
  if (!wanted.length) return;
  const docs = await Notification.insertMany(wanted.map((u) => ({
    organizationId: ws.organizationId, workspaceId: ws._id, createdBy: actorId || u._id, userId: u._id, type, title, body: body.slice(0, 200), link,
  })));
  docs.forEach((d) => emitToUsers([String(d.userId)], 'notification:new', d));
}
