import { Logger } from '@nestjs/common';
import { createSmsSender, resolveSmsProvider } from '../sms.js';
import type { SmsMessage } from '../sms.js';

const message: SmsMessage = {
  to: '+14155552671',
  body: 'FreshBought: 123456 is your verification code.',
};

function createFetchMock(status = 201, body = '{"sid":"SM123"}') {
  return vi.fn(
    async (_input: RequestInfo | URL, _init?: RequestInit) =>
      new Response(body, { status }),
  );
}

describe('SMS sender', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('auto-detects the provider from environment variables', () => {
    expect(resolveSmsProvider({})).toBe('log');
    expect(
      resolveSmsProvider({
        TWILIO_ACCOUNT_SID: 'AC123',
        TWILIO_AUTH_TOKEN: 'secret',
      }),
    ).toBe('log');
    expect(
      resolveSmsProvider({
        TWILIO_ACCOUNT_SID: 'AC123',
        TWILIO_AUTH_TOKEN: 'secret',
        TWILIO_FROM_NUMBER: '+15550001111',
      }),
    ).toBe('twilio');
    expect(
      resolveSmsProvider({
        TWILIO_ACCOUNT_SID: 'AC123',
        TWILIO_AUTH_TOKEN: 'secret',
        TWILIO_MESSAGING_SERVICE_SID: 'MG123',
      }),
    ).toBe('twilio');
    expect(
      resolveSmsProvider({
        SMS_PROVIDER: 'log',
        TWILIO_ACCOUNT_SID: 'AC123',
        TWILIO_AUTH_TOKEN: 'secret',
      }),
    ).toBe('log');
  });

  it('rejects an unsupported provider', () => {
    expect(() => resolveSmsProvider({ SMS_PROVIDER: 'vonage' })).toThrow(
      /Unsupported SMS_PROVIDER/,
    );
  });

  it('requires Twilio credentials and a sender', () => {
    expect(() => createSmsSender({ SMS_PROVIDER: 'twilio' })).toThrow(
      /TWILIO_ACCOUNT_SID and TWILIO_AUTH_TOKEN are required/,
    );
    expect(() =>
      createSmsSender({
        SMS_PROVIDER: 'twilio',
        TWILIO_ACCOUNT_SID: 'AC123',
        TWILIO_AUTH_TOKEN: 'secret',
      }),
    ).toThrow(/TWILIO_FROM_NUMBER or TWILIO_MESSAGING_SERVICE_SID/);
  });

  it('logs SMS messages in non-production log mode', async () => {
    const logSpy = vi
      .spyOn(Logger.prototype, 'log')
      .mockImplementation(() => undefined);
    const sender = createSmsSender(
      { SMS_PROVIDER: 'log', NODE_ENV: 'development' },
      createFetchMock() as unknown as typeof fetch,
    );

    await sender.send(message);

    expect(logSpy).toHaveBeenCalledWith(
      expect.stringContaining('[sms:log] to=+14155552671'),
    );
    expect(logSpy.mock.calls[0]?.[0]).toContain('123456');
  });

  it('refuses to silently drop SMS in production log mode', async () => {
    const sender = createSmsSender({
      SMS_PROVIDER: 'log',
      NODE_ENV: 'production',
    });

    await expect(sender.send(message)).rejects.toThrow(
      /SMS delivery is not configured/,
    );
  });

  it('sends SMS through Twilio using a from number', async () => {
    const fetchMock = createFetchMock();
    const sender = createSmsSender(
      {
        SMS_PROVIDER: 'twilio',
        TWILIO_ACCOUNT_SID: 'AC123',
        TWILIO_AUTH_TOKEN: 'secret',
        TWILIO_FROM_NUMBER: '+15550001111',
      },
      fetchMock as unknown as typeof fetch,
    );

    await sender.send(message);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe(
      'https://api.twilio.com/2010-04-01/Accounts/AC123/Messages.json',
    );
    expect(init?.method).toBe('POST');
    expect(init?.headers).toEqual({
      Authorization: `Basic ${Buffer.from('AC123:secret').toString('base64')}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    });
    const params = new URLSearchParams(
      typeof init?.body === 'string' ? init.body : '',
    );
    expect(params.get('To')).toBe('+14155552671');
    expect(params.get('From')).toBe('+15550001111');
    expect(params.get('Body')).toBe(message.body);
    expect(params.get('MessagingServiceSid')).toBeNull();
  });

  it('prefers a Twilio messaging service SID over a from number', async () => {
    const fetchMock = createFetchMock();
    const sender = createSmsSender(
      {
        SMS_PROVIDER: 'twilio',
        TWILIO_ACCOUNT_SID: 'AC123',
        TWILIO_AUTH_TOKEN: 'secret',
        TWILIO_FROM_NUMBER: '+15550001111',
        TWILIO_MESSAGING_SERVICE_SID: 'MG123',
      },
      fetchMock as unknown as typeof fetch,
    );

    await sender.send(message);

    const [, init] = fetchMock.mock.calls[0]!;
    const params = new URLSearchParams(
      typeof init?.body === 'string' ? init.body : '',
    );
    expect(params.get('MessagingServiceSid')).toBe('MG123');
    expect(params.get('From')).toBeNull();
  });

  it('throws with provider details when Twilio rejects the request', async () => {
    const fetchMock = createFetchMock(401, '{"message":"Authenticate"}');
    const sender = createSmsSender(
      {
        SMS_PROVIDER: 'twilio',
        TWILIO_ACCOUNT_SID: 'AC123',
        TWILIO_AUTH_TOKEN: 'wrong',
        TWILIO_FROM_NUMBER: '+15550001111',
      },
      fetchMock as unknown as typeof fetch,
    );

    await expect(sender.send(message)).rejects.toThrow(
      /Twilio SMS request failed with status 401.*Authenticate/,
    );
  });
});
