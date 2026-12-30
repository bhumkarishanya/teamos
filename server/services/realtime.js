// The one place that talks to Socket.IO, so services never import the server itself.
let io = null;
const connections = new Map(); // userId -> number of open sockets

export const setIo = (instance) => { io = instance; };
export const userRoom = (id) => `user:${id}`;
export const workspaceRoom = (id) => `ws:${id}`;

export const emitToUsers = (ids, event, payload) => { if (io && ids.length) io.to(ids.map(userRoom)).emit(event, payload); };
/** Tells open screens that a kind of record changed. It carries no content, so it leaks nothing. */
export const changed = (workspaceId, ...entities) => { io?.to(workspaceRoom(workspaceId)).emit('data:changed', { entities }); };
export const emitToWorkspace = (workspaceId, event, payload) => { io?.to(workspaceRoom(workspaceId)).emit(event, payload); };
export const disconnectUser = (id) => { io?.in(userRoom(id)).disconnectSockets(true); };

export const isOnline = (id) => connections.has(String(id));
export const onlineIds = () => [...connections.keys()];
export function trackConnect(id) { const n = (connections.get(id) || 0) + 1; connections.set(id, n); return n === 1; }
export function trackDisconnect(id) {
  const n = (connections.get(id) || 1) - 1;
  if (n <= 0) { connections.delete(id); return true; }
  connections.set(id, n); return false;
}
