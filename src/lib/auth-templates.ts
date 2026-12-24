export type EmailOtpType =
  'sign-in' | 'email-verification' | 'forget-password' | 'change-email';

export interface EmailContent {
  subject: string;
  html: string;
  text: string;
}

export type SmsOtpPurpose = 'verification' | 'password-reset';

interface OtpEmailInput {
  name?: string | null;
  otp: string;
  type: EmailOtpType;
  expiresInMinutes: number;
}

interface PasswordResetLinkEmailInput {
  name?: string | null;
  url: string;
  expiresInMinutes: number;
}

interface WorkerInvitationEmailInput {
  role: 'staff' | 'driver';
  url: string;
  expiresInHours: number;
}

const OTP_COPY: Record<
  EmailOtpType,
  { subject: string; heading: string; intro: string }
> = {
  'email-verification': {
    subject: 'Verify your FreshBought email',
    heading: 'Verify your email address',
    intro:
      'Enter the code below to verify your email address and continue setting up your FreshBought account.',
  },
  'forget-password': {
    subject: 'Reset your FreshBought password',
    heading: 'Reset your password',
    intro:
      'Enter the code below to reset your FreshBought password. If you did not request a password reset, you can ignore this email.',
  },
  'change-email': {
    subject: 'Confirm your new FreshBought email',
    heading: 'Confirm your new email address',
    intro:
      'Enter the code below to confirm this email address for your FreshBought account.',
  },
  'sign-in': {
    subject: 'Your FreshBought sign-in code',
    heading: 'Sign in to FreshBought',
    intro: 'Enter the code below to sign in to your FreshBought account.',
  },
};

export function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function greeting(name?: string | null): string {
  return name?.trim() ? `Hi ${name.trim()},` : 'Hi there,';
}

function wrapEmailHtml(options: { heading: string; bodyHtml: string }): string {
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${escapeHtml(options.heading)}</title>
  </head>
  <body style="margin:0;padding:24px;background-color:#f6f7f8;font-family:Arial,Helvetica,sans-serif;color:#1f2937;">
    <div style="max-width:520px;margin:0 auto;background-color:#ffffff;border-radius:12px;padding:32px;border:1px solid #e5e7eb;">
      <p style="margin:0 0 8px;font-size:20px;font-weight:700;color:#15803d;">FreshBought</p>
      <h1 style="margin:0 0 16px;font-size:22px;line-height:1.3;">${escapeHtml(options.heading)}</h1>
      ${options.bodyHtml}
      <p style="margin:24px 0 0;font-size:13px;color:#6b7280;">FreshBought groceries, delivered fresh.</p>
    </div>
  </body>
</html>`;
}

export function buildOtpEmail({
  name,
  otp,
  type,
  expiresInMinutes,
}: OtpEmailInput): EmailContent {
  const copy = OTP_COPY[type];
  const safeName = name?.trim() ?? '';
  const html = wrapEmailHtml({
    heading: copy.heading,
    bodyHtml: `
      <p style="margin:0 0 16px;font-size:15px;line-height:1.6;">${escapeHtml(greeting(safeName))}</p>
      <p style="margin:0 0 20px;font-size:15px;line-height:1.6;">${escapeHtml(copy.intro)}</p>
      <div style="margin:0 0 20px;padding:16px;background-color:#f0fdf4;border:1px dashed #86efac;border-radius:8px;text-align:center;">
        <span style="font-size:30px;font-weight:700;letter-spacing:8px;color:#166534;">${escapeHtml(otp)}</span>
      </div>
      <p style="margin:0;font-size:14px;line-height:1.6;color:#4b5563;">This code expires in ${expiresInMinutes} minutes. If you did not request this, you can safely ignore this email.</p>
    `,
  });

  const text = [
    greeting(safeName),
    '',
    copy.intro,
    '',
    `Code: ${otp}`,
    '',
    `This code expires in ${expiresInMinutes} minutes. If you did not request this, you can safely ignore this email.`,
    '',
    'FreshBought',
  ].join('\n');

  return {
    subject: copy.subject,
    html,
    text,
  };
}

export function buildPasswordResetLinkEmail({
  name,
  url,
  expiresInMinutes,
}: PasswordResetLinkEmailInput): EmailContent {
  const safeName = name?.trim() ?? '';
  const safeUrl = escapeHtml(url);
  const html = wrapEmailHtml({
    heading: 'Reset your password',
    bodyHtml: `
      <p style="margin:0 0 16px;font-size:15px;line-height:1.6;">${escapeHtml(greeting(safeName))}</p>
      <p style="margin:0 0 20px;font-size:15px;line-height:1.6;">We received a request to reset your FreshBought password. Click the button below to choose a new password.</p>
      <p style="margin:0 0 20px;text-align:center;">
        <a href="${safeUrl}" style="display:inline-block;padding:12px 24px;background-color:#15803d;color:#ffffff;text-decoration:none;border-radius:8px;font-weight:700;">Reset password</a>
      </p>
      <p style="margin:0 0 16px;font-size:14px;line-height:1.6;color:#4b5563;">If the button does not work, copy and paste this link into your browser:</p>
      <p style="margin:0 0 20px;font-size:13px;line-height:1.6;word-break:break-all;"><a href="${safeUrl}" style="color:#15803d;">${safeUrl}</a></p>
      <p style="margin:0;font-size:14px;line-height:1.6;color:#4b5563;">This link expires in ${expiresInMinutes} minutes. If you did not request a password reset, you can safely ignore this email.</p>
    `,
  });

  const text = [
    greeting(safeName),
    '',
    'We received a request to reset your FreshBought password. Open the link below to choose a new password:',
    '',
    url,
    '',
    `This link expires in ${expiresInMinutes} minutes. If you did not request a password reset, you can safely ignore this email.`,
    '',
    'FreshBought',
  ].join('\n');

  return {
    subject: 'Reset your FreshBought password',
    html,
    text,
  };
}

export function buildWorkerInvitationEmail({
  role,
  url,
  expiresInHours,
}: WorkerInvitationEmailInput): EmailContent {
  const roleLabel = role === 'driver' ? 'delivery team' : 'staff team';
  const safeUrl = escapeHtml(url);
  const html = wrapEmailHtml({
    heading: 'You are invited to the FreshBought team',
    bodyHtml: `
      <p style="margin:0 0 16px;font-size:15px;line-height:1.6;">You have been invited to join the FreshBought ${roleLabel}.</p>
      <p style="margin:0 0 20px;font-size:15px;line-height:1.6;">Accept your invitation to create a team account and open the worker portal.</p>
      <p style="margin:0 0 20px;text-align:center;"><a href="${safeUrl}" style="display:inline-block;padding:12px 24px;background-color:#087f78;color:#ffffff;text-decoration:none;border-radius:8px;font-weight:700;">Accept invitation</a></p>
      <p style="margin:0 0 12px;font-size:13px;line-height:1.6;color:#4b5563;">If the button does not work, copy this link into your browser:</p>
      <p style="margin:0 0 20px;font-size:12px;line-height:1.6;word-break:break-all;"><a href="${safeUrl}" style="color:#087f78;">${safeUrl}</a></p>
      <p style="margin:0;font-size:13px;line-height:1.6;color:#4b5563;">This invitation can be used once and expires in ${expiresInHours} hours. If you were not expecting it, you can ignore this email.</p>
    `,
  });

  return {
    subject: 'Your FreshBought team invitation',
    html,
    text: [
      `You have been invited to join the FreshBought ${roleLabel}.`,
      '',
      'Accept your invitation to create a team account and open the worker portal:',
      url,
      '',
      `This invitation can be used once and expires in ${expiresInHours} hours.`,
      'If you were not expecting it, you can ignore this email.',
    ].join('\n'),
  };
}

export function buildOtpSms(
  code: string,
  purpose: SmsOtpPurpose,
  expiresInMinutes: number,
): string {
  const action =
    purpose === 'password-reset'
      ? 'reset your password'
      : 'verify your phone number';
  return `FreshBought: ${code} is your code to ${action}. It expires in ${expiresInMinutes} minutes. Do not share this code.`;
}
