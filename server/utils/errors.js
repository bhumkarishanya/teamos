export class HttpError extends Error {
  constructor(status, message, details) { super(message); this.status = status; this.details = details; }
}
export const badRequest = (m, d) => new HttpError(400, m, d);
export const forbidden = (m = 'You do not have permission to do that.') => new HttpError(403, m);
export const notFound = (what = 'Item') => new HttpError(404, `${what} not found.`);
