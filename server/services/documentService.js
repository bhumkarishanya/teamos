import { Document, Task, Channel } from '../models/index.js';
import { inWorkspace, stamp, findProject, findTask, findChannel, canManage, visibleProjectIds } from './accessService.js';
import { storeUpload, removeUploads } from '../middleware/upload.js';
import { logActivity } from './activityService.js';
import { changed } from './realtime.js';
import { notFound, forbidden } from '../utils/errors.js';
import { same } from '../utils/plain.js';

/** Library files follow project access. Chat files are open to that conversation only. */
async function access(ctx) {
  const channels = (await Channel.find({ ...inWorkspace(ctx), members: ctx.user._id }).select('_id').lean()).map((c) => c._id);
  return { $or: [{ channelId: { $in: channels } }, { channelId: null, ...(canManage(ctx.user) ? {} : { projectId: { $in: [null, ...(await visibleProjectIds(ctx))] } }) }] };
}
export async function listDocuments(ctx, { projectId, taskId } = {}) {
  return Document.find({ ...inWorkspace(ctx), $and: [await access(ctx), ...(projectId ? [{ projectId }] : []), ...(taskId ? [{ taskId }] : [{ channelId: null }])] }).sort({ createdAt: -1 }).limit(1000).lean();
}
export async function findDocument(ctx, id, select = '') {
  const d = await Document.findOne({ _id: id, ...inWorkspace(ctx), $and: [await access(ctx)] }).select(select);
  if (!d) throw notFound('Document');
  return d;
}
export async function createDocument(ctx, file, { description, projectId, taskId, channelId }) {
  let project = projectId || null;
  const task = taskId ? await findTask(ctx, taskId) : null;
  if (task) project = task.projectId;
  else if (channelId) { await findChannel(ctx, channelId); project = null; } else if (project) await findProject(ctx, project);
  const stored = await storeUpload(file);
  const doc = await Document.create({ ...stamp(ctx), ...stored, description, projectId: project, taskId: task?._id || null, channelId: task ? null : channelId || null });
  if (task) { await Task.updateOne({ _id: task._id }, { $addToSet: { attachments: doc._id } }); changed(ctx.ws._id, 'tasks'); }
  if (!doc.channelId) await logActivity(ctx, { action: 'document_uploaded', entityType: 'document', entityId: doc._id, summary: `uploaded "${doc.name}"`, projectId: project });
  changed(ctx.ws._id, 'documents');
  const { storedName, ...safe } = doc.toObject();
  return safe;
}
const mayChange = (ctx, d) => { if (!same(d.createdBy, ctx.user._id) && !canManage(ctx.user)) throw forbidden('Only the uploader or a manager can change this file.'); };
export async function updateDocument(ctx, id, { description, projectId }) {
  const d = await findDocument(ctx, id); mayChange(ctx, d);
  if (projectId) await findProject(ctx, projectId);
  d.description = description;
  if (!d.taskId && !d.channelId) d.projectId = projectId || null;
  await d.save(); changed(ctx.ws._id, 'documents');
  return d;
}
export async function deleteDocument(ctx, id) {
  const d = await findDocument(ctx, id, '+storedName'); mayChange(ctx, d);
  await Promise.all([d.deleteOne(), Task.updateMany({ attachments: d._id }, { $pull: { attachments: d._id } }), removeUploads([d])]);
  changed(ctx.ws._id, 'documents', 'tasks');
}
