import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, FolderKanban, RefreshCw, Video } from 'lucide-react';
import { shortDay } from '@shared/dates.js';
import { api } from '../services/api.js';
import { useApi } from '../hooks/useApi.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useWorkspace } from '../context/WorkspaceContext.jsx';
import { Badge, Button, Empty, IconButton, Logo, Progress, Resource } from '../components/ui.jsx';
import { TaskRow } from '../components/TaskViews.jsx';
import ActivityFeed from '../components/ActivityFeed.jsx';
import { cx, dateTime } from '../utils/format.js';

const Panel = ({ title, to, children, className }) => <section className={cx('card overflow-hidden', className)}><div className="flex min-h-14 items-center justify-between border-b px-5"><h2 className="font-semibold">{title}</h2>{to && <Link to={to} className="flex h-10 items-center gap-1 text-sm text-sub hover:text-ink">View all <ArrowRight size={14} /></Link>}</div>{children}</section>;

/** Shows the built-in summary at once, then swaps in the language model's version if there is one. */
function Insight({ d }) {
  const [ai, setAi] = useState(null); const [busy, setBusy] = useState(false); const { workspace } = useAuth();
  const load = async (refresh) => { setBusy(true); try { setAi(await api.post('/ai/insights', { refresh })); } catch { /* the built-in summary stays */ } finally { setBusy(false); } };
  useEffect(() => { load(false); }, [workspace._id]);
  const risks = d.projects.filter((p) => ['late', 'at_risk'].includes(p.stats.health)); const live = ai?.engine === 'groq';
  return (
    <section className="flex flex-col panel-glow rounded-[20px] p-5 sm:p-6">
      <div className="flex items-center gap-3"><Logo size={28} tone="cyan" /><h2 className="flex-1 font-semibold">AI project insight</h2><IconButton icon={RefreshCw} label="Refresh insight" size={16} disabled={busy} onClick={() => load(true)} className={cx('!text-[#bdd2d6]', busy && '[&_svg]:animate-spin')} /></div>
      <p className="mt-3 max-w-[62ch] text-[19px] leading-snug">{live ? ai.text : d.insight}</p>
      {risks.length > 0 && <ul className="mt-5 space-y-2 border-t border-[#2c4f58] pt-4">{risks.map((p) => <li key={p._id} className="flex flex-wrap items-baseline gap-x-3 gap-y-1"><Badge value={p.stats.health} /><Link to={`/projects/${p._id}`} className="font-medium hover:underline">{p.name}</Link><span className="text-sm text-[#bdd2d6]">{p.stats.reasons[p.stats.reasons.length - 1]}</span></li>)}</ul>}
      <div className="mt-auto pt-5"><Link to="/assistant" className="inline-flex h-10 items-center gap-2 rounded-[10px] btn-ice px-4">Ask TeamOS AI</Link></div>
    </section>
  );
}
export default function Dashboard() {
  const { user, canManage } = useAuth(); const { nameOf, open } = useWorkspace(); const [view, setView] = useState('mine');
  const state = useApi('/dashboard', { entities: ['tasks', 'projects', 'meetings', 'activity', 'members'] }); const tasks = useApi('/tasks', { entities: ['tasks'] });
  const h = new Date().getHours(); const hello = h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
  return (
    <>
      <h1 className="text-[32px] leading-tight font-semibold">{hello}, {user.name.split(' ')[0]}</h1><p className="mt-1 mb-6 text-sub">Here's what's happening with your team today.</p>
      <Resource state={state}>{(d) => {
        const k = d.kpis; const all = tasks.data || [];
        const lists = { mine: d.mine.next, in_progress: all.filter((t) => t.status === 'in_progress'), pending: all.filter((t) => t.status !== 'completed'), overdue: d.overdue, completed: all.filter((t) => t.status === 'completed').sort((a, b) => Date.parse(b.completedAt) - Date.parse(a.completedAt)) };
        const names = { mine: 'My tasks', in_progress: 'In progress', pending: 'Pending', overdue: 'Overdue', completed: 'Completed' };
        const counts = { mine: d.mine.pending, in_progress: k.byStatus.in_progress, pending: k.pending, overdue: k.overdue, completed: k.completed };
        return (
          <div className="space-y-5">
            <div className="grid gap-5 xl:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
              <Insight d={d} />
              <dl className="card grid grid-cols-2 overflow-hidden sm:grid-cols-3">{[['Total projects', k.projects, '/projects'], ['Total tasks', k.total, '/tasks'], ['Completed tasks', k.completed, '/tasks?status=completed'], ['Pending tasks', k.pending, '/tasks'], ['Overdue tasks', k.overdue, '/tasks?overdue=true', k.overdue > 0], ['Team members', k.members, '/team']].map(([t, n, to, warn]) => <Link key={t} to={to} className="flex min-h-28 flex-col justify-between border-r border-b p-4 transition-colors hover:bg-raised sm:p-5"><dt className="text-sm text-sub">{t}</dt><dd className={cx('text-[34px] leading-none font-semibold', warn && 'text-red')}>{n}</dd></Link>)}</dl>
            </div>
            <Panel title="Project overview" to="/projects">
              {!d.projects.length ? <Empty icon={FolderKanban} title="No projects yet" action={canManage && <Button variant="primary" onClick={() => open('project')}>Create a project</Button>}>{canManage ? 'Create one, then add its first tasks.' : 'You will see projects here when you are added to one.'}</Empty> : <div className="divide-y">{d.projects.map((p) => (
                <Link key={p._id} to={`/projects/${p._id}`} className="grid items-center gap-x-6 gap-y-3 px-5 py-4 transition-colors hover:bg-raised md:grid-cols-[minmax(0,2.2fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1.3fr)_auto]">
                  <span className="min-w-0"><span className="block font-medium">{p.name}</span><span className="line-clamp-1 text-sm text-sub">{p.description}</span></span><span className="text-sm text-sub"><span className="md:hidden">Managed by </span>{nameOf(p.managerId)}</span><span className="text-sm text-sub">{shortDay(p.startDate)} to {shortDay(p.endDate)}</span>
                  <span className="flex items-center gap-3"><Progress value={p.stats.progress} label={`${p.name} progress`} /><span className="w-10 text-right text-sm">{p.stats.progress}%</span></span><span className="md:w-24 md:text-right"><Badge value={p.status} /></span>
                </Link>))}</div>}
            </Panel>
            <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
              <div className="space-y-5">
                <section className="card overflow-hidden"><div role="tablist" aria-label="Task overview" className="flex gap-1 overflow-x-auto border-b px-3">{Object.keys(names).map((key) => <button key={key} role="tab" aria-selected={view === key} onClick={() => setView(key)} className={cx('flex h-14 shrink-0 items-center gap-2 border-b-2 px-2.5', view === key ? 'border-mint font-semibold' : 'border-transparent text-sub hover:text-ink')}>{names[key]}<span className={cx('text-sm font-normal', key === 'overdue' && counts.overdue ? 'text-red' : 'text-dim')}>{counts[key]}</span></button>)}</div>
                  <div className="divide-y">{lists[view].slice(0, 6).map((t) => <TaskRow key={t._id} task={t} />)}{!lists[view].length && <p className="px-5 py-10 text-center text-sm text-sub">{view === 'overdue' ? 'Nothing is overdue.' : 'No tasks here.'}</p>}</div></section>
                <div className="grid gap-5 md:grid-cols-2">
                  <Panel title="Upcoming deadlines" to="/calendar"><div className="divide-y">{d.deadlines.slice(0, 5).map((t) => <TaskRow key={t._id} task={t} />)}{!d.deadlines.length && <p className="px-5 py-8 text-center text-sm text-sub">No deadlines in the next 10 days.</p>}</div></Panel>
                  <Panel title="Upcoming meetings" to="/meetings"><div className="divide-y">{d.meetings.map((m) => <Link key={m._id} to={`/meetings/${m._id}`} className="flex items-center gap-3 px-5 py-3 hover:bg-raised"><Video size={18} className="shrink-0 text-cyan" /><span className="min-w-0"><span className="block truncate font-medium">{m.title}</span><span className="text-sm text-dim">{dateTime(m.start)}</span></span></Link>)}{!d.meetings.length && <p className="px-5 py-8 text-center text-sm text-sub">No meetings are scheduled.</p>}</div></Panel>
                </div>
              </div>
              <Panel title="Activity"><ActivityFeed items={d.activity} /></Panel>
            </div>
          </div>);
      }}</Resource>
    </>
  );
}
