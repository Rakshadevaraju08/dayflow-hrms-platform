const nodemailer = require('nodemailer');
const env = require('../config/env');

let transporter = null;

const isSmtpConfigured = () =>
  Boolean(env.SMTP_HOST && env.SMTP_USER && env.SMTP_PASS);

const getTransporter = () => {
  if (!isSmtpConfigured()) {
    return null;
  }

  if (!transporter) {
    transporter = nodemailer.createTransport({
      host: env.SMTP_HOST,
      port: env.SMTP_PORT || 587,
      secure: env.SMTP_PORT === 465,
      auth: {
        user: env.SMTP_USER,
        pass: env.SMTP_PASS,
      },
    });
  }

  return transporter;
};

const escapeHtml = (value = '') =>
  String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const sendMail = async ({ to, subject, html, text, consoleDetails }) => {
  const from = env.MAIL_FROM || 'Dayflow HRMS <noreply@dayflow.local>';
  const activeTransporter = getTransporter();

  if (!activeTransporter) {
    console.log('\n================ [MAIL FALLBACK] ================');
    console.log(`To      : ${to}`);
    console.log(`From    : ${from}`);
    console.log(`Subject : ${subject}`);
    if (consoleDetails) {
      console.log(consoleDetails);
    } else if (text) {
      console.log(text);
    }
    console.log('=================================================\n');
    return { mocked: true };
  }

  return activeTransporter.sendMail({
    from,
    to,
    subject,
    text,
    html,
  });
};

const wrapHtmlTemplate = (title, bodyHtml) => `
<!DOCTYPE html>
<html lang="en">
  <body style="margin:0;padding:24px;background:#f8fafc;font-family:Arial,Helvetica,sans-serif;color:#0f172a;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;margin:0 auto;background:#ffffff;border-radius:16px;border:1px solid #e2e8f0;overflow:hidden;">
      <tr>
        <td style="padding:24px 28px;background:#2563eb;color:#ffffff;">
          <h1 style="margin:0;font-size:20px;font-weight:700;">Dayflow HRMS</h1>
          <p style="margin:4px 0 0;font-size:13px;opacity:0.9;">${escapeHtml(title)}</p>
        </td>
      </tr>
      <tr>
        <td style="padding:28px;font-size:15px;line-height:1.6;">
          ${bodyHtml}
        </td>
      </tr>
      <tr>
        <td style="padding:16px 28px;background:#f8fafc;font-size:12px;color:#64748b;border-top:1px solid #e2e8f0;">
          Every workday, perfectly aligned. — Dayflow HRMS
        </td>
      </tr>
    </table>
  </body>
</html>
`;

exports.sendVerificationEmail = async ({ to, name, verifyUrl }) => {
  const safeName = escapeHtml(name || 'there');
  const safeUrl = escapeHtml(verifyUrl);

  const html = wrapHtmlTemplate(
    'Email Verification',
    `
      <p>Hi ${safeName},</p>
      <p>Welcome to Dayflow! Please verify your email address to unlock check-in and leave requests.</p>
      <p style="margin:24px 0;">
        <a href="${safeUrl}" style="display:inline-block;padding:12px 24px;background:#2563eb;color:#ffffff;text-decoration:none;border-radius:9999px;font-weight:600;">
          Verify Email Address
        </a>
      </p>
      <p style="font-size:13px;color:#475569;">Or copy and paste this link into your browser:<br />
        <a href="${safeUrl}" style="color:#2563eb;word-break:break-all;">${safeUrl}</a>
      </p>
      <p style="font-size:13px;color:#64748b;">This link expires in 24 hours.</p>
    `
  );

  const text = `Hi ${name || 'there'},\n\nVerify your Dayflow email address using this link (expires in 24 hours):\n${verifyUrl}\n`;

  return sendMail({
    to,
    subject: 'Verify your Dayflow email address',
    html,
    text,
    consoleDetails: `Verify Link: ${verifyUrl}`,
  });
};

exports.sendPasswordResetEmail = async ({ to, name, resetUrl }) => {
  const safeName = escapeHtml(name || 'there');
  const safeUrl = escapeHtml(resetUrl);

  const html = wrapHtmlTemplate(
    'Password Reset',
    `
      <p>Hi ${safeName},</p>
      <p>We received a request to reset your Dayflow account password. Click below to set a new password:</p>
      <p style="margin:24px 0;">
        <a href="${safeUrl}" style="display:inline-block;padding:12px 24px;background:#2563eb;color:#ffffff;text-decoration:none;border-radius:9999px;font-weight:600;">
          Reset Password
        </a>
      </p>
      <p style="font-size:13px;color:#475569;">Or copy and paste this link into your browser:<br />
        <a href="${safeUrl}" style="color:#2563eb;word-break:break-all;">${safeUrl}</a>
      </p>
      <p style="font-size:13px;color:#64748b;">This link expires in 1 hour. If you did not request a reset, you can safely ignore this email.</p>
    `
  );

  const text = `Hi ${name || 'there'},\n\nReset your Dayflow password using this link (expires in 1 hour):\n${resetUrl}\n`;

  return sendMail({
    to,
    subject: 'Reset your Dayflow password',
    html,
    text,
    consoleDetails: `Reset Link: ${resetUrl}`,
  });
};

exports.sendWelcomeCredentialsEmail = async ({
  to,
  name,
  employeeId,
  tempPassword,
  loginUrl,
}) => {
  const safeName = escapeHtml(name || 'there');
  const safeEmail = escapeHtml(to);
  const safeEmpId = escapeHtml(employeeId);
  const safePassword = escapeHtml(tempPassword);
  const safeLoginUrl = escapeHtml(loginUrl);

  const html = wrapHtmlTemplate(
    'Welcome to Dayflow',
    `
      <p>Hi ${safeName},</p>
      <p>Your Dayflow HRMS account has been created by HR. Here are your sign-in credentials:</p>
      <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;padding:16px;margin:16px 0;">
        <p style="margin:4px 0;"><strong>Employee ID:</strong> ${safeEmpId}</p>
        <p style="margin:4px 0;"><strong>Email:</strong> ${safeEmail}</p>
        <p style="margin:4px 0;"><strong>Temporary Password:</strong> <code>${safePassword}</code></p>
      </div>
      <p>Please sign in and change your password from Settings or Profile.</p>
      <p style="margin:24px 0;">
        <a href="${safeLoginUrl}" style="display:inline-block;padding:12px 24px;background:#2563eb;color:#ffffff;text-decoration:none;border-radius:9999px;font-weight:600;">
          Sign In to Dayflow
        </a>
      </p>
    `
  );

  const text =
    `Hi ${name || 'there'},\n\n` +
    `Your Dayflow HRMS account is ready.\n` +
    `Employee ID: ${employeeId}\n` +
    `Email: ${to}\n` +
    `Temporary Password: ${tempPassword}\n` +
    `Login URL: ${loginUrl}\n`;

  return sendMail({
    to,
    subject: `Welcome to Dayflow HRMS (${employeeId})`,
    html,
    text,
    consoleDetails: `Employee ID: ${employeeId}\nTemp Password: ${tempPassword}\nLogin URL: ${loginUrl}`,
  });
};
