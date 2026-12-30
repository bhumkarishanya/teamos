import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Download, Paperclip, Plus, Trash2, X } from 'lucide-react';
import { LABELS, PRIORITIES, TASK_STATUSES } from '@shared/constants.js';
import { shortDay } from '@shared/dates.js';
import { isOverdue } from '@shared/metrics.js';
import { api, downloadDoc, uploadFile } from '../services/api.js';
import { useApi } from '../hooks/useApi.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useWorkspace } from '../context/WorkspaceContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { Avatar, Badge, Button, Confirm, IconButton, Input, Loading, LoadError, Modal, Select, Tabs, Textarea } from './ui.jsx';
import { ACCEPT, MemberOptions, ProjectOptions } from './forms.jsx';
import { ago, cx, fileSize } from '../utils/format.js';

const FIELDS = { title: 'the title', description: 'the description', projectId: 'the project', assigneeId: 'the assignee', status: 'the status', priority: 'the priority', dueDate: 'the deadline' };
const shown = (field, v) => (!v ? 'none' : field === 'status' || field === 'priority' ? LABELS[v] : field === 'dueDate' ? shortDay(v) : v);
/** A text field that saves when you leave it, and only if it changed. */
function AutoSave({ as: C = Input, value, onSave, ...p }) {
  const [v, setV] = useState(value); const focused = useRef(false);
  useEffect(() => { if (!focused.current) setV(value); }, [value]);
  return <C {...p} value={v} onFocus={() => { focused.current = true; }} onChange={(e) => setV(e.target.value)} onBlur={async () => { focused.current = false; if (v !== value && !(await onSave(v))) setV(value); }} />;
}

export default function TaskPanel({ id, onClose }) {
  const { user, canManage } = useAuth(); const { nameOf, memberOf, projectOf, today } = useWorkspace(); const toast = useToast();
  const state = useApi(`/tasks/${id}`, { entities: ['tasks'] }); const files = useApi('/documents', { params: { taskId: id }, entities: ['documents'] });
  const [tab, setTab] = useState('comments'); const [comment, setComment] = useState(''); const [sub, setSub] = useState(''); const [removing, setRemoving] = useState(false); const [busy, setBusy] = useState('');
  const task = state.data;
  const attempt = async (name, fn) => { setBusy(name); try { const t = await fn(); if (t?._id === id) state.setData(t); return true; } catch (e) { toast(e.message, 'error'); return false; } finally { setBusy(''); } };
  const save = (patch) => attempt('save', () => api.put(`/tasks/${id}`, patch));
  if (!task) return <Modal side title="Task" onClose={onClose}>{state.error ? <LoadError error={state.error} retry={state.reload} /> : <Loading />}</Modal>;

  const mine = task.assigneeId === user._id; const work = canManage || mine; const ro = !canManage;
  const setSubs = (list) => save({ subtasks: list.map(({ _id, title, done }) => ({ ...(_id && { _id }), title, done })) });
  const addSub = async (e) => { e.preventDefault(); if (sub.trim() && await setSubs([...task.subtasks, { title: sub.trim(), done: false }])) setSub(''); };
  const send = async (e) => { e.preventDefault(); if (comment.trim() && await attempt('comment', () => api.post(`/tasks/${id}/comments`, { text: comment }))) setComment(''); };
  const attach = async (e) => { const f = e.target.files[0]; e.target.value = ''; if (f && await attempt('file', () => uploadFile(f, { taskId: id }))) { files.reload(); state.reload(); } };
  const done = task.subtasks.filter((s) => s.done).length;

  return (
    <Modal side onClose={onClose} title={<span className="flex flex-wrap items-center gap-2.5 text-base"><Badge value={task.status} />{isOverdue(task, today) && <Badge value="late" className="!px-2" />}<Link to={`/projects/${task.projectId}`} onClick={onClose} className="truncate font-normal text-sub hover:text-ink">{projectOf(task.projectId)?.name}</Link></span>}>
      <div className="space-y-7">
        <div className="space-y-4">
          {ro ? <><h3 className="text-2xl leading-tight font-semibold">{task.title}</h3>{task.description && <p className="whitespace-pre-wrap text-sub">{task.description}</p>}</> : <><AutoSave id="t-title" aria-label="Title" value={task.title} onSave={(title) => save({ title })} className="[&_input]:!text-xl [&_input]:font-semibold" /><AutoSave as={Textarea} id="t-desc" label="Description" rows={3} placeholder="Add a description" value={task.description} onSave={(description) => save({ description })} /></>}
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Select id="t-status" label="Status" options={TASK_STATUSES} value={task.status} disabled={!work} onChange={(e) => save({ status: e.target.value })} />
          <Select id="t-assignee" label="Assigned to" value={task.assigneeId || ''} disabled={ro} onChange={(e) => save({ assigneeId: e.target.value || null })}>{task.assigneeId && !memberOf(task.assigneeId)?.active && <option value={task.assigneeId}>{nameOf(task.assigneeId)}</option>}<MemberOptions /></Select>
          <Select id="t-priority" label="Priority" options={PRIORITIES} value={task.priority} disabled={ro} onChange={(e) => save({ priority: e.target.value })} />
          <Input id="t-due" label="Deadline" type="date" value={task.dueDate || ''} disabled={ro} onChange={(e) => save({ dueDate: e.target.value || null })} />
          {!ro && <Select id="t-project" label="Project" value={task.projectId} onChange={(e) => save({ projectId: e.target.value })}><ProjectOptions none={null} /></Select>}
          {task.status === 'blocked' && <AutoSave id="t-blocked" label="Why is it blocked?" placeholder="Waiting for..." value={task.blockedReason} disabled={!work} onSave={(blockedReason) => save({ blockedReason })} className="sm:col-span-2" />}
        </div>
        <section><h3 className="mb-2 font-semibold">Subtasks {task.subtasks.length > 0 && <span className="font-normal text-sub">{done} of {task.subtasks.length}</span>}</h3>
          <ul>{task.subtasks.map((s, i) => <li key={s._id} className="group flex items-center gap-1 rounded-lg hover:bg-raised"><label className="flex min-h-10 flex-1 items-center gap-3 px-2"><input type="checkbox" className="h-4 w-4" checked={s.done} disabled={!work} onChange={() => setSubs(task.subtasks.map((x, j) => (j === i ? { ...x, done: !x.done } : x)))} /><span className={cx(s.done && 'text-dim line-through')}>{s.title}</span></label>{work && <IconButton icon={X} size={15} label={`Remove ${s.title}`} onClick={() => setSubs(task.subtasks.filter((_, j) => j !== i))} />}</li>)}</ul>
          {work && <form onSubmit={addSub} className="mt-1 flex gap-2"><input aria-label="New subtask" className="field" placeholder="Add a subtask" value={sub} onChange={(e) => setSub(e.target.value)} /><Button type="submit" icon={Plus} disabled={!sub.trim()}>Add</Button></form>}
        </section>
        <section><div className="flex items-center justify-between"><h3 className="font-semibold">Attachments</h3><label className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-lg px-2 text-sm text-sub focus-within:outline-2 focus-within:outline-mint hover:bg-hover hover:text-ink"><Paperclip size={15} />{busy === 'file' ? 'Uploading' : 'Add file'}<input type="file" className="sr-only" accept={ACCEPT} onChange={attach} disabled={busy === 'file'} /></label></div>
          {files.data?.length ? <ul className="mt-1 space-y-2">{files.data.map((d) => <li key={d._id} className="flex items-center gap-2 rounded-xl border bg-bg pl-3"><span className="min-w-0 flex-1 truncate">{d.name}</span><span className="text-sm text-dim">{fileSize(d.size)}</span><IconButton icon={Download} size={16} label={`Download ${d.name}`} onClick={() => downloadDoc(d).catch((e) => toast(e.message, 'error'))} />{(canManage || d.createdBy === user._id) && <IconButton icon={Trash2} size={16} label={`Delete ${d.name}`} onClick={() => attempt('file', () => api.delete(`/documents/${d._id}`)).then(() => files.reload())} />}</li>)}</ul> : <p className="text-sm text-dim">No files yet.</p>}
        </section>
        <section><Tabs label="Task activity" value={tab} onChange={setTab} tabs={[['comments', 'Comments', task.comments.length], ['history', 'History', task.history.length]]} />
          {tab === 'comments' ? <div className="space-y-4 pt-4">
            {task.comments.map((c) => <div key={c._id} className="flex gap-3"><Avatar user={memberOf(c.userId)} size={30} /><div className="min-w-0 flex-1"><p className="text-sm"><span className="font-medium">{nameOf(c.userId)}</span> <span className="text-dim">{ago(c.createdAt)}</span></p><p className="break-words whitespace-pre-wrap text-[#d3dcdd]">{c.text}</p></div>{(c.userId === user._id || user.role === 'admin') && <IconButton icon={Trash2} size={15} label="Delete comment" onClick={() => attempt('comment', () => api.delete(`/tasks/${id}/comments/${c._id}`))} />}</div>)}
            <form onSubmit={send} className="flex items-end gap-2"><textarea aria-label="Comment" rows={2} className="field resize-y" placeholder="Write a comment" value={comment} onChange={(e) => setComment(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) send(e); }} /><Button type="submit" variant="primary" busy={busy === 'comment'} disabled={!comment.trim()}>Send</Button></form>
          </div> : <ol className="space-y-3 pt-4 text-sm">{[...task.history].reverse().map((h) => <li key={h._id} className="flex gap-3"><span className="w-20 shrink-0 text-dim">{ago(h.at)}</span><span className="text-sub"><span className="text-ink">{nameOf(h.userId)}</span> {h.field === 'created' ? 'created this task' : `changed ${FIELDS[h.field]}`}{!['created', 'description'].includes(h.field) && (h.field === 'projectId' ? ` to ${h.to}` : `: ${shown(h.field, h.from)} to ${shown(h.field, h.to)}`)}</span></li>)}</ol>}
        </section>
        <div className="flex items-center justify-between border-t pt-4 text-sm text-dim"><span>Created by {nameOf(task.createdBy)}, {ago(task.createdAt)}</span>{canManage && <Button size="sm" variant="ghost" icon={Trash2} onClick={() => setRemoving(true)}>Delete task</Button>}</div>
      </div>
      {removing && <Confirm title="Delete this task?" onClose={() => setRemoving(false)} onConfirm={async () => { await api.delete(`/tasks/${id}`); toast('Task deleted.'); onClose(); }}><p>"{task.title}", its comments and its calendar entry will be deleted. This cannot be undone.</p></Confirm>}
    </Modal>
  );
}
