import { Task, Project, Event, Document } from '../models/index.js';
import { inWorkspace, stamp, findProject, findTask, assertMembers, canManage, requireManage, visibleProjectIds } from './accessService.js';
import { syncTask } from './calendarService.js';
import { notify } from './notificationService.js';
import { logActivity } from './activityService.js';
import { changed } from './realtime.js';
import { badRequest, forbidden } from '../utils/errors.js';
import { same, escapeRegex } from '../utils/plain.js';
import { LABELS } from '../../shared/constants.js';
import { shortDay, dayOf } from '../../shared/dates.js';
import { User } from '../models/index.js';

const link = (t) => `/tasks?task=${t._id}`;
const nameOf = async (id) => (id ? (await User.findById(id).select('name').lean())?.name || 'Former member' : 'nobody');

export async function listTasks(ctx, q = {}) {
  const visible = await visibleProjectIds(ctx);
  const filter = { ...inWorkspace(ctx), projectId: { $in: visible } };
  if (q.projectId) { await findProject(ctx, q.projectId); filter.projectId = q.projectId; }
  if (q.status) filter.status = q.status;
  if (q.priority) filter.priority = q.priority;
  if (q.assigneeId) filter.assigneeId = q.assigneeId === 'none' ? null : q.assigneeId;
  if (q.q) filter.title = { $regex: escapeRegex(q.q), $options: 'i' };
  if (q.dueFrom || q.dueTo) filter.dueDate = { ...(q.dueFrom && { $gte: q.dueFrom }), ...(q.dueTo && { $lte: q.dueTo }) };
  if (q.overdue) { filter.dueDate = { $lt: dayOf(Date.now(), ctx.ws.timezone), $ne: null }; filter.status = { $ne: 'completed' }; }
  return Task.find(filter).sort({ createdAt: -1 }).limit(2000).lean();
}

/** Assigning someone to a task brings them into the project, so that they can open it. */
async function addToProject(projectId, userId) { if (userId) await Project.updateOne({ _id: projectId }, { $addToSet: { members: userId } }); }

export async function createTask(ctx, data) {
  requireManage(ctx, 'Only admins and managers can create tasks.');
  const project = await findProject(ctx, data.projectId);
  if (data.assigneeId) await assertMembers(ctx, [data.assigneeId]);
  const task = await Task.create({
    ...stamp(ctx), ...data, completedAt: data.status === 'completed' ? new Date() : null,
    history: [{ userId: ctx.user._id, field: 'created', from: '', to: '' }],
  });
  await addToProject(project._id, task.assigneeId);
  await syncTask(ctx, task);
  await logActivity(ctx, { action: 'task_created', entityType: 'task', entityId: task._id, summary: `created "${task.title}"`, projectId: project._id });
  await notify({ ws: ctx.ws, actorId: ctx.user._id, userIds: [task.assigneeId], type: 'task_assigned', title: `New task in ${project.name}`, body: task.title, link: link(task) });
  changed(ctx.ws._id, 'tasks', 'projects');
  return task;
}

const MEMBER_FIELDS = ['status', 'blockedReason', 'subtasks'];
const TRACKED = ['title', 'description', 'projectId', 'assigneeId', 'status', 'priority', 'dueDate'];

export async function updateTask(ctx, id, patch) {
  const task = await findTask(ctx, id);
  const wanted = Object.keys(patch).filter((k) => patch[k] !== undefined);
  if (!canManage(ctx.user)) {
    if (!same(task.assigneeId, ctx.user._id)) throw forbidden('You can only update tasks that are assigned to you.');
    if (wanted.some((k) => !MEMBER_FIELDS.includes(k))) throw forbidden('Team members can update status and subtasks. Ask a manager to change the rest.');
  }
  if (patch.projectId && !same(patch.projectId, task.projectId)) await findProject(ctx, patch.projectId);
  if (patch.assigneeId && !same(patch.assigneeId, task.assigneeId)) await assertMembers(ctx, [patch.assigneeId]);

  const before = Object.fromEntries(TRACKED.map((k) => [k, task[k] == null ? '' : String(task[k])]));
  wanted.forEach((k) => { task[k] = patch[k]; });
  const diffs = TRACKED.filter((k) => before[k] !== (task[k] == null ? '' : String(task[k])));
  for (const field of diffs) {
    const now = task[field] == null ? '' : String(task[field]);
    const names = field === 'assigneeId' ? [await nameOf(before[field]), await nameOf(now)] : field === 'description' ? ['', ''] : field === 'projectId' ? ['', (await Project.findById(now).select('name').lean()).name] : [before[field], now];
    task.history.push({ userId: ctx.user._id, field, from: names[0], to: names[1] });
  }
  const statusChanged = diffs.includes('status');
  if (statusChanged) {
    task.completedAt = task.status === 'completed' ? new Date() : null;
    if (task.status !== 'blocked') task.blockedReason = '';
  }
  await task.save();

  if (diffs.includes('assigneeId') || diffs.includes('projectId')) await addToProject(task.projectId, task.assigneeId);
  if (['title', 'dueDate', 'assigneeId', 'projectId'].some((k) => diffs.includes(k))) await syncTask(ctx, task);
  const log = (action, summary) => logActivity(ctx, { action, summary, entityType: 'task', entityId: task._id, projectId: task.projectId });
  if (statusChanged) await log(task.status === 'completed' ? 'task_completed' : 'task_updated', task.status === 'completed' ? `completed "${task.title}"` : `moved "${task.title}" to ${LABELS[task.status]}`);
  if (diffs.includes('assigneeId')) {
    await log('task_assigned', task.assigneeId ? `assigned "${task.title}" to ${await nameOf(task.assigneeId)}` : `unassigned "${task.title}"`);
    await notify({ ws: ctx.ws, actorId: ctx.user._id, userIds: [task.assigneeId], type: 'task_assigned', title: 'A task was assigned to you', body: task.title, link: link(task) });
  }
  if (diffs.includes('dueDate')) await log('task_updated', `changed the deadline of "${task.title}" to ${shortDay(task.dueDate)}`);
  changed(ctx.ws._id, 'tasks', 'projects');
  return task;
}

export async function deleteTask(ctx, id) {
  requireManage(ctx, 'Only admins and managers can delete tasks.');
  const task = await findTask(ctx, id);
  await Promise.all([task.deleteOne(), Event.deleteOne({ sourceType: 'task', sourceId: task._id }), Document.updateMany({ taskId: task._id }, { taskId: null })]);
  await logActivity(ctx, { action: 'task_deleted', entityType: 'task', entityId: task._id, summary: `deleted "${task.title}"`, projectId: task.projectId });
  changed(ctx.ws._id, 'tasks', 'projects', 'events');
}

export async function addComment(ctx, id, text) {
  const task = await findTask(ctx, id);
  task.comments.push({ userId: ctx.user._id, text });
  await task.save();
  await notify({ ws: ctx.ws, actorId: ctx.user._id, userIds: [task.assigneeId, task.createdBy], type: 'task_comment', title: `${ctx.user.name} commented`, body: `${task.title}: ${text}`, link: link(task) });
  changed(ctx.ws._id, 'tasks');
  return task;
}
export async function deleteComment(ctx, id, commentId) {
  const task = await findTask(ctx, id);
  const c = task.comments.id(commentId);
  if (!c) throw badRequest('That comment no longer exists.');
  if (!same(c.userId, ctx.user._id) && ctx.user.role !== 'admin') throw forbidden('You can only delete your own comments.');
  c.deleteOne(); await task.save();
  changed(ctx.ws._id, 'tasks');
  return task;
}
