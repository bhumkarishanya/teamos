import { useState } from 'react';
import { Bar, BarChart, CartesianGrid, Cell, LabelList, Legend, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { LABELS, TASK_STATUSES } from '@shared/constants.js';
import { addDays, shortDay } from '@shared/dates.js';
import { useApi } from '../hooks/useApi.js';
import { useWorkspace } from '../context/WorkspaceContext.jsx';
import { Button, PageHead, Resource, Segmented } from '../components/ui.jsx';
import { ProjectOptions } from '../components/forms.jsx';
import { cx } from '../utils/format.js';

// Checked for colour-blind separation on the card surface; labels always accompany colour.
const C = { completed: '#1fa97a', in_progress: '#3f8fe0', blocked: '#d95926', in_review: '#9085e9', todo: '#6b7d76' };
const axis = { stroke: '#243033', tick: { fill: '#a9b5b7', fontSize: 13 }, tickLine: false };
const tip = { contentStyle: { background: '#181d1f', border: '1px solid #37484c', borderRadius: 10, color: '#ffffff' }, itemStyle: { color: '#d3dcdd' }, labelStyle: { color: '#ffffff', fontWeight: 600 }, cursor: { fill: '#ffffff0a' }, isAnimationActive: false };
const legend = { iconType: 'circle', iconSize: 9, formatter: (v) => <span style={{ color: '#a9b5b7', fontSize: 14 }}>{v}</span> };
const label = { fill: '#ffffff', fontSize: 13 };

function Panel({ title, sub, className, columns, rows, children }) {
  const [table, setTable] = useState(false);
  return <section className={cx('card flex flex-col p-5', className)}><div className="mb-4 flex items-start justify-between gap-3"><div><h2 className="font-semibold">{title}</h2><p className="text-sm text-sub">{sub}</p></div><button aria-pressed={table} onClick={() => setTable(!table)} className="h-9 rounded-lg px-2 text-sm whitespace-nowrap text-sub hover:bg-hover hover:text-ink">{table ? 'Show chart' : 'Show table'}</button></div>
    {!rows.length ? <p className="grid min-h-40 place-items-center text-sub">No data for this selection.</p> : table ? <div className="overflow-x-auto"><table className="w-full text-left"><thead><tr>{columns.map((c) => <th key={c} className="border-b py-2 pr-4 text-sm font-medium text-dim">{c}</th>)}</tr></thead><tbody>{rows.map((r) => <tr key={r[0]}>{r.map((v, i) => <td key={columns[i]} className="border-b py-2 pr-4">{v}</td>)}</tr>)}</tbody></table></div> : children}</section>;
}
const Name = ({ x, y, payload }) => <text x={x} y={y} dy={4} textAnchor="end" fill="#d3dcdd" fontSize={14}>{payload.value.length > 20 ? `${payload.value.slice(0, 19)}…` : payload.value}</text>;

export default function Reports() {
  const { today } = useWorkspace(); const [preset, setPreset] = useState('30'); const [range, setRange] = useState({ from: addDays(today, -29), to: today }); const [projectId, setProject] = useState('');
  const state = useApi('/reports', { params: { ...range, projectId }, entities: ['tasks', 'projects', 'members'] });
  const pre = (p) => { setPreset(p); if (p !== 'custom') setRange({ from: addDays(today, 1 - Number(p)), to: today }); };
  const setDay = (k) => (e) => { if (e.target.value) { setPreset('custom'); setRange({ ...range, [k]: e.target.value }); } };
  return (
    <><PageHead title="Reports and analytics" />
      <div className="mb-5 flex flex-wrap items-center gap-2"><Segmented label="Period" value={preset} onChange={pre} options={[['7', '7 days'], ['30', '30 days'], ['90', '90 days']]} /><input type="date" aria-label="From" className="field !w-auto" value={range.from} max={range.to} onChange={setDay('from')} /><span className="text-sub">to</span><input type="date" aria-label="To" className="field !w-auto" value={range.to} min={range.from} onChange={setDay('to')} /><select aria-label="Project" className="field !w-auto !min-w-44" value={projectId} onChange={(e) => setProject(e.target.value)}><ProjectOptions none="All projects" /></select></div>
      <Resource state={state}>{(r) => { const s = r.summary; const pie = TASK_STATUSES.map((k) => ({ key: k, name: LABELS[k], value: s.byStatus[k] })).filter((x) => x.value); const projects = r.projects.map((p) => ({ name: p.name, progress: p.progress, tasks: `${p.completed} of ${p.total}` })); const team = r.team.map((m) => ({ name: m.name, Completed: m.completed, Open: m.pending, overdue: m.overdue }));
        return <div className="space-y-5">
          <dl className="card grid grid-cols-2 overflow-hidden sm:grid-cols-5">{[['Total tasks', s.total], ['Completed', s.completed], ['Pending', s.pending], ['Overdue', s.overdue], ['Completion rate', `${s.completionRate}%`]].map(([t, v]) => <div key={t} className="border-r border-b p-5 last:border-r-0 max-sm:last:col-span-2"><dt className="text-sm text-sub">{t}</dt><dd className={cx('mt-2 text-[34px] leading-none font-semibold', t === 'Overdue' && v > 0 && 'text-red')}>{v}</dd></div>)}</dl>
          <p className="text-sm text-dim">Counts tasks finished between {shortDay(r.from)} and {shortDay(r.to)}, plus every task still open.</p>
          <div className="grid gap-5 xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
            <Panel title="Weekly task completion" sub="Tasks created and completed, by week" columns={['Week of', 'Completed', 'Created']} rows={r.weekly.map((w) => [w.week, w.completed, w.created])}><ResponsiveContainer width="100%" height={270}><BarChart data={r.weekly} barGap={2} margin={{ left: -24, right: 4, top: 8 }}><CartesianGrid vertical={false} stroke="#243033" /><XAxis dataKey="week" {...axis} /><YAxis allowDecimals={false} {...axis} axisLine={false} /><Tooltip {...tip} /><Legend {...legend} /><Bar dataKey="completed" name="Completed" fill={C.completed} radius={[4, 4, 0, 0]} maxBarSize={24} isAnimationActive={false} /><Bar dataKey="created" name="Created" fill={C.in_progress} radius={[4, 4, 0, 0]} maxBarSize={24} isAnimationActive={false} /></BarChart></ResponsiveContainer></Panel>
            <Panel title="Task status" sub="Share of tasks in each status" columns={['Status', 'Tasks']} rows={pie.map((p) => [p.name, p.value])}><div className="flex flex-1 flex-wrap items-center justify-center gap-6"><div className="relative h-52 w-52"><ResponsiveContainer><PieChart><Pie data={pie} dataKey="value" nameKey="name" innerRadius={68} outerRadius={100} stroke="#101314" strokeWidth={2} startAngle={90} endAngle={-270} isAnimationActive={false}>{pie.map((p) => <Cell key={p.key} fill={C[p.key]} />)}</Pie><Tooltip {...tip} /></PieChart></ResponsiveContainer><p className="pointer-events-none absolute inset-0 grid place-content-center text-center"><span className="text-[34px] leading-none font-semibold">{s.total}</span><span className="text-sm text-sub">tasks</span></p></div><ul className="space-y-2.5">{pie.map((p) => <li key={p.key} className="flex items-center gap-2.5"><span className="h-2.5 w-2.5 rounded-full" style={{ background: C[p.key] }} /><span className="w-24 text-sub">{p.name}</span><span className="font-medium">{p.value}</span></li>)}</ul></div></Panel>
          </div>
          <div className="grid gap-5 xl:grid-cols-2">
            <Panel title="Project progress" sub="Completed tasks as a share of all tasks" columns={['Project', 'Progress', 'Completed']} rows={projects.map((p) => [p.name, `${p.progress}%`, p.tasks])}><ResponsiveContainer width="100%" height={Math.max(140, projects.length * 56 + 30)}><BarChart layout="vertical" data={projects} margin={{ right: 48 }}><XAxis type="number" domain={[0, 100]} hide /><YAxis type="category" dataKey="name" width={160} tick={<Name />} axisLine={false} tickLine={false} /><Tooltip {...tip} formatter={(v, _n, i) => [`${v}% (${i.payload.tasks} tasks)`, 'Progress']} /><Bar dataKey="progress" fill={C.completed} background={{ fill: '#1c2426', radius: 4 }} radius={[0, 4, 4, 0]} barSize={16} isAnimationActive={false}><LabelList dataKey="progress" position="right" formatter={(v) => `${v}%`} {...label} /></Bar></BarChart></ResponsiveContainer></Panel>
            <Panel title="Team productivity" sub="Completed and open tasks for each person" columns={['Person', 'Completed', 'Open', 'Overdue']} rows={team.map((t) => [t.name, t.Completed, t.Open, t.overdue])}><ResponsiveContainer width="100%" height={Math.max(160, team.length * 46 + 50)}><BarChart layout="vertical" data={team} margin={{ right: 24 }}><XAxis type="number" hide /><YAxis type="category" dataKey="name" width={130} tick={<Name />} axisLine={false} tickLine={false} /><Tooltip {...tip} /><Legend {...legend} /><Bar dataKey="Completed" stackId="a" fill={C.completed} stroke="#101314" strokeWidth={2} barSize={20} isAnimationActive={false} /><Bar dataKey="Open" stackId="a" fill={C.in_progress} stroke="#101314" strokeWidth={2} radius={[0, 4, 4, 0]} barSize={20} isAnimationActive={false} /></BarChart></ResponsiveContainer></Panel>
          </div>
          <Panel title="Upcoming deadlines" sub="Open tasks due on each of the next 14 days" columns={['Day', 'Tasks due']} rows={r.deadlines.map((d) => [d.day, d.tasks])}><ResponsiveContainer width="100%" height={220}><BarChart data={r.deadlines} margin={{ left: -24, right: 4, top: 8 }}><CartesianGrid vertical={false} stroke="#243033" /><XAxis dataKey="day" {...axis} minTickGap={14} /><YAxis allowDecimals={false} {...axis} axisLine={false} /><Tooltip {...tip} /><Bar dataKey="tasks" name="Tasks due" fill={C.in_progress} radius={[4, 4, 0, 0]} maxBarSize={24} isAnimationActive={false} /></BarChart></ResponsiveContainer></Panel>
        </div>; }}</Resource></>
  );
}
