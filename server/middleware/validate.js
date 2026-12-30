import { z } from 'zod';
import { badRequest } from '../utils/errors.js';

const check = (schema, data) => {
  const r = schema.safeParse(data);
  if (r.success) return r.data;
  const fields = {};
  r.error.issues.forEach((i) => { fields[i.path.join('.') || 'form'] ??= i.message; });
  throw badRequest(Object.values(fields)[0], fields);
};
/** validate({ body, query, params }) replaces each part with its parsed, whitelisted value. */
export const validate = (parts) => (req, _res, next) => {
  if (parts.params) req.params = check(parts.params, req.params);
  if (parts.body) req.body = check(parts.body, req.body ?? {});
  if (parts.query) req.q = check(parts.query, req.query);
  next();
};
export const objectId = z.string().regex(/^[a-f\d]{24}$/i, 'That reference is not valid.');
export const idParams = z.object({ id: objectId });
