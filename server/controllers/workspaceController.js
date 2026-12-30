import * as svc from '../services/workspaceService.js';
import { inviteMembers } from '../services/authService.js';
import { Invite, Project, Task, User } from '../models/index.js';
import { inWorkspace, projectFilter } from '../services/accessService.js';
import { listDocuments } from '../services/documentService.js';
import { loadWorkspaceData } from '../services/workspaceData.js';
import { listActivity } from '../services/activityService.js';
import { buildDashboard, buildReport } from '../../shared/metrics.js';
import { escapeRegex } from '../utils/plain.js';
import { env } from '../config/env.js';

export const create = async (req, res) => res.status(201).json(await svc.createWorkspace(req.user, req.body));
export const update = async (req, res) => res.json(await svc.updateWorkspace(req.ctx, req.body));
export const members = async (req, res) => res.json(await svc.listMembers(req.ctx));
export const updateMember = async (req, res) => { await svc.updateMember(req.ctx, req.params.id, req.body); res.json({ ok: true }); };
export const removeMember = async (req, res) => { await svc.removeMember(req.ctx, req.params.id); res.json({ ok: true }); };
export const invite = async (req, res) => res.status(201).json(await inviteMembers(req.ctx, req.body.invites));
export const invites = async (req, res) => {
  const rows = await Invite.find({ ...inWorkspace(req.ctx), acceptedAt: null, expiresAt: { $gt: new Date() } }).sort({ createdAt: -1 }).lean();
  res.json(rows.map((i) => ({ _id: i._id, email: i.email, role: i.role, expiresAt: i.expiresAt, link: `${env.clientUrl}/invite/${i.token}` })));
};
export const cancelInvite = async (req, res) => { await Invite.deleteOne({ _id: req.params.id, ...inWorkspace(req.ctx) }); res.json({ ok: true }); };
export const dashboard = async (req, res) => { const d = await loadWorkspaceData(req.ctx); res.json(buildDashboard({ ...d, userId: d.user._id })); };
export const reports = async (req, res) => { const d = await loadWorkspaceData(req.ctx); res.json(buildReport({ ...d, ...req.q })); };
export const activity = async (req, res) => res.json(await listActivity(req.ctx, req.q));
export const search = async (req, res) => {
  const { ctx } = req; const q = { $regex: escapeRegex(req.q.q), $options: 'i' };
  const visible = await Project.find(projectFilter(ctx)).select('name status').lean();
  const [tasks, docs, people] = await Promise.all([
    Task.find({ ...inWorkspace(ctx), projectId: { $in: visible.map((p) => p._id) }, $or: [{ title: q }, { description: q }] }).select('title status projectId').limit(8).lean(),
    listDocuments(ctx), User.find({ organizationId: ctx.user.organizationId, active: true, name: q }).select('name title color').limit(5).lean(),
  ]);
  const hit = (s) => (s || '').toLowerCase().includes(req.q.q.toLowerCase());
  res.json({ projects: visible.filter((p) => hit(p.name)).slice(0, 5), tasks, documents: docs.filter((d) => hit(d.name) || hit(d.description)).slice(0, 5), people });
};
