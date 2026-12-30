import * as svc from '../services/projectService.js';
import { findProject } from '../services/accessService.js';

export const list = async (req, res) => res.json(await svc.listProjects(req.ctx));
export const get = async (req, res) => { await findProject(req.ctx, req.params.id); res.json((await svc.listProjects(req.ctx)).find((p) => p._id === req.params.id)); };
export const create = async (req, res) => res.status(201).json(await svc.createProject(req.ctx, req.body));
export const update = async (req, res) => res.json(await svc.updateProject(req.ctx, req.params.id, req.body));
export const remove = async (req, res) => { await svc.deleteProject(req.ctx, req.params.id); res.json({ ok: true }); };
