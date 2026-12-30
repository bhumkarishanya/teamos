// The functions the model may call. Each reads the pre-filtered snapshot, never the
// database directly, so a prompt cannot reach another project, team or organization.
import { LABELS, TASK_STATUSES, PRIORITIES } from '../../shared/constants.js';
import { ACTION_TYPES } from '../../shared/actions.js';
import { dayOf } from '../../shared/dates.js';
import { isOverdue, isOpen, projectStats, workload, weekProgress, rankNext, taskSummary } from '../../shared/metrics.js';

const fn = (name, description, properties = {}, required = []) => ({ type: 'function', function: { name, description, parameters: { type: 'object', properties, required } } });
const str = (description, extra = {}) => ({ type: 'string', description, ...extra });

export const TOOLS = [
  fn('search_tasks', 'Find tasks. Use this for any question about which tasks are remaining, completed, overdue, blocked, or who has them. Returns the exact total and up to 25 tasks.', {
    project: str('Project name'), assignee: str('Member name, or "me"'), status: str('Status', { enum: [...TASK_STATUSES, 'open'] }), priority: str('Priority', { enum: PRIORITIES }),
    overdue: { type: 'boolean' }, text: str('Words in the title'), due_before: str('YYYY-MM-DD, inclusive'), completed_since: str('YYYY-MM-DD, inclusive'),
  }),
  fn('get_projects', 'Every visible project with manager, dates, progress, health and the reasons for any delay.'),
  fn('get_team_workload', 'Open, completed and overdue task counts for each member.', { project: str('Limit to one project') }),
  fn('get_weekly_progress', "This week's completed and still-open tasks, with the completion rate."),
  fn('get_recommended_tasks', 'Open tasks ranked by urgency. Use for "what should I work on next".', { scope: str('Whose work', { enum: ['me', 'team'] }) }),
  fn('get_activity', 'Recent activity log.', { day: str('YYYY-MM-DD, to limit to one day') }),
  fn('get_meetings', 'Meetings with agenda, notes, decisions and action items.'),
  fn('get_discussions', "Latest messages from the user's group and project channels.", { channel: str('Channel or project name') }),
  fn('propose_action', 'Propose ONE change for the user to approve. It does not change anything by itself. Use only when the user asks for a change.', {
    type: str('Kind of change', { enum: ACTION_TYPES }), task: str('Exact title of an existing task'), title: str('Title of the new task or meeting'), project: str('Project name'),
    assignee: str('Member name'), status: str('New status', { enum: TASK_STATUSES }), priority: str('Priority', { enum: PRIORITIES }), dueDate: str('YYYY-MM-DD'), description: str('Details'),
    date: str('Meeting day, YYYY-MM-DD'), time: str('Meeting start, 24-hour HH:MM'), minutes: { type: 'number' }, participants: { type: 'array', items: { type: 'string' }, description: 'Member names' }, agenda: str('Meeting agenda'),
  }, ['type']),
];

/** With a small workspace every task is already in the prompt, so the search function is not needed. */
export const SNAPSHOT_TASKS = 60;
const IN_SNAPSHOT = ['get_projects', 'get_team_workload', 'get_weekly_progress', 'get_recommended_tasks'];
export const toolsFor = (data) => TOOLS.filter((t) => !IN_SNAPSHOT.includes(t.function.name) && (t.function.name !== 'search_tasks' || data.tasks.length > SNAPSHOT_TASKS));

/** A compact picture of the records, read from MongoDB for this question. One request can then answer most questions. */
export function snapshot(data) {
  const { projects, tasks, members, user, today, tz } = data;
  const who = (id) => members.find((m) => m._id === id)?.name || 'Unassigned';
  const cut = (s, n) => String(s || '').replace(/\s+/g, ' ').slice(0, n);
  const line = (t) => [cut(t.title, 90), projects.find((p) => p._id === t.projectId)?.name, who(t.assigneeId), LABELS[t.status], t.priority, t.dueDate ? `due ${t.dueDate}` : 'no date', isOverdue(t, today) && 'OVERDUE', t.completedAt && `completed ${dayOf(t.completedAt, tz)}`, t.blockedReason && `reason: ${cut(t.blockedReason, 90)}`].filter(Boolean).join(' | ');
  const list = [...rankNext(tasks, today), ...tasks.filter((t) => !isOpen(t)).sort((a, b) => Date.parse(b.completedAt || 0) - Date.parse(a.completedAt || 0))];
  const w = weekProgress(tasks, today, tz);
  return [
    'PROJECTS (name | manager | dates | progress | health)',
    ...projects.slice(0, 25).map((p) => { const s = projectStats(p, tasks, today); return `${p.name} | ${who(p.managerId)} | ${p.startDate} to ${p.endDate} | ${s.progress}% (${s.completed}/${s.total}) | ${s.health}${s.reasons.length ? `: ${cut(s.reasons.join('; '), 260)}` : ''}`; }),
    `THIS WEEK ${w.from} to ${w.to}: ${w.done.length} completed, ${w.open.length} open and due, ${w.rate}% done`,
    'WORKLOAD (name | open | completed | overdue)',
    ...workload(members, tasks, today).slice(0, 25).map((m) => `${m.name} | ${m.pending} | ${m.completed} | ${m.overdue}`),
    `TASKS, most urgent first (${Math.min(list.length, SNAPSHOT_TASKS)} of ${list.length} shown)`,
    ...list.slice(0, SNAPSHOT_TASKS).map(line),
    `RECOMMENDED FOR ${user.name}: ${rankNext(tasks.filter((t) => t.assigneeId === user._id), today).slice(0, 5).map((t) => t.title).join('; ') || 'no open tasks'}`,
  ].join('\n');
}

export function runTool(name, args, data) {
  const { projects, tasks, members, activity, meetings, discussions, user, today, tz } = data;
  const low = (s) => String(s || '').toLowerCase().trim();
  const who = (id) => members.find((m) => m._id === id)?.name || 'Unassigned';
  const proj = (id) => projects.find((p) => p._id === id)?.name || null;
  const view = (t) => ({ title: t.title, project: proj(t.projectId), assignee: who(t.assigneeId), status: LABELS[t.status], priority: t.priority, due: t.dueDate, overdue: isOverdue(t, today) || undefined, completed_on: t.completedAt ? dayOf(t.completedAt, tz) : undefined, blocked_reason: t.blockedReason || undefined, subtasks: t.subtasks.length ? `${t.subtasks.filter((s) => s.done).length}/${t.subtasks.length} done` : undefined });
  const byProject = (v) => { const p = projects.find((x) => low(x.name) === low(v)) || projects.find((x) => low(x.name).includes(low(v)) || low(v).includes(low(x.name))); return p; };

  switch (name) {
    case 'search_tasks': {
      let rows = tasks;
      if (args.project) { const p = byProject(args.project); if (!p) return { error: `No project called "${args.project}".`, projects: projects.map((x) => x.name) }; rows = rows.filter((t) => t.projectId === p._id); }
      if (args.assignee) {
        const m = low(args.assignee) === 'me' ? user : members.find((x) => low(x.name).includes(low(args.assignee)));
        if (!m) return { error: `No member called "${args.assignee}".`, members: members.map((x) => x.name) };
        rows = rows.filter((t) => t.assigneeId === m._id);
      }
      if (args.status === 'open') rows = rows.filter(isOpen); else if (args.status) rows = rows.filter((t) => t.status === args.status);
      if (args.priority) rows = rows.filter((t) => t.priority === args.priority);
      if (args.overdue) rows = rows.filter((t) => isOverdue(t, today));
      if (args.text) { const words = low(args.text).split(/\s+/); rows = rows.filter((t) => words.some((w) => low(t.title).includes(w))); }
      if (args.due_before) rows = rows.filter((t) => t.dueDate && t.dueDate <= args.due_before);
      if (args.completed_since) rows = rows.filter((t) => t.completedAt && dayOf(t.completedAt, tz) >= args.completed_since);
      return { total: rows.length, counts: taskSummary(rows, today), tasks: rows.slice(0, 25).map(view) };
    }
    case 'get_projects':
      return projects.map((p) => { const s = projectStats(p, tasks, today); return { name: p.name, description: p.description.slice(0, 200), status: LABELS[p.status], manager: who(p.managerId), start: p.startDate, deadline: p.endDate, progress_percent: s.progress, completed: s.completed, pending: s.pending, overdue: s.overdue, health: s.health, reasons: s.reasons }; });
    case 'get_team_workload': {
      const p = args.project ? byProject(args.project) : null;
      return workload(members, p ? tasks.filter((t) => t.projectId === p._id) : tasks, today).map((m) => ({ name: m.name, open: m.pending, completed: m.completed, overdue: m.overdue, blocked: m.byStatus.blocked }));
    }
    case 'get_weekly_progress': { const w = weekProgress(tasks, today, tz); return { from: w.from, to: w.to, rate_percent: w.rate, completed: w.done.map(view), still_open_and_due: w.open.map(view) }; }
    case 'get_recommended_tasks': return rankNext(args.scope === 'team' ? tasks : tasks.filter((t) => t.assigneeId === user._id), today).slice(0, 10).map(view);
    case 'get_activity': return activity.filter((a) => !args.day || dayOf(a.createdAt, tz) === args.day).slice(0, 25).map((a) => ({ on: dayOf(a.createdAt, tz), who: who(a.userId), what: a.summary }));
    case 'get_meetings': return meetings.slice(0, 8).map((m) => ({ title: m.title, start_local: new Date(m.start).toLocaleString('en-GB', { timeZone: tz }), status: m.status, project: proj(m.projectId), participants: m.participants.map(who), agenda: m.agenda.slice(0, 250), notes: m.notes.slice(0, 800), decisions: m.decisions, action_items: m.actionItems.map((a) => ({ title: a.title, owner: who(a.assigneeId) })) }));
    case 'get_discussions': return discussions.filter((d) => !args.channel || low(d.channel).includes(low(args.channel).replace(/\s+/g, '-')) || low(d.channel).includes(low(args.channel))).slice(0, 20).map((d) => ({ channel: d.channel, sender: d.sender, on: dayOf(d.createdAt, tz), text: d.text.slice(0, 260) }));
    default: return { error: `Unknown function ${name}.` };
  }
}
