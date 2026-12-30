import { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { openSocket } from '@backend';
import { useAuth } from './AuthContext.jsx';

const Ctx = createContext({ on: () => () => {}, emit: () => {}, connected: false });
const EVENTS = ['data:changed', 'message:new', 'typing', 'presence', 'notification:new', 'channels:changed', 'session:changed'];

export function SocketProvider({ children }) {
  const { token, workspace } = useAuth();
  const listeners = useRef(new Map());
  const socket = useRef(null);
  const wsId = useRef(workspace?._id);
  const [connected, setConnected] = useState(true);
  wsId.current = workspace?._id;
  const fire = (event, payload) => listeners.current.get(event)?.forEach((fn) => fn(payload));

  useEffect(() => {
    if (!token) return undefined;
    const s = openSocket(token); socket.current = s;
    let before = false;
    s.on('connect', () => { setConnected(true); if (wsId.current) s.emit('workspace:join', wsId.current); if (before) fire('reconnected'); before = true; });
    s.on('disconnect', () => setConnected(false));
    EVENTS.forEach((e) => s.on(e, (p) => fire(e, p)));
    return () => { s.disconnect(); socket.current = null; };
  }, [token]);
  useEffect(() => { if (workspace?._id) socket.current?.emit('workspace:join', workspace._id); }, [workspace?._id]);

  const value = useMemo(() => ({
    connected,
    emit: (...a) => socket.current?.emit(...a),
    on: (event, fn) => { const m = listeners.current; if (!m.has(event)) m.set(event, new Set()); m.get(event).add(fn); return () => m.get(event).delete(fn); },
  }), [connected]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
export const useSocket = () => useContext(Ctx);
export function useSocketEvent(event, handler) {
  const { on } = useSocket();
  const ref = useRef(handler);
  ref.current = handler;
  useEffect(() => on(event, (p) => ref.current(p)), [on, event]);
}
