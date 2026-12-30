import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ChevronLeft, ChevronRight, Pencil, Plus, Trash2 } from 'lucide-react';
import { EVENT_CATEGORIES, LABELS } from '@shared/constants.js';
import { addDays, weekStart } from '@shared/dates.js';
import { api } from '../services/api.js';
import { useApi } from '../hooks/useApi.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useWorkspace } from '../context/WorkspaceContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { AvatarStack, Button, Confirm, IconButton, Modal, PageHead, Resource, Segmented } from '../components/ui.jsx';
import { MemberOptions, ProjectOptions } from '../components/forms.jsx';
import { cx, dateTime, localDay, longDay, time } from '../utils/format.js';

const TONE = { meeting: ['#5cd3e8', '#113038'], project_deadline: ['#f58a86', '#3a1d1c'], task_deadline: ['#f2bd63', '#352812'], team: ['#5eead4', '#112e2c'], personal: ['#b3a8ff', '#262244'] };
const dayOfEvent = (e) => (e.allDay ? e.date : localDay(e.start));
const HOUR = 52; const localIso = (day, h = 0) => new Date(`${day}T${String(h).padStart(2, '0')}:00:00`).toISOString();

function Chip({ e, onClick }) { const [fg, bg] = TONE[e.category]; return <button onClick={(ev) => { ev.stopPropagation(); onClick(e); }} title={e.title} className="flex h-6 w-full items-center gap-1.5 rounded-md px-1.5 text-left text-[13px] hover:brightness-125" style={{ background: bg }}><span className="h-3 w-[3px] shrink-0 rounded" style={{ background: fg }} />{!e.allDay && <span className="shrink-0 text-sub">{time(e.start)}</span>}<span className="truncate">{e.title}</span></button>; }

function Month({ days, month, events, today, onPick, onDay }) {
  return (
    <div className="card overflow-hidden"><div className="grid grid-cols-7 border-b text-center text-sm text-dim">{days.slice(0, 7).map((d) => <span key={d} className="py-2.5">{new Date(`${d}T12:00`).toLocaleDateString('en-GB', { weekday: 'short' })}</span>)}</div>
      <div className="grid grid-cols-7">{days.map((d) => { const list = events.filter((e) => dayOfEvent(e) === d); return (
        <div key={d} className={cx('min-h-20 min-w-0 border-r border-b p-1 md:min-h-31 md:p-1.5 [&:nth-child(7n)]:border-r-0', d.slice(0, 7) !== month && 'bg-side text-dim')}><button onClick={() => onDay(d)} aria-label={`${longDay(d)}, ${list.length} events`} className={cx('mb-1 grid h-8 w-8 place-items-center rounded-full text-sm hover:bg-hover', d === today && 'bg-mint font-semibold text-[#06201c] hover:bg-mint')}>{Number(d.slice(8))}</button>
          <div className="space-y-1 max-md:hidden">{list.slice(0, 3).map((e) => <Chip key={e._id} e={e} onClick={onPick} />)}{list.length > 3 && <button onClick={() => onDay(d)} className="px-1.5 text-[13px] text-sub hover:text-ink">{list.length - 3} more</button>}</div>
          <button tabIndex={-1} aria-hidden="true" onClick={() => onDay(d)} className="flex flex-wrap gap-1 px-1 md:hidden">{list.slice(0, 4).map((e) => <span key={e._id} className="h-1.5 w-1.5 rounded-full" style={{ background: TONE[e.category][0] }} />)}</button></div>); })}</div></div>
  );
}
/** Week and day share one time grid. Overlapping events sit side by side. */
function TimeGrid({ days, events, today, onPick, onSlot }) {
  const place = (list) => { const cols = []; const out = []; let group = []; let end = 0; const flush = () => { group.forEach((x) => { x.n = cols.length; }); group = []; cols.length = 0; };
    [...list].sort((a, b) => Date.parse(a.start) - Date.parse(b.start)).forEach((e) => { const s = Date.parse(e.start); if (s >= end) flush(); let c = cols.findIndex((t) => t <= s); if (c < 0) { c = cols.length; cols.push(0); } cols[c] = Date.parse(e.end); end = Math.max(end, cols[c]); const x = { e, c, n: 1 }; group.push(x); out.push(x); }); flush(); return out; };
  return (
    <div className="card overflow-x-auto"><div style={{ minWidth: days.length > 1 ? 760 : 0 }}>
      <div className="grid border-b" style={{ gridTemplateColumns: `56px repeat(${days.length}, minmax(0, 1fr))` }}><span />{days.map((d) => <div key={d} className="border-l p-2"><p className="text-sm text-dim">{new Date(`${d}T12:00`).toLocaleDateString('en-GB', { weekday: 'short' })} <span className={cx('ml-0.5 inline-grid h-7 w-7 place-items-center rounded-full text-ink', d === today && 'bg-mint font-semibold !text-[#06201c]')}>{Number(d.slice(8))}</span></p><div className="mt-1.5 space-y-1">{events.filter((e) => e.allDay && e.date === d).map((e) => <Chip key={e._id} e={e} onClick={onPick} />)}</div></div>)}</div>
      <div ref={(el) => { if (el && !el.dataset.set) { el.dataset.set = 1; el.scrollTop = 8 * HOUR - 8; } }} className="max-h-[620px] overflow-y-auto"><div className="relative grid" style={{ gridTemplateColumns: `56px repeat(${days.length}, minmax(0, 1fr))`, height: 24 * HOUR }}>
        <div className="relative">{Array.from({ length: 23 }, (_, h) => <span key={h} className="absolute right-2 -translate-y-1/2 text-[13px] text-dim" style={{ top: (h + 1) * HOUR }}>{String(h + 1).padStart(2, '0')}:00</span>)}</div>
        {days.map((d) => <div key={d} className="relative border-l" style={{ backgroundImage: `repeating-linear-gradient(to bottom, transparent 0 ${HOUR - 1}px, var(--color-line) ${HOUR - 1}px ${HOUR}px)` }} onDoubleClick={(ev) => { if (ev.target !== ev.currentTarget) return; const h = Math.floor((ev.clientY - ev.currentTarget.getBoundingClientRect().top) / HOUR); onSlot(localIso(d, h)); }}>
          {place(events.filter((e) => !e.allDay && localDay(e.start) === d)).map(({ e, c, n }) => { const s = new Date(e.start); const top = (s.getHours() + s.getMinutes() / 60) * HOUR; const h = Math.min(24 * HOUR - top, Math.max(24, ((Date.parse(e.end) - +s) / 3600000) * HOUR - 2)); const [fg, bg] = TONE[e.category]; return <button key={e._id} onClick={() => onPick(e)} className="absolute overflow-hidden rounded-lg border px-2 py-1 text-left text-[13px] leading-tight hover:brightness-125" style={{ top, height: h, left: `calc(${(c / n) * 100}% + 3px)`, width: `calc(${100 / n}% - 6px)`, background: bg, borderColor: `${fg}66` }}><span className="block truncate font-medium">{e.title}</span>{h > 34 && <span style={{ color: fg }}>{time(e.start)} to {time(e.end)}</span>}</button>; })}
          {d === today && <span aria-hidden="true" className="pointer-events-none absolute right-0 left-0 h-0.5 bg-mint" style={{ top: (new Date().getHours() + new Date().getMinutes() / 60) * HOUR }} />}</div>)}
      </div></div></div></div>
  );
}
export default function Calendar() {
  const { memberOf, nameOf, projectOf, open } = useWorkspace(); const { user, canManage } = useAuth(); const toast = useToast(); const nav = useNavigate();
  const today = localDay(); const [view, setView] = useState('month'); const [day, setDay] = useState(today); const [f, setF] = useState({ projectId: '', memberId: '', off: [] }); const [picked, setPicked] = useState(null); const [removing, setRemoving] = useState(null);
  const month = day.slice(0, 7);
  const days = useMemo(() => { if (view === 'day') return [day]; if (view === 'week') { const w = weekStart(day); return Array.from({ length: 7 }, (_, i) => addDays(w, i)); } const first = weekStart(`${month}-01`); const last = new Date(Date.UTC(+month.slice(0, 4), +month.slice(5), 0)).toISOString().slice(0, 10); const n = addDays(first, 34) >= last ? 35 : 42; return Array.from({ length: n }, (_, i) => addDays(first, i)); }, [view, day, month]);
  const state = useApi('/events', { params: { from: localIso(addDays(days[0], -1)), to: localIso(addDays(days.at(-1), 1), 23), projectId: f.projectId, memberId: f.memberId }, entities: ['events'] });
  const step = (n) => { if (view === 'month') { const d = new Date(`${month}-01T12:00:00Z`); d.setUTCMonth(d.getUTCMonth() + n); setDay(d.toISOString().slice(0, 10)); } else setDay(addDays(day, n * (view === 'week' ? 7 : 1))); };
  const title = view === 'day' ? longDay(day) : view === 'week' ? `${new Date(`${days[0]}T12:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })} to ${new Date(`${days[6]}T12:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}` : new Date(`${month}-15T12:00`).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });
  const visible = (state.data || []).filter((e) => !f.off.includes(e.category));
  const source = (e) => { setPicked(null); if (e.sourceType === 'task') open('task', { id: e.sourceId }); else if (e.sourceType === 'project') nav(`/projects/${e.sourceId}`); else nav(`/meetings/${e.sourceId}`); };
  const edit = picked && !picked.sourceType && (canManage || picked.createdBy === user._id);
  return (
    <>
      <PageHead title="Calendar"><Button variant="primary" icon={Plus} onClick={() => open('event', { start: day === today ? undefined : localIso(day, 10) })}>New event</Button></PageHead>
      <div className="mb-4 flex flex-wrap items-center gap-2"><Button onClick={() => setDay(today)}>Today</Button><span className="flex"><IconButton icon={ChevronLeft} label="Previous" onClick={() => step(-1)} /><IconButton icon={ChevronRight} label="Next" onClick={() => step(1)} /></span><h2 className="mr-auto text-xl font-semibold">{title}</h2><Segmented label="View" value={view} onChange={setView} options={[['month', 'Month'], ['week', 'Week'], ['day', 'Day']]} /></div>
      <div className="mb-5 flex flex-wrap items-center gap-2">{EVENT_CATEGORIES.map((c) => { const on = !f.off.includes(c); return <button key={c} aria-pressed={on} onClick={() => setF({ ...f, off: on ? [...f.off, c] : f.off.filter((x) => x !== c) })} className={cx('flex h-9 items-center gap-2 rounded-full border px-3 text-sm', on ? 'border-line2' : 'text-dim line-through')}><span className="h-2.5 w-2.5 rounded-full" style={{ background: on ? TONE[c][0] : 'transparent', boxShadow: `inset 0 0 0 1.5px ${TONE[c][0]}` }} />{LABELS[c]}</button>; })}
        <select aria-label="Project" className="field !w-auto !min-w-36 lg:ml-auto" value={f.projectId} onChange={(e) => setF({ ...f, projectId: e.target.value })}><ProjectOptions none="All projects" /></select><select aria-label="Team member" className="field !w-auto !min-w-36" value={f.memberId} onChange={(e) => setF({ ...f, memberId: e.target.value })}><MemberOptions none="Everyone" /></select></div>
      <Resource state={state}>{() => (view === 'month' ? <Month days={days} month={month} events={visible} today={today} onPick={setPicked} onDay={(d) => { setDay(d); setView('day'); }} /> : <TimeGrid key={days.length} days={days} events={visible} today={today} onPick={setPicked} onSlot={(start) => open('event', { start })} />)}</Resource>
      {picked && <Modal title={picked.title} onClose={() => setPicked(null)} footer={edit ? <><Button icon={Trash2} onClick={() => { setRemoving(picked); setPicked(null); }}>Delete</Button><Button variant="primary" icon={Pencil} onClick={() => { open('event', { event: picked }); setPicked(null); }}>Edit</Button></> : picked.sourceType && <Button variant="primary" onClick={() => source(picked)}>Open {picked.sourceType}</Button>}>
        <div className="space-y-3"><p className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full" style={{ background: TONE[picked.category][0] }} />{LABELS[picked.category].replace(/s$/, '')}</p><p>{picked.allDay ? longDay(picked.date) : `${dateTime(picked.start)} to ${time(picked.end)}`}</p>{picked.projectId && <p className="text-sub">{projectOf(picked.projectId)?.name}</p>}{picked.description && <p className="whitespace-pre-wrap text-sub">{picked.description}</p>}{picked.participants.length > 0 && <div className="flex items-center gap-3"><AvatarStack users={picked.participants.map(memberOf)} /><span className="text-sm text-sub">{picked.participants.map(nameOf).join(', ')}</span></div>}</div></Modal>}
      {removing && <Confirm title="Delete this event?" onClose={() => setRemoving(null)} onConfirm={async () => { await api.delete(`/events/${removing._id}`); toast('Event deleted.'); }}><p>"{removing.title}" will be removed from the calendar for everyone invited.</p></Confirm>}
    </>
  );
}
