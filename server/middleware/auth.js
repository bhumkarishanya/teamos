import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import { env } from '../config/env.js';
import { User, Workspace } from '../models/index.js';
import { HttpError, forbidden, badRequest } from '../utils/errors.js';

export const signToken = (user) => jwt.sign({ sub: String(user._id), v: user.tokenVersion || 0 }, env.jwtSecret, { expiresIn: env.jwtExpiresIn, algorithm: 'HS256' });

/** Shared by the REST API and the socket handshake. Password changes and removals revoke tokens. */
export async function userFromToken(token) {
  let payload;
  try { payload = jwt.verify(token, env.jwtSecret, { algorithms: ['HS256'] }); } catch { return null; }
  const user = await User.findById(payload.sub).select('+tokenVersion');
  if (!user || !user.active || (user.tokenVersion || 0) !== payload.v) return null;
  return user;
}

export async function requireAuth(req, _res, next) {
  const [scheme, token] = (req.get('authorization') || '').split(' ');
  const user = scheme === 'Bearer' && token ? await userFromToken(token) : null;
  if (!user) throw new HttpError(401, 'Please log in to continue.');
  req.user = user;
  next();
}

export async function workspaceFor(user, id) {
  if (!user.organizationId || !mongoose.isValidObjectId(id)) return null;
  const ws = await Workspace.findOne({ _id: id, organizationId: user.organizationId });
  if (!ws) return null;
  return user.role === 'admin' || ws.members.some((m) => m.equals(user._id)) ? ws : null;
}

/** Resolves X-Workspace-Id to a workspace of the caller's own organization, or stops. */
export async function requireWorkspace(req, _res, next) {
  const id = req.get('x-workspace-id');
  if (!id) throw badRequest('Choose a workspace first.');
  const ws = await workspaceFor(req.user, id);
  if (!ws) throw forbidden('You do not have access to this workspace.');
  req.ws = ws;
  req.ctx = { user: req.user, ws };
  next();
}

export const requireRole = (...roles) => (req, _res, next) => {
  if (!roles.includes(req.user.role)) throw forbidden();
  next();
};
