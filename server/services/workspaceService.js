import { Organization, Workspace, User, Channel, Project, Task, Meeting } from '../models/index.js';
import { stamp } from './accessService.js';
import { session } from './authService.js';
import { onlineIds, disconnectUser, changed, emitToUsers } from './realtime.js';
import { forbidden, badRequest, notFound } from '../utils/errors.js';
import { same } from '../utils/plain.js';

/** The first workspace also creates the organization. Later ones belong to the same organization. */
export async function createWorkspace(user, { organizationName, name, description, timezone }) {
  if (user.role !== 'admin') throw forbidden('Only admins can create workspaces.');
  if (!user.organizationId) {
    if (!organizationName) throw badRequest('Enter your organization name.', { organizationName: 'Enter your organization name.' });
    const org = await Organization.create({ name: organizationName, createdBy: user._id });
    user.organizationId = org._id; await user.save();
  }
  const ws = await Workspace.create({ organizationId: user.organizationId, name, description, timezone, members: [user._id], createdBy: user._id });
  await Channel.create({ ...stamp({ user, ws }), type: 'group', name: 'general', members: [user._id] });
  return { workspace: ws, ...(await session(user)) };
}
export async function updateWorkspace(ctx, data) {
  const { organizationName, ...rest } = data;
  ctx.ws.set(rest); await ctx.ws.save();
  if (organizationName) await Organization.updateOne({ _id: ctx.user.organizationId }, { name: organizationName });
  changed(ctx.ws._id, 'workspace', 'tasks', 'projects');
  return session(ctx.user);
}
/** Everyone in the organization, so old records keep their names; `active` marks who can be chosen here. */
export async function listMembers(ctx) {
  const users = await User.find({ organizationId: ctx.user.organizationId }).select('name email role title color active lastSeenAt createdAt').sort({ createdAt: 1 }).lean();
  const online = onlineIds();
  return users.map((u) => ({ ...u, active: u.active && (u.role === 'admin' || ctx.ws.members.some((m) => same(m, u._id))), online: online.includes(String(u._id)) }));
}
const colleague = async (ctx, id) => { const u = await User.findOne({ _id: id, organizationId: ctx.user.organizationId, active: true }).select('+tokenVersion'); if (!u) throw notFound('Team member'); return u; };
const guardLastAdmin = async (ctx, u) => { if (u.role === 'admin' && (await User.countDocuments({ organizationId: ctx.user.organizationId, role: 'admin', active: true })) < 2) throw badRequest('An organization needs at least one admin.'); };

export async function updateMember(ctx, id, { role, title }) {
  const u = await colleague(ctx, id);
  if (role && role !== u.role) { if (role !== 'admin') await guardLastAdmin(ctx, u); u.role = role; if (role !== 'admin') await Workspace.updateOne({ _id: ctx.ws._id }, { $addToSet: { members: u._id } }); }
  if (title !== undefined) u.title = title;
  await u.save();
  changed(ctx.ws._id, 'members'); emitToUsers([String(u._id)], 'session:changed', {});
}
/** Removes a person from the organization. Their past work keeps their name; open tasks become unassigned. */
export async function removeMember(ctx, id) {
  if (same(id, ctx.user._id)) throw badRequest('You cannot remove yourself.');
  const u = await colleague(ctx, id);
  await guardLastAdmin(ctx, u);
  u.active = false; u.tokenVersion += 1; await u.save();
  const org = { organizationId: ctx.user.organizationId };
  await Promise.all([
    Workspace.updateMany(org, { $pull: { members: u._id } }), Channel.updateMany({ ...org, type: { $ne: 'direct' } }, { $pull: { members: u._id } }),
    Project.updateMany(org, { $pull: { members: u._id } }), Task.updateMany({ ...org, assigneeId: u._id, status: { $ne: 'completed' } }, { assigneeId: null }),
    Project.updateMany({ ...org, managerId: u._id }, { managerId: ctx.user._id }), Meeting.updateMany({ ...org, status: 'scheduled' }, { $pull: { participants: u._id } }),
  ]);
  disconnectUser(u._id);
  changed(ctx.ws._id, 'members', 'tasks', 'projects');
}
