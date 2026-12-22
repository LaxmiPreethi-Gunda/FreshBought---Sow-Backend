import { Logger } from '@nestjs/common';
import { createEmailSender, resolveEmailProvider } from '../mailer.js';
import type { EmailMessage } from '../mailer.js';

const message: EmailMessage = {
  to: 'customer@example.com',
  subject: 'Verify your FreshBought email',
  html: '<p>Use code 123456</p>',
  text: 'Use code 123456',
};

function createFetchMock(status = 200, body = '{}') {
  return vi.fn(
    async (_input: RequestInfo | URL, _init?: RequestInit) =>
      new Response(body, { status }),
  );
}

describe('email sender', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('auto-detects the provider from environment variables', () => {
    expect(resolveEmailProvider({})).toBe('log');
    expect(resolveEmailProvider({ RESEND_API_KEY: 're_test' })).toBe('resend');
    expect(resolveEmailProvider({ BREVO_API_KEY: 'brevo_test' })).toBe('brevo');
    expect(
      resolveEmailProvider({
        EMAIL_PROVIDER: 'brevo',
        RESEND_API_KEY: 're_test',
      }),
    ).toBe('brevo');
  });

  it('rejects an unsupported provider', () => {
    expect(() => resolveEmailProvider({ EMAIL_PROVIDER: 'sendgrid' })).toThrow(
      /Unsupported EMAIL_PROVIDER/,
    );
  });

  it('requires provider credentials and EMAIL_FROM for real providers', () => {
    expect(() => createEmailSender({ EMAIL_PROVIDER: 'resend' })).toThrow(
      /RESEND_API_KEY is required/,
    );
    expect(() =>
      createEmailSender({
        EMAIL_PROVIDER: 'resend',
        RESEND_API_KEY: 're_test',
      }),
    ).toThrow(/EMAIL_FROM is required/);
    expect(() => createEmailSender({ EMAIL_PROVIDER: 'brevo' })).toThrow(
      /BREVO_API_KEY is required/,
    );
  });

  it('logs emails in non-production log mode', async () => {
    const logSpy = vi
      .spyOn(Logger.prototype, 'log')
      .mockImplementation(() => undefined);
    const sender = createEmailSender(
      { EMAIL_PROVIDER: 'log', NODE_ENV: 'development' },
      createFetchMock() as unknown as typeof fetch,
    );

    await sender.send(message);

    expect(logSpy).toHaveBeenCalledWith(
      expect.stringContaining('[email:log] to=customer@example.com'),
    );
    expect(logSpy.mock.calls[0]?.[0]).toContain('Use code 123456');
  });

  it('refuses to silently drop emails in production log mode', async () => {
    const sender = createEmailSender({
      EMAIL_PROVIDER: 'log',
      NODE_ENV: 'production',
    });

    await expect(sender.send(message)).rejects.toThrow(
      /Email delivery is not configured/,
    );
  });

  it('sends email through Resend', async () => {
    const fetchMock = createFetchMock(200, '{"id":"email_1"}');
    const sender = createEmailSender(
      {
        EMAIL_PROVIDER: 'resend',
        RESEND_API_KEY: 're_test',
        EMAIL_FROM: 'FreshBought <no-reply@freshbought.test>',
      },
      fetchMock as unknown as typeof fetch,
    );

    await sender.send(message);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe('https://api.resend.com/emails');
    expect(init?.method).toBe('POST');
    expect(init?.headers).toEqual({
      Authorization: 'Bearer re_test',
      'Content-Type': 'application/json',
    });
    expect(typeof init?.body).toBe('string');
    expect(JSON.parse(init?.body as string)).toEqual({
      from: 'FreshBought <no-reply@freshbought.test>',
      to: ['customer@example.com'],
      subject: message.subject,
      html: message.html,
      text: message.text,
    });
  });

  it('throws with provider details when Resend rejects the request', async () => {
    const fetchMock = createFetchMock(
      429,
      '{"message":"daily_quota_exceeded"}',
    );
    const sender = createEmailSender(
      {
        EMAIL_PROVIDER: 'resend',
        RESEND_API_KEY: 're_test',
        EMAIL_FROM: 'FreshBought <no-reply@freshbought.test>',
      },
      fetchMock as unknown as typeof fetch,
    );

    await expect(sender.send(message)).rejects.toThrow(
      /Resend email request failed with status 429.*daily_quota_exceeded/,
    );
  });

  it('sends email through Brevo with a parsed sender', async () => {
    const fetchMock = createFetchMock(201, '{"messageId":"1"}');
    const sender = createEmailSender(
      {
        EMAIL_PROVIDER: 'brevo',
        BREVO_API_KEY: 'brevo_test',
        EMAIL_FROM: '"FreshBought" <no-reply@freshbought.test>',
      },
      fetchMock as unknown as typeof fetch,
    );

    await sender.send(message);

    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe('https://api.brevo.com/v3/smtp/email');
    expect(init?.headers).toEqual({
      'api-key': 'brevo_test',
      'Content-Type': 'application/json',
    });
    expect(typeof init?.body).toBe('string');
    expect(JSON.parse(init?.body as string)).toEqual({
      sender: { name: 'FreshBought', email: 'no-reply@freshbought.test' },
      to: [{ email: 'customer@example.com' }],
      subject: message.subject,
      htmlContent: message.html,
      textContent: message.text,
    });
  });
});
