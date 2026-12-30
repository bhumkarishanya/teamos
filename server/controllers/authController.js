import * as auth from '../services/authService.js';

export const register = async (req, res) => res.status(201).json(await auth.register(req.body));
export const login = async (req, res) => res.json(await auth.login(req.body));
export const me = async (req, res) => res.json(await auth.session(req.user));
export const forgot = async (req, res) => { await auth.forgotPassword(req.body.email); res.json({ message: 'If that email has an account, a reset link is on its way.' }); };
export const reset = async (req, res) => { await auth.resetPassword(req.body); res.json({ message: 'Your password has been changed. You can log in now.' }); };
export const password = async (req, res) => res.json(await auth.changePassword(req.user, req.body));
export const profile = async (req, res) => { req.user.set(req.body); await req.user.save(); res.json(await auth.session(req.user)); };
export const preferences = async (req, res) => { req.user.notificationPrefs = { ...req.user.notificationPrefs, ...req.body }; req.user.markModified('notificationPrefs'); await req.user.save(); res.json(await auth.session(req.user)); };
export const viewInvite = async (req, res) => { const { invite, ws, org, by } = await auth.openInvite(req.params.token); res.json({ email: invite.email, role: invite.role, workspace: ws.name, organization: org.name, invitedBy: by?.name }); };
export const acceptInvite = async (req, res) => res.status(201).json(await auth.acceptInvite(req.params.token, req.body));
