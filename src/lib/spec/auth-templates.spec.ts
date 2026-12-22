import {
  buildOtpEmail,
  buildOtpSms,
  buildPasswordResetLinkEmail,
  escapeHtml,
  type EmailOtpType,
} from '../auth-templates.js';

describe('auth templates', () => {
  it('escapes HTML special characters', () => {
    expect(escapeHtml(`<script>alert('x') & "y"</script>`)).toBe(
      '&lt;script&gt;alert(&#39;x&#39;) &amp; &quot;y&quot;&lt;/script&gt;',
    );
  });

  it('renders a verification OTP email with escaped name and code', () => {
    const content = buildOtpEmail({
      name: '<b>Ada</b>',
      otp: '123456',
      type: 'email-verification',
      expiresInMinutes: 5,
    });

    expect(content.subject).toBe('Verify your FreshBought email');
    expect(content.html).toContain('&lt;b&gt;Ada&lt;/b&gt;');
    expect(content.html).not.toContain('<b>Ada</b>');
    expect(content.html).toContain('123456');
    expect(content.html).toContain('5 minutes');
    expect(content.text).toContain('Hi <b>Ada</b>,');
    expect(content.text).toContain('Code: 123456');
    expect(content.text).toContain('5 minutes');
  });

  it.each<[EmailOtpType, string]>([
    ['email-verification', 'Verify your FreshBought email'],
    ['forget-password', 'Reset your FreshBought password'],
    ['change-email', 'Confirm your new FreshBought email'],
    ['sign-in', 'Your FreshBought sign-in code'],
  ])('uses the right subject for %s OTP emails', (type, subject) => {
    const content = buildOtpEmail({
      otp: '654321',
      type,
      expiresInMinutes: 5,
    });
    expect(content.subject).toBe(subject);
    expect(content.text).toContain('Hi there,');
    expect(content.text).toContain('654321');
  });

  it('renders a password reset link email', () => {
    const url = 'https://app.freshbought.test/reset-password?token=abc&next=/';
    const content = buildPasswordResetLinkEmail({
      name: 'Grace',
      url,
      expiresInMinutes: 60,
    });

    expect(content.subject).toBe('Reset your FreshBought password');
    expect(content.html).toContain(
      'https://app.freshbought.test/reset-password?token=abc&amp;next=/',
    );
    expect(content.html).toContain('60 minutes');
    expect(content.text).toContain(url);
    expect(content.text).toContain('Hi Grace,');
  });

  it('builds SMS OTP messages for verification and password reset', () => {
    const verification = buildOtpSms('111222', 'verification', 5);
    expect(verification).toContain('111222');
    expect(verification).toContain('verify your phone number');
    expect(verification).toContain('5 minutes');

    const reset = buildOtpSms('333444', 'password-reset', 5);
    expect(reset).toContain('333444');
    expect(reset).toContain('reset your password');
  });
});
