import nodemailer from 'nodemailer';
import { env } from '../config/env.js';

const transport = env.smtp.host ? nodemailer.createTransport({ host: env.smtp.host, port: env.smtp.port, secure: env.smtp.port === 465, auth: env.smtp.user ? { user: env.smtp.user, pass: env.smtp.pass } : undefined }) : null;
export const mailEnabled = !!transport;

/** Sends mail when SMTP is configured. During development it prints the message instead. Returns true if sent. */
export async function sendMail({ to, subject, text }) {
  if (!transport) {
    if (!env.production) console.log(`\n--- Email (SMTP not configured) ---\nTo: ${to}\nSubject: ${subject}\n\n${text}\n---\n`);
    return false;
  }
  try { await transport.sendMail({ from: env.smtp.from, to, subject, text }); return true; } catch (err) { console.error('Email failed:', err.message); return false; }
}
