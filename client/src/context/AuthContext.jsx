import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api, getToken, setToken, getWorkspaceId, setWorkspaceId, setOnExpired } from '../services/api.js';

const Ctx = createContext(null);

export function AuthProvider({ children }) {
  const [token, setTok] = useState(getToken());
  const [session, setSession] = useState(null);
  const [status, setStatus] = useState(token ? 'loading' : 'ready');
  const [error, setError] = useState(null);

  const apply = useCallback((s) => {
    if (s.token) { setToken(s.token); setTok(s.token); }
    if (s.user) {
      const chosen = s.workspaces.find((w) => w._id === (s.workspace?._id || getWorkspaceId())) || s.workspaces[0] || null;
      setWorkspaceId(chosen?._id || null);
      setSession({ user: s.user, organization: s.organization, workspaces: s.workspaces, workspace: chosen });
    }
    setStatus('ready');
  }, []);
  const logout = useCallback(() => { setToken(null); setWorkspaceId(null); setTok(null); setSession(null); setStatus('ready'); }, []);
  const refresh = useCallback(async () => {
    setError(null);
    try { apply(await api.get('/auth/me')); } catch (e) { if (e.status === 401) logout(); else { setError(e); setStatus('error'); } }
  }, [apply, logout]);

  useEffect(() => { setOnExpired(logout); if (getToken()) refresh(); }, [logout, refresh]);
  const selectWorkspace = useCallback((id) => { setWorkspaceId(id); setSession((s) => ({ ...s, workspace: s.workspaces.find((w) => w._id === id) })); }, []);

  const value = useMemo(() => {
    const role = session?.user?.role;
    return { ...session, token, status, error, apply, logout, refresh, selectWorkspace, isAdmin: role === 'admin', canManage: role === 'admin' || role === 'manager' };
  }, [session, token, status, error, apply, logout, refresh, selectWorkspace]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
export const useAuth = () => useContext(Ctx) || {};
