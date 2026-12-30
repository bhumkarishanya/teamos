import { Meeting, Event } from '../models/index.js';
import { inWorkspace, stamp, assertMembers, requireManage, canManage, findProject, visibleProjectIds } from './accessService.js';
import { syncMeeting } from './calendarService.js';
import { notify } from './notificationService.js';
import { logActivity } from './activityService.js';
import { createTask } from './taskService.js';
import { changed } from './realtime.js';
import { notFound, badRequest } from '../utils/errors.js';

const visible = async (ctx) => (canManage(ctx.user) ? {} : { $or: [{ participants: ctx.user._id }, { createdBy: ctx.user._id }, { projectId: { $in: await visibleProjectIds(ctx) } }] });
export const listMeetings = async (ctx) => Meeting.find({ ...inWorkspace(ctx), ...(await visible(ctx)) }).sort({ start: -1 }).limit(500).lean();
export async function findMeeting(ctx, id) {
  const m = await Meeting.findOne({ _id: id, ...inWorkspace(ctx), ...(await visible(ctx)) });
  if (!m) throw notFound('Meeting');
  return m;
}
const when = (ctx, m) => new Date(m.start).toLocaleString('en-GB', { timeZone: ctx.ws.timezone, weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

export async function createMeeting(ctx, data) {
  requireManage(ctx, 'Only admins and managers can schedule meetings.');
  if (data.projectId) await findProject(ctx, data.projectId);
  const participants = await assertMembers(ctx, [...data.participants, ctx.user._id]);
  const m = await Meeting.create({ ...stamp(ctx), ...data, participants });
  await syncMeeting(ctx, m);
  await logActivity(ctx, { action: 'meeting_scheduled', entityType: 'meeting', entityId: m._id, summary: `scheduled "${m.title}"`, projectId: m.projectId });
  await notify({ ws: ctx.ws, actorId: ctx.user._id, userIds: participants, type: 'meeting', title: 'Meeting scheduled', body: `${m.title}, ${when(ctx, m)}`, link: `/meetings/${m._id}` });
  changed(ctx.ws._id, 'meetings');
  return m;
}
export async function updateMeeting(ctx, id, data) {
  requireManage(ctx, 'Only admins and managers can edit meetings.');
  const m = await findMeeting(ctx, id);
  if (data.projectId) await findProject(ctx, data.projectId);
  if (data.participants) data.participants = await assertMembers(ctx, data.participants);
  const oldStart = +m.start; const oldStatus = m.status;
  m.set(data);
  if (m.end <= m.start) throw badRequest('The meeting must end after it starts.');
  await m.save();
  await syncMeeting(ctx, m);
  const moved = oldStart !== +m.start;
  const cancelled = oldStatus !== 'cancelled' && m.status === 'cancelled';
  if (moved || cancelled) await notify({ ws: ctx.ws, actorId: ctx.user._id, userIds: m.participants, type: 'meeting', title: cancelled ? 'Meeting cancelled' : 'Meeting moved', body: `${m.title}, ${when(ctx, m)}`, link: `/meetings/${m._id}` });
  changed(ctx.ws._id, 'meetings');
  return m;
}
export async function deleteMeeting(ctx, id) {
  requireManage(ctx, 'Only admins and managers can delete meetings.');
  const m = await findMeeting(ctx, id);
  await Promise.all([m.deleteOne(), Event.deleteOne({ sourceType: 'meeting', sourceId: m._id })]);
  changed(ctx.ws._id, 'meetings', 'events');
}
/** Turns the action items a manager ticked into tasks. Nothing calls this without that confirmation. */
export async function createTasksFromActionItems(ctx, id, items, projectId) {
  requireManage(ctx, 'Only admins and managers can create tasks.');
  const m = await findMeeting(ctx, id);
  for (const chosen of items) {
    const item = m.actionItems.id(chosen.itemId);
    if (!item || item.taskId) continue;
    const task = await createTask(ctx, { title: chosen.title, projectId, assigneeId: chosen.assigneeId || null, dueDate: chosen.dueDate || null, priority: 'medium', status: 'todo', description: `From the meeting "${m.title}".`, subtasks: [] });
    item.set({ title: chosen.title, assigneeId: chosen.assigneeId || null, dueDate: chosen.dueDate || null, taskId: task._id });
  }
  await m.save();
  changed(ctx.ws._id, 'meetings');
  return m;
}
