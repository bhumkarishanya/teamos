import * as cal from '../services/calendarService.js';
import * as meet from '../services/meetingService.js';

export const events = async (req, res) => res.json(await cal.listEvents(req.ctx, req.q));
export const createEvent = async (req, res) => res.status(201).json(await cal.createEvent(req.ctx, req.body));
export const updateEvent = async (req, res) => res.json(await cal.updateEvent(req.ctx, req.params.id, req.body));
export const deleteEvent = async (req, res) => { await cal.deleteEvent(req.ctx, req.params.id); res.json({ ok: true }); };

export const meetings = async (req, res) => res.json(await meet.listMeetings(req.ctx));
export const meeting = async (req, res) => res.json(await meet.findMeeting(req.ctx, req.params.id));
export const createMeeting = async (req, res) => res.status(201).json(await meet.createMeeting(req.ctx, req.body));
export const updateMeeting = async (req, res) => res.json(await meet.updateMeeting(req.ctx, req.params.id, req.body));
export const deleteMeeting = async (req, res) => { await meet.deleteMeeting(req.ctx, req.params.id); res.json({ ok: true }); };
export const actionItems = async (req, res) => res.json(await meet.createTasksFromActionItems(req.ctx, req.params.id, req.body.items, req.body.projectId));
