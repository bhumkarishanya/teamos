// Browser storage can be missing or blocked, so every access is guarded and memory takes over.
const memory = new Map();
export const read = (key) => { try { return localStorage.getItem(key) ?? memory.get(key) ?? null; } catch { return memory.get(key) ?? null; } };
export const write = (key, value) => {
  if (value == null) memory.delete(key); else memory.set(key, value);
  try { if (value == null) localStorage.removeItem(key); else localStorage.setItem(key, value); } catch { /* kept in memory only */ }
};
