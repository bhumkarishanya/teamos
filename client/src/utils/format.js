import { dayOf, relativeDay, shortDay, daysBetween } from '@shared/dates.js';

export const cx = (...a) => a.filter(Boolean).join(' ');
export const localZone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
export const localDay = (d = Date.now()) => dayOf(d, localZone);
export const time = (d) => new Date(d).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
export const dateTime = (d) => new Date(d).toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
export const longDay = (day) => new Date(`${day}T12:00:00`).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
export function ago(d) {
  const s = Math.max(0, (Date.now() - new Date(d)) / 1000);
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  if (s < 7 * 86400) return `${Math.floor(s / 86400)} d ago`;
  return shortDay(localDay(d));
}
export function dueLabel(task, today) {
  if (!task.dueDate) return 'No date';
  if (task.status === 'completed') return shortDay(task.dueDate);
  const n = daysBetween(today, task.dueDate);
  return n < 0 ? `${-n} ${n === -1 ? 'day' : 'days'} overdue` : n <= 6 ? relativeDay(task.dueDate, today).replace(/^./, (c) => c.toUpperCase()) : shortDay(task.dueDate);
}
/** ISO timestamp <-> the value of an <input type="datetime-local">. */
export const toInput = (iso) => { const d = new Date(iso); return new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16); };
export const fromInput = (v) => { const d = new Date(v); return v && !Number.isNaN(+d) ? d.toISOString() : null; };
export const fileSize = (n) => (n < 1024 ? `${n} B` : n < 1048576 ? `${Math.round(n / 1024)} KB` : `${(n / 1048576).toFixed(1)} MB`);
export const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
export const initials = (name = '?') => name.split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase();
