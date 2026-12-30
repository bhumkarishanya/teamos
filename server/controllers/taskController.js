import * as svc from '../services/taskService.js';
import { findTask } from '../services/accessService.js';

export const list = async (req, res) => res.json(await svc.listTasks(req.ctx, req.q));
export const get = async (req, res) => res.json(await findTask(req.ctx, req.params.id));
export const create = async (req, res) => res.status(201).json(await svc.createTask(req.ctx, req.body));
export const update = async (req, res) => res.json(await svc.updateTask(req.ctx, req.params.id, req.body));
export const remove = async (req, res) => { await svc.deleteTask(req.ctx, req.params.id); res.json({ ok: true }); };
export const comment = async (req, res) => res.status(201).json(await svc.addComment(req.ctx, req.params.id, req.body.text));
export const uncomment = async (req, res) => res.json(await svc.deleteComment(req.ctx, req.params.id, req.params.commentId));
