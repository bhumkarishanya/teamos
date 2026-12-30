import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, CircleCheck, Pencil, Plus, Trash2, Video } from 'lucide-react';
import { LABELS, MEETING_STATUSES } from '@shared/constants.js';
import { api } from '../services/api.js';
import { useApi } from '../hooks/useApi.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useWorkspace } from '../context/WorkspaceContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { AvatarStack, Badge, Button, Confirm, Empty, IconButton, Logo, PageHead, Resource, Textarea } from '../components/ui.jsx';
import { MemberOptions, ProjectOptions } from '../components/forms.jsx';
import { dateTime, time } from '../utils/format.js';

function List() {
  const { canManage } = useAuth(); const { open, memberOf, projectOf } = useWorkspace(); const state = useApi('/meetings', { entities: ['meetings'] });
  return (
    <><PageHead title="Meetings">{canManage && <Button variant="primary" icon={Plus} onClick={() => open('meeting')}>Schedule meeting</Button>}</PageHead>
      <Resource state={state}>{(all) => { if (!all.length) return <div className="card"><Empty icon={Video} title="No meetings yet" action={canManage && <Button variant="primary" onClick={() => open('meeting')}>Schedule a meeting</Button>} /></div>;
        const next = all.filter((m) => Date.parse(m.end) > Date.now() && ['scheduled', 'in_progress'].includes(m.status)).reverse(); const past = all.filter((m) => !next.includes(m));
        return <div className="space-y-8">{[['Upcoming', next, 'Nothing is scheduled.'], ['Past and cancelled', past, 'No past meetings.']].map(([t, l, e]) => <section key={t}><h2 className="mb-3 text-lg font-semibold">{t}</h2>{l.length ? <div className="card divide-y overflow-hidden">{l.map((m) => { const d = new Date(m.start); return <Link key={m._id} to={`/meetings/${m._id}`} className="flex flex-wrap items-center gap-x-5 gap-y-3 px-5 py-4 transition-colors hover:bg-raised"><span className="w-14 shrink-0 text-center"><span className="block text-2xl leading-none font-semibold">{d.getDate()}</span><span className="text-sm text-sub">{d.toLocaleDateString('en-GB', { month: 'short' })}</span></span><span className="min-w-0 flex-1 basis-48"><span className="block font-medium">{m.title}</span><span className="text-sm text-sub">{time(m.start)} to {time(m.end)}{m.projectId && `. ${projectOf(m.projectId)?.name || ''}`}</span></span><AvatarStack users={m.participants.map(memberOf)} /><Badge value={m.status} /></Link>; })}</div> : <p className="text-sub">{e}</p>}</section>)}</div>; }}</Resource></>
  );
}
/** Suggested items: the manager edits and ticks them, and only then do they become tasks. */
function ActionItems({ meeting, onSaved }) {
  const { projects, nameOf, open } = useWorkspace(); const { canManage } = useAuth(); const toast = useToast();
  const fresh = () => meeting.actionItems.filter((a) => !a.taskId).map((a) => ({ itemId: a._id, title: a.title, assigneeId: a.assigneeId || '', dueDate: a.dueDate || '', on: true }));
  const [rows, setRows] = useState(fresh); const [projectId, setProject] = useState(meeting.projectId || projects[0]?._id || ''); const [busy, setBusy] = useState(false); const key = meeting.actionItems.map((a) => a._id + a.taskId).join();
  useEffect(() => { setRows(fresh()); }, [key]);
  const put = (i, p) => setRows((r) => r.map((x, j) => (j === i ? { ...x, ...p } : x))); const on = rows.filter((r) => r.on); const done = meeting.actionItems.filter((a) => a.taskId);
  const create = async () => { setBusy(true); try { onSaved(await api.post(`/meetings/${meeting._id}/tasks`, { projectId, items: on.map(({ on: _, ...r }) => r) })); toast(`${on.length} ${on.length === 1 ? 'task' : 'tasks'} created.`); } catch (e) { toast(e.message, 'error'); } finally { setBusy(false); } };
  return (
    <div>{done.map((a) => <button key={a._id} onClick={() => open('task', { id: a.taskId })} className="flex min-h-11 w-full items-center gap-3 text-left hover:text-mint"><CircleCheck size={18} className="shrink-0 text-mint" />{a.title}<span className="ml-auto text-sm text-dim">{nameOf(a.assigneeId)}</span></button>)}
      {rows.length > 0 && !canManage && <ul className="list-disc space-y-1 pl-5">{rows.map((r) => <li key={r.itemId}>{r.title} <span className="text-sub">({nameOf(r.assigneeId)})</span></li>)}</ul>}
      {rows.length > 0 && canManage && <div className="space-y-3">{rows.map((r, i) => <div key={r.itemId} className="flex gap-3 rounded-xl border bg-bg p-3"><input type="checkbox" aria-label={`Create a task for ${r.title}`} className="mt-3 h-4 w-4 shrink-0" checked={r.on} onChange={(e) => put(i, { on: e.target.checked })} /><div className="grid flex-1 gap-2 sm:grid-cols-2"><input aria-label="Task title" className="field sm:col-span-2" value={r.title} onChange={(e) => put(i, { title: e.target.value })} /><select aria-label="Assign to" className="field" value={r.assigneeId} onChange={(e) => put(i, { assigneeId: e.target.value })}><MemberOptions /></select><input aria-label="Deadline" type="date" className="field" value={r.dueDate} onChange={(e) => put(i, { dueDate: e.target.value })} /></div></div>)}
        <div className="flex flex-wrap items-center gap-2"><select aria-label="Project for the new tasks" className="field !w-auto" value={projectId} onChange={(e) => setProject(e.target.value)}><ProjectOptions none={projectId ? null : 'Choose a project'} /></select><Button variant="primary" busy={busy} disabled={!on.length || !projectId} onClick={create}>Create {on.length} {on.length === 1 ? 'task' : 'tasks'}</Button></div><p className="text-sm text-dim">These are suggestions. No task is created until you press the button.</p></div>}
    </div>
  );
}
function Detail({ id }) {
  const { canManage } = useAuth(); const { memberOf, nameOf, projectOf, open } = useWorkspace(); const toast = useToast(); const nav = useNavigate(); const state = useApi(`/meetings/${id}`, { entities: ['meetings'] });
  const [notes, setNotes] = useState(null); const [busy, setBusy] = useState(''); const [removing, setRemoving] = useState(false); const m = state.data;
  const run = async (name, fn) => { setBusy(name); try { await fn(); } catch (e) { toast(e.message, 'error'); } finally { setBusy(''); } };
  const saveNotes = async () => { if (notes !== null && notes !== m.notes) { state.setData(await api.put(`/meetings/${id}`, { notes })); setNotes(null); } };
  const analyse = () => run('ai', async () => { await saveNotes(); const r = await api.post('/ai/summarize', { meetingId: id }); state.setData(r.meeting); toast(r.engine === 'built-in' ? 'Notes read by the built-in rules. Check the result.' : 'Notes summarized.'); });
  const url = m?.location && /^https?:\/\//.test(m.location);
  return (
    <><Link to="/meetings" className="mb-3 inline-flex h-9 items-center gap-2 text-sm text-sub hover:text-ink"><ArrowLeft size={16} />Meetings</Link>
      <Resource state={state}>{() => <>
        <header className="flex flex-wrap items-start justify-between gap-4"><div><h1 className="text-[30px] leading-tight font-semibold">{m.title}</h1><p className="mt-1 text-sub">{dateTime(m.start)} to {time(m.end)}{m.projectId && projectOf(m.projectId) && <>, <Link className="hover:text-ink hover:underline" to={`/projects/${m.projectId}`}>{projectOf(m.projectId).name}</Link></>}</p></div>
          <div className="flex items-center gap-2">{canManage ? <><select aria-label="Meeting status" className="field !w-auto" value={m.status} disabled={busy === 'status'} onChange={(e) => { const status = e.target.value; run('status', async () => state.setData(await api.put(`/meetings/${id}`, { status }))); }}>{MEETING_STATUSES.map((s) => <option key={s} value={s}>{LABELS[s]}</option>)}</select><IconButton icon={Pencil} label="Edit meeting" onClick={() => open('meeting', { meeting: m })} /><IconButton icon={Trash2} label="Delete meeting" onClick={() => setRemoving(true)} /></> : <Badge value={m.status} />}</div></header>
        <div className="mt-7 grid items-start gap-5 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
          <div className="space-y-5"><section className="card p-5"><h2 className="mb-3 font-semibold">Notes</h2>{canManage ? <><Textarea id="notes" aria-label="Meeting notes" rows={8} placeholder="What was discussed, what was decided, and who will do what." value={notes ?? m.notes} onChange={(e) => setNotes(e.target.value)} /><div className="mt-3 flex flex-wrap gap-2"><Button busy={busy === 'notes'} disabled={notes === null || notes === m.notes} onClick={() => run('notes', async () => { await saveNotes(); toast('Notes saved.'); })}>Save notes</Button><Button variant="primary" busy={busy === 'ai'} disabled={!(notes ?? m.notes).trim()} onClick={analyse}>Summarize with AI</Button></div></> : <p className="whitespace-pre-wrap text-sub">{m.notes || 'No notes yet.'}</p>}</section>
            {(m.summary || m.decisions.length > 0 || m.actionItems.length > 0) && <section className="card space-y-6 p-5"><h2 className="flex items-center gap-2.5 font-semibold"><Logo size={24} tone="cyan" />Summary</h2>{m.summary && <p className="text-[17px]">{m.summary}</p>}{m.decisions.length > 0 && <div><h3 className="mb-2 font-medium text-sub">Decisions</h3><ul className="list-disc space-y-1.5 pl-5">{m.decisions.map((d) => <li key={d}>{d}</li>)}</ul></div>}{m.actionItems.length > 0 && <div><h3 className="mb-2 font-medium text-sub">Action items</h3><ActionItems meeting={m} onSaved={(x) => state.setData(x)} /></div>}</section>}</div>
          <aside className="card space-y-5 p-5">{m.description && <p className="whitespace-pre-wrap text-sub">{m.description}</p>}<div><h2 className="mb-2 font-semibold">Agenda</h2><p className="whitespace-pre-wrap text-sub">{m.agenda || 'No agenda.'}</p></div>{m.location && <div><h2 className="mb-1 font-semibold">Where</h2>{url ? <a href={m.location} target="_blank" rel="noreferrer noopener" className="break-all text-mint hover:underline">{m.location}</a> : <p className="text-sub">{m.location}</p>}</div>}<div><h2 className="mb-2 font-semibold">Participants</h2><AvatarStack users={m.participants.map(memberOf)} max={8} /><p className="mt-2 text-sm text-sub">{m.participants.map(nameOf).join(', ')}</p></div></aside></div>
        {removing && <Confirm title="Delete this meeting?" onClose={() => setRemoving(false)} onConfirm={async () => { await api.delete(`/meetings/${id}`); toast('Meeting deleted.'); nav('/meetings'); }}><p>"{m.title}", its notes and its calendar entry will be deleted. Tasks already created from it stay.</p></Confirm>}</>}</Resource></>
  );
}
export default function Meetings() { const { id } = useParams(); return id ? <Detail key={id} id={id} /> : <List />; }
