import multer from 'multer';
import { MAX_FILE_MB } from '../../shared/constants.js';

export function notFoundHandler(_req, res) { res.status(404).json({ message: 'That address does not exist.' }); }

// eslint-disable-next-line no-unused-vars
export function errorHandler(err, req, res, _next) {
  if (err instanceof multer.MulterError) {
    return res.status(400).json({ message: err.code === 'LIMIT_FILE_SIZE' ? `Files can be up to ${MAX_FILE_MB} MB.` : 'The upload could not be read.' });
  }
  if (err.code === 11000) return res.status(409).json({ message: 'That already exists.' });
  if (err.name === 'CastError') return res.status(400).json({ message: 'That reference is not valid.' });
  if (err.type === 'entity.parse.failed') return res.status(400).json({ message: 'The request could not be read.' });
  const status = err.status || 500;
  if (status >= 500) console.error(`${req.method} ${req.path}`, err);
  return res.status(status).json({ message: status >= 500 ? 'Something went wrong on our side. Please try again.' : err.message, fields: err.details });
}
