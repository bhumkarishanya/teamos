import { Project, Task, Channel, Message, Event, Meeting, Document } from '../models/index.js';
import { inWorkspace, stamp, findProject, assertMembers, requireManage, projectFilter } from './accessService.js';
import { syncProject } from './calendarService.js';
import { notify } from './notificationService.js';
import { logActivity } from './activityService.js';
import { changed, emitToUsers } from './realtime.js';
import { removeUploads } from '../middleware/upload.js';
import { projectStats } from '../../shared/metrics.js';
import { dayOf, shortDay } from '../../shared/dates.js';
import { plain } from '../utils/plain.js';

export const slug = (name) => name.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '').slice(0, 60) || 'project';

export async function listProjects(ctx) {
  const projects = plain(await Project.find(projectFilter(ctx)).sort({ createdAt: 1 }).lean());
  const tasks = plain(await Task.find({ ...inWorkspace(ctx), projectId: { $in: projects.map((p) => p._id) } }).lean());
  const today = dayOf(Date.now(), ctx.ws.timezone);
  return projects.map((p) => ({ ...p, stats: projectStats(p, tasks, today) }));
}
const team = (ctx, data) => assertMembers(ctx, [...(data.members || []), data.managerId]);

export async function createProject(ctx, data) {
  requireManage(ctx, 'Only admins and managers can create projects.');
  data.managerId ||= String(ctx.user._id);
  const members = await team(ctx, data);
  const project = await Project.create({ ...stamp(ctx), ...data, members });
  await Channel.create({ ...stamp(ctx), type: 'project', name: slug(project.name), projectId: project._id, members, reads: [] });
  await syncProject(ctx, project);
  await logActivity(ctx, { action: 'project_created', entityType: 'project', entityId: project._id, summary: `created the project "${project.name}"`, projectId: project._id });
  changed(ctx.ws._id, 'projects', 'channels');
  return project;
}
export async function updateProject(ctx, id, data) {
  requireManage(ctx, 'Only admins and managers can edit projects.');
  const project = await findProject(ctx, id);
  const oldEnd = project.endDate; const oldStatus = project.status;
  data.members = await team(ctx, { members: data.members ?? project.members, managerId: data.managerId ?? project.managerId });
  project.set(data); await project.save();
  await Channel.updateOne({ projectId: project._id, type: 'project' }, { name: slug(project.name), members: project.members });
  await syncProject(ctx, project);
  if (oldEnd !== project.endDate) {
    await notify({ ws: ctx.ws, actorId: ctx.user._id, userIds: project.members, type: 'project_deadline', title: 'Project deadline changed', body: `${project.name} is now due ${shortDay(project.endDate)}`, link: `/projects/${project._id}` });
  }
  await logActivity(ctx, { action: 'project_updated', entityType: 'project', entityId: project._id, projectId: project._id, summary: oldStatus !== project.status ? `changed "${project.name}" to ${project.status.replace('_', ' ')}` : `updated the project "${project.name}"` });
  changed(ctx.ws._id, 'projects', 'channels');
  return project;
}
/** Deletes a project with its tasks, channel, files and calendar entries. Meetings stay, unlinked. */
export async function deleteProject(ctx, id) {
  requireManage(ctx, 'Only admins and managers can delete projects.');
  const project = await findProject(ctx, id);
  const where = { ...inWorkspace(ctx), projectId: project._id };
  const taskIds = (await Task.find(where).select('_id').lean()).map((t) => t._id);
  const channelIds = (await Channel.find({ ...where, type: 'project' }).select('_id').lean()).map((c) => c._id);
  const docFilter = { ...inWorkspace(ctx), $or: [{ projectId: project._id }, { channelId: { $in: channelIds } }] };
  const docs = await Document.find(docFilter).select('+storedName').lean();
  await Meeting.updateMany(where, { projectId: null });
  await Event.updateMany({ ...where, sourceType: 'meeting' }, { projectId: null });
  await Promise.all([
    Event.deleteMany({ sourceId: { $in: [...taskIds, project._id] } }), Event.updateMany({ ...where, sourceType: null }, { projectId: null }),
    Task.deleteMany(where), Message.deleteMany({ channelId: { $in: channelIds } }), Channel.deleteMany({ _id: { $in: channelIds } }), Document.deleteMany(docFilter),
  ]);
  await project.deleteOne();
  await removeUploads(docs);
  await logActivity(ctx, { action: 'project_deleted', entityType: 'project', entityId: project._id, summary: `deleted the project "${project.name}"` });
  emitToUsers(project.members.map(String), 'channels:changed', {});
  changed(ctx.ws._id, 'projects', 'tasks', 'events', 'channels', 'documents');
}
