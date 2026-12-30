import { Channel, Message, Document } from '../models/index.js';
import { inWorkspace, stamp, findChannel, assertMembers } from './accessService.js';
import { notify } from './notificationService.js';
import { logActivity } from './activityService.js';
import { emitToUsers } from './realtime.js';
import { badRequest, forbidden } from '../utils/errors.js';
import { same, escapeRegex } from '../utils/plain.js';

const ids = (c) => c.members.map(String);

export async function listChannels(ctx) {
  const channels = await Channel.find({ ...inWorkspace(ctx), members: ctx.user._id }).sort({ lastMessageAt: -1 }).lean();
  return Promise.all(channels.map(async (c) => {
    const lastReadAt = c.reads.find((r) => same(r.userId, ctx.user._id))?.lastReadAt || new Date(0);
    const [unread, last] = await Promise.all([
      Message.countDocuments({ channelId: c._id, createdAt: { $gt: lastReadAt }, senderId: { $ne: ctx.user._id } }),
      Message.findOne({ channelId: c._id }).sort({ createdAt: -1 }).select('text senderId createdAt attachments').lean(),
    ]);
    const { reads, directKey, ...rest } = c;
    return { ...rest, unread, last };
  }));
}
export async function createChannel(ctx, { type, name, members }) {
  const all = await assertMembers(ctx, [...members, ctx.user._id]);
  if (type === 'direct') {
    if (all.length !== 2) throw badRequest('Choose one person to message.');
    const directKey = [...all].sort().join(':');
    const existing = await Channel.findOne({ ...inWorkspace(ctx), directKey });
    if (existing) return existing;
    const c = await Channel.create({ ...stamp(ctx), type, members: all, directKey });
    emitToUsers(all, 'channels:changed', {});
    return c;
  }
  if (!name) throw badRequest('Give the group a name.', { name: 'Give the group a name.' });
  const c = await Channel.create({ ...stamp(ctx), type: 'group', name, members: all });
  emitToUsers(all, 'channels:changed', {});
  return c;
}
export async function updateChannel(ctx, id, { name, members }) {
  const c = await findChannel(ctx, id);
  if (c.type !== 'group') throw badRequest('Only group conversations can be edited here.');
  if (!same(c.createdBy, ctx.user._id) && ctx.user.role !== 'admin') throw forbidden('Only the person who made this group or an admin can edit it.');
  const before = ids(c);
  c.name = name; c.members = await assertMembers(ctx, [...members, ctx.user._id]);
  await c.save();
  emitToUsers([...new Set([...before, ...ids(c)])], 'channels:changed', {});
  return c;
}
export async function markRead(ctx, id) {
  const c = await findChannel(ctx, id);
  await Channel.updateOne({ _id: c._id }, { $pull: { reads: { userId: ctx.user._id } } }, { timestamps: false });
  await Channel.updateOne({ _id: c._id }, { $push: { reads: { userId: ctx.user._id, lastReadAt: new Date() } } }, { timestamps: false });
}

export async function listMessages(ctx, { channelId, before, q, limit = 50 }) {
  const c = await findChannel(ctx, channelId);
  const filter = { ...inWorkspace(ctx), channelId: c._id };
  if (before) filter.createdAt = { $lt: new Date(before) };
  if (q) filter.text = { $regex: escapeRegex(q), $options: 'i' };
  const rows = await Message.find(filter).sort({ createdAt: -1 }).limit(limit).populate(POPULATE).lean();
  return rows.reverse();
}
const POPULATE = [{ path: 'attachments', select: 'name extension size mimeType' }, { path: 'replyTo', select: 'text senderId' }];

export async function sendMessage(ctx, { channelId, text, attachments = [], mentions = [], replyTo = null }) {
  const c = await findChannel(ctx, channelId);
  if (!text && !attachments.length) throw badRequest('Write a message or attach a file.');
  if (attachments.length) {
    const n = await Document.countDocuments({ _id: { $in: attachments }, ...inWorkspace(ctx), channelId: c._id, createdBy: ctx.user._id });
    if (n !== attachments.length) throw badRequest('One of the attachments is not available.');
  }
  if (replyTo && !(await Message.exists({ _id: replyTo, channelId: c._id }))) replyTo = null;
  const members = ids(c);
  const valid = mentions.filter((m) => members.includes(m));
  const created = await Message.create({ ...stamp(ctx), channelId: c._id, senderId: ctx.user._id, text, attachments, mentions: valid, replyTo });
  c.lastMessageAt = created.createdAt; await c.save();
  await markRead(ctx, c._id);
  const message = await Message.findById(created._id).populate(POPULATE).lean();
  emitToUsers(members, 'message:new', message);

  const where = c.type === 'direct' ? '' : ` in ${c.type === 'project' ? '#' : ''}${c.name}`;
  const link = `/messenger/${c._id}`;
  await notify({ ws: ctx.ws, actorId: ctx.user._id, userIds: valid, type: 'mention', title: `${ctx.user.name} mentioned you${where}`, body: text, link });
  if (c.type === 'direct') await notify({ ws: ctx.ws, actorId: ctx.user._id, userIds: members, type: 'message', title: ctx.user.name, body: text || 'Sent a file', link });
  if (c.type === 'project') await logActivity(ctx, { action: 'message', entityType: 'channel', entityId: c._id, summary: `sent a message in #${c.name}`, projectId: c.projectId });
  return message;
}
export const recentDiscussions = async (ctx, limit = 40, projectId) => {
  const channels = await Channel.find({ ...inWorkspace(ctx), members: ctx.user._id, type: { $ne: 'direct' }, ...(projectId && { projectId }) }).select('name projectId').lean();
  const rows = await Message.find({ channelId: { $in: channels.map((c) => c._id) }, text: { $ne: '' } }).sort({ createdAt: -1 }).limit(limit).populate('senderId', 'name').lean();
  return rows.map((m) => ({ channel: channels.find((c) => same(c._id, m.channelId)).name, sender: m.senderId?.name || 'Former member', text: m.text, createdAt: m.createdAt }));
};
