import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Copy, Check, Plus, X } from 'lucide-react';
import { isDemo } from '@backend';
import { LABELS, ROLES } from '@shared/constants.js';
import { DEMO_PASSWORD } from '@shared/demoData.js';
import { api } from '../services/api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useForm } from '../hooks/useForm.js';
import { useToast } from '../context/ToastContext.jsx';
import { Button, FormError, Input, Logo, LoadError, Loading, IconButton } from '../components/ui.jsx';
import DeskScene from '../components/DeskScene.jsx';
import { localZone } from '../utils/format.js';

function Shell({ title, sub, children, foot, picture }) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      <main className="flex flex-col px-5 py-8 sm:px-12">
        <Link to="/" className="flex items-center gap-2.5 font-mono text-lg font-semibold"><Logo />TeamOS</Link>
        <div className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center py-10">
          {picture && <div className="mb-9 lg:hidden"><DeskScene className="mx-auto h-auto max-h-[38dvh] w-full" /><p className="mt-5 text-2xl leading-tight font-semibold">One workspace. Every task. Every conversation.</p></div>}
          <h1 className="text-[34px] leading-tight font-semibold">{title}</h1>{sub && <p className="mt-2 text-sub">{sub}</p>}
          <div className="mt-8">{children}</div>{foot && <p className="mt-6 text-sm text-sub">{foot}</p>}
        </div>
      </main>
      <aside className="hidden flex-col justify-center gap-9 border-l bg-[linear-gradient(140deg,#0c1213,#12312e_60%,#111f2c)] p-10 xl:p-14 lg:flex" aria-hidden="true">
        <DeskScene className="mx-auto h-auto max-h-[50dvh] w-full max-w-[620px] drop-shadow-2xl" />
        <p className="max-w-lg text-[clamp(32px,3vw,44px)] leading-[1.08] font-semibold tracking-tight">One workspace. Every task. Every conversation.</p>
        <div className="max-w-md [@media(max-height:860px)]:hidden space-y-2.5">
          {['What tasks are remaining?', 'Which project is delayed?', 'What should I work on next?'].map((q, i) => <p key={q} className="w-fit rounded-2xl rounded-bl-md border border-[#2d5a5c] bg-[#0c1718] px-4 py-2.5" style={{ marginLeft: i * 28 }}>{q}</p>)}
        </div>
      </aside>
    </div>
  );
}
const A = (p) => <Link className="font-medium text-mint hover:underline" {...p} />;

export function Login() {
  const { apply } = useAuth();
  const f = useForm({ email: '', password: '' });
  const go = f.submit(async (v) => apply(await api.post('/auth/login', v)));
  return (
    <Shell picture title="Welcome back" sub="Log in to your workspace." foot={<>New to TeamOS? <A to="/signup">Create an account</A></>}>
      <form onSubmit={go} className="space-y-4" noValidate>
        <Input label="Email" type="email" autoComplete="email" {...f.bind('email')} />
        <Input label="Password" type="password" autoComplete="current-password" {...f.bind('password')} />
        <FormError>{f.formError}</FormError>
        <div className="flex items-center justify-between"><A to="/forgot-password">Forgot password?</A><Button type="submit" variant="primary" busy={f.busy}>Log in</Button></div>
      </form>
      {(isDemo || import.meta.env.DEV) && (
        <div className="mt-8 rounded-2xl border border-line2 p-4"><p className="text-sm text-sub">Sample accounts. Password: <code className="text-ink">{DEMO_PASSWORD}</code></p>
          <div className="mt-3 flex flex-wrap gap-2">{['admin', 'manager', 'frontend', 'backend', 'designer'].map((r) => <Button key={r} size="sm" onClick={() => f.setValues({ email: `${r}@launchstudio.demo`, password: DEMO_PASSWORD })}>{r[0].toUpperCase() + r.slice(1)}</Button>)}</div></div>
      )}
    </Shell>
  );
}
export function Signup() {
  const { apply } = useAuth(); const nav = useNavigate();
  const f = useForm({ name: '', email: '', password: '', confirmPassword: '' });
  const go = f.submit(async (v) => { apply(await api.post('/auth/register', v)); nav('/create-workspace'); });
  return (
    <Shell title="Create your account" sub="You will set up your workspace next." foot={<>Already have an account? <A to="/login">Log in</A></>}>
      <form onSubmit={go} className="space-y-4" noValidate>
        <Input label="Full name" autoComplete="name" {...f.bind('name')} />
        <Input label="Work email" type="email" autoComplete="email" {...f.bind('email')} />
        <Input label="Password" type="password" autoComplete="new-password" hint="At least 8 characters, with a letter and a number." {...f.bind('password')} />
        <Input label="Confirm password" type="password" autoComplete="new-password" {...f.bind('confirmPassword')} />
        <FormError>{f.formError}</FormError>
        <Button type="submit" variant="primary" busy={f.busy} className="w-full">Create account</Button>
      </form>
    </Shell>
  );
}
export function ForgotPassword() {
  const f = useForm({ email: '' }); const [sent, setSent] = useState('');
  return (
    <Shell title="Reset your password" sub="Enter your email and we will send you a link." foot={<A to="/login">Back to log in</A>}>
      {sent ? <p className="rounded-xl border border-line2 bg-card p-4">{sent}</p> : (
        <form onSubmit={f.submit(async (v) => setSent((await api.post('/auth/forgot-password', v)).message))} className="space-y-4" noValidate>
          <Input label="Email" type="email" autoComplete="email" {...f.bind('email')} /><FormError>{f.formError}</FormError>
          <Button type="submit" variant="primary" busy={f.busy} className="w-full">Send reset link</Button>
        </form>)}
    </Shell>
  );
}
export function ResetPassword() {
  const { token } = useParams(); const nav = useNavigate(); const toast = useToast();
  const f = useForm({ password: '' });
  return (
    <Shell title="Choose a new password" foot={<A to="/login">Back to log in</A>}>
      <form onSubmit={f.submit(async (v) => { const r = await api.post('/auth/reset-password', { ...v, token }); toast(r.message); nav('/login'); })} className="space-y-4" noValidate>
        <Input label="New password" type="password" autoComplete="new-password" hint="At least 8 characters, with a letter and a number." {...f.bind('password')} /><FormError>{f.formError}</FormError>
        <Button type="submit" variant="primary" busy={f.busy} className="w-full">Save password</Button>
      </form>
    </Shell>
  );
}
export function AcceptInvite() {
  const { token } = useParams(); const nav = useNavigate(); const { apply } = useAuth();
  const [info, setInfo] = useState(null); const [error, setError] = useState(null);
  const f = useForm({ name: '', password: '' });
  useEffect(() => { api.get(`/auth/invites/${token}`).then(setInfo, setError); }, [token]);
  if (error) return <Shell title="Invitation"><LoadError error={error} /></Shell>;
  if (!info) return <Shell title="Invitation"><Loading rows={2} /></Shell>;
  return (
    <Shell title={`Join ${info.workspace}`} sub={`${info.invitedBy || 'An admin'} invited you to ${info.organization} as ${LABELS[info.role].toLowerCase()}.`}>
      <form onSubmit={f.submit(async (v) => { apply(await api.post(`/auth/invites/${token}`, v)); nav('/dashboard'); })} className="space-y-4" noValidate>
        <Input label="Email" value={info.email} id="invite-email" disabled /><Input label="Full name" autoComplete="name" {...f.bind('name')} />
        <Input label="Password" type="password" autoComplete="new-password" hint="At least 8 characters, with a letter and a number." {...f.bind('password')} /><FormError>{f.formError}</FormError>
        <Button type="submit" variant="primary" busy={f.busy} className="w-full">Join workspace</Button>
      </form>
    </Shell>
  );
}
export function CreateWorkspace() {
  const { organization, workspace, apply } = useAuth(); const nav = useNavigate();
  const f = useForm({ organizationName: organization?.name || '', name: '', description: '', timezone: localZone });
  return (
    <Shell title={organization ? 'Create another workspace' : 'Set up your workspace'} sub="Projects, chats and files stay separate in each workspace." foot={workspace && <A to="/dashboard">Back to {workspace.name}</A>}>
      <form onSubmit={f.submit(async (v) => { apply(await api.post('/workspaces', v)); nav('/invite-team'); })} className="space-y-4" noValidate>
        {!organization && <Input label="Organization name" placeholder="Your company or team" {...f.bind('organizationName')} />}
        <Input label="Workspace name" placeholder="Product team" {...f.bind('name')} />
        <Input label="Description (optional)" {...f.bind('description')} />
        <Input label="Time zone" hint="Used to decide when a deadline has passed." {...f.bind('timezone')} /><FormError>{f.formError}</FormError>
        <Button type="submit" variant="primary" busy={f.busy} className="w-full">Continue</Button>
      </form>
    </Shell>
  );
}
const RESULT = { added: 'Added to this workspace', already_member: 'Already a member', unavailable: 'Belongs to another organization', invited: 'Invitation ready' };
/** Shared by the onboarding step and the Team page. */
export function InviteForm({ onDone }) {
  const [rows, setRows] = useState([{ email: '', role: 'member' }, { email: '', role: 'member' }]);
  const [out, setOut] = useState(null); const [copied, setCopied] = useState(''); const f = useForm({});
  const put = (i, patch) => setRows((r) => r.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  const send = f.submit(async () => { const invites = rows.filter((r) => r.email.trim()); if (!invites.length) throw new Error('Add at least one email.'); setOut(await api.post('/invites', { invites })); });
  const copy = async (link) => { try { await navigator.clipboard.writeText(link); setCopied(link); } catch { f.setFormError('Copying is blocked here. Select the link and copy it yourself.'); } };
  if (out) return (
    <div className="space-y-3">
      {out.map((r) => <div key={r.email} className="rounded-xl border border-line2 p-3"><p className="flex flex-wrap justify-between gap-2"><span className="font-medium">{r.email}</span><span className="text-sm text-sub">{r.emailed ? 'Email sent' : RESULT[r.status]}</span></p>
        {r.link && <div className="mt-2 flex items-center gap-2"><input readOnly aria-label="Invitation link" value={r.link} onFocus={(e) => e.target.select()} className="field text-sm" /><IconButton icon={copied === r.link ? Check : Copy} label="Copy link" onClick={() => copy(r.link)} /></div>}</div>)}
      <FormError>{f.formError}</FormError>
      <p className="text-sm text-sub">Send each person their own link. It works once and expires in 7 days.</p>
      <Button variant="primary" onClick={onDone}>Done</Button>
    </div>
  );
  return (
    <form onSubmit={send} className="space-y-3" noValidate>
      {rows.map((r, i) => <div key={i} className="flex gap-2"><input aria-label={`Email ${i + 1}`} type="email" placeholder="name@company.com" className="field" value={r.email} onChange={(e) => put(i, { email: e.target.value })} />
        <select aria-label={`Role ${i + 1}`} className="field !w-36" value={r.role} onChange={(e) => put(i, { role: e.target.value })}>{ROLES.map((x) => <option key={x} value={x}>{LABELS[x]}</option>)}</select>
        {rows.length > 1 && <IconButton icon={X} label="Remove row" onClick={() => setRows(rows.filter((_, j) => j !== i))} />}</div>)}
      <Button variant="ghost" size="sm" icon={Plus} onClick={() => setRows([...rows, { email: '', role: 'member' }])}>Add another</Button>
      <FormError>{f.formError || Object.values(f.errors)[0]}</FormError>
      <div className="flex justify-end gap-2"><Button variant="ghost" onClick={onDone}>Skip</Button><Button type="submit" variant="primary" busy={f.busy}>Create invitations</Button></div>
    </form>
  );
}
export function InviteTeam() { const nav = useNavigate(); const { workspace } = useAuth(); return <Shell title="Invite your team" sub={`People you add can join ${workspace?.name || 'your workspace'} with their own link.`}><InviteForm onDone={() => nav('/dashboard')} /></Shell>; }
