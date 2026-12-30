// Every number the product shows (dashboard, reports, AI answers) is computed here,
// from real records, so that two screens can never disagree.
import { dayOf, addDays, daysBetween, weekStart, shortDay } from './dates.js';
import { PRIORITY_WEIGHT, TASK_STATUSES } from './constants.js';

export const isOpen = (t) => t.status !== 'completed';
export const isOverdue = (t, today) => isOpen(t) && !!t.dueDate && t.dueDate < today;
const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0);

export function taskSummary(tasks, today) {
  const by = Object.fromEntries(TASK_STATUSES.map((s) => [s, 0]));
  tasks.forEach((t) => { by[t.status] += 1; });
  return {
    total: tasks.length, completed: by.completed, pending: tasks.length - by.completed,
    overdue: tasks.filter((t) => isOverdue(t, today)).length, byStatus: by,
    completionRate: pct(by.completed, tasks.length),
  };
}

/** Progress plus an explained health verdict: "late", "at_risk", "on_track" or "done". */
export function projectStats(project, allTasks, today) {
  const tasks = allTasks.filter((t) => t.projectId === project._id);
  const s = taskSummary(tasks, today);
  const progress = project.status === 'completed' ? 100 : s.completionRate;
  const overdue = tasks.filter((t) => isOverdue(t, today));
  const blocked = tasks.filter((t) => t.status === 'blocked');
  const reasons = [];
  let health = 'on_track';
  if (project.status === 'completed') health = 'done';
  else {
    if (overdue.length) reasons.push(`${overdue.length} overdue task${overdue.length > 1 ? 's' : ''}: ${overdue.slice(0, 3).map((t) => t.title).join(', ')}`);
    if (blocked.length) reasons.push(`${blocked.length} blocked: ${blocked.slice(0, 2).map((t) => t.title + (t.blockedReason ? ` (${t.blockedReason})` : '')).join(', ')}`);
    if (project.startDate && project.endDate && project.endDate > project.startDate && project.status === 'active') {
      const elapsed = Math.max(0, Math.min(100, pct(daysBetween(project.startDate, today), daysBetween(project.startDate, project.endDate))));
      if (tasks.length && elapsed - progress >= 25) reasons.push(`${progress}% done with ${elapsed}% of the schedule used`);
    }
    if (reasons.length) health = 'at_risk';
    if (project.endDate && project.endDate < today) {
      health = 'late';
      reasons.unshift(`deadline passed on ${shortDay(project.endDate)}`);
    }
  }
  return { ...s, progress, health, reasons };
}

export function workload(members, tasks, today) {
  return members.filter((m) => m.active !== false).map((m) => {
    const mine = tasks.filter((t) => t.assigneeId === m._id);
    return { userId: m._id, name: m.name, ...taskSummary(mine, today) };
  }).sort((a, b) => b.pending - a.pending);
}

/** This week's tasks = finished this week, or still open and due by Sunday. */
export function weekProgress(tasks, today, tz) {
  const from = weekStart(today);
  const to = addDays(from, 6);
  const done = tasks.filter((t) => t.status === 'completed' && t.completedAt && dayOf(t.completedAt, tz) >= from && dayOf(t.completedAt, tz) <= to);
  const open = tasks.filter((t) => isOpen(t) && t.dueDate && t.dueDate <= to);
  return { from, to, done, open, rate: pct(done.length, done.length + open.length) };
}

export function upcoming(tasks, today, days = 7) {
  const end = addDays(today, days);
  return tasks.filter((t) => isOpen(t) && t.dueDate && t.dueDate >= today && t.dueDate <= end)
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate));
}

/** What to do next: overdue first, then nearest deadline weighted by priority. Blocked work sinks. */
export function rankNext(tasks, today) {
  const score = (t) => {
    let s = PRIORITY_WEIGHT[t.priority] * 10;
    if (t.dueDate) {
      const d = daysBetween(today, t.dueDate);
      s += d < 0 ? 60 + Math.min(20, -d) : Math.max(0, 40 - d * 4);
    }
    if (t.status === 'in_progress') s += 8;
    if (t.status === 'in_review') s -= 15;
    if (t.status === 'blocked') s -= 60;
    return s;
  };
  return tasks.filter(isOpen).sort((a, b) => score(b) - score(a));
}

export function insightText({ projects, tasks, members, today, tz }) {
  if (!tasks.length) return 'There are no tasks yet. Create a project and add its first tasks, and this summary will track them for you.';
  const w = weekProgress(tasks, today, tz);
  const out = [];
  if (w.done.length + w.open.length) out.push(`Your team has completed ${w.rate}% of this week's tasks (${w.done.length} of ${w.done.length + w.open.length}).`);
  else out.push('Nothing is due this week.');
  const risky = projects.map((p) => ({ p, s: projectStats(p, tasks, today) })).filter((x) => x.s.health === 'late' || x.s.health === 'at_risk')
    .sort((a, b) => (b.s.health === 'late') - (a.s.health === 'late') || b.s.overdue - a.s.overdue);
  if (risky[0]) out.push(`${risky[0].p.name} needs attention: ${risky[0].s.reasons[0]}.`);
  else out.push('No project is showing a schedule risk.');
  const top = workload(members, tasks, today)[0];
  if (top && top.pending > 2) out.push(`${top.name} is carrying the most open work (${top.pending} tasks).`);
  return out.join(' ');
}

export function buildDashboard({ projects, tasks, members, activity, meetings, userId, today, tz, now = Date.now() }) {
  const mine = tasks.filter((t) => t.assigneeId === userId);
  const week = weekProgress(tasks, today, tz);
  return {
    today,
    kpis: { projects: projects.length, ...taskSummary(tasks, today), members: members.filter((m) => m.active !== false).length },
    projects: projects.map((p) => ({ ...p, stats: projectStats(p, tasks, today) })),
    mine: { ...taskSummary(mine, today), next: rankNext(mine, today).slice(0, 6) },
    week: { from: week.from, to: week.to, done: week.done.length, open: week.open.length, rate: week.rate },
    deadlines: upcoming(tasks, today, 10).slice(0, 7),
    overdue: tasks.filter((t) => isOverdue(t, today)).sort((a, b) => a.dueDate.localeCompare(b.dueDate)),
    meetings: meetings.filter((m) => m.status === 'scheduled' && Date.parse(m.end) > now).sort((a, b) => Date.parse(a.start) - Date.parse(b.start)).slice(0, 4),
    activity: activity.slice(0, 12),
    insight: insightText({ projects, tasks, members, today, tz }),
  };
}

export function buildReport({ projects, tasks, members, today, tz, from, to, projectId }) {
  const scopedProjects = projectId ? projects.filter((p) => p._id === projectId) : projects;
  const inProject = projectId ? tasks.filter((t) => t.projectId === projectId) : tasks;
  // A task belongs to the period when it was finished in it, or is open and existed by its end.
  const inRange = inProject.filter((t) => (t.status === 'completed' && t.completedAt
    ? dayOf(t.completedAt, tz) >= from && dayOf(t.completedAt, tz) <= to
    : dayOf(t.createdAt, tz) <= to));
  const weekly = [];
  for (let w = weekStart(from); w <= to; w = addDays(w, 7)) {
    const end = addDays(w, 6);
    const lo = w < from ? from : w;
    const hi = end > to ? to : end;
    weekly.push({
      week: shortDay(w),
      completed: inProject.filter((t) => t.completedAt && t.status === 'completed' && dayOf(t.completedAt, tz) >= lo && dayOf(t.completedAt, tz) <= hi).length,
      created: inProject.filter((t) => dayOf(t.createdAt, tz) >= lo && dayOf(t.createdAt, tz) <= hi).length,
    });
  }
  const deadlines = [];
  for (let i = 0; i < 14; i += 1) {
    const day = addDays(today, i);
    deadlines.push({ day: shortDay(day), tasks: inProject.filter((t) => isOpen(t) && t.dueDate === day).length });
  }
  return {
    from, to, summary: taskSummary(inRange, today), weekly, deadlines,
    projects: scopedProjects.map((p) => ({ _id: p._id, name: p.name, ...projectStats(p, inProject, today) })),
    team: workload(members, inRange, today).filter((m) => m.total),
  };
}
