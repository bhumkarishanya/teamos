import { ActivityLog } from '../models/index.js';
import { inWorkspace, stamp, canManage, visibleProjectIds } from './accessService.js';
import { changed } from './realtime.js';

export async function logActivity(ctx, { action, entityType, entityId, summary, projectId = null }) {
  await ActivityLog.create({ ...stamp(ctx), userId: ctx.user._id, action, entityType, entityId, summary, projectId });
  changed(ctx.ws._id, 'activity');
}
export async function listActivity(ctx, { projectId, limit = 40 } = {}) {
  const filter = inWorkspace(ctx);
  if (projectId) filter.projectId = projectId;
  else if (!canManage(ctx.user)) filter.$or = [{ projectId: null }, { projectId: { $in: await visibleProjectIds(ctx) } }];
  return ActivityLog.find(filter).sort({ createdAt: -1 }).limit(limit).lean();
}
