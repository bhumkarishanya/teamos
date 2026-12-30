import { Event } from '../models/index.js';
import { inWorkspace, stamp, assertMembers, findProject, canManage, visibleProjectIds } from './accessService.js';
import { notify } from './notificationService.js';
import { changed } from './realtime.js';
import { logActivity } from './activityService.js';
import { forbidden, notFound, badRequest } from '../utils/errors.js';
import { same } from '../utils/plain.js';

/** Creates, updates or removes the calendar entry that mirrors a task, project or meeting. */
export async function syncEvent(ctx, sourceType, source, fields) {
  const key = { sourceType, sourceId: source._id, ...inWorkspace(ctx) };
  if (!fields) await Event.deleteOne(key);
  else {
    const existing = await Event.findOne(key);
    if (existing) {
      if (fields.start && +existing.start !== +fields.start) existing.reminded = false;
      existing.set(fields); await existing.save();
    } else await Event.create({ ...stamp(ctx), ...fields, sourceType, sourceId: source._id });
  }
  changed(ctx.ws._id, 'events');
}
export const syncTask = (ctx, t) => syncEvent(ctx, 'task', t, t.dueDate ? { title: t.title, category: 'task_deadline', allDay: true, date: t.dueDate, projectId: t.projectId, participants: t.assigneeId ? [t.assigneeId] : [] } : null);
export const syncProject = (ctx, p) => syncEvent(ctx, 'project', p, p.endDate ? { title: `${p.name} deadline`, category: 'project_deadline', allDay: true, date: p.endDate, projectId: p._id, participants: p.members } : null);
export const syncMeeting = (ctx, m) => syncEvent(ctx, 'meeting', m, m.status === 'cancelled' ? null : { title: m.title, description: m.description, category: 'meeting', start: m.start, end: m.end, projectId: m.projectId, participants: m.participants, reminderMinutes: m.reminderMinutes });

const visibility = async (ctx) => {
  const own = { category: 'personal', createdBy: ctx.user._id };
  if (canManage(ctx.user)) return { $or: [{ category: { $ne: 'personal' } }, own] };
  return { $or: [own, { category: { $ne: 'personal' }, $or: [{ projectId: null, category: { $ne: 'meeting' } }, { projectId: { $in: await visibleProjectIds(ctx) } }, { participants: ctx.user._id }] }] };
};
export async function listEvents(ctx, { from, to, projectId, memberId, category }) {
  const and = [await visibility(ctx)];
  if (from && to) and.push({ $or: [{ date: { $gte: from.slice(0, 10), $lte: to.slice(0, 10) } }, { start: { $lt: new Date(to) }, end: { $gt: new Date(from) } }] });
  if (projectId) and.push({ projectId });
  if (memberId) and.push({ participants: memberId });
  if (category) and.push({ category });
  return Event.find({ ...inWorkspace(ctx), $and: and }).sort({ start: 1, date: 1 }).limit(2000).lean();
}

const own = async (ctx, id) => {
  const ev = await Event.findOne({ _id: id, ...inWorkspace(ctx) });
  if (!ev || (ev.category === 'personal' && !same(ev.createdBy, ctx.user._id))) throw notFound('Event');
  if (ev.sourceType) throw badRequest(`This entry follows its ${ev.sourceType}. Change the ${ev.sourceType} and the calendar updates itself.`);
  if (!same(ev.createdBy, ctx.user._id) && !canManage(ctx.user)) throw forbidden('Only the organiser or a manager can change this event.');
  return ev;
};
export async function createEvent(ctx, data) {
  if (data.projectId) await findProject(ctx, data.projectId);
  data.participants = data.category === 'personal' ? [String(ctx.user._id)] : await assertMembers(ctx, [...data.participants, ctx.user._id]);
  const ev = await Event.create({ ...stamp(ctx), ...data });
  if (ev.category !== 'personal') {
    await logActivity(ctx, { action: 'event_created', entityType: 'event', entityId: ev._id, summary: `added "${ev.title}" to the calendar`, projectId: ev.projectId });
    await notify({ ws: ctx.ws, actorId: ctx.user._id, userIds: ev.participants, type: 'meeting', title: 'Event invitation', body: ev.title, link: '/calendar' });
  }
  changed(ctx.ws._id, 'events');
  return ev;
}
export async function updateEvent(ctx, id, data) {
  const ev = await own(ctx, id);
  if (data.projectId) await findProject(ctx, data.projectId);
  data.participants = data.category === 'personal' ? [String(ev.createdBy)] : await assertMembers(ctx, data.participants);
  if (data.start && +new Date(data.start) !== +ev.start) ev.reminded = false;
  ev.set(data); await ev.save();
  changed(ctx.ws._id, 'events');
  return ev;
}
export async function deleteEvent(ctx, id) { const ev = await own(ctx, id); await ev.deleteOne(); changed(ctx.ws._id, 'events'); }
