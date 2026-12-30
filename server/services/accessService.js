// Who may see what. Every service asks here instead of deciding for itself.
import { Project, User, Channel, Task } from '../models/index.js';
import { badRequest, notFound, forbidden } from '../utils/errors.js';
import { same } from '../utils/plain.js';

export const canManage = (user) => user.role === 'admin' || user.role === 'manager';
export const requireManage = (ctx, message) => { if (!canManage(ctx.user)) throw forbidden(message); };

/** The tenant filter. Spread it into every query. */
export const inWorkspace = (ctx) => ({ organizationId: ctx.user.organizationId, workspaceId: ctx.ws._id });
export const stamp = (ctx) => ({ ...inWorkspace(ctx), createdBy: ctx.user._id });

export function projectFilter(ctx) {
  const base = inWorkspace(ctx);
  return canManage(ctx.user) ? base : { ...base, $or: [{ members: ctx.user._id }, { managerId: ctx.user._id }] };
}
export const visibleProjectIds = async (ctx) => (await Project.find(projectFilter(ctx)).select('_id').lean()).map((p) => p._id);

export async function findProject(ctx, id) {
  const p = await Project.findOne({ _id: id, ...projectFilter(ctx) });
  if (!p) throw notFound('Project');
  return p;
}
export async function findTask(ctx, id) {
  const t = await Task.findOne({ _id: id, ...inWorkspace(ctx) });
  if (!t) throw notFound('Task');
  await findProject(ctx, t.projectId);
  return t;
}
export async function findChannel(ctx, id) {
  const c = await Channel.findOne({ _id: id, ...inWorkspace(ctx), members: ctx.user._id });
  if (!c) throw notFound('Conversation');
  return c;
}

/** Active people who can open this workspace (admins can open every one). */
export const workspaceMembers = (ws) => User.find({
  organizationId: ws.organizationId, active: true, $or: [{ _id: { $in: ws.members } }, { role: 'admin' }],
});
export async function assertMembers(ctx, ids) {
  const wanted = [...new Set(ids.filter(Boolean).map(String))];
  if (!wanted.length) return [];
  const found = await workspaceMembers(ctx.ws).select('_id').lean();
  if (!wanted.every((id) => found.some((u) => same(u._id, id)))) throw badRequest('Choose people who belong to this workspace.');
  return wanted;
}
