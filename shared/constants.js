// Values shared by the API, the web app and the demo build.
export const ROLES = ['admin', 'manager', 'member'];
export const TASK_STATUSES = ['todo', 'in_progress', 'in_review', 'completed', 'blocked'];
export const PRIORITIES = ['low', 'medium', 'high', 'urgent'];
export const PROJECT_STATUSES = ['planning', 'active', 'on_hold', 'completed'];
export const EVENT_CATEGORIES = ['meeting', 'project_deadline', 'task_deadline', 'team', 'personal'];
export const MEETING_STATUSES = ['scheduled', 'in_progress', 'completed', 'cancelled'];

export const LABELS = {
  admin: 'Admin', manager: 'Manager', member: 'Team member',
  todo: 'To do', in_progress: 'In progress', in_review: 'In review', completed: 'Completed', blocked: 'Blocked',
  low: 'Low', medium: 'Medium', high: 'High', urgent: 'Urgent',
  planning: 'Planning', active: 'Active', on_hold: 'On hold',
  meeting: 'Meetings', project_deadline: 'Project deadlines', task_deadline: 'Task deadlines', team: 'Team events', personal: 'Personal events',
  scheduled: 'Scheduled', cancelled: 'Cancelled',
};
export const PRIORITY_WEIGHT = { urgent: 4, high: 3, medium: 2, low: 1 };

export const DEFAULT_NOTIFICATION_PREFS = {
  task_assigned: true, task_due_soon: true, task_overdue: true, task_comment: true,
  mention: true, message: true, meeting: true, project_deadline: true, reminder: true,
};
export const ALLOWED_EXTENSIONS = ['pdf', 'docx', 'xlsx', 'png', 'jpg', 'jpeg'];
export const MAX_FILE_MB = 10;
