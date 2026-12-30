// Checks a change the assistant wants to propose: resolves names to real records,
// applies the user's role, and describes the change in words the user can approve.
import { LABELS, PRIORITIES, TASK_STATUSES } from './constants.js';
import { relativeDay, shortDay, zonedToIso } from './dates.js';

export const ACTION_TYPES = ['create_task', 'assign_task', 'update_task_status', 'schedule_meeting'];
const low = (s) => String(s || '').toLowerCase().trim();

function find(items, key, value, what) {
  const v = low(value);
  const hit = items.find((x) => x._id === value) || items.find((x) => low(x[key]) === v);
  if (hit) return hit;
  const partial = v ? items.filter((x) => low(x[key]).includes(v) || v.includes(low(x[key]))) : [];
  if (partial.length === 1) return partial[0];
  if (partial.length > 1) throw new Error(`More than one ${what} matches "${value}": ${partial.slice(0, 5).map((x) => x[key]).join(', ')}.`);
  throw new Error(`No ${what} matches "${value}".`);
}

export function prepareAction(type, p, { projects, tasks, members, user, today, tz }) {
  const active = members.filter((m) => m.active !== false);
  const manages = user.role === 'admin' || user.role === 'manager';
  const person = (v) => (v ? find(active, 'name', v, 'team member') : null);
  const date = (v) => { if (!v) return null; if (!/^\d{4}-\d{2}-\d{2}$/.test(v) || Number.isNaN(Date.parse(v))) throw new Error('Dates must look like 2027-01-31.'); return v; };
  const row = (label, value) => ({ label, value });

  if (type !== 'update_task_status' && !manages) throw new Error('Only admins and managers can create or assign tasks and schedule meetings.');

  if (type === 'create_task') {
    const title = String(p.title || '').trim().slice(0, 200);
    if (!title) throw new Error('The task needs a title.');
    const project = find(projects, 'name', p.projectId || p.project, 'project');
    const who = person(p.assigneeId || p.assignee);
    const priority = PRIORITIES.includes(p.priority) ? p.priority : 'medium';
    const dueDate = date(p.dueDate);
    return {
      params: { title, projectId: project._id, assigneeId: who?._id || null, priority, dueDate, description: String(p.description || '').slice(0, 5000) },
      label: 'Create a task',
      details: [row('Task', title), row('Project', project.name), row('Assignee', who?.name || 'Unassigned'), row('Priority', LABELS[priority]), row('Due', dueDate ? `${shortDay(dueDate)} (${relativeDay(dueDate, today)})` : 'No date')],
    };
  }
  if (type === 'assign_task') {
    const task = find(tasks, 'title', p.taskId || p.task, 'task');
    const who = person(p.assigneeId || p.assignee);
    if (!who) throw new Error('Say who the task should go to.');
    return { params: { taskId: task._id, assigneeId: who._id }, label: 'Assign a task', details: [row('Task', task.title), row('From', members.find((m) => m._id === task.assigneeId)?.name || 'Unassigned'), row('To', who.name)] };
  }
  if (type === 'update_task_status') {
    const task = find(tasks, 'title', p.taskId || p.task, 'task');
    if (!TASK_STATUSES.includes(p.status)) throw new Error(`Status must be one of ${TASK_STATUSES.join(', ')}.`);
    if (!manages && task.assigneeId !== user._id) throw new Error('You can only update tasks that are assigned to you.');
    return { params: { taskId: task._id, status: p.status }, label: 'Update a task status', details: [row('Task', task.title), row('From', LABELS[task.status]), row('To', LABELS[p.status])] };
  }
  if (type === 'schedule_meeting') {
    const title = String(p.title || '').trim().slice(0, 200);
    if (!title) throw new Error('The meeting needs a title.');
    const day = date(p.date);
    if (!day || !/^([01]\d|2[0-3]):[0-5]\d$/.test(p.time || '')) throw new Error('The meeting needs a date and a 24-hour time such as 15:30.');
    const start = p.start || zonedToIso(day, p.time, tz);
    const minutes = Math.min(480, Math.max(10, Number(p.minutes) || 30));
    const people = (Array.isArray(p.participants) ? p.participants : []).map(person).filter(Boolean);
    const project = p.projectId || p.project ? find(projects, 'name', p.projectId || p.project, 'project') : null;
    return {
      params: { title, date: day, time: p.time, start, minutes, participants: people.map((x) => x._id), projectId: project?._id || null, agenda: String(p.agenda || '').slice(0, 5000) },
      label: 'Schedule a meeting',
      details: [row('Meeting', title), row('When', `${shortDay(day)} at ${p.time} (${relativeDay(day, today)}), ${minutes} minutes`), row('People', people.map((x) => x.name).join(', ') || 'Only you'), ...(project ? [row('Project', project.name)] : [])],
    };
  }
  throw new Error('That kind of change is not supported.');
}
