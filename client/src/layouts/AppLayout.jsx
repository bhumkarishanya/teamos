import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { LayoutDashboard, MessageSquare, FolderKanban, ListChecks, CalendarDays, Video, FileText, Users, Bot, ChartColumn, Settings, Menu as MenuIcon, Search, Plus, ChevronsUpDown, LogOut, UserRound, Check, WifiOff, Upload, CalendarPlus } from 'lucide-react';
import { LABELS } from '@shared/constants.js';
import { DemoBar } from '@backend';
import { api } from '../services/api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useWorkspace } from '../context/WorkspaceContext.jsx';
import { useSocket } from '../context/SocketContext.jsx';
import { Avatar, Button, IconButton, Logo, Menu, MenuItem } from '../components/ui.jsx';
import Notifications from '../components/Notifications.jsx';
import Dialogs from '../components/Dialogs.jsx';
import { useApi } from '../hooks/useApi.js';
import { useSocketEvent } from '../context/SocketContext.jsx';
import { cx } from '../utils/format.js';

const NAV = [['/dashboard', LayoutDashboard, 'Dashboard'], ['/messenger', MessageSquare, 'Messenger'], ['/projects', FolderKanban, 'Projects'], ['/tasks', ListChecks, 'Tasks'], ['/calendar', CalendarDays, 'Calendar'], ['/meetings', Video, 'Meetings'], ['/documents', FileText, 'Documents'], ['/team', Users, 'Team members'], ['/assistant', Bot, 'AI assistant'], ['/reports', ChartColumn, 'Reports and analytics'], ['/settings', Settings, 'Settings']];

function Sidebar({ unread, close }) {
  const { user, logout } = useAuth();
  return (
    <div className="flex h-full flex-col bg-side">
      <Link to="/dashboard" onClick={close} className="flex h-16 shrink-0 items-center gap-2.5 px-5 font-mono text-lg font-semibold"><Logo />TeamOS</Link>
      <nav aria-label="Main" className="flex-1 space-y-0.5 overflow-y-auto px-3 py-2">
        {NAV.map(([to, Icon, label]) => <NavLink key={to} to={to} onClick={close} className={({ isActive }) => cx('flex h-10 items-center gap-3 rounded-[10px] px-3 transition-colors', isActive ? 'nav-on font-medium [&>svg]:text-mint' : 'text-sub hover:bg-hover hover:text-ink')}><Icon size={18} /><span className="flex-1 truncate">{label}</span>{to === '/messenger' && unread > 0 && <span className="grid h-5 min-w-5 place-items-center rounded-full bg-mint px-1.5 text-xs font-semibold text-[#06201c]" aria-label={`${unread} unread`}>{unread > 99 ? '99+' : unread}</span>}</NavLink>)}
      </nav>
      <div className="border-t p-3">
        <div className="flex items-center gap-3 px-2 py-1.5"><Avatar user={user} size={36} /><div className="min-w-0"><p className="truncate font-medium">{user.name}</p><p className="text-sm text-sub">{LABELS[user.role]}</p></div></div>
        <div className="mt-1 grid grid-cols-2 gap-1"><Link to="/settings/profile" onClick={close} className="flex h-10 items-center gap-2 rounded-[10px] px-2 text-sm text-sub hover:bg-hover hover:text-ink"><UserRound size={16} />Profile</Link><button onClick={logout} className="flex h-10 items-center gap-2 rounded-[10px] px-2 text-sm text-sub hover:bg-hover hover:text-ink"><LogOut size={16} />Log out</button></div>
      </div>
    </div>
  );
}

function GlobalSearch() {
  const [q, setQ] = useState(''); const [res, setRes] = useState(null); const [open, setOpen] = useState(false); const [error, setError] = useState('');
  const nav = useNavigate(); const { open: dialog } = useWorkspace(); const box = useRef(null); const input = useRef(null);
  useEffect(() => {
    if (!q.trim()) { setRes(null); setError(''); return undefined; }
    let live = true;
    const t = setTimeout(() => api.get('/search', { params: { q: q.trim() } }).then((r) => { if (live) { setRes(r); setError(''); } }, (e) => { if (live) setError(e.message); }), 200);
    return () => { live = false; clearTimeout(t); };
  }, [q]);
  useEffect(() => {
    const down = (e) => { if (!box.current?.contains(e.target)) setOpen(false); };
    const key = (e) => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); input.current?.focus(); } };
    document.addEventListener('pointerdown', down); document.addEventListener('keydown', key);
    return () => { document.removeEventListener('pointerdown', down); document.removeEventListener('keydown', key); };
  }, []);
  const go = (fn) => () => { setOpen(false); setQ(''); fn(); };
  const groups = res ? [['Tasks', res.tasks, (t) => t.title, (t) => dialog('task', { id: t._id })], ['Projects', res.projects, (p) => p.name, (p) => nav(`/projects/${p._id}`)], ['Documents', res.documents, (d) => d.name, () => nav('/documents')], ['People', res.people, (p) => p.name, () => nav('/team')]].filter((g) => g[1].length) : [];
  return (
    <div ref={box} className="relative min-w-0 flex-1 md:max-w-md">
      <Search size={17} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-dim" />
      <input ref={input} type="search" aria-label="Search the workspace" placeholder="Search tasks, projects, files" value={q} onFocus={() => setOpen(true)} onChange={(e) => { setQ(e.target.value); setOpen(true); }} onKeyDown={(e) => e.key === 'Escape' && setOpen(false)} className="field !min-h-10 !bg-card !pl-9" />
      {open && q.trim() && (res || error) && <div className="absolute top-full right-0 left-0 z-40 mt-2 max-h-[70dvh] min-w-72 overflow-y-auto rounded-xl border border-line2 bg-raised p-1.5 shadow-2xl shadow-black/50">
        {error ? <p className="p-3 text-sm text-red">{error}</p> : !groups.length ? <p className="p-3 text-sm text-sub">Nothing matches "{q}".</p> : groups.map(([t, items, label, act]) => <div key={t}><p className="px-3 pt-2 pb-1 text-sm text-dim">{t}</p>{items.map((i) => <MenuItem key={i._id} onClick={go(() => act(i))}>{label(i)}</MenuItem>)}</div>)}
      </div>}
    </div>
  );
}

export default function AppLayout() {
  const { user, apply, organization, workspaces, workspace, selectWorkspace, isAdmin, canManage, logout } = useAuth();
  const { open } = useWorkspace(); const { connected } = useSocket();
  const nav = useNavigate(); const loc = useLocation(); const [drawer, setDrawer] = useState(false);
  const channels = useApi('/channels', { entities: ['channels'] });
  useSocketEvent('message:new', () => channels.reload()); useSocketEvent('channels:changed', () => channels.reload());
  useEffect(() => { document.getElementById('main')?.scrollTo(0, 0); }, [loc.pathname]);
  const unread = (channels.data || []).reduce((n, c) => n + c.unread, 0);
  const full = loc.pathname.startsWith('/messenger') || loc.pathname.startsWith('/assistant');
  return (
    <div className="flex h-dvh flex-col">
      {DemoBar && <DemoBar user={user} apply={apply} home={() => nav('/dashboard')} />}
      <div className="flex min-h-0 flex-1">
        <aside className="hidden w-60 shrink-0 border-r lg:block"><Sidebar unread={unread} /></aside>
        {drawer && <div className="fixed inset-0 z-50 bg-black/70 lg:hidden" onClick={() => setDrawer(false)}><div className="h-full w-72 border-r" onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.key === 'Escape' && setDrawer(false)}><Sidebar unread={unread} close={() => setDrawer(false)} /></div></div>}
        <div className="flex min-w-0 flex-1 flex-col">
          <header className="relative z-30 flex h-16 shrink-0 items-center gap-2 border-b bg-side px-3 sm:px-5">
            <IconButton icon={MenuIcon} label="Open menu" className="lg:hidden" onClick={() => setDrawer(true)} />
            <GlobalSearch />
            <div className="ml-auto flex items-center gap-1 sm:gap-2">
              <Menu width="w-64" button={(p) => <button {...p} aria-label={`Workspace: ${workspace.name}`} className="hidden h-10 max-w-52 items-center gap-2 rounded-[10px] border border-line2 px-3 hover:bg-hover md:flex"><span className="truncate">{workspace.name}</span><ChevronsUpDown size={15} className="shrink-0 text-dim" /></button>}>
                <p className="px-3 pt-2 pb-1 text-sm text-dim">{organization?.name}</p>
                {workspaces.map((w) => <MenuItem key={w._id} icon={w._id === workspace._id ? Check : undefined} active={w._id === workspace._id} onClick={() => { selectWorkspace(w._id); nav('/dashboard'); }}>{w.name}</MenuItem>)}
                {isAdmin && <MenuItem icon={Plus} onClick={() => nav('/create-workspace')}>New workspace</MenuItem>}
              </Menu>
              <Menu button={(p) => <Button {...p} variant="primary" className="!px-3" aria-label="Create new"><Plus size={17} /><span className="hidden sm:inline">Create</span></Button>}>
                {canManage && <><MenuItem icon={ListChecks} onClick={() => open('newTask')}>Task</MenuItem><MenuItem icon={FolderKanban} onClick={() => open('project')}>Project</MenuItem><MenuItem icon={Video} onClick={() => open('meeting')}>Meeting</MenuItem></>}
                <MenuItem icon={CalendarPlus} onClick={() => open('event')}>Calendar event</MenuItem><MenuItem icon={MessageSquare} onClick={() => open('channel')}>Conversation</MenuItem><MenuItem icon={Upload} onClick={() => open('upload')}>Document</MenuItem>
              </Menu>
              <Notifications />
              <IconButton icon={Bot} label="Ask TeamOS AI" className="hidden sm:inline-grid" onClick={() => nav('/assistant')} />
              <Menu button={(p) => <button {...p} aria-label="Your account" className="rounded-full p-1"><Avatar user={user} size={34} /></button>}>
                <p className="px-3 pt-2 font-medium">{user.name}</p><p className="truncate px-3 pb-2 text-sm text-sub">{user.email}</p>
                {workspaces.length > 1 && <div className="border-y py-1 md:hidden">{workspaces.map((w) => <MenuItem key={w._id} active={w._id === workspace._id} onClick={() => selectWorkspace(w._id)}>{w.name}</MenuItem>)}</div>}
                <MenuItem icon={UserRound} onClick={() => nav('/settings/profile')}>Profile settings</MenuItem><MenuItem icon={LogOut} onClick={logout}>Log out</MenuItem>
              </Menu>
            </div>
          </header>
          {!connected && <p role="status" className="flex items-center gap-2 border-b bg-[#3b2d13] px-5 py-2 text-sm text-amber"><WifiOff size={15} />Live updates are paused. Reconnecting.</p>}
          <main id="main" className={cx('min-h-0 flex-1', full ? 'overflow-hidden' : 'overflow-y-auto')}>{full ? <Outlet /> : <div className="mx-auto max-w-[1320px] px-4 py-7 sm:px-7"><Outlet /></div>}</main>
        </div>
      </div>
      <Dialogs />
    </div>
  );
}
