import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { FileUp } from 'lucide-react';
import { ALLOWED_EXTENSIONS, MAX_FILE_MB, PRIORITIES, PROJECT_STATUSES, TASK_STATUSES } from '@shared/constants.js';
import { addDays } from '@shared/dates.js';
import { api, uploadFile } from '../services/api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useWorkspace } from '../context/WorkspaceContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { useForm } from '../hooks/useForm.js';
import { Button, Empty, FormError, Input, Modal, PeoplePicker, Segmented, Select, Textarea } from './ui.jsx';
import { fileSize, fromInput, toInput } from '../utils/format.js';

function FormModal({ title, f, onSubmit, onClose, submit = 'Save', wide, children }) {
  return (
    <Modal title={title} onClose={onClose} wide={wide} footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" type="submit" form="dialog-form" busy={f.busy}>{submit}</Button></>}>
      <form id="dialog-form" onSubmit={onSubmit} className="space-y-4" noValidate>{children}<FormError>{f.formError}</FormError></form>
    </Modal>
  );
}
const Two = ({ children }) => <div className="grid gap-4 sm:grid-cols-2">{children}</div>;
export const ProjectOptions = ({ none = 'No project' }) => { const { projects } = useWorkspace(); return <>{none && <option value="">{none}</option>}{projects.map((p) => <option key={p._id} value={p._id}>{p.name}</option>)}</>; };
export const MemberOptions = ({ none = 'Unassigned' }) => { const { members } = useWorkspace(); return <>{none && <option value="">{none}</option>}{members.map((m) => <option key={m._id} value={m._id}>{m.name}</option>)}</>; };

export function TaskForm({ projectId, status = 'todo', assigneeId = '', onClose }) {
  const { projects, today, open } = useWorkspace(); const toast = useToast();
  const f = useForm({ title: '', description: '', projectId: projectId || projects[0]?._id || '', assigneeId, status, priority: 'medium', dueDate: addDays(today, 7) });
  if (!projects.length) return <Modal title="New task" onClose={onClose}><Empty title="Create a project first" action={<Button variant="primary" onClick={() => open('project')}>New project</Button>}>Every task belongs to a project.</Empty></Modal>;
  return (
    <FormModal title="New task" submit="Create task" f={f} onClose={onClose} onSubmit={f.submit(async (v) => { await api.post('/tasks', v); toast('Task created.'); onClose(); })}>
      <Input label="Title" autoFocus {...f.bind('title')} /><Textarea label="Description" {...f.bind('description')} />
      <Two><Select label="Project" {...f.bind('projectId')}><ProjectOptions none={null} /></Select><Select label="Assign to" {...f.bind('assigneeId')}><MemberOptions /></Select>
        <Select label="Priority" options={PRIORITIES} {...f.bind('priority')} /><Input label="Deadline" type="date" {...f.bind('dueDate')} /><Select label="Status" options={TASK_STATUSES} {...f.bind('status')} /></Two>
    </FormModal>
  );
}
export function ProjectForm({ project, onClose }) {
  const { members, today } = useWorkspace(); const { user } = useAuth(); const toast = useToast(); const nav = useNavigate();
  const leads = members.filter((m) => m.role !== 'member' || m._id === project?.managerId);
  const f = useForm(project ? { name: project.name, description: project.description, managerId: project.managerId || '', members: project.members, startDate: project.startDate, endDate: project.endDate, priority: project.priority, status: project.status } : { name: '', description: '', managerId: user._id, members: [user._id], startDate: today, endDate: addDays(today, 30), priority: 'medium', status: 'active' });
  const save = f.submit(async (v) => { const p = project ? await api.put(`/projects/${project._id}`, v) : await api.post('/projects', v); toast(project ? 'Project saved.' : 'Project created.'); onClose(); if (!project) nav(`/projects/${p._id}`); });
  return (
    <FormModal title={project ? 'Edit project' : 'New project'} submit={project ? 'Save changes' : 'Create project'} f={f} onClose={onClose} onSubmit={save} wide>
      <Input label="Name" autoFocus {...f.bind('name')} /><Textarea label="Description" {...f.bind('description')} />
      <Two><Input label="Start date" type="date" {...f.bind('startDate')} /><Input label="End date" type="date" {...f.bind('endDate')} /><Select label="Project manager" {...f.bind('managerId')}>{leads.map((m) => <option key={m._id} value={m._id}>{m.name}</option>)}</Select><Select label="Priority" options={PRIORITIES} {...f.bind('priority')} /><Select label="Status" options={PROJECT_STATUSES} {...f.bind('status')} /></Two>
      <PeoplePicker label="Team" people={members} value={f.values.members} onChange={(v) => f.set('members', v)} locked={[f.values.managerId]} />
    </FormModal>
  );
}
const nextHour = (date) => { const d = date ? new Date(date) : new Date(Date.now() + 3600000); if (!date) d.setMinutes(0, 0, 0); return d.toISOString(); };
const plusMinutes = (iso, m) => new Date(Date.parse(iso) + m * 60000).toISOString();
const REMINDERS = [[0, 'No reminder'], [5, '5 minutes before'], [15, '15 minutes before'], [30, '30 minutes before'], [60, '1 hour before'], [1440, '1 day before']];
/** Moving the start moves the end by the same amount. */
const moveStart = (f) => (e) => { const v = e.target.value; const a = fromInput(f.values.start); const b = fromInput(f.values.end); const n = fromInput(v); if (a && b && n) f.set('end', toInput(new Date(Date.parse(n) + Math.max(0, Date.parse(b) - Date.parse(a))))); f.set('start', v); };

export function EventForm({ event, start, onClose }) {
  const { members } = useWorkspace(); const { user, canManage } = useAuth(); const toast = useToast();
  const s = event?.start || nextHour(start);
  const f = useForm({ title: event?.title || '', description: event?.description || '', category: event?.category || 'team', allDay: event?.allDay || false, date: event?.date || toInput(s).slice(0, 10), start: toInput(s), end: toInput(event?.end || plusMinutes(s, 60)), projectId: event?.projectId || '', participants: event?.participants || [user._id], reminderMinutes: event?.reminderMinutes ?? 15 });
  const { open } = useWorkspace(); const v = f.values;
  const save = f.submit(async () => { const body = { ...v, start: v.allDay ? null : fromInput(v.start), end: v.allDay ? null : fromInput(v.end), reminderMinutes: Number(v.reminderMinutes) }; if (event) await api.put(`/events/${event._id}`, body); else await api.post('/events', body); toast(event ? 'Event saved.' : 'Event added.'); onClose(); });
  return (
    <FormModal title={event ? 'Edit event' : 'New event'} submit={event ? 'Save changes' : 'Add event'} f={f} onClose={onClose} onSubmit={save}>
      <Segmented label="Kind of event" value={v.category} onChange={(c) => (c === 'meeting' ? open('meeting', { start: fromInput(v.start) }) : f.set('category', c))} options={[['team', 'Team event'], ['personal', 'Personal'], ...(canManage && !event ? [['meeting', 'Meeting']] : [])]} />
      <Input label="Title" autoFocus {...f.bind('title')} />
      <label className="flex min-h-10 w-fit items-center gap-2.5"><input type="checkbox" className="h-4 w-4" checked={v.allDay} onChange={(e) => f.set('allDay', e.target.checked)} />All day</label>
      {v.allDay ? <Input label="Date" type="date" {...f.bind('date')} /> : <Two><Input label="Starts" type="datetime-local" {...f.bind('start')} onChange={moveStart(f)} /><Input label="Ends" type="datetime-local" {...f.bind('end')} /><Select label="Reminder" {...f.bind('reminderMinutes')}>{REMINDERS.map(([k, t]) => <option key={k} value={k}>{t}</option>)}</Select></Two>}
      <Textarea label="Description" {...f.bind('description')} />
      {v.category === 'team' ? <><Select label="Project" {...f.bind('projectId')}><ProjectOptions /></Select><PeoplePicker label="Invite" people={members} value={v.participants} onChange={(x) => f.set('participants', x)} /></> : <p className="text-sm text-sub">Only you can see personal events.</p>}
    </FormModal>
  );
}
export function MeetingForm({ meeting, start, onClose }) {
  const { members } = useWorkspace(); const { user } = useAuth(); const toast = useToast(); const nav = useNavigate();
  const s = meeting?.start || nextHour(start);
  const f = useForm({ title: meeting?.title || '', description: meeting?.description || '', agenda: meeting?.agenda || '', location: meeting?.location || '', start: toInput(s), end: toInput(meeting?.end || plusMinutes(s, 30)), projectId: meeting?.projectId || '', participants: meeting?.participants || [user._id], reminderMinutes: meeting?.reminderMinutes ?? 15 });
  const save = f.submit(async (v) => { const body = { ...v, start: fromInput(v.start), end: fromInput(v.end), reminderMinutes: Number(v.reminderMinutes) }; if (!body.start || !body.end) throw new Error('Choose a start and end time.'); const m = meeting ? await api.put(`/meetings/${meeting._id}`, body) : await api.post('/meetings', body); toast(meeting ? 'Meeting saved.' : 'Meeting scheduled.'); onClose(); if (!meeting) nav(`/meetings/${m._id}`); });
  return (
    <FormModal title={meeting ? 'Edit meeting' : 'Schedule a meeting'} submit={meeting ? 'Save changes' : 'Schedule'} f={f} onClose={onClose} onSubmit={save} wide>
      <Input label="Title" autoFocus {...f.bind('title')} />
      <Two><Input label="Starts" type="datetime-local" {...f.bind('start')} onChange={moveStart(f)} /><Input label="Ends" type="datetime-local" {...f.bind('end')} /><Select label="Project" {...f.bind('projectId')}><ProjectOptions /></Select><Select label="Reminder" {...f.bind('reminderMinutes')}>{REMINDERS.map(([k, t]) => <option key={k} value={k}>{t}</option>)}</Select></Two>
      <Input label="Place or video link" placeholder="Room 2, or a meeting link" {...f.bind('location')} /><Textarea label="Description" rows={2} {...f.bind('description')} /><Textarea label="Agenda" rows={4} {...f.bind('agenda')} />
      <PeoplePicker label="Participants" people={members} value={f.values.participants} onChange={(x) => f.set('participants', x)} />
    </FormModal>
  );
}
export function ChannelForm({ channel, onClose }) {
  const { members } = useWorkspace(); const { user } = useAuth(); const nav = useNavigate();
  const [type, setType] = useState(channel ? 'group' : 'direct'); const others = members.filter((m) => m._id !== user._id);
  const f = useForm({ name: channel?.name || '', members: channel ? channel.members.filter((m) => m !== user._id) : [] });
  const save = f.submit(async (v) => { const c = channel ? await api.put(`/channels/${channel._id}`, v) : await api.post('/channels', { ...v, type }); onClose(); nav(`/messenger/${c._id}`); });
  return (
    <FormModal title={channel ? 'Edit group' : 'New conversation'} submit={channel ? 'Save changes' : 'Start'} f={f} onClose={onClose} onSubmit={save}>
      {!channel && <Segmented label="Kind" value={type} onChange={(t) => { setType(t); f.set('members', []); }} options={[['direct', 'One person'], ['group', 'Group']]} />}
      {type === 'group' && <Input label="Group name" autoFocus {...f.bind('name')} />}
      {others.length ? <PeoplePicker label={type === 'direct' ? 'Message' : 'Members'} people={others} value={f.values.members} onChange={(v) => f.set('members', type === 'direct' ? v.slice(-1) : v)} /> : <p className="text-sub">Invite someone to the workspace first.</p>}
    </FormModal>
  );
}
export const ACCEPT = ALLOWED_EXTENSIONS.map((e) => `.${e}`).join(',');
export function UploadForm({ projectId = '', document: doc, onClose }) {
  const toast = useToast(); const [file, setFile] = useState(null); const f = useForm({ description: doc?.description || '', projectId: doc?.projectId || projectId });
  const save = f.submit(async (v) => { if (doc) await api.put(`/documents/${doc._id}`, v); else { if (!file) throw new Error('Choose a file to upload.'); await uploadFile(file, v); } toast(doc ? 'Document saved.' : 'Document uploaded.'); onClose(); });
  return (
    <FormModal title={doc ? 'Edit document' : 'Upload a document'} submit={doc ? 'Save changes' : 'Upload'} f={f} onClose={onClose} onSubmit={save}>
      {doc ? <p className="font-medium">{doc.name}</p> : (
        <label onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); setFile(e.dataTransfer.files[0] || null); }} className="flex cursor-pointer flex-col items-center gap-2 rounded-2xl border border-dashed border-line2 bg-bg px-4 py-8 text-center focus-within:border-mint hover:border-mint">
          <FileUp className="text-mint" /><span className="font-medium break-all">{file ? file.name : 'Drop a file here or choose one'}</span><span className="text-sm text-sub">{file ? fileSize(file.size) : `PDF, DOCX, XLSX, PNG or JPG, up to ${MAX_FILE_MB} MB`}</span>
          <input type="file" className="sr-only" accept={ACCEPT} onChange={(e) => setFile(e.target.files[0] || null)} />
        </label>)}
      <Select label="Project" {...f.bind('projectId')} hint="Only people on the project can open its files."><ProjectOptions none="Whole workspace" /></Select><Textarea label="Description" rows={2} {...f.bind('description')} />
    </FormModal>
  );
}
