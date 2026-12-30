import bcrypt from 'bcryptjs';
import crypto from 'node:crypto';
import { User, Invite, Workspace, Organization, Channel } from '../models/index.js';
import { signToken } from '../middleware/auth.js';
import { sendMail } from './mailer.js';
import { disconnectUser, emitToUsers, changed } from './realtime.js';
import { env } from '../config/env.js';
import { HttpError, badRequest, notFound } from '../utils/errors.js';

const COLORS = ['#5eead4', '#5cc8e8', '#f0b75e', '#b0a6ff', '#f59a86', '#9bd770', '#f08fc0'];
const colorFor = (email) => COLORS[[...email].reduce((n, c) => n + c.charCodeAt(0), 0) % COLORS.length];
const sha = (v) => crypto.createHash('sha256').update(v).digest('hex');
const hash = (pw) => bcrypt.hash(pw, 12);
const DUMMY = bcrypt.hashSync('not-a-real-password', 12);

export function publicUser(u) {
  const { _id, name, email, title, color, role, organizationId, notificationPrefs, active, createdAt } = u;
  return { _id, name, email, title, color, role, organizationId, notificationPrefs, active, createdAt };
}
export async function session(user) {
  const filter = { organizationId: user.organizationId };
  if (user.role !== 'admin') filter.members = user._id;
  const [organization, workspaces] = user.organizationId ? await Promise.all([Organization.findById(user.organizationId).lean(), Workspace.find(filter).sort({ createdAt: 1 }).lean()]) : [null, []];
  return { user: publicUser(user), organization, workspaces };
}
const withToken = async (user) => ({ token: signToken(user), ...(await session(user)) });

export async function register({ name, email, password }) {
  if (await User.exists({ email })) throw new HttpError(409, 'An account with this email already exists.', { email: 'An account with this email already exists.' });
  // The first person in a new organization is its admin. Invited people get the role on their invitation.
  const user = await User.create({ name, email, passwordHash: await hash(password), color: colorFor(email), role: 'admin' });
  return withToken(user);
}
export async function login({ email, password }) {
  const user = await User.findOne({ email }).select('+passwordHash +tokenVersion');
  const ok = await bcrypt.compare(password, user?.passwordHash || DUMMY);
  if (!user || !ok || !user.active) throw new HttpError(401, 'The email or password is not correct.');
  return withToken(user);
}
export async function changePassword(user, { currentPassword, newPassword }) {
  const full = await User.findById(user._id).select('+passwordHash +tokenVersion');
  if (!(await bcrypt.compare(currentPassword, full.passwordHash))) throw badRequest('Your current password is not correct.', { currentPassword: 'Your current password is not correct.' });
  full.passwordHash = await hash(newPassword); full.tokenVersion += 1; await full.save();
  disconnectUser(full._id);
  return { token: signToken(full) };
}
export async function forgotPassword(email) {
  const user = await User.findOne({ email, active: true });
  if (!user) return;
  const token = crypto.randomBytes(32).toString('hex');
  await User.updateOne({ _id: user._id }, { resetTokenHash: sha(token), resetExpiresAt: new Date(Date.now() + 3600000) });
  await sendMail({ to: email, subject: 'Reset your TeamOS password', text: `Hello ${user.name},\n\nUse this link within one hour to choose a new password:\n${env.clientUrl}/reset-password/${token}\n\nIf you did not ask for this, you can ignore this email.` });
}
export async function resetPassword({ token, password }) {
  const user = await User.findOne({ resetTokenHash: sha(token), resetExpiresAt: { $gt: new Date() }, active: true }).select('+tokenVersion');
  if (!user) throw badRequest('This reset link is not valid any more. Please ask for a new one.');
  user.passwordHash = await hash(password); user.tokenVersion += 1; user.resetTokenHash = undefined; user.resetExpiresAt = undefined;
  await user.save(); disconnectUser(user._id);
}

export async function inviteMembers(ctx, invites) {
  const out = [];
  for (const { email, role } of invites) {
    const existing = await User.findOne({ email });
    if (existing && existing.active && String(existing.organizationId) === String(ctx.user.organizationId)) {
      // Already a colleague: simply open this workspace to them.
      const r = await Workspace.updateOne({ _id: ctx.ws._id }, { $addToSet: { members: existing._id } });
      await Channel.updateMany({ workspaceId: ctx.ws._id, type: 'group', name: 'general' }, { $addToSet: { members: existing._id } });
      out.push({ email, status: r.modifiedCount ? 'added' : 'already_member' });
      emitToUsers([String(existing._id)], 'session:changed', {});
      continue;
    }
    if (existing && existing.active) { out.push({ email, status: 'unavailable' }); continue; }
    await Invite.deleteMany({ workspaceId: ctx.ws._id, email, acceptedAt: null });
    const token = crypto.randomBytes(24).toString('hex');
    await Invite.create({ organizationId: ctx.user.organizationId, workspaceId: ctx.ws._id, createdBy: ctx.user._id, email, role, token, expiresAt: new Date(Date.now() + 7 * 86400000) });
    const link = `${env.clientUrl}/invite/${token}`;
    const emailed = await sendMail({ to: email, subject: `${ctx.user.name} invited you to ${ctx.ws.name} on TeamOS`, text: `Join ${ctx.ws.name} here (valid for 7 days):\n${link}` });
    out.push({ email, status: 'invited', link, emailed });
  }
  changed(ctx.ws._id, 'members');
  return out;
}
export async function openInvite(token) {
  const invite = await Invite.findOne({ token, acceptedAt: null, expiresAt: { $gt: new Date() } });
  if (!invite) throw new HttpError(404, 'This invitation has expired or was already used. Ask for a new one.');
  const [ws, org, by] = await Promise.all([Workspace.findById(invite.workspaceId), Organization.findById(invite.organizationId), User.findById(invite.createdBy)]);
  if (!ws || !org) throw notFound('Workspace');
  return { invite, ws, org, by };
}
export async function acceptInvite(token, { name, password }) {
  const { invite, ws } = await openInvite(token);
  const old = await User.findOne({ email: invite.email }).select('+tokenVersion');
  if (old?.active) throw new HttpError(409, 'An account with this email already exists. Please log in.');
  // Claim the invitation, so that it cannot be used twice at the same moment.
  const claimed = await Invite.updateOne({ _id: invite._id, acceptedAt: null }, { acceptedAt: new Date() });
  if (!claimed.modifiedCount) throw badRequest('This invitation has already been used.');
  const fields = { name, passwordHash: await hash(password), role: invite.role, organizationId: invite.organizationId, active: true, createdBy: invite.createdBy };
  let user = old;
  if (old) { old.set({ ...fields, tokenVersion: old.tokenVersion + 1 }); await old.save(); } else user = await User.create({ ...fields, email: invite.email, color: colorFor(invite.email) });
  await Workspace.updateOne({ _id: ws._id }, { $addToSet: { members: user._id } });
  await Channel.updateMany({ workspaceId: ws._id, type: 'group', name: 'general' }, { $addToSet: { members: user._id } });
  changed(ws._id, 'members');
  return withToken(user);
}
