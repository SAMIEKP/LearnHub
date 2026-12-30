import nodemailer from 'nodemailer';
import { env } from '../config/env.js';

export function isEmailDeliveryConfigured() {
  return Boolean(env.smtpHost && env.smtpFrom);
}

export async function sendPasswordResetEmail(email, resetUrl) {
  if (!isEmailDeliveryConfigured()) {
    const error = new Error('Password reset email delivery is not configured.');
    error.statusCode = 503;
    throw error;
  }

  const transport = nodemailer.createTransport({
    host: env.smtpHost,
    port: env.smtpPort,
    secure: env.smtpSecure,
    ...(env.smtpUser ? { auth: { user: env.smtpUser, pass: env.smtpPassword } } : {}),
  });
  await transport.sendMail({
    from: env.smtpFrom,
    to: email,
    subject: 'Reset your Learn Hub password',
    text: `Use this one-time link to reset your Learn Hub password. It expires in 30 minutes:\n\n${resetUrl}\n\nIf you did not request this, you can ignore this email.`,
    html: `<p>Use this one-time link to reset your Learn Hub password. It expires in 30 minutes:</p><p><a href="${resetUrl}">Reset your password</a></p><p>If you did not request this, you can ignore this email.</p>`,
  });
}
