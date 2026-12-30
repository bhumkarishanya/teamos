import * as svc from '../services/documentService.js';
import { uploadPath } from '../middleware/upload.js';

export const list = async (req, res) => res.json(await svc.listDocuments(req.ctx, req.q));
export const create = async (req, res) => res.status(201).json(await svc.createDocument(req.ctx, req.file, req.body));
export const update = async (req, res) => res.json(await svc.updateDocument(req.ctx, req.params.id, req.body));
export const remove = async (req, res) => { await svc.deleteDocument(req.ctx, req.params.id); res.json({ ok: true }); };
export const download = async (req, res, next) => {
  const d = await svc.findDocument(req.ctx, req.params.id, '+storedName');
  res.type(d.mimeType);
  res.download(uploadPath(d.storedName), d.name, (err) => { if (err && !res.headersSent) next(err.code === 'ENOENT' ? Object.assign(new Error('The file is missing from storage.'), { status: 404 }) : err); });
};
