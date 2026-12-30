// The retrieval layer behind the dashboard, reports and the assistant. Everything it
// returns has already been filtered to what this user may see in this workspace.
import { Project, Task, User } from '../models/index.js';
import { inWorkspace, projectFilter } from './accessService.js';
import { listActivity } from './activityService.js';
import { listMeetings } from './meetingService.js';
import { recentDiscussions } from './chatService.js';
import { dayOf } from '../../shared/dates.js';
import { plain, same } from '../utils/plain.js';

export async function loadWorkspaceData(ctx, { discussions = false } = {}) {
  const projects = await Project.find(projectFilter(ctx)).sort({ createdAt: 1 }).lean();
  const [tasks, users, activity, meetings, talk] = await Promise.all([
    Task.find({ ...inWorkspace(ctx), projectId: { $in: projects.map((p) => p._id) } }).select('-history -comments').lean(),
    User.find({ organizationId: ctx.user.organizationId }).select('name role title active').lean(),
    listActivity(ctx, { limit: 60 }), listMeetings(ctx), discussions ? recentDiscussions(ctx) : [],
  ]);
  const inWs = (u) => u.role === 'admin' || ctx.ws.members.some((m) => same(m, u._id));
  const members = users.map((u) => ({ ...u, active: u.active && inWs(u) }));
  return plain({
    projects, tasks, members, activity, meetings, discussions: talk,
    user: members.find((m) => same(m._id, ctx.user._id)), today: dayOf(Date.now(), ctx.ws.timezone), tz: ctx.ws.timezone,
  });
}
