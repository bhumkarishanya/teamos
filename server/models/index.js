import mongoose from 'mongoose';
import { ROLES, TASK_STATUSES, PRIORITIES, PROJECT_STATUSES, EVENT_CATEGORIES, MEETING_STATUSES, DEFAULT_NOTIFICATION_PREFS } from '../../shared/constants.js';

const { Schema, model } = mongoose;
const { ObjectId } = Schema.Types;
const ref = (name, extra = {}) => ({ type: ObjectId, ref: name, ...extra });
const opts = { timestamps: true, versionKey: false };
/** Every workspace record carries these, and every query filters on them. */
const tenant = {
  organizationId: ref('Organization', { required: true }),
  workspaceId: ref('Workspace', { required: true }),
  createdBy: ref('User', { required: true }),
};

const userSchema = new Schema({
  name: { type: String, required: true, trim: true },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  passwordHash: { type: String, required: true, select: false },
  title: { type: String, default: '' },
  color: { type: String, default: '#5eead4' },
  organizationId: ref('Organization', { default: null, index: true }),
  role: { type: String, enum: ROLES, default: 'member' },
  active: { type: Boolean, default: true },
  createdBy: ref('User', { default: null }),
  notificationPrefs: { type: Object, default: () => ({ ...DEFAULT_NOTIFICATION_PREFS }) },
  lastSeenAt: Date,
  tokenVersion: { type: Number, default: 0, select: false },
  resetTokenHash: { type: String, select: false },
  resetExpiresAt: { type: Date, select: false },
}, opts);

const organizationSchema = new Schema({ name: { type: String, required: true, trim: true }, createdBy: ref('User', { required: true }) }, opts);

const workspaceSchema = new Schema({
  organizationId: ref('Organization', { required: true, index: true }),
  name: { type: String, required: true, trim: true },
  description: { type: String, default: '' },
  timezone: { type: String, default: 'UTC' },
  members: [ref('User')],
  createdBy: ref('User', { required: true }),
}, opts);
workspaceSchema.index({ members: 1 });

const projectSchema = new Schema({
  ...tenant,
  name: { type: String, required: true, trim: true },
  description: { type: String, default: '' },
  managerId: ref('User'),
  members: [ref('User')],
  startDate: String, // YYYY-MM-DD
  endDate: String,
  priority: { type: String, enum: PRIORITIES, default: 'medium' },
  status: { type: String, enum: PROJECT_STATUSES, default: 'planning' },
}, opts);
projectSchema.index({ workspaceId: 1, status: 1 });
projectSchema.index({ workspaceId: 1, members: 1 });

const taskSchema = new Schema({
  ...tenant,
  projectId: ref('Project', { required: true }),
  title: { type: String, required: true, trim: true },
  description: { type: String, default: '' },
  assigneeId: ref('User', { default: null }),
  status: { type: String, enum: TASK_STATUSES, default: 'todo' },
  priority: { type: String, enum: PRIORITIES, default: 'medium' },
  dueDate: { type: String, default: null },
  completedAt: { type: Date, default: null },
  blockedReason: { type: String, default: '' },
  subtasks: [{ title: { type: String, required: true }, done: { type: Boolean, default: false } }],
  comments: [{ userId: ref('User'), text: String, createdAt: { type: Date, default: Date.now } }],
  attachments: [ref('Document')],
  history: [{ userId: ref('User'), field: String, from: String, to: String, at: { type: Date, default: Date.now } }],
  dueSoonNotifiedFor: { type: String, select: false },
  overdueNotifiedFor: { type: String, select: false },
}, opts);
taskSchema.index({ workspaceId: 1, projectId: 1, status: 1 });
taskSchema.index({ workspaceId: 1, assigneeId: 1, status: 1 });
taskSchema.index({ workspaceId: 1, dueDate: 1 });

const channelSchema = new Schema({
  ...tenant,
  type: { type: String, enum: ['direct', 'group', 'project'], required: true },
  name: { type: String, default: '' },
  projectId: ref('Project', { default: null }),
  members: [ref('User')],
  directKey: { type: String }, // sorted member ids: one direct chat per pair
  reads: [{ _id: false, userId: ref('User'), lastReadAt: Date }],
  lastMessageAt: { type: Date, default: Date.now },
}, opts);
channelSchema.index({ workspaceId: 1, members: 1, lastMessageAt: -1 });
channelSchema.index({ workspaceId: 1, directKey: 1 }, { unique: true, partialFilterExpression: { directKey: { $type: 'string' } } });

const messageSchema = new Schema({
  ...tenant,
  channelId: ref('Channel', { required: true }),
  senderId: ref('User', { required: true }),
  text: { type: String, default: '' },
  attachments: [ref('Document')],
  mentions: [ref('User')],
  replyTo: ref('Message', { default: null }),
}, opts);
messageSchema.index({ channelId: 1, createdAt: -1 });

const eventSchema = new Schema({
  ...tenant,
  title: { type: String, required: true },
  description: { type: String, default: '' },
  category: { type: String, enum: EVENT_CATEGORIES, required: true },
  allDay: { type: Boolean, default: false },
  date: { type: String, default: null }, // for all-day items
  start: { type: Date, default: null },
  end: { type: Date, default: null },
  projectId: ref('Project', { default: null }),
  participants: [ref('User')],
  // Deadline and meeting entries mirror their source and are kept in step by the services.
  sourceType: { type: String, enum: ['task', 'project', 'meeting', null], default: null },
  sourceId: { type: ObjectId, default: null },
  reminderMinutes: { type: Number, default: 0 },
  reminded: { type: Boolean, default: false },
}, opts);
eventSchema.index({ workspaceId: 1, start: 1 });
eventSchema.index({ workspaceId: 1, date: 1 });
eventSchema.index({ sourceType: 1, sourceId: 1 });
eventSchema.index({ reminded: 1, start: 1 });

const meetingSchema = new Schema({
  ...tenant,
  title: { type: String, required: true },
  description: { type: String, default: '' },
  agenda: { type: String, default: '' },
  location: { type: String, default: '' },
  start: { type: Date, required: true },
  end: { type: Date, required: true },
  participants: [ref('User')],
  projectId: ref('Project', { default: null }),
  status: { type: String, enum: MEETING_STATUSES, default: 'scheduled' },
  reminderMinutes: { type: Number, default: 15 },
  notes: { type: String, default: '' },
  summary: { type: String, default: '' },
  decisions: [String],
  actionItems: [{ title: String, assigneeId: ref('User', { default: null }), dueDate: { type: String, default: null }, taskId: ref('Task', { default: null }) }],
}, opts);
meetingSchema.index({ workspaceId: 1, start: -1 });

const documentSchema = new Schema({
  ...tenant,
  name: { type: String, required: true },
  storedName: { type: String, required: true, select: false },
  mimeType: String,
  extension: String,
  size: Number,
  description: { type: String, default: '' },
  projectId: ref('Project', { default: null }),
  channelId: ref('Channel', { default: null }), // set for chat files: only channel members may open them
  taskId: ref('Task', { default: null }),
}, opts);
documentSchema.index({ workspaceId: 1, projectId: 1, createdAt: -1 });

const notificationSchema = new Schema({
  ...tenant,
  userId: ref('User', { required: true }),
  type: { type: String, required: true },
  title: String, body: String, link: String,
  read: { type: Boolean, default: false },
}, opts);
notificationSchema.index({ userId: 1, workspaceId: 1, createdAt: -1 });

const activityLogSchema = new Schema({
  ...tenant,
  userId: ref('User', { required: true }),
  action: String, entityType: String, entityId: ObjectId, summary: String,
  projectId: ref('Project', { default: null }),
}, opts);
activityLogSchema.index({ workspaceId: 1, createdAt: -1 });

/* Supporting collections beyond the twelve in the brief. */
const inviteSchema = new Schema({
  ...tenant,
  email: { type: String, required: true, lowercase: true, trim: true },
  role: { type: String, enum: ROLES, default: 'member' },
  token: { type: String, required: true, unique: true },
  expiresAt: { type: Date, required: true },
  acceptedAt: { type: Date, default: null },
}, opts);

const aiMessageSchema = new Schema({
  ...tenant,
  role: { type: String, enum: ['user', 'assistant'], required: true },
  content: { type: String, required: true },
  engine: String, // "groq" or "built-in"
  actions: [ref('AiAction')],
}, opts);
aiMessageSchema.index({ workspaceId: 1, createdBy: 1, createdAt: -1 });

/** A change the assistant has proposed. It runs only when its owner approves it. */
const aiActionSchema = new Schema({
  ...tenant,
  type: { type: String, required: true },
  params: { type: Object, required: true },
  label: String,
  details: [{ _id: false, label: String, value: String }],
  status: { type: String, enum: ['pending', 'approved', 'rejected', 'failed'], default: 'pending' },
  result: String,
}, opts);

export const User = model('User', userSchema);
export const Organization = model('Organization', organizationSchema);
export const Workspace = model('Workspace', workspaceSchema);
export const Project = model('Project', projectSchema);
export const Task = model('Task', taskSchema);
export const Channel = model('Channel', channelSchema);
export const Message = model('Message', messageSchema);
export const Event = model('Event', eventSchema);
export const Meeting = model('Meeting', meetingSchema);
export const Document = model('Document', documentSchema);
export const Notification = model('Notification', notificationSchema);
export const ActivityLog = model('ActivityLog', activityLogSchema);
export const Invite = model('Invite', inviteSchema);
export const AiMessage = model('AiMessage', aiMessageSchema);
export const AiAction = model('AiAction', aiActionSchema);
