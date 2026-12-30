import * as svc from '../services/chatService.js';

export const channels = async (req, res) => res.json(await svc.listChannels(req.ctx));
export const createChannel = async (req, res) => res.status(201).json(await svc.createChannel(req.ctx, req.body));
export const updateChannel = async (req, res) => res.json(await svc.updateChannel(req.ctx, req.params.id, req.body));
export const read = async (req, res) => { await svc.markRead(req.ctx, req.params.id); res.json({ ok: true }); };
export const messages = async (req, res) => res.json(await svc.listMessages(req.ctx, req.q));
export const send = async (req, res) => res.status(201).json(await svc.sendMessage(req.ctx, req.body));
