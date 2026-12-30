import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Pencil, Plus, Trash2, Upload } from 'lucide-react';
import { shortDay } from '@shared/dates.js';
import { LABELS, TASK_STATUSES } from '@shared/constants.js';
import { api } from '../services/api.js';
import { useApi } from '../hooks/useApi.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useWorkspace } from '../context/WorkspaceContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { Avatar, Badge, Button, Confirm, Empty, IconButton, Priority, Progress, Resource, Segmented, Tabs } from '../components/ui.jsx';
import { Board, TaskList } from '../components/TaskViews.jsx';
import ActivityFeed from '../components/ActivityFeed.jsx';
import DocumentList from '../components/DocumentList.jsx';
import Conversation from '../components/Conversation.jsx';

export default function ProjectDetail() {
  const { id } = useParams(); const nav = useNavigate(); const toast = useToast(); const { canManage } = useAuth(); const { memberOf, nameOf, open } = useWorkspace();
  const [tab, setTab] = useState('overview'); const [view, setView] = useState('board'); const [removing, setRemoving] = useState(false);
  const project = useApi(`/projects/${id}`, { entities: ['projects', 'tasks'] }); const tasks = useApi('/tasks', { params: { projectId: id }, entities: ['tasks'] }); const activity = useApi('/activity', { params: { projectId: id }, entities: ['activity'] }); const docs = useApi('/documents', { params: { projectId: id }, entities: ['documents'] }); const channels = useApi('/channels', { entities: ['channels'] });
  const channel = channels.data?.find((c) => c.type === 'project' && c.projectId === id);
  return (
    <>
      <Link to="/projects" className="mb-3 inline-flex h-9 items-center gap-2 text-sm text-sub hover:text-ink"><ArrowLeft size={16} />Projects</Link>
      <Resource state={project}>{(p) => (
        <>
          <header className="flex flex-wrap items-start justify-between gap-4"><div className="min-w-0"><h1 className="text-[30px] leading-tight font-semibold">{p.name}</h1><div className="mt-2 flex flex-wrap items-center gap-3"><Badge value={p.status} />{p.stats.health !== 'done' && <Badge value={p.stats.health} />}<Priority value={p.priority} /></div></div>
            {canManage && <div className="flex gap-2"><Button icon={Plus} variant="primary" onClick={() => open('newTask', { projectId: id })}>Add task</Button><IconButton icon={Pencil} label="Edit project" onClick={() => open('project', { project: p })} /><IconButton icon={Trash2} label="Delete project" onClick={() => setRemoving(true)} /></div>}</header>
          <div className="my-6"><Tabs label="Project sections" value={tab} onChange={setTab} tabs={[['overview', 'Overview'], ['tasks', 'Tasks', p.stats.total], ['team', 'Team', p.members.length], ['files', 'Files', docs.data?.length], ['discussions', 'Discussions'], ['activity', 'Activity']]} /></div>
          {tab === 'overview' && <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
            <div className="card p-6"><div className="flex items-end justify-between"><p className="text-[48px] leading-none font-semibold">{p.stats.progress}%</p><p className="text-sub">{p.stats.completed} of {p.stats.total} tasks completed</p></div><div className="mt-4"><Progress value={p.stats.progress} /></div>
              <dl className="mt-7 grid grid-cols-2 gap-4 sm:grid-cols-5">{TASK_STATUSES.map((s) => <div key={s}><dt className="text-sm text-sub">{LABELS[s]}</dt><dd className="mt-1 text-2xl font-semibold">{p.stats.byStatus[s]}</dd></div>)}</dl>
              {p.stats.reasons.length > 0 && <div className="mt-7 rounded-xl border border-[#5b4519] bg-[#261d0c] p-4"><p className="font-medium text-amber">Needs attention</p><ul className="mt-1.5 list-disc space-y-1 pl-5 text-[#ecd9b4]">{p.stats.reasons.map((r) => <li key={r}>{r}</li>)}</ul></div>}</div>
            <div className="card p-6"><h2 className="font-semibold">About</h2><p className="mt-2 whitespace-pre-wrap text-sub">{p.description || 'No description yet.'}</p><dl className="mt-6 space-y-4">{[['Project manager', <span key="m" className="flex items-center gap-2"><Avatar user={memberOf(p.managerId)} size={26} />{nameOf(p.managerId)}</span>], ['Start date', shortDay(p.startDate)], ['Deadline', shortDay(p.endDate)]].map(([t, v]) => <div key={t} className="flex items-center justify-between gap-3"><dt className="text-sub">{t}</dt><dd>{v}</dd></div>)}</dl></div>
          </div>}
          {tab === 'tasks' && <Resource state={tasks}>{(list) => <><div className="mb-4"><Segmented label="View" value={view} onChange={setView} options={[['board', 'Board'], ['list', 'List']]} /></div>{!list.length ? <div className="card"><Empty title="No tasks in this project" action={canManage && <Button variant="primary" onClick={() => open('newTask', { projectId: id })}>Add a task</Button>} /></div> : view === 'board' ? <Board tasks={list} setTasks={tasks.setData} projectId={id} /> : <TaskList tasks={list} hideProject />}</>}</Resource>}
          {tab === 'team' && <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{p.members.map((m) => { const mine = (tasks.data || []).filter((t) => t.assigneeId === m); const d = mine.filter((t) => t.status === 'completed').length; const u = memberOf(m); return <div key={m} className="card flex items-center gap-3 p-4"><Avatar user={u} size={42} presence /><div className="min-w-0"><p className="truncate font-medium">{nameOf(m)}</p><p className="truncate text-sm text-sub">{m === p.managerId ? 'Project manager' : u?.title || LABELS[u?.role]}</p><p className="text-sm text-dim">{mine.length - d} open, {d} completed</p></div></div>; })}</div>}
          {tab === 'files' && <><div className="mb-4"><Button icon={Upload} onClick={() => open('upload', { projectId: id })}>Upload</Button></div><Resource state={docs}>{(l) => <DocumentList docs={l} hideProject />}</Resource></>}
          {tab === 'discussions' && (channel ? <div className="card h-[min(620px,70dvh)] overflow-hidden"><Conversation channel={channel} key={channel._id} /></div> : <div className="card"><Empty title={channels.loading ? 'Loading' : 'You are not in this channel'}>{!channels.loading && 'Project discussions are open to the project team. Edit the project to add yourself.'}</Empty></div>)}
          {tab === 'activity' && <div className="card"><Resource state={activity}>{(l) => <ActivityFeed items={l} />}</Resource></div>}
          {removing && <Confirm title="Delete this project?" match={p.name} onClose={() => setRemoving(false)} onConfirm={async () => { await api.delete(`/projects/${id}`); toast('Project deleted.'); nav('/projects'); }}><p>This deletes {p.stats.total} tasks, {docs.data?.length || 0} files and the project channel. It cannot be undone.</p></Confirm>}
        </>)}</Resource>
    </>
  );
}
