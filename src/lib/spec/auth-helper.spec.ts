import {
  isValidPhoneNumber,
  MarkEmailVerified,
  MarkPhoneVerified,
  type Query,
} from '../auth-helper.js';

describe('auth helpers', () => {
  it('accepts E.164 phone numbers and rejects invalid input', () => {
    expect(isValidPhoneNumber('+14155552671')).toBe(true);
    expect(isValidPhoneNumber('+919876543210')).toBe(true);
    expect(isValidPhoneNumber('+442071838750')).toBe(true);

    expect(isValidPhoneNumber('9876543210')).toBe(false);
    expect(isValidPhoneNumber('+0123456789')).toBe(false);
    expect(isValidPhoneNumber('+12345')).toBe(false);
    expect(isValidPhoneNumber('+1234567890123456')).toBe(false);
    expect(isValidPhoneNumber('+1 415 555 2671')).toBe(false);
    expect(isValidPhoneNumber('')).toBe(false);
  });

  it('marks the email verification timestamp without overwriting it', async () => {
    const queryMock = vi.fn(async () => ({ rows: [], rowCount: 0 }));
    const query = queryMock as unknown as Query;

    await MarkEmailVerified('user-1', query);

    expect(queryMock).toHaveBeenCalledTimes(1);
    const [sql, values] = queryMock.mock.calls[0]!;
    expect(sql).toContain('email_verified_at = COALESCE(email_verified_at');
    expect(values).toEqual(['user-1']);
  });

  it('marks the phone verification timestamp', async () => {
    const queryMock = vi.fn(async () => ({ rows: [], rowCount: 0 }));
    const query = queryMock as unknown as Query;

    await MarkPhoneVerified('user-2', query);

    expect(queryMock).toHaveBeenCalledTimes(1);
    const [sql, values] = queryMock.mock.calls[0]!;
    expect(sql).toContain('phone_verified_at = CURRENT_TIMESTAMP');
    expect(values).toEqual(['user-2']);
  });
});
