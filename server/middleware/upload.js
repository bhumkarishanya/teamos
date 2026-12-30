import multer from 'multer';
import path from 'node:path';
import fs from 'node:fs';
import crypto from 'node:crypto';
import { env } from '../config/env.js';
import { badRequest } from '../utils/errors.js';
import { ALLOWED_EXTENSIONS, MAX_FILE_MB } from '../../shared/constants.js';

fs.mkdirSync(env.uploadDir, { recursive: true });
export const extensionOf = (name) => path.extname(name).slice(1).toLowerCase();
export const MIME = {
  pdf: 'application/pdf', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
};

const uploader = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_FILE_MB * 1024 * 1024, files: 1 },
  defParamCharset: 'utf8',
  fileFilter: (_req, file, cb) => (ALLOWED_EXTENSIONS.includes(extensionOf(file.originalname))
    ? cb(null, true) : cb(badRequest('Only PDF, DOCX, XLSX, PNG and JPG files are supported.'))),
});
export const uploadOne = uploader.single('file');

/** The name says what a file claims to be; the first bytes say what it is. */
function contentMatches(buf, ext) {
  const starts = (...bytes) => bytes.every((b, i) => buf[i] === b);
  if (ext === 'pdf') return buf.subarray(0, 1024).includes('%PDF-');
  if (ext === 'png') return starts(0x89, 0x50, 0x4e, 0x47);
  if (ext === 'jpg' || ext === 'jpeg') return starts(0xff, 0xd8, 0xff);
  if (!starts(0x50, 0x4b, 0x03, 0x04)) return false;
  return buf.includes(ext === 'docx' ? 'word/' : 'xl/');
}

export async function storeUpload(file) {
  if (!file) throw badRequest('Choose a file to upload.');
  const extension = extensionOf(file.originalname);
  if (!contentMatches(file.buffer, extension)) throw badRequest(`This file is not a valid ${extension.toUpperCase()} file.`);
  const storedName = `${crypto.randomUUID()}.${extension}`;
  await fs.promises.writeFile(path.join(env.uploadDir, storedName), file.buffer, { flag: 'wx' });
  return { name: path.basename(file.originalname).slice(0, 200), storedName, extension, mimeType: MIME[extension], size: file.size };
}
export const uploadPath = (storedName) => path.join(env.uploadDir, path.basename(storedName));
export const removeUploads = (docs) => Promise.all(docs.map((d) => fs.promises.rm(uploadPath(d.storedName), { force: true })));
