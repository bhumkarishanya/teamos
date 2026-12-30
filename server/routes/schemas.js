import { z } from 'zod';
import { objectId } from '../middleware/validate.js';
import { ROLES, TASK_STATUSES, PRIORITIES, PROJECT_STATUSES, EVENT_CATEGORIES, MEETING_STATUSES, DEFAULT_NOTIFICATION_PREFS } from '../../shared/constants.js';
import { isValidTimeZone } from '../../shared/dates.js';

const text = (max) => z.string().trim().max(max, `Please keep this under ${max} characters.`);
const required = (max, message) => text(max).min(1, message);
const blankToNull = (v) => (v === '' ? null : v);
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Choose a valid date.').refine((d) => !Number.isNaN(Date.parse(d)), 'Choose a valid date.');
const optDay = z.preprocess(blankToNull, day.nullable());
const optId = z.preprocess(blankToNull, objectId.nullable());
const moment = z.iso.datetime({ offset: true, error: 'Choose a valid date and time.' });
const email = z.preprocess((v) => (typeof v === 'string' ? v.trim().toLowerCase() : v), z.email('Enter a valid email address.').max(200));
const password = z.string().min(8, 'Use at least 8 characters.').max(72, 'Use at most 72 characters.').regex(/[a-zA-Z]/, 'Include at least one letter.').regex(/\d/, 'Include at least one number.');
const ids = z.array(objectId).max(500);
const blankUndef = (s) => z.preprocess((v) => (v === '' ? undefined : v), s.optional());
const endAfterStart = (d) => !d.startDate || !d.endDate || d.endDate >= d.startDate;

export const register = z.object({ name: required(80, 'Enter your full name.'), email, password, confirmPassword: z.string() }).refine((d) => d.password === d.confirmPassword, { path: ['confirmPassword'], message: 'The passwords do not match.' });
export const login = z.object({ email, password: z.string().min(1, 'Enter your password.').max(200) });
export const forgot = z.object({ email });
export const reset = z.object({ token: z.string().length(64, 'This reset link is not valid.'), password });
export const changePassword = z.object({ currentPassword: z.string().min(1, 'Enter your current password.').max(200), newPassword: password });
export const profile = z.object({ name: required(80, 'Enter your name.'), title: text(80).default(''), color: z.string().regex(/^#[0-9a-f]{6}$/i) });
export const preferences = z.object(Object.fromEntries(Object.keys(DEFAULT_NOTIFICATION_PREFS).map((k) => [k, z.boolean().optional()])));
export const token = z.object({ token: z.string().regex(/^[a-f\d]{48}$/, 'This invitation link is not valid.') });
export const accept = z.object({ name: required(80, 'Enter your full name.'), password });

const tz = z.string().refine(isValidTimeZone, 'Choose a valid time zone.');
export const workspace = z.object({ organizationName: text(80).optional(), name: required(80, 'Enter a workspace name.'), description: text(300).default(''), timezone: tz.default('UTC') });
export const invites = z.object({ invites: z.array(z.object({ email, role: z.enum(ROLES).default('member') })).min(1, 'Add at least one email.').max(50) });
export const member = z.object({ role: z.enum(ROLES).optional(), title: text(80).optional() });

const projectBase = z.object({ name: required(100, 'Enter a project name.'), description: text(2000).default(''), managerId: optId.optional(), members: ids.default([]), startDate: day, endDate: day, priority: z.enum(PRIORITIES).default('medium'), status: z.enum(PROJECT_STATUSES).default('planning') });
export const project = projectBase.refine(endAfterStart, { path: ['endDate'], message: 'The end date must be on or after the start date.' });

const subtasks = z.array(z.object({ _id: objectId.optional(), title: required(200, 'A subtask needs a title.'), done: z.boolean().default(false) })).max(100);
const taskFields = { title: required(200, 'Enter a task title.'), description: text(5000), projectId: objectId, assigneeId: optId, status: z.enum(TASK_STATUSES), priority: z.enum(PRIORITIES), dueDate: optDay, blockedReason: text(300), subtasks };
export const task = z.object({ ...taskFields, description: taskFields.description.default(''), assigneeId: optId.default(null), status: taskFields.status.default('todo'), priority: taskFields.priority.default('medium'), dueDate: optDay.default(null), blockedReason: taskFields.blockedReason.default(''), subtasks: subtasks.default([]) });
export const taskPatch = z.object(taskFields).partial();
export const taskQuery = z.object({ projectId: blankUndef(objectId), status: blankUndef(z.enum(TASK_STATUSES)), priority: blankUndef(z.enum(PRIORITIES)), assigneeId: blankUndef(z.union([z.literal('none'), objectId])), q: blankUndef(text(100)), dueFrom: blankUndef(day), dueTo: blankUndef(day), overdue: blankUndef(z.enum(['true']).transform(() => true)) });
export const comment = z.object({ text: required(2000, 'Write a comment first.') });

export const channel = z.object({ type: z.enum(['direct', 'group']), name: text(60).default(''), members: ids });
export const channelEdit = z.object({ name: required(60, 'Give the group a name.'), members: ids });
export const messageQuery = z.object({ channelId: objectId, before: blankUndef(moment), q: blankUndef(text(100)), limit: z.coerce.number().int().min(1).max(100).default(50) });
export const message = z.object({ channelId: objectId, text: text(4000).default(''), attachments: z.array(objectId).max(10).default([]), mentions: ids.default([]), replyTo: objectId.nullable().default(null) });

export const eventQuery = z.object({ from: blankUndef(moment), to: blankUndef(moment), projectId: blankUndef(objectId), memberId: blankUndef(objectId), category: blankUndef(z.enum(EVENT_CATEGORIES)) });
export const event = z.object({ title: required(200, 'Enter an event title.'), description: text(2000).default(''), category: z.enum(['team', 'personal']), allDay: z.boolean().default(false), date: optDay.default(null), start: moment.nullable().default(null), end: moment.nullable().default(null), projectId: optId.default(null), participants: ids.default([]), reminderMinutes: z.number().int().min(0).max(1440).default(0) })
  .refine((d) => (d.allDay ? d.date : d.start && d.end), { path: ['start'], message: 'Choose when the event takes place.' })
  .refine((d) => d.allDay || !d.start || !d.end || Date.parse(d.end) > Date.parse(d.start), { path: ['end'], message: 'The event must end after it starts.' })
  .transform((d) => (d.allDay ? { ...d, start: null, end: null, reminderMinutes: 0 } : { ...d, date: null }));

const meetingFields = { title: required(200, 'Enter a meeting title.'), description: text(2000), agenda: text(5000), location: text(500), start: moment, end: moment, participants: ids, projectId: optId, status: z.enum(MEETING_STATUSES), reminderMinutes: z.number().int().min(0).max(1440), notes: text(20000) };
export const meeting = z.object({ ...meetingFields, description: text(2000).default(''), agenda: text(5000).default(''), location: text(500).default(''), projectId: optId.default(null), participants: ids.default([]), status: meetingFields.status.default('scheduled'), reminderMinutes: meetingFields.reminderMinutes.default(15), notes: text(20000).default('') }).refine((d) => Date.parse(d.end) > Date.parse(d.start), { path: ['end'], message: 'The meeting must end after it starts.' });
export const meetingPatch = z.object(meetingFields).partial();
export const actionItems = z.object({ projectId: objectId, items: z.array(z.object({ itemId: objectId, title: required(200, 'An action item needs a title.'), assigneeId: optId.default(null), dueDate: optDay.default(null) })).min(1, 'Choose at least one action item.').max(20) });

export const docQuery = z.object({ projectId: blankUndef(objectId), taskId: blankUndef(objectId) });
export const docUpload = z.object({ description: text(500).default(''), projectId: blankUndef(objectId), taskId: blankUndef(objectId), channelId: blankUndef(objectId) });
export const docEdit = z.object({ description: text(500).default(''), projectId: optId.default(null) });

export const report = z.object({ from: day, to: day, projectId: blankUndef(objectId) }).refine((d) => d.to >= d.from, 'The end date must be after the start date.').refine((d) => Date.parse(d.to) - Date.parse(d.from) <= 366 * 86400000, 'Choose a period of one year or less.');
export const activity = z.object({ projectId: blankUndef(objectId), limit: z.coerce.number().int().min(1).max(100).default(40) });
export const search = z.object({ q: required(100, 'Type something to search for.') });
export const readFlag = z.object({ read: z.boolean().default(true) });
export const aiChat = z.object({ message: required(2000, 'Ask a question first.') });
export const aiInsights = z.object({ refresh: z.boolean().default(false) });
export const aiSummarize = z.object({ meetingId: objectId });
