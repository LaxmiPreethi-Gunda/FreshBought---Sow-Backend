import { Logger } from '@nestjs/common';
import type { EmailContent } from './auth-templates.js';

export interface EmailMessage extends EmailContent {
  to: string;
}

export interface EmailSender {
  send(message: EmailMessage): Promise<void>;
}

type EmailProvider = 'resend' | 'brevo' | 'log';

interface EmailConfig {
  provider: EmailProvider;
  from: string;
  resendApiKey?: string;
  brevoApiKey?: string;
  production: boolean;
}

const DEFAULT_FROM = 'FreshBought <onboarding@resend.dev>';

export function resolveEmailProvider(
  env: NodeJS.ProcessEnv = process.env,
): EmailProvider {
  const configured = env.EMAIL_PROVIDER?.trim().toLowerCase();
  if (configured) {
    if (
      configured === 'resend' ||
      configured === 'brevo' ||
      configured === 'log'
    ) {
      return configured;
    }
    throw new Error(
      `Unsupported EMAIL_PROVIDER "${configured}". Use "resend", "brevo", or "log".`,
    );
  }

  if (env.RESEND_API_KEY) {
    return 'resend';
  }
  if (env.BREVO_API_KEY) {
    return 'brevo';
  }
  return 'log';
}

function resolveEmailConfig(env: NodeJS.ProcessEnv): EmailConfig {
  const provider = resolveEmailProvider(env);
  const production = env.NODE_ENV === 'production';
  const from = env.EMAIL_FROM?.trim() || DEFAULT_FROM;

  if (provider === 'resend') {
    const resendApiKey = env.RESEND_API_KEY?.trim();
    if (!resendApiKey) {
      throw new Error(
        'RESEND_API_KEY is required when EMAIL_PROVIDER is "resend".',
      );
    }
    if (!env.EMAIL_FROM?.trim()) {
      throw new Error(
        'EMAIL_FROM is required when EMAIL_PROVIDER is "resend". Use a verified sender, for example "FreshBought <no-reply@yourdomain.com>".',
      );
    }
    return { provider, from, resendApiKey, production };
  }

  if (provider === 'brevo') {
    const brevoApiKey = env.BREVO_API_KEY?.trim();
    if (!brevoApiKey) {
      throw new Error(
        'BREVO_API_KEY is required when EMAIL_PROVIDER is "brevo".',
      );
    }
    if (!env.EMAIL_FROM?.trim()) {
      throw new Error(
        'EMAIL_FROM is required when EMAIL_PROVIDER is "brevo". Use a verified sender, for example "FreshBought <no-reply@yourdomain.com>".',
      );
    }
    return { provider, from, brevoApiKey, production };
  }

  return { provider, from, production };
}

async function readResponseSnippet(response: Response): Promise<string> {
  try {
    const text = await response.text();
    return text.length > 500 ? `${text.slice(0, 500)}...` : text;
  } catch {
    return '';
  }
}

function parseFromAddress(from: string): { name?: string; email: string } {
  const match = /^\s*(.*?)\s*<([^>]+)>\s*$/.exec(from);
  if (!match) {
    return { email: from.trim() };
  }
  const name = match[1]?.trim().replace(/^"(.*)"$/, '$1');
  const email = match[2]?.trim() ?? '';
  return name ? { name, email } : { email };
}

async function sendWithResend(
  config: EmailConfig,
  message: EmailMessage,
  fetchImpl: typeof fetch,
): Promise<void> {
  const response = await fetchImpl('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${config.resendApiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from: config.from,
      to: [message.to],
      subject: message.subject,
      html: message.html,
      text: message.text,
    }),
  });

  if (!response.ok) {
    const details = await readResponseSnippet(response);
    throw new Error(
      `Resend email request failed with status ${response.status}${details ? `: ${details}` : ''}`,
    );
  }
}

async function sendWithBrevo(
  config: EmailConfig,
  message: EmailMessage,
  fetchImpl: typeof fetch,
): Promise<void> {
  const response = await fetchImpl('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: {
      'api-key': config.brevoApiKey ?? '',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      sender: parseFromAddress(config.from),
      to: [{ email: message.to }],
      subject: message.subject,
      htmlContent: message.html,
      textContent: message.text,
    }),
  });

  if (!response.ok) {
    const details = await readResponseSnippet(response);
    throw new Error(
      `Brevo email request failed with status ${response.status}${details ? `: ${details}` : ''}`,
    );
  }
}

export function createEmailSender(
  env: NodeJS.ProcessEnv = process.env,
  fetchImpl: typeof fetch = fetch,
): EmailSender {
  const config = resolveEmailConfig(env);
  const logger = new Logger('EmailSender');

  return {
    async send(message: EmailMessage): Promise<void> {
      if (config.provider === 'resend') {
        await sendWithResend(config, message, fetchImpl);
        return;
      }

      if (config.provider === 'brevo') {
        await sendWithBrevo(config, message, fetchImpl);
        return;
      }

      if (config.production) {
        throw new Error(
          'Email delivery is not configured. Set EMAIL_PROVIDER and the matching provider credentials (Resend or Brevo).',
        );
      }

      logger.log(
        `[email:log] to=${message.to} subject="${message.subject}"\n${message.text}`,
      );
    },
  };
}
