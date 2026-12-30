import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ListChecks, Plus, X } from 'lucide-react';
import { LABELS, PRIORITIES, TASK_STATUSES } from '@shared/constants.js';
import { addDays, weekStart } from '@shared/dates.js';
import { isOverdue } from '@shared/metrics.js';
import { useApi } from '../hooks/useApi.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useWorkspace } from '../context/WorkspaceContext.jsx';
import { Button, Empty, PageHead, Resource, Segmented } from '../components/ui.jsx';
import { Board, TaskList } from '../components/TaskViews.jsx';
import { MemberOptions, ProjectOptions } from '../components/forms.jsx';
import { read, write } from '../utils/storage.js';

export default function Tasks() {
  const [sp, setSp] = useSearchParams(); const { user, canManage } = useAuth(); const { open, today } = useWorkspace();
  const [view, setV] = useState(sp.get('status') || sp.get('overdue') ? 'list' : read('teamos.taskView') || 'board'); const setView = (v) => { setV(v); write('teamos.taskView', v); };
  const [f, setF] = useState({ status: sp.get('status') || '', priority: '', projectId: '', assigneeId: '', due: sp.get('overdue') ? 'overdue' : '' });
  const linked = sp.get('task');
  useEffect(() => { if (linked) { open('task', { id: linked }); setSp({}, { replace: true }); } }, [linked]);
  const state = useApi('/tasks', { entities: ['tasks'] });
  const week = addDays(weekStart(today), 6); const none = !Object.values(f).some(Boolean);
  const dueOk = (t) => ({ '': true, overdue: isOverdue(t, today), today: t.dueDate === today, week: t.dueDate && t.dueDate >= today && t.dueDate <= week, later: t.dueDate > week, none: !t.dueDate }[f.due]);
  const pick = (t) => (view !== 'mine' || t.assigneeId === user._id) && (!f.status || t.status === f.status) && (!f.priority || t.priority === f.priority) && (!f.projectId || t.projectId === f.projectId) && (!f.assigneeId || view === 'mine' || (f.assigneeId === 'none' ? !t.assigneeId : t.assigneeId === f.assigneeId)) && dueOk(t);
  const sel = (key, label, children) => <select key={key} aria-label={label} value={f[key]} onChange={(e) => setF({ ...f, [key]: e.target.value })} className="field !w-auto !min-w-36 flex-1 sm:flex-none">{children}</select>;
  return (
    <>
      <PageHead title="Tasks">{canManage && <Button variant="primary" icon={Plus} onClick={() => open('newTask')}>New task</Button>}</PageHead>
      <div className="mb-5 flex flex-wrap items-center gap-2"><Segmented label="View" value={view} onChange={setView} options={[['board', 'Board'], ['list', 'List'], ['mine', 'My tasks']]} /><span className="mx-1 hidden h-6 border-l sm:block" />
        {sel('status', 'Status', <><option value="">All statuses</option>{TASK_STATUSES.map((s) => <option key={s} value={s}>{LABELS[s]}</option>)}</>)}{sel('priority', 'Priority', <><option value="">All priorities</option>{PRIORITIES.map((s) => <option key={s} value={s}>{LABELS[s]}</option>)}</>)}{sel('projectId', 'Project', <ProjectOptions none="All projects" />)}{view !== 'mine' && sel('assigneeId', 'Assigned member', <><MemberOptions none="Everyone" /><option value="none">Unassigned</option></>)}{sel('due', 'Deadline', <><option value="">Any deadline</option><option value="overdue">Overdue</option><option value="today">Due today</option><option value="week">Due this week</option><option value="later">After this week</option><option value="none">No date</option></>)}
        {!none && <Button variant="ghost" size="sm" icon={X} onClick={() => setF({ status: '', priority: '', projectId: '', assigneeId: '', due: '' })}>Clear</Button>}</div>
      <Resource state={state}>{(all) => { const list = all.filter(pick).sort((a, b) => (a.status === 'completed') - (b.status === 'completed') || (a.dueDate || '9').localeCompare(b.dueDate || '9'));
        if (!list.length) return <div className="card"><Empty icon={ListChecks} title={!none ? 'No tasks match these filters' : view === 'mine' ? 'Nothing is assigned to you' : 'No tasks yet'} action={none && canManage && view !== 'mine' && <Button variant="primary" onClick={() => open('newTask')}>Create a task</Button>} /></div>;
        return view === 'board' ? <Board tasks={list} setTasks={state.setData} /> : <TaskList tasks={list} />; }}</Resource>
    </>
  );
}
