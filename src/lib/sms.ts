import { Logger } from '@nestjs/common';

export interface SmsMessage {
  to: string;
  body: string;
}

export interface SmsSender {
  send(message: SmsMessage): Promise<void>;
}

type SmsProvider = 'twilio' | 'log';

interface SmsConfig {
  provider: SmsProvider;
  twilioAccountSid?: string;
  twilioAuthToken?: string;
  twilioFromNumber?: string;
  twilioMessagingServiceSid?: string;
  production: boolean;
}

export function resolveSmsProvider(
  env: NodeJS.ProcessEnv = process.env,
): SmsProvider {
  const configured = env.SMS_PROVIDER?.trim().toLowerCase();
  if (configured) {
    if (configured === 'twilio' || configured === 'log') {
      return configured;
    }
    throw new Error(
      `Unsupported SMS_PROVIDER "${configured}". Use "twilio" or "log".`,
    );
  }

  if (
    env.TWILIO_ACCOUNT_SID &&
    env.TWILIO_AUTH_TOKEN &&
    (env.TWILIO_FROM_NUMBER || env.TWILIO_MESSAGING_SERVICE_SID)
  ) {
    return 'twilio';
  }
  return 'log';
}

function resolveSmsConfig(env: NodeJS.ProcessEnv): SmsConfig {
  const provider = resolveSmsProvider(env);
  const production = env.NODE_ENV === 'production';

  if (provider === 'twilio') {
    const twilioAccountSid = env.TWILIO_ACCOUNT_SID?.trim();
    const twilioAuthToken = env.TWILIO_AUTH_TOKEN?.trim();
    const twilioFromNumber = env.TWILIO_FROM_NUMBER?.trim();
    const twilioMessagingServiceSid = env.TWILIO_MESSAGING_SERVICE_SID?.trim();

    if (!twilioAccountSid || !twilioAuthToken) {
      throw new Error(
        'TWILIO_ACCOUNT_SID and TWILIO_AUTH_TOKEN are required when SMS_PROVIDER is "twilio".',
      );
    }
    if (!twilioFromNumber && !twilioMessagingServiceSid) {
      throw new Error(
        'Set TWILIO_FROM_NUMBER or TWILIO_MESSAGING_SERVICE_SID when SMS_PROVIDER is "twilio".',
      );
    }

    return {
      provider,
      twilioAccountSid,
      twilioAuthToken,
      twilioFromNumber,
      twilioMessagingServiceSid,
      production,
    };
  }

  return { provider, production };
}

async function readResponseSnippet(response: Response): Promise<string> {
  try {
    const text = await response.text();
    return text.length > 500 ? `${text.slice(0, 500)}...` : text;
  } catch {
    return '';
  }
}

async function sendWithTwilio(
  config: SmsConfig,
  message: SmsMessage,
  fetchImpl: typeof fetch,
): Promise<void> {
  const accountSid = config.twilioAccountSid ?? '';
  const url = `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(accountSid)}/Messages.json`;
  const params = new URLSearchParams();
  params.set('To', message.to);
  params.set('Body', message.body);
  if (config.twilioMessagingServiceSid) {
    params.set('MessagingServiceSid', config.twilioMessagingServiceSid);
  } else if (config.twilioFromNumber) {
    params.set('From', config.twilioFromNumber);
  }

  const credentials = Buffer.from(
    `${accountSid}:${config.twilioAuthToken ?? ''}`,
  ).toString('base64');

  const response = await fetchImpl(url, {
    method: 'POST',
    headers: {
      Authorization: `Basic ${credentials}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: params.toString(),
  });

  if (!response.ok) {
    const details = await readResponseSnippet(response);
    throw new Error(
      `Twilio SMS request failed with status ${response.status}${details ? `: ${details}` : ''}`,
    );
  }
}

export function createSmsSender(
  env: NodeJS.ProcessEnv = process.env,
  fetchImpl: typeof fetch = fetch,
): SmsSender {
  const config = resolveSmsConfig(env);
  const logger = new Logger('SmsSender');

  return {
    async send(message: SmsMessage): Promise<void> {
      if (config.provider === 'twilio') {
        await sendWithTwilio(config, message, fetchImpl);
        return;
      }

      if (config.production) {
        throw new Error(
          'SMS delivery is not configured. Set SMS_PROVIDER and the Twilio credentials.',
        );
      }

      logger.log(`[sms:log] to=${message.to} body="${message.body}"`);
    },
  };
}
