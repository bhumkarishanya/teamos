import { Notification } from '../models/index.js';
import { inWorkspace } from '../services/accessService.js';

const mine = (req) => ({ ...inWorkspace(req.ctx), userId: req.user._id });
export const list = async (req, res) => {
  const [items, unread] = await Promise.all([Notification.find(mine(req)).sort({ createdAt: -1 }).limit(60).lean(), Notification.countDocuments({ ...mine(req), read: false })]);
  res.json({ items, unread });
};
export const read = async (req, res) => { await Notification.updateOne({ _id: req.params.id, ...mine(req) }, { read: req.body.read }); res.json({ ok: true }); };
export const readAll = async (req, res) => { await Notification.updateMany({ ...mine(req), read: false }, { read: true }); res.json({ ok: true }); };
