import nodemailer from 'nodemailer';

// Sends an email to the clinic when a booking or referral comes in.
// Configure with SMTP_* variables in .env (see .env.example). If they're missing, alerts are skipped
// and requests are still saved and visible on the /admin page.
let transporter;
function getTransporter() {
  if (transporter !== undefined) return transporter;
  const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS } = process.env;
  transporter = SMTP_HOST
    ? nodemailer.createTransport({
        host: SMTP_HOST,
        port: Number(SMTP_PORT || 587),
        secure: Number(SMTP_PORT) === 465,
        auth: SMTP_USER ? { user: SMTP_USER, pass: SMTP_PASS } : undefined,
      })
    : null;
  return transporter;
}

const esc = (v) => String(v ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export async function notifyClinic(subject, fields) {
  const t = getTransporter();
  const to = process.env.NOTIFY_EMAIL;
  if (!t || !to) return false;
  const rows = Object.entries(fields).filter(([, v]) => v);
  const text = rows.map(([k, v]) => `${k}: ${v}`).join('\n');
  const html = `<table cellpadding="6" style="font-family:Arial,sans-serif;font-size:14px">${rows
    .map(([k, v]) => `<tr><td style="color:#64596a">${esc(k)}</td><td><strong>${esc(v)}</strong></td></tr>`)
    .join('')}</table>`;
  try {
    await t.sendMail({ from: process.env.SMTP_FROM || process.env.SMTP_USER || to, to, subject, text, html });
    return true;
  } catch (err) {
    console.error('Email alert failed:', err.message);
    return false;
  }
}
