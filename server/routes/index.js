import { Router } from 'express';
import { z } from 'zod';
import * as s from './schemas.js';
import { validate, idParams, objectId } from '../middleware/validate.js';
import { requireAuth, requireWorkspace, requireRole } from '../middleware/auth.js';
import { authLimiter, aiLimiter } from '../middleware/rateLimit.js';
import { uploadOne } from '../middleware/upload.js';
import * as auth from '../controllers/authController.js';
import * as ws from '../controllers/workspaceController.js';
import * as projects from '../controllers/projectController.js';
import * as tasks from '../controllers/taskController.js';
import * as chat from '../controllers/chatController.js';
import * as cal from '../controllers/calendarController.js';
import * as docs from '../controllers/documentController.js';
import * as notes from '../controllers/notificationController.js';
import * as ai from '../controllers/aiController.js';

const api = Router();
const body = (schema) => validate({ body: schema });
const query = (schema) => validate({ query: schema });
const id = validate({ params: idParams });
const admin = requireRole('admin');
const manager = requireRole('admin', 'manager');

/* Public */
const authRoutes = Router();
authRoutes.post('/register', authLimiter, body(s.register), auth.register);
authRoutes.post('/login', authLimiter, body(s.login), auth.login);
authRoutes.post('/forgot-password', authLimiter, body(s.forgot), auth.forgot);
authRoutes.post('/reset-password', authLimiter, body(s.reset), auth.reset);
authRoutes.get('/invites/:token', authLimiter, validate({ params: s.token }), auth.viewInvite);
authRoutes.post('/invites/:token', authLimiter, validate({ params: s.token, body: s.accept }), auth.acceptInvite);
/* Signed in */
authRoutes.get('/me', requireAuth, auth.me);
authRoutes.put('/profile', requireAuth, body(s.profile), auth.profile);
authRoutes.put('/preferences', requireAuth, body(s.preferences), auth.preferences);
authRoutes.put('/password', authLimiter, requireAuth, body(s.changePassword), auth.password);
api.use('/auth', authRoutes);
api.post('/workspaces', requireAuth, body(s.workspace), ws.create);

/* Everything below needs a login and a workspace of the caller's own organization. */
api.use(requireAuth, requireWorkspace);

api.put('/workspaces/current', admin, body(s.workspace), ws.update);
api.get('/members', ws.members);
api.put('/members/:id', admin, id, body(s.member), ws.updateMember);
api.delete('/members/:id', admin, id, ws.removeMember);
api.get('/invites', admin, ws.invites);
api.post('/invites', admin, body(s.invites), ws.invite);
api.delete('/invites/:id', admin, id, ws.cancelInvite);
api.get('/dashboard', ws.dashboard);
api.get('/reports', query(s.report), ws.reports);
api.get('/activity', query(s.activity), ws.activity);
api.get('/search', query(s.search), ws.search);

api.get('/projects', projects.list);
api.get('/projects/:id', id, projects.get);
api.post('/projects', manager, body(s.project), projects.create);
api.put('/projects/:id', manager, id, body(s.project), projects.update);
api.delete('/projects/:id', manager, id, projects.remove);

api.get('/tasks', query(s.taskQuery), tasks.list);
api.get('/tasks/:id', id, tasks.get);
api.post('/tasks', manager, body(s.task), tasks.create);
api.put('/tasks/:id', id, body(s.taskPatch), tasks.update);
api.delete('/tasks/:id', manager, id, tasks.remove);
api.post('/tasks/:id/comments', id, body(s.comment), tasks.comment);
api.delete('/tasks/:id/comments/:commentId', validate({ params: z.object({ id: objectId, commentId: objectId }) }), tasks.uncomment);

api.get('/channels', chat.channels);
api.post('/channels', body(s.channel), chat.createChannel);
api.put('/channels/:id', id, body(s.channelEdit), chat.updateChannel);
api.post('/channels/:id/read', id, chat.read);
api.get('/messages', query(s.messageQuery), chat.messages);
api.post('/messages', body(s.message), chat.send);

api.get('/events', query(s.eventQuery), cal.events);
api.post('/events', body(s.event), cal.createEvent);
api.put('/events/:id', id, body(s.event), cal.updateEvent);
api.delete('/events/:id', id, cal.deleteEvent);
api.get('/meetings', cal.meetings);
api.get('/meetings/:id', id, cal.meeting);
api.post('/meetings', manager, body(s.meeting), cal.createMeeting);
api.put('/meetings/:id', manager, id, body(s.meetingPatch), cal.updateMeeting);
api.delete('/meetings/:id', manager, id, cal.deleteMeeting);
api.post('/meetings/:id/tasks', manager, id, body(s.actionItems), cal.actionItems);

api.get('/documents', query(s.docQuery), docs.list);
api.post('/documents', uploadOne, body(s.docUpload), docs.create);
api.put('/documents/:id', id, body(s.docEdit), docs.update);
api.delete('/documents/:id', id, docs.remove);
api.get('/documents/:id/download', id, docs.download);

api.get('/notifications', notes.list);
api.put('/notifications/read-all', notes.readAll);
api.put('/notifications/:id', id, body(s.readFlag), notes.read);

api.get('/ai/history', ai.history);
api.delete('/ai/history', ai.clear);
api.post('/ai/chat', aiLimiter, body(s.aiChat), ai.chat);
api.post('/ai/insights', aiLimiter, body(s.aiInsights), ai.insights);
api.post('/ai/summarize', aiLimiter, manager, body(s.aiSummarize), ai.summarize);
api.post('/ai/actions/:id/approve', id, ai.approve);
api.post('/ai/actions/:id/reject', id, ai.reject);

export default api;
