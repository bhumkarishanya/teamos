import { useState } from 'react';
import { MessageSquare, Plus, SquareCheck } from 'lucide-react';
import { LABELS, TASK_STATUSES } from '@shared/constants.js';
import { isOverdue } from '@shared/metrics.js';
import { api } from '../services/api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useWorkspace } from '../context/WorkspaceContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { Avatar, Badge, Priority } from './ui.jsx';
import { cx, dueLabel } from '../utils/format.js';

const DOT = { todo: '#7f938c', in_progress: '#3f8fe0', in_review: '#9085e9', completed: '#1fa97a', blocked: '#d95926' };
const Due = ({ task }) => { const { today } = useWorkspace(); return <span className={cx('text-sm whitespace-nowrap', isOverdue(task, today) ? 'text-red' : 'text-sub')}>{dueLabel(task, today)}</span>; };

export function Board({ tasks, setTasks, projectId }) {
  const { canManage, user } = useAuth(); const { open, memberOf, projectOf } = useWorkspace(); const toast = useToast(); const [over, setOver] = useState(null);
  const may = (t) => canManage || t.assigneeId === user._id;
  const move = async (task, status) => {
    if (!task || task.status === status) return;
    if (!may(task)) { toast('You can only move tasks that are assigned to you.', 'error'); return; }
    setTasks((l) => l.map((t) => (t._id === task._id ? { ...t, status } : t)));
    try { await api.put(`/tasks/${task._id}`, { status }); } catch (e) { setTasks((l) => l.map((t) => (t._id === task._id ? { ...t, status: task.status } : t))); toast(e.message, 'error'); }
  };
  return (
    <div className="-mx-4 flex snap-x scroll-px-4 gap-3 overflow-x-auto px-4 pb-4 sm:mx-0 sm:px-0">
      {TASK_STATUSES.map((s) => { const list = tasks.filter((t) => t.status === s); return (
        <section key={s} aria-label={LABELS[s]} onDragOver={(e) => { e.preventDefault(); setOver(s); }} onDragLeave={(e) => !e.currentTarget.contains(e.relatedTarget) && setOver(null)} onDrop={(e) => { e.preventDefault(); setOver(null); const id = e.dataTransfer.getData('text/plain'); move(tasks.find((t) => t._id === id), s); }}
          className={cx('flex w-[272px] shrink-0 snap-start flex-col rounded-2xl border p-2.5 transition-colors xl:w-auto xl:min-w-0 xl:flex-1', over === s ? 'border-mint bg-mintdeep/50' : 'bg-side')}>
          <h2 className="flex h-9 items-center gap-2 px-1.5 text-[15px] font-medium"><span className="h-2.5 w-2.5 rounded-full" style={{ background: DOT[s] }} />{LABELS[s]}<span className="font-normal text-dim">{list.length}</span>
            {canManage && <button aria-label={`Add a task to ${LABELS[s]}`} onClick={() => open('newTask', { status: s, projectId })} className="ml-auto grid h-9 w-9 place-items-center rounded-lg text-sub hover:bg-hover hover:text-ink"><Plus size={16} /></button>}</h2>
          <div className="mt-1.5 flex min-h-24 flex-1 flex-col gap-2.5">
            {list.map((t) => (
              <article key={t._id} draggable={may(t)} onClick={(e) => !e.target.closest('button, select') && open('task', { id: t._id })} onDragStart={(e) => { e.dataTransfer.setData('text/plain', t._id); e.dataTransfer.effectAllowed = 'move'; }} className={cx('relative rounded-xl border bg-card p-3 transition-colors hover:border-line2 hover:bg-raised', may(t) && 'cursor-grab active:cursor-grabbing')}>
                <h3 className="leading-snug font-medium"><span role="button" tabIndex={0} onClick={(e) => { e.stopPropagation(); open('task', { id: t._id }); }} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open('task', { id: t._id }); } }}>{t.title}</span></h3>
                {!projectId && <p className="mt-1 truncate text-sm text-dim">{projectOf(t.projectId)?.name}</p>}
                {t.status === 'blocked' && t.blockedReason && <p className="mt-2 text-sm text-[#ffb693]">{t.blockedReason}</p>}
                <div className="mt-3 flex flex-wrap items-center justify-between gap-x-2 gap-y-1"><Priority value={t.priority} /><Due task={t} /></div>
                <div className="mt-2.5 flex items-center gap-2.5 text-sm text-dim"><Avatar user={memberOf(t.assigneeId)} size={24} />{t.subtasks.length > 0 && <span className="flex items-center gap-1" title="Subtasks"><SquareCheck size={14} />{t.subtasks.filter((x) => x.done).length}/{t.subtasks.length}</span>}{t.comments.length > 0 && <span className="flex items-center gap-1" title="Comments"><MessageSquare size={14} />{t.comments.length}</span>}
                  {may(t) && <select aria-label={`Move ${t.title}`} value={t.status} onChange={(e) => move(t, e.target.value)} className="relative z-10 ml-auto h-8 w-16 shrink-0 rounded-md bg-transparent text-sm text-dim hover:text-ink">{TASK_STATUSES.map((x) => <option key={x} value={x} className="bg-raised text-ink">{x === t.status ? 'Move' : LABELS[x]}</option>)}</select>}</div>
              </article>))}
            {!list.length && <p className="grid flex-1 place-items-center text-sm text-dim">No tasks</p>}
          </div>
        </section>); })}
    </div>
  );
}
export function TaskList({ tasks, hideProject }) {
  const { open, memberOf, nameOf, projectOf } = useWorkspace();
  return (
    <div className="card overflow-hidden">
      <table className="w-full text-left max-md:block">
        <thead className="border-b text-sm text-dim max-md:hidden"><tr>{['Task', !hideProject && 'Project', 'Assigned to', 'Priority', 'Status', 'Due date'].filter(Boolean).map((h) => <th key={h} className="px-4 py-3 font-medium">{h}</th>)}</tr></thead>
        <tbody className="divide-y max-md:block">{tasks.map((t) => (
          <tr key={t._id} className="relative transition-colors hover:bg-raised max-md:flex max-md:flex-wrap max-md:items-center max-md:gap-x-4 max-md:gap-y-2 max-md:p-4">
            <td className="md:px-4 md:py-3 max-md:w-full"><button onClick={() => open('task', { id: t._id })} className="text-left font-medium after:absolute after:inset-0 after:content-['']">{t.title}</button></td>
            {!hideProject && <td className="text-sub md:px-4 md:py-3 max-md:w-full max-md:text-sm">{projectOf(t.projectId)?.name}</td>}
            <td className="md:px-4 md:py-3"><span className="flex items-center gap-2 whitespace-nowrap"><Avatar user={memberOf(t.assigneeId)} size={26} /><span className="max-lg:sr-only">{nameOf(t.assigneeId)}</span></span></td>
            <td className="md:px-4 md:py-3"><Priority value={t.priority} /></td><td className="md:px-4 md:py-3"><Badge value={t.status} /></td><td className="md:px-4 md:py-3"><Due task={t} /></td>
          </tr>))}</tbody>
      </table>
    </div>
  );
}
export function TaskRow({ task }) {
  const { open, memberOf, projectOf } = useWorkspace();
  return <button onClick={() => open('task', { id: task._id })} className="flex w-full items-center gap-3 px-5 py-3 text-left transition-colors hover:bg-raised"><span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: DOT[task.status] }} title={LABELS[task.status]} /><span className="min-w-0 flex-1"><span className="block truncate font-medium">{task.title}</span><span className="block truncate text-sm text-dim">{projectOf(task.projectId)?.name}</span></span><Due task={task} /><Avatar user={memberOf(task.assigneeId)} size={26} /></button>;
}
