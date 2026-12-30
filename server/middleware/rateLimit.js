import { rateLimit, ipKeyGenerator } from 'express-rate-limit';

const make = (windowMs, limit, message, extra = {}) => rateLimit({ windowMs, limit, standardHeaders: 'draft-7', legacyHeaders: false, message: { message }, ...extra });
export const apiLimiter = make(60_000, 600, 'Too many requests. Please slow down for a minute.');
export const authLimiter = make(15 * 60_000, 30, 'Too many attempts. Please try again in 15 minutes.', { skipSuccessfulRequests: true });
export const aiLimiter = make(60_000, 20, 'You are asking very quickly. Please wait a minute.', { keyGenerator: (req) => (req.user ? String(req.user._id) : ipKeyGenerator(req.ip)) });
