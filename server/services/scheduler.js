// Runs once a minute: event reminders, "due soon" and "overdue" notifications.
import { Workspace, Task, Event } from '../models/index.js';
import { notify } from './notificationService.js';
import { changed } from './realtime.js';
import { dayOf, addDays, shortDay } from '../../shared/dates.js';

export async function runScheduledChecks(now = new Date()) {
  const events = await Event.find({ reminded: false, reminderMinutes: { $gt: 0 }, start: { $gt: now, $lt: new Date(+now + 24 * 3600000) } });
  for (const ev of events) {
    if (+ev.start - ev.reminderMinutes * 60000 > +now) continue;
    // Claim it first, so that two server processes cannot both send it.
    const claimed = await Event.updateOne({ _id: ev._id, reminded: false }, { reminded: true }, { timestamps: false });
    if (!claimed.modifiedCount) continue;
    await notify({ ws: { _id: ev.workspaceId, organizationId: ev.organizationId }, userIds: ev.participants, type: 'reminder', title: `Starts in ${Math.max(1, Math.round((+ev.start - +now) / 60000))} minutes`, body: ev.title, link: ev.sourceType === 'meeting' ? `/meetings/${ev.sourceId}` : '/calendar' });
  }
  for (const ws of await Workspace.find()) {
    const today = dayOf(now, ws.timezone);
    const open = { workspaceId: ws._id, status: { $ne: 'completed' }, assigneeId: { $ne: null } };
    const send = async (filter, flag, type, title, body) => {
      const tasks = await Task.find({ ...open, ...filter }).select(`+${flag}`);
      for (const t of tasks) {
        if (t[flag] === t.dueDate) continue;
        const claimed = await Task.updateOne({ _id: t._id, [flag]: { $ne: t.dueDate } }, { [flag]: t.dueDate }, { timestamps: false });
        if (claimed.modifiedCount) await notify({ ws, userIds: [t.assigneeId, ...(type === 'task_overdue' ? [t.createdBy] : [])], type, title, body: body(t), link: `/tasks?task=${t._id}` });
      }
      return tasks.length;
    };
    await send({ dueDate: { $gte: today, $lte: addDays(today, 1) } }, 'dueSoonNotifiedFor', 'task_due_soon', 'Deadline approaching', (t) => `"${t.title}" is due ${t.dueDate === today ? 'today' : 'tomorrow'}`);
    await send({ dueDate: { $lt: today, $ne: null } }, 'overdueNotifiedFor', 'task_overdue', 'Task overdue', (t) => `"${t.title}" was due ${shortDay(t.dueDate)}`);
    // At midnight dashboards must recount what is overdue.
    if (dayOf(+now - 60000, ws.timezone) !== today) changed(ws._id, 'tasks', 'projects');
  }
}
export function startScheduler() {
  let busy = false;
  const tick = async () => { if (busy) return; busy = true; try { await runScheduledChecks(); } catch (e) { console.error('Scheduler:', e.message); } finally { busy = false; } };
  tick();
  return setInterval(tick, 60_000);
}
