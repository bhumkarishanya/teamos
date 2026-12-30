import { useNavigate, useParams } from 'react-router-dom';
import { LogOut } from 'lucide-react';
import { LABELS } from '@shared/constants.js';
import { api } from '../services/api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { useForm } from '../hooks/useForm.js';
import { Avatar, Badge, Button, FormError, Input, PageHead, Tabs } from '../components/ui.jsx';
import { TeamManager } from './Team.jsx';

const COLORS = ['#5eead4', '#5cc8e8', '#f0b75e', '#b0a6ff', '#f59a86', '#9bd770', '#f08fc0'];
const PREFS = { task_assigned: 'A task is assigned to me', task_due_soon: 'A deadline is approaching', task_overdue: 'A task becomes overdue', task_comment: 'Someone comments on my task', mention: 'Someone mentions me in chat', message: 'I receive a direct message', meeting: 'I am invited, or a meeting changes', project_deadline: 'A project deadline changes', reminder: 'An event is about to start' };
const Card = ({ title, children }) => <section className="card max-w-2xl p-6"><h2 className="mb-5 text-lg font-semibold">{title}</h2>{children}</section>;

function Profile() {
  const { user, apply } = useAuth(); const toast = useToast(); const f = useForm({ name: user.name, title: user.title, color: user.color });
  return <Card title="Profile"><form noValidate onSubmit={f.submit(async (v) => { apply(await api.put('/auth/profile', v)); toast('Profile saved.'); })} className="space-y-4"><div className="flex items-center gap-4"><Avatar user={{ ...user, name: f.values.name || '?', color: f.values.color }} size={64} /><div role="group" aria-label="Avatar colour" className="flex flex-wrap gap-2">{COLORS.map((c) => <button key={c} type="button" aria-label={`Colour ${c}`} aria-pressed={f.values.color === c} onClick={() => f.set('color', c)} className="h-9 w-9 rounded-full border-2" style={{ background: c, borderColor: f.values.color === c ? '#ffffff' : 'transparent' }} />)}</div></div><Input label="Full name" {...f.bind('name')} /><Input label="Job title" {...f.bind('title')} /><Input id="email" label="Email" value={user.email} disabled /><p className="flex items-center gap-2 text-sm text-sub">Your role <Badge value={user.role} /></p><FormError>{f.formError}</FormError><Button type="submit" variant="primary" busy={f.busy}>Save profile</Button></form></Card>;
}
function Workspace() {
  const { workspace, organization, isAdmin, apply } = useAuth(); const toast = useToast(); const f = useForm({ organizationName: organization.name, name: workspace.name, description: workspace.description, timezone: workspace.timezone });
  return <Card title="Workspace"><form noValidate onSubmit={f.submit(async (v) => { apply(await api.put('/workspaces/current', v)); toast('Workspace saved.'); })} className="space-y-4"><fieldset disabled={!isAdmin} className="space-y-4 disabled:opacity-70"><Input label="Organization name" {...f.bind('organizationName')} /><Input label="Workspace name" {...f.bind('name')} /><Input label="Description" {...f.bind('description')} /><Input label="Time zone" hint="For example Asia/Kolkata. Decides when a deadline has passed." {...f.bind('timezone')} /></fieldset><FormError>{f.formError}</FormError>{isAdmin ? <Button type="submit" variant="primary" busy={f.busy}>Save workspace</Button> : <p className="text-sm text-sub">Only admins can change these settings.</p>}</form></Card>;
}
function Prefs() {
  const { user, apply } = useAuth(); const toast = useToast();
  const set = async (k, v) => { try { apply(await api.put('/auth/preferences', { [k]: v })); } catch (e) { toast(e.message, 'error'); } };
  return <Card title="Notify me when"><div className="divide-y">{Object.entries(PREFS).map(([k, t]) => <label key={k} className="flex min-h-13 cursor-pointer items-center justify-between gap-4">{t}<input type="checkbox" role="switch" className="peer sr-only" checked={user.notificationPrefs?.[k] !== false} onChange={(e) => set(k, e.target.checked)} /><span aria-hidden="true" className="relative h-6 w-10 shrink-0 rounded-full bg-line2 transition-colors peer-checked:bg-mint peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-mint after:absolute after:top-1 after:left-1 after:h-4 after:w-4 after:rounded-full after:bg-ink after:transition-transform peer-checked:after:translate-x-4 peer-checked:after:bg-[#06201c]" /></label>)}</div></Card>;
}
function Security() {
  const { apply, logout, user } = useAuth(); const toast = useToast(); const f = useForm({ currentPassword: '', newPassword: '', repeat: '' });
  const save = f.submit(async (v) => { if (v.newPassword !== v.repeat) { const e = new Error('The new passwords do not match.'); e.fields = { repeat: e.message }; throw e; } apply(await api.put('/auth/password', { currentPassword: v.currentPassword, newPassword: v.newPassword })); f.setValues({ currentPassword: '', newPassword: '', repeat: '' }); toast('Password changed. Other devices were logged out.'); });
  return <div className="space-y-5"><Card title="Change password"><form noValidate onSubmit={save} className="space-y-4"><Input label="Current password" type="password" autoComplete="current-password" {...f.bind('currentPassword')} /><Input label="New password" type="password" autoComplete="new-password" hint="At least 8 characters, with a letter and a number." {...f.bind('newPassword')} /><Input label="Repeat new password" type="password" autoComplete="new-password" {...f.bind('repeat')} /><FormError>{f.formError}</FormError><Button type="submit" variant="primary" busy={f.busy}>Change password</Button></form></Card><Card title="Session"><div className="flex flex-wrap items-center justify-between gap-3"><p className="text-sub">Logged in as {user.email}, {LABELS[user.role].toLowerCase()}.</p><Button icon={LogOut} onClick={logout}>Log out</Button></div></Card></div>;
}
const SECTIONS = { profile: ['Profile', Profile], workspace: ['Workspace', Workspace], team: ['Team', TeamManager], notifications: ['Notifications', Prefs], security: ['Security', Security] };
export default function Settings() {
  const { section = 'profile' } = useParams(); const nav = useNavigate(); const { workspace } = useAuth(); const key = SECTIONS[section] ? section : 'profile'; const C = SECTIONS[key][1];
  return <><PageHead title="Settings" /><div className="mb-6"><Tabs label="Settings" value={key} onChange={(k) => nav(`/settings/${k}`)} tabs={Object.entries(SECTIONS).map(([k, [t]]) => [k, t])} /></div><C key={workspace._id} /></>;
}
