import { createContext, useContext, useMemo, useState } from 'react';
import { useAuth } from './AuthContext.jsx';
import { useSocketEvent } from './SocketContext.jsx';
import { useApi } from '../hooks/useApi.js';
import { dayOf } from '@shared/dates.js';

/** People and projects of the current workspace, plus the dialogs any screen can open. */
const Ctx = createContext(null);
export function WorkspaceProvider({ children }) {
  const { workspace, refresh } = useAuth();
  const members = useApi('/members', { entities: ['members'] });
  const projects = useApi('/projects', { entities: ['projects', 'tasks', 'members'] });
  const [dialog, setDialog] = useState(null);
  useSocketEvent('presence', ({ userId, online }) => members.setData((l) => l?.map((m) => (m._id === userId ? { ...m, online } : m))));
  useSocketEvent('session:changed', refresh);

  const value = useMemo(() => {
    const all = members.data || [];
    const byId = Object.fromEntries(all.map((m) => [m._id, m]));
    const list = projects.data || [];
    return {
      members: all.filter((m) => m.active), memberOf: (id) => byId[id] || null, nameOf: (id) => byId[id]?.name || (id ? 'Former member' : 'Unassigned'),
      projects: list, projectOf: (id) => list.find((p) => p._id === id) || null, projectsLoading: projects.loading, projectsError: projects.error, reloadProjects: projects.reload,
      today: dayOf(Date.now(), workspace.timezone),
      dialog, open: (kind, props = {}) => setDialog({ kind, props }), close: () => setDialog(null),
    };
  }, [members.data, projects.data, projects.loading, projects.error, projects.reload, dialog, workspace.timezone]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
export const useWorkspace = () => useContext(Ctx);
