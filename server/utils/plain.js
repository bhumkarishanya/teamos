/** Turns Mongoose documents into plain JSON (string ids, ISO dates) for the shared metrics. */
export const plain = (v) => JSON.parse(JSON.stringify(v));
export const same = (a, b) => String(a) === String(b);
export const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
