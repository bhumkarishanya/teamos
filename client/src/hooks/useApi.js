import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../services/api.js';
import { useSocketEvent } from '../context/SocketContext.jsx';

/**
 * Loads a URL and keeps it fresh: when the server says one of `entities` changed, it reloads.
 * Pass url = null to wait.
 */
export function useApi(url, { params, entities = [] } = {}) {
  const [state, setState] = useState({ data: undefined, loading: !!url, error: null });
  const key = JSON.stringify([url, params]);
  const seq = useRef(0); const shown = useRef(null);
  const load = useCallback(async () => {
    const [u, p] = JSON.parse(key);
    if (!u) return;
    const mine = ++seq.current;
    if (shown.current !== u) setState({ data: undefined, loading: true, error: null });
    try {
      const data = await api.get(u, { params: p });
      if (mine === seq.current) { shown.current = u; setState({ data, loading: false, error: null }); }
    } catch (error) { if (mine === seq.current) setState((s) => ({ data: s.data, loading: false, error })); }
  }, [key]);
  useEffect(() => { load(); return () => { seq.current += 1; }; }, [load]);

  const timer = useRef(); const list = entities.join();
  useSocketEvent('data:changed', ({ entities: changed }) => {
    if (!changed.some((e) => list.split(',').includes(e))) return;
    clearTimeout(timer.current); timer.current = setTimeout(load, 120);
  });
  useSocketEvent('reconnected', load);
  useEffect(() => () => clearTimeout(timer.current), []);
  const setData = useCallback((fn) => setState((s) => ({ ...s, data: typeof fn === 'function' ? fn(s.data) : fn })), []);
  return { ...state, reload: load, setData };
}
