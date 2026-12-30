import * as ai from '../services/aiService.js';

export const chat = async (req, res) => res.json(await ai.chat(req.ctx, req.body.message));
export const history = async (req, res) => res.json(await ai.history(req.ctx));
export const clear = async (req, res) => { await ai.clearHistory(req.ctx); res.json({ ok: true }); };
export const approve = async (req, res) => res.json(await ai.decide(req.ctx, req.params.id, true));
export const reject = async (req, res) => res.json(await ai.decide(req.ctx, req.params.id, false));
export const summarize = async (req, res) => res.json(await ai.summarizeMeeting(req.ctx, req.body.meetingId));

// An insight is reused for ten minutes, so that returning to the dashboard keeps it.
const cache = new Map();
export const insights = async (req, res) => {
  const key = `${req.user._id}:${req.ws._id}`; const hit = cache.get(key);
  if (hit && !req.body.refresh && hit.until > Date.now()) return res.json(hit.value);
  const value = await ai.insights(req.ctx, req.body.refresh);
  if (value.engine === 'groq') { if (cache.size > 500) cache.clear(); cache.set(key, { value, until: Date.now() + 600_000 }); }
  return res.json(value);
};
