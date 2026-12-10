import nodemailer, { type Transporter } from 'nodemailer';
import { env, isProduction } from '../config/env.js';
import { logger } from '../config/logger.js';

export interface MailMessage {
  to: string;
  subject: string;
  text: string;
  html?: string;
}

export interface OutboxEntry extends MailMessage {
  id: number;
  sentAt: string;
}

let transporter: Transporter | null = null;
const outbox: OutboxEntry[] = [];
let outboxSeq = 0;

/** Real delivery is on when SMTP_SERVICE or SMTP_HOST is set; otherwise mail only reaches the dev mailbox. */
export const smtpConfigured = (): boolean => Boolean(env.SMTP_SERVICE || env.SMTP_HOST);

function getTransporter(): Transporter | null {
  if (!smtpConfigured()) return null;
  if (!transporter) {
    const auth = env.SMTP_USER ? { user: env.SMTP_USER, pass: env.SMTP_PASSWORD } : undefined;
    transporter = env.SMTP_SERVICE
      ? nodemailer.createTransport({ service: env.SMTP_SERVICE, auth })
      : nodemailer.createTransport({ host: env.SMTP_HOST, port: env.SMTP_PORT, secure: env.SMTP_SECURE, auth });
  }
  return transporter;
}

/**
 * Checks the SMTP connection and sign-in once at startup (nodemailer's verify) and returns one line for
 * the startup banner. Never throws: a broken mail setup must not stop the API.
 */
export async function verifyMailTransport(): Promise<string> {
  const t = getTransporter();
  const mailbox = !isProduction && env.ENABLE_DEV_MAILBOX ? `http://localhost:${env.PORT}/api/v1/dev/mailbox` : null;
  if (!t) return mailbox ? `SMTP not configured, emails go to ${mailbox}` : 'SMTP not configured, emails are not sent';
  const target = env.SMTP_SERVICE || `${env.SMTP_HOST}:${env.SMTP_PORT}`;
  try {
    await t.verify();
    return `nodemailer via ${target}, connected`;
  } catch (err) {
    logger.error({ err }, 'SMTP connection check failed');
    return `nodemailer via ${target}, CONNECTION FAILED (${(err as Error).message})`;
  }
}

/**
 * Sends transactional email through SMTP when configured. Outside production
 * a copy is also kept in a small in-memory development mailbox so that the
 * verification and reset flows can be demonstrated without an SMTP server.
 * Message bodies are never written to the log.
 */
export async function sendMail(message: MailMessage): Promise<void> {
  if (!isProduction && env.ENABLE_DEV_MAILBOX) {
    outbox.unshift({ ...message, id: ++outboxSeq, sentAt: new Date().toISOString() });
    outbox.splice(50);
  }
  const t = getTransporter();
  if (!t) {
    logger.info({ to: message.to, subject: message.subject }, 'Email queued to development mailbox (SMTP not configured)');
    return;
  }
  try {
    await t.sendMail({ from: env.MAIL_FROM, ...message });
    logger.info({ to: message.to, subject: message.subject }, 'Email sent');
  } catch (err) {
    logger.error({ err, subject: message.subject }, 'Email delivery failed');
  }
}

export function devOutbox(): OutboxEntry[] {
  return outbox;
}

export function clearDevOutbox(): void {
  outbox.length = 0;
}

const wrap = (body: string) =>
  `<div style="font-family:system-ui,sans-serif;font-size:15px;line-height:1.55;color:#2a2421;max-width:560px">${body}<p style="color:#6f6660;font-size:13px">HireFlow ATS</p></div>`;

export const mailTemplates = {
  verifyEmail: (name: string, link: string): Omit<MailMessage, 'to'> => ({
    subject: 'Confirm your email for HireFlow',
    text: `Hello ${name},\n\nConfirm your email address to finish setting up your HireFlow account:\n${link}\n\nThe link expires in 48 hours.`,
    html: wrap(`<p>Hello ${escapeHtml(name)},</p><p>Confirm your email address to finish setting up your HireFlow account.</p><p><a href="${link}">Confirm email</a></p><p>The link expires in 48 hours.</p>`),
  }),
  resetPassword: (name: string, link: string): Omit<MailMessage, 'to'> => ({
    subject: 'Reset your HireFlow password',
    text: `Hello ${name},\n\nUse this link to choose a new password:\n${link}\n\nThe link expires in 1 hour. If you did not ask for this, you can ignore this email.`,
    html: wrap(`<p>Hello ${escapeHtml(name)},</p><p>Use this link to choose a new password. It expires in 1 hour.</p><p><a href="${link}">Reset password</a></p><p>If you did not ask for this, you can ignore this email.</p>`),
  }),
  invitation: (orgName: string, role: string, link: string): Omit<MailMessage, 'to'> => ({
    subject: `You are invited to ${orgName} on HireFlow`,
    text: `You have been invited to join ${orgName} on HireFlow as ${role}.\n\nAccept the invitation and set your password:\n${link}\n\nThe link expires in 7 days.`,
    html: wrap(`<p>You have been invited to join <strong>${escapeHtml(orgName)}</strong> on HireFlow as ${escapeHtml(role)}.</p><p><a href="${link}">Accept invitation</a></p><p>The link expires in 7 days.</p>`),
  }),
  notification: (title: string, message: string, link?: string): Omit<MailMessage, 'to'> => ({
    subject: title,
    text: `${message}${link ? `\n\n${link}` : ''}`,
    html: wrap(`<p>${escapeHtml(message)}</p>${link ? `<p><a href="${link}">Open in HireFlow</a></p>` : ''}`),
  }),
};

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string);
}
