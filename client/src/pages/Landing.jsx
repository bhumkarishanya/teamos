import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Check, CalendarDays, FileText, ListChecks, MessageSquare, ShieldCheck, ChartColumn } from 'lucide-react';
import { buildDemoData } from '@shared/demoData.js';
import { answerQuestion } from '@shared/localAnswers.js';
import { projectStats } from '@shared/metrics.js';
import { dayOf, shortDay } from '@shared/dates.js';
import { Avatar, Badge, Logo, Priority, Progress } from '../components/ui.jsx';
import Markdown from '../components/Markdown.jsx';
import { cx, localZone } from '../utils/format.js';

const QUESTIONS = ['Which project is delayed?', 'What should the team work on next?', 'Who has pending tasks?', 'Which tasks are blocked?'];
const link = 'inline-flex h-12 items-center gap-2 rounded-xl px-5 font-semibold transition-colors';

export default function Landing() {
  const d = useMemo(() => { const x = buildDemoData(localZone); const today = dayOf(Date.now(), localZone); return { ...x, members: x.users, user: x.users[0], today, tz: localZone, discussions: [] }; }, []);
  const [q, setQ] = useState(QUESTIONS[0]);
  const answer = useMemo(() => answerQuestion(q, d).text, [q, d]);
  const who = (id) => d.users.find((u) => u._id === id);
  const cols = [['todo', 'To do'], ['in_progress', 'In progress'], ['completed', 'Completed']];
  return (
    <div>
      <header className="bg-side"><div className="mx-auto flex h-18 max-w-[1240px] items-center gap-6 px-5">
        <span className="flex items-center gap-2.5 font-mono text-lg font-semibold"><Logo />TeamOS</span>
        <nav className="ml-auto hidden gap-6 text-sub sm:flex"><a href="#work" className="hover:text-ink">Work</a><a href="#ai" className="hover:text-ink">Assistant</a><a href="#roles" className="hover:text-ink">Roles</a></nav>
        <Link to="/login" className="ml-auto text-sub hover:text-ink sm:ml-0">Log in</Link>
        <Link to="/signup" className="hidden h-10 items-center rounded-[10px] btn-ice px-4 sm:inline-flex">Get started</Link>
      </div></header>

      <section className="border-t">
        <div className="mx-auto grid max-w-[1240px] items-center gap-12 px-5 py-14 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] lg:py-20">
          <div>
            <p className="mb-6 font-mono text-[17px] text-[#a8f5e6]" aria-hidden="true">&lt; one_workspace /&gt;</p>
            <h1 className="text-[clamp(38px,6vw,64px)] leading-[1.02] font-semibold tracking-[-0.03em]">An AI operating system for teams.</h1>
            <p className="mt-5 max-w-lg text-lg text-[#a9b5b7]">Tasks, chat, calendar and documents in one workspace, with an assistant that answers from your team's actual records.</p>
            <div className="mt-8 flex flex-wrap gap-3"><Link to="/signup" className={cx(link, 'btn-ice')}>Create a workspace <ArrowRight size={18} /></Link><Link to="/login" className={cx(link, 'border border-line2 bg-card hover:bg-raised')}>Log in</Link></div>
          </div>
          <div id="ai" className="overflow-hidden rounded-[24px] border border-[#2b5058] bg-card shadow-2xl shadow-black/40"><div aria-hidden="true" className="flex h-12 items-center gap-2 border-b bg-side px-5"><span className="h-3 w-3 rounded-full bg-[#fb7185]" /><span className="h-3 w-3 rounded-full bg-[#facc15]" /><span className="h-3 w-3 rounded-full bg-[#4ade80]" /></div><div className="p-4 sm:p-5">
            <div className="flex flex-wrap gap-2" role="group" aria-label="Sample questions">{QUESTIONS.map((x) => <button key={x} aria-pressed={x === q} onClick={() => setQ(x)} className={cx('min-h-10 rounded-full border px-3.5 text-left text-sm transition-colors', x === q ? 'border-transparent btn-ice' : 'border-line2 text-sub hover:text-ink')}>{x}</button>)}</div>
            <div className="mt-4 flex h-[340px] gap-3 overflow-y-auto rounded-2xl bg-bg p-4" aria-live="polite"><Logo size={28} tone="cyan" /><div className="min-w-0 text-[15px]"><Markdown>{answer}</Markdown></div></div>
            <p className="mt-3 text-sm text-dim">Answers come from the Launch Studio sample workspace.</p></div>
          </div>
        </div>
      </section>

      <section id="work" className="mx-auto max-w-[1240px] px-5 py-20">
        <p className="pill mb-5">Live project view</p><h2 className="max-w-2xl text-[clamp(28px,4vw,42px)] leading-[1.08] font-semibold">See the state of the work without asking for an update</h2>
        <div className="mt-10 grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
          <div className="card divide-y">{d.projects.map((p) => { const s = projectStats(p, d.tasks, d.today); return <div key={p._id} className="space-y-3 p-5"><div className="flex items-center justify-between gap-2"><p className="font-semibold">{p.name}</p><Badge value={s.health} /></div><Progress value={s.progress} label={p.name} /><p className="flex justify-between text-sm text-sub"><span>{s.progress}% complete</span><span>Due {shortDay(p.endDate)}</span></p></div>; })}</div>
          <div className="grid gap-4 sm:grid-cols-3">{cols.map(([k, t]) => <div key={k} className="card topline p-3 pt-4"><p className="px-1 pb-3 text-sm font-medium text-sub">{t}</p><div className="space-y-2.5">{d.tasks.filter((x) => x.status === k && x.projectId === d.projects[k === 'todo' ? 1 : 0]._id).slice(0, 3).map((x) => <div key={x._id} className="rounded-xl bg-raised p-3"><p className="leading-snug">{x.title}</p><div className="mt-3 flex items-center justify-between"><Priority value={x.priority} /><Avatar user={who(x.assigneeId)} size={26} /></div></div>)}</div></div>)}</div>
        </div>
        <div className="mt-14 grid gap-x-10 gap-y-9 sm:grid-cols-2 lg:grid-cols-3">
          {[[ListChecks, 'Tasks with a history', 'Board, list and personal views. Every change records who made it and when.'], [MessageSquare, 'Chat beside the work', 'Direct messages, groups and a channel for every project, with files and replies.'], [CalendarDays, 'A calendar that follows', 'Move a deadline and the calendar entry moves with it. Meetings appear for everyone invited.'], [FileText, 'Documents by project', 'PDF, Word, Excel and images, open only to the people on the project.'], [ChartColumn, 'Reports from records', 'Completion, workload and deadlines, filtered by date and project.'], [ShieldCheck, 'Approval before action', 'The assistant can propose a task or meeting. Nothing changes until you approve it.']].map(([I, t, b]) => <div key={t}><I className="text-mint" size={24} /><h3 className="mt-3 text-lg font-semibold">{t}</h3><p className="mt-1 text-sub">{b}</p></div>)}
        </div>
      </section>

      <section id="roles" className="border-t bg-side"><div className="mx-auto max-w-[1240px] px-5 py-20"><p className="pill mb-5">Roles</p><h2 className="text-[clamp(28px,4vw,42px)] leading-[1.08] font-semibold">The right access for each person</h2>
        <div className="mt-10 grid gap-10 md:grid-cols-3">{[['Admin', ['Full workspace access', 'Add and remove members', 'Manage settings']], ['Manager', ['Run projects and assign tasks', 'Schedule meetings', 'Follow team progress']], ['Team member', ['Work on assigned tasks', 'Chat and share documents', 'See the calendar']]].map(([t, l]) => <div key={t}><h3 className="text-xl font-semibold">{t}</h3><ul className="mt-4 space-y-2.5 text-sub">{l.map((x) => <li key={x} className="flex gap-2.5"><Check size={18} className="mt-0.5 shrink-0 text-mint" />{x}</li>)}</ul></div>)}</div></div></section>
      <footer className="border-t"><div className="mx-auto flex max-w-[1240px] flex-wrap items-center justify-between gap-4 px-5 py-8 text-sub"><span className="flex items-center gap-2.5 text-ink"><Logo size={24} />TeamOS</span><Link to="/signup" className="hover:text-ink">Create a workspace</Link></div></footer>
    </div>
  );
}
