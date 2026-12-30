import { useEffect, useRef, useState } from 'react';
import { X, LoaderCircle, TriangleAlert } from 'lucide-react';
import { cx, initials } from '../utils/format.js';
import { LABELS } from '@shared/constants.js';

export function Logo({ size = 30, tone = 'mint' }) {
  const bg = tone === 'cyan' ? '#5cd3e8' : '#5eead4';
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true" className="shrink-0">
      <rect width="32" height="32" rx="9" fill={bg} />
      <path d="M8 11h16M16 11v7" stroke="#082018" strokeWidth="3.4" strokeLinecap="round" /><circle cx="16" cy="23.4" r="2.3" fill="#082018" />
    </svg>
  );
}
const VARIANTS = {
  primary: 'btn-ice',
  secondary: 'bg-raised border border-line2 text-ink hover:bg-hover',
  ghost: 'text-sub hover:text-ink hover:bg-hover',
  danger: 'bg-[#4a1f1e] border border-[#7a3331] text-[#ffc9c6] hover:bg-[#5d2725]',
};
export function Button({ variant = 'secondary', size = 'md', busy, icon: Icon, className, children, type = 'button', disabled, ...p }) {
  return (
    <button type={type} disabled={disabled || busy} className={cx('inline-flex items-center justify-center gap-2 rounded-[10px] whitespace-nowrap transition-colors disabled:opacity-55', size === 'sm' ? 'h-9 px-3 text-sm' : 'h-10 px-4 text-[15px]', VARIANTS[variant], className)} {...p}>
      {busy ? <LoaderCircle size={16} className="animate-spin" /> : Icon && <Icon size={16} />}{children}
    </button>
  );
}
export const IconButton = ({ icon: Icon, label, className, size = 18, ...p }) => (
  <button type="button" aria-label={label} title={label} className={cx('inline-grid h-10 w-10 shrink-0 place-items-center rounded-[10px] text-sub transition-colors hover:bg-hover hover:text-ink disabled:opacity-50', className)} {...p}><Icon size={size} /></button>
);
export function Field({ label, error, hint, id, children, className }) {
  return (
    <div className={className}>
      {label && <label htmlFor={id} className="mb-1.5 block text-sm font-medium text-sub">{label}</label>}
      {children}
      {error ? <p id={`${id}-e`} className="mt-1.5 text-sm text-red">{error}</p> : hint && <p className="mt-1.5 text-sm text-dim">{hint}</p>}
    </div>
  );
}
export const Input = ({ label, error, hint, className, id, ...p }) => <Field {...{ label, error, hint, id, className }}><input id={id} aria-invalid={!!error} aria-describedby={error ? `${id}-e` : undefined} className="field" {...p} /></Field>;
export const Textarea = ({ label, error, hint, className, id, rows = 3, ...p }) => <Field {...{ label, error, hint, id, className }}><textarea id={id} rows={rows} aria-invalid={!!error} className="field resize-y" {...p} /></Field>;
export const Select = ({ label, error, hint, className, id, children, options, ...p }) => <Field {...{ label, error, hint, id, className }}><select id={id} aria-invalid={!!error} className="field" {...p}>{options ? options.map((o) => <option key={o} value={o}>{LABELS[o]}</option>) : children}</select></Field>;
export const FormError = ({ children }) => (children ? <p role="alert" className="flex items-start gap-2 rounded-[10px] border border-[#7a3331] bg-[#2c1716] px-3 py-2.5 text-sm text-[#ffc9c6]"><TriangleAlert size={16} className="mt-0.5 shrink-0" />{children}</p> : null);

export function Avatar({ user, size = 32, presence }) {
  return (
    <span className="relative inline-block shrink-0" style={{ width: size, height: size }} title={user?.name || 'Unassigned'}>
      <span className="grid h-full w-full place-items-center rounded-full font-semibold" style={{ background: user ? `${user.color || '#5eead4'}2e` : '#243033', color: user?.color || '#a9b5b7', fontSize: size * 0.36 }}>{user ? initials(user.name) : '?'}</span>
      {presence && <span className={cx('absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-side', user?.online ? 'bg-mint' : 'bg-line2')}><span className="sr-only">{user?.online ? 'Online' : 'Offline'}</span></span>}
    </span>
  );
}
export function AvatarStack({ users, max = 4 }) {
  return <span className="flex items-center">{users.slice(0, max).map((u, i) => <span key={u?._id || i} className="-ml-2 rounded-full bg-card ring-2 ring-card first:ml-0"><Avatar user={u} size={28} /></span>)}{users.length > max && <span className="ml-1.5 text-sm text-sub">+{users.length - max}</span>}</span>;
}
const TONES = {
  todo: 'bg-[#232c2f] text-[#cad5d7]', in_progress: 'bg-[#142f45] text-[#9ccdff]', in_review: 'bg-[#29264a] text-[#c6bfff]', completed: 'bg-mintdeep text-mint', blocked: 'bg-[#432417] text-[#ffb693]',
  low: 'text-sub', medium: 'text-cyan', high: 'text-amber', urgent: 'text-red',
  planning: 'bg-[#29264a] text-[#c6bfff]', active: 'bg-mintdeep text-mint', on_hold: 'bg-[#3b2d13] text-amber', scheduled: 'bg-[#142f45] text-[#9ccdff]', cancelled: 'bg-[#232c2f] text-sub',
  admin: 'bg-mintdeep text-mint', manager: 'bg-[#142f45] text-[#9ccdff]', member: 'bg-[#232c2f] text-[#cad5d7]',
  late: 'bg-[#432020] text-red', at_risk: 'bg-[#3b2d13] text-amber', on_track: 'bg-mintdeep text-mint', done: 'bg-mintdeep text-mint',
};
const EXTRA = { late: 'Late', at_risk: 'At risk', on_track: 'On track', done: 'Done' };
export const Badge = ({ value, className }) => <span className={cx('inline-flex h-7 items-center rounded-full border border-current/25 px-2.5 font-mono text-[13px] font-medium whitespace-nowrap', TONES[value], className)}>{EXTRA[value] || LABELS[value]}</span>;
const BARS = { low: 1, medium: 2, high: 3, urgent: 4 };
export const Priority = ({ value }) => (
  <span className={cx('inline-flex items-center gap-1.5 text-sm whitespace-nowrap', TONES[value])}>
    <span className="flex items-end gap-[2px]" aria-hidden="true">{[1, 2, 3, 4].map((i) => <span key={i} className="w-[3px] rounded-sm" style={{ height: 3 + i * 2.2, background: 'currentColor', opacity: i <= BARS[value] ? 1 : 0.25 }} />)}</span>{LABELS[value]}
  </span>
);
export const Progress = ({ value, label = 'Progress' }) => <div role="progressbar" aria-label={label} aria-valuenow={value} aria-valuemin={0} aria-valuemax={100} className="h-1.5 w-full overflow-hidden rounded-full bg-line"><div className="h-full rounded-full bg-mint transition-[width] duration-500" style={{ width: `${value}%`, background: 'linear-gradient(90deg, #5aa9ff, #5eead4)' }} /></div>;
export const Loading = ({ rows = 4 }) => <div role="status" aria-label="Loading" className="space-y-3">{Array.from({ length: rows }, (_, i) => <div key={i} className="h-16 animate-pulse rounded-2xl bg-card" />)}</div>;
export const Empty = ({ icon: Icon, title, children, action }) => (
  <div className="flex flex-col items-center px-6 py-12 text-center">
    {Icon && <span className="mb-4 grid h-12 w-12 place-items-center rounded-2xl bg-raised text-mint"><Icon size={22} /></span>}
    <p className="font-semibold">{title}</p>{children && <p className="mt-1 max-w-sm text-sm text-sub">{children}</p>}{action && <div className="mt-5">{action}</div>}
  </div>
);
export const LoadError = ({ error, retry }) => <div role="alert" className="card flex flex-col items-center gap-4 p-10 text-center"><TriangleAlert className="text-amber" /><p>{error.message}</p>{retry && <Button onClick={retry}>Try again</Button>}</div>;
/** Loading, error and empty handling for one useApi() result. */
export function Resource({ state, children, rows }) {
  if (state.data !== undefined) return children(state.data);
  if (state.error) return <LoadError error={state.error} retry={state.reload} />;
  return <Loading rows={rows} />;
}

export function Modal({ title, onClose, children, footer, wide, side }) {
  const ref = useRef(null); const close = useRef(onClose); close.current = onClose;
  useEffect(() => { const d = ref.current; if (!d.open) d.showModal(); document.documentElement.style.overflow = 'hidden'; return () => { document.documentElement.style.overflow = ''; }; }, []);
  return (
    <dialog ref={ref} aria-label={typeof title === 'string' ? title : undefined} onCancel={(e) => { if (e.target !== ref.current) return; e.preventDefault(); close.current(); }} onMouseDown={(e) => e.target === ref.current && close.current()}
      className={cx('flex flex-col overflow-hidden border border-line2 bg-card p-0 text-ink shadow-2xl shadow-black/60', side ? 'fixed m-0 ml-auto h-dvh max-h-none w-full max-w-2xl border-y-0 border-r-0' : cx('m-auto max-h-[min(92dvh,900px)] w-[calc(100%-24px)] rounded-2xl', wide ? 'max-w-3xl' : 'max-w-xl'))}>
      <div className="flex items-center gap-3 border-b px-5 py-3.5"><h2 className="min-w-0 flex-1 text-lg font-semibold">{title}</h2><IconButton icon={X} label="Close" onClick={onClose} className="-mr-2" /></div>
      <div className="min-h-0 flex-1 overflow-y-auto p-5">{children}</div>
      {footer && <div className="flex flex-wrap justify-end gap-2 border-t px-5 py-3.5">{footer}</div>}
    </dialog>
  );
}
export function Confirm({ title, children, action = 'Delete', onConfirm, onClose, match }) {
  const [busy, setBusy] = useState(false); const [error, setError] = useState(''); const [typed, setTyped] = useState('');
  const run = async () => { setBusy(true); setError(''); try { await onConfirm(); onClose(); } catch (e) { setError(e.message); setBusy(false); } };
  return (
    <Modal title={title} onClose={onClose} footer={<><Button onClick={onClose}>Cancel</Button><Button variant="danger" busy={busy} disabled={match && typed.trim() !== match} onClick={run}>{action}</Button></>}>
      <div className="space-y-4 text-sub">{children}{match && <Input id="confirm-name" label={`Type "${match}" to confirm`} value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" />}<FormError>{error}</FormError></div>
    </Modal>
  );
}
export function Tabs({ tabs, value, onChange, label }) {
  return (
    <div role="tablist" aria-label={label} className="flex gap-1 overflow-x-auto border-b">
      {tabs.map(([k, text, count]) => <button key={k} role="tab" aria-selected={value === k} onClick={() => onChange(k)} className={cx('-mb-px flex h-11 shrink-0 items-center gap-2 border-b-2 px-3 text-[15px] transition-colors', value === k ? 'border-mint font-medium text-ink' : 'border-transparent text-sub hover:text-ink')}>{text}{count != null && <span className="text-sm text-dim">{count}</span>}</button>)}
    </div>
  );
}
export const Segmented = ({ options, value, onChange, label }) => (
  <div role="group" aria-label={label} className="inline-flex rounded-[10px] border border-line2 bg-bg p-0.5">
    {options.map(([k, t]) => <button key={k} aria-pressed={value === k} onClick={() => onChange(k)} className={cx('h-9 rounded-lg px-3 text-sm whitespace-nowrap transition-colors', value === k ? 'bg-raised font-medium text-ink' : 'text-sub hover:text-ink')}>{t}</button>)}
  </div>
);
export const PageHead = ({ title, sub, children }) => <header className="mb-6 flex flex-wrap items-end justify-between gap-4"><div className="min-w-0"><h1 className="text-[30px] leading-tight font-semibold">{title}</h1>{sub && <p className="mt-1 text-sub">{sub}</p>}</div>{children && <div className="flex flex-wrap items-center gap-2">{children}</div>}</header>;

export function PeoplePicker({ label, people, value, onChange, locked = [] }) {
  const toggle = (id) => onChange(value.includes(id) ? value.filter((x) => x !== id) : [...value, id]);
  return (
    <fieldset><legend className="mb-1.5 text-sm font-medium text-sub">{label}</legend>
      <div className="flex flex-wrap gap-2">
        {people.map((m) => { const on = value.includes(m._id) || locked.includes(m._id); return (
          <button key={m._id} type="button" aria-pressed={on} disabled={locked.includes(m._id)} onClick={() => toggle(m._id)} className={cx('flex h-10 items-center gap-2 rounded-full border pr-3.5 pl-1.5 text-sm', on ? 'border-mint bg-mintdeep' : 'border-line2 text-sub hover:text-ink')}><Avatar user={m} size={28} />{m.name}</button>
        ); })}
      </div>
    </fieldset>
  );
}
/** A button with a small menu. Closes on outside click, Escape or choice. */
export function Menu({ button, children, align = 'right', width = 'w-56' }) {
  const [open, setOpen] = useState(false); const ref = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const down = (e) => { if (!ref.current?.contains(e.target)) setOpen(false); };
    const key = (e) => { if (e.key === 'Escape') { setOpen(false); ref.current?.querySelector('button')?.focus(); } };
    document.addEventListener('pointerdown', down); document.addEventListener('keydown', key);
    return () => { document.removeEventListener('pointerdown', down); document.removeEventListener('keydown', key); };
  }, [open]);
  return (
    <div ref={ref} className="relative">
      {button({ 'aria-expanded': open, 'aria-haspopup': 'true', onClick: () => setOpen((o) => !o) })}
      {open && <div className={cx('absolute top-full z-40 mt-2 max-h-[70dvh] overflow-y-auto rounded-xl border border-line2 bg-raised p-1.5 shadow-2xl shadow-black/50', width, align === 'right' ? 'right-0' : 'left-0')} onClick={(e) => e.target.closest('[data-item]') && setOpen(false)}>{children}</div>}
    </div>
  );
}
export const MenuItem = ({ icon: Icon, children, active, ...p }) => <button type="button" data-item className={cx('flex min-h-10 w-full items-center gap-3 rounded-lg px-3 text-left text-[15px] hover:bg-hover', active && 'text-mint')} {...p}>{Icon && <Icon size={17} className="shrink-0 text-sub" />}<span className="min-w-0 truncate">{children}</span></button>;
