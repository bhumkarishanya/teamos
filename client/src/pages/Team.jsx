import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Copy, MessageSquare, UserMinus, UserPlus, X } from 'lucide-react';
import { LABELS, ROLES } from '@shared/constants.js';
import { api } from '../services/api.js';
import { useApi } from '../hooks/useApi.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useWorkspace } from '../context/WorkspaceContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { Avatar, Badge, Button, Confirm, IconButton, Modal, PageHead } from '../components/ui.jsx';
import { InviteForm } from './AuthPages.jsx';
import { shortDay } from '@shared/dates.js';
import { localDay } from '../utils/format.js';

export function TeamManager() {
  const { isAdmin, user } = useAuth(); const { members } = useWorkspace(); const toast = useToast(); const nav = useNavigate(); const [removing, setRemoving] = useState(null);
  const tasks = useApi('/tasks', { entities: ['tasks'] }); const invites = useApi(isAdmin ? '/invites' : null, { entities: ['members'] });
  const act = async (fn, msg) => { try { await fn(); if (msg) toast(msg); } catch (e) { toast(e.message, 'error'); } };
  const count = (id, done) => (tasks.data || []).filter((t) => t.assigneeId === id && (t.status === 'completed') === done).length;
  return (
    <div className="space-y-6"><div className="card divide-y">{members.map((m) => (
      <div key={m._id} className="flex flex-wrap items-center gap-x-5 gap-y-3 px-4 py-4 sm:px-5"><Avatar user={m} size={44} presence /><div className="min-w-0 flex-1 basis-48"><p className="font-medium">{m.name}{m._id === user._id && <span className="font-normal text-dim"> (you)</span>}</p><p className="truncate text-sm text-sub">{m.title ? `${m.title}, ` : ''}{m.email}</p></div><p className="w-40 text-sm text-sub">{count(m._id, false)} open, {count(m._id, true)} completed</p>
        {isAdmin && m._id !== user._id ? <select aria-label={`Role of ${m.name}`} className="field !w-40" value={m.role} onChange={(e) => act(() => api.put(`/members/${m._id}`, { role: e.target.value }), `${m.name} is now ${LABELS[e.target.value].toLowerCase()}.`)}>{ROLES.map((r) => <option key={r} value={r}>{LABELS[r]}</option>)}</select> : <span className="w-40"><Badge value={m.role} /></span>}
        <div className="flex w-20 justify-end">{m._id !== user._id && <><IconButton icon={MessageSquare} label={`Message ${m.name}`} onClick={() => act(async () => { const c = await api.post('/channels', { type: 'direct', members: [m._id] }); nav(`/messenger/${c._id}`); })} />{isAdmin && <IconButton icon={UserMinus} label={`Remove ${m.name}`} onClick={() => setRemoving(m)} />}</>}</div></div>))}</div>
      {invites.data?.length > 0 && <section><h2 className="mb-3 text-lg font-semibold">Pending invitations</h2><div className="card divide-y">{invites.data.map((i) => <div key={i._id} className="flex flex-wrap items-center gap-3 px-5 py-3"><span className="min-w-0 flex-1 basis-40 break-all">{i.email}</span><Badge value={i.role} /><span className="text-sm text-dim">Expires {shortDay(localDay(i.expiresAt))}</span><IconButton icon={Copy} label="Copy invitation link" onClick={() => act(() => navigator.clipboard.writeText(i.link), 'Link copied.')} /><IconButton icon={X} label={`Cancel the invitation for ${i.email}`} onClick={() => act(async () => { await api.delete(`/invites/${i._id}`); invites.reload(); }, 'Invitation cancelled.')} /></div>)}</div></section>}
      {removing && <Confirm title={`Remove ${removing.name}?`} action="Remove" onClose={() => setRemoving(null)} onConfirm={async () => { await api.delete(`/members/${removing._id}`); toast(`${removing.name} was removed.`); }}><p>They lose access to every workspace in your organization at once. Their open tasks become unassigned, and their past work stays.</p></Confirm>}</div>
  );
}
export default function Team() {
  const { isAdmin } = useAuth(); const [inviting, setInviting] = useState(false);
  return <><PageHead title="Team members">{isAdmin && <Button variant="primary" icon={UserPlus} onClick={() => setInviting(true)}>Invite people</Button>}</PageHead><TeamManager />{inviting && <Modal title="Invite people" onClose={() => setInviting(false)}><InviteForm onDone={() => setInviting(false)} /></Modal>}</>;
}
