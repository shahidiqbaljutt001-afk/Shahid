import nodemailer from 'nodemailer';

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function isEmailResetConfigured(): boolean {
  const hasResend = Boolean(process.env.RESEND_API_KEY && process.env.RESEND_API_KEY.trim());
  const hasSmtp = Boolean(
    process.env.SMTP_HOST &&
      process.env.SMTP_HOST.trim() &&
      process.env.SMTP_USER &&
      process.env.SMTP_USER.trim() &&
      process.env.SMTP_PASS &&
      process.env.SMTP_PASS.trim()
  );
  return hasResend || hasSmtp;
}

export async function sendPasswordResetEmail(params: {
  to: string;
  displayName: string;
  code: string;
}): Promise<void> {
  const { to, displayName, code } = params;
  const fromAddress = (process.env.MAIL_FROM || process.env.SMTP_USER || 'no-reply@royaljutt.app').trim();
  const subject = 'ROYAL JUTT — Password Reset Code';
  const safeName = escapeHtml(displayName || 'Member');
  const safeCode = escapeHtml(code);

  const textBody = [
    `Hello ${displayName || 'Member'},`,
    '',
    `Your ROYAL JUTT password reset code is: ${code}`,
    '',
    'This code expires in 15 minutes and can only be used once.',
    'If you did not request a password reset, you can safely ignore this email.',
  ].join('\n');

  const htmlBody = `
    <div style="font-family: Arial, sans-serif; background:#120826; color:#F7F3EB; padding:24px; border-radius:16px; max-width:480px;">
      <h2 style="color:#F3CF65; margin:0 0 12px 0;">ROYAL JUTT</h2>
      <p style="margin:0 0 16px 0;">Hello ${safeName},</p>
      <p style="margin:0 0 12px 0;">Use this 6-digit verification code to reset your password:</p>
      <div style="font-size:32px; font-weight:bold; letter-spacing:8px; color:#F3CF65; background:#090412; border:1px solid #D4AF37; border-radius:12px; padding:16px; text-align:center; margin:16px 0;">
        ${safeCode}
      </div>
      <p style="font-size:12px; color:#C4B5FD; margin:16px 0 0 0;">
        This code expires in 15 minutes and can only be used once. If you did not request this, you can safely ignore this email.
      </p>
    </div>
  `.trim();

  // Option 1: Resend HTTPS API
  const resendKey = process.env.RESEND_API_KEY?.trim();
  if (resendKey) {
    const resp = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${resendKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: fromAddress,
        to: [to],
        subject,
        text: textBody,
        html: htmlBody,
      }),
    });
    if (!resp.ok) {
      const detail = await resp.text().catch(() => '');
      throw new Error(`Email provider rejected request (${resp.status})${detail ? `: ${detail.slice(0, 120)}` : ''}`);
    }
    return;
  }

  // Option 2: Standard SMTP (Gmail App Password, Brevo, SendGrid, Mailgun, etc.)
  const host = process.env.SMTP_HOST?.trim();
  const user = process.env.SMTP_USER?.trim();
  const pass = process.env.SMTP_PASS?.trim();
  if (!host || !user || !pass) {
    throw new Error('Email service is not configured on the server.');
  }
  const port = Number(process.env.SMTP_PORT || 587);
  const secure = process.env.SMTP_SECURE === 'true' || port === 465;

  const transporter = nodemailer.createTransport({
    host,
    port: Number.isFinite(port) && port > 0 ? port : 587,
    secure,
    auth: { user, pass },
  });

  await transporter.sendMail({
    from: fromAddress,
    to,
    subject,
    text: textBody,
    html: htmlBody,
  });
}
