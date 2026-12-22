import {
  createSupportCaseSchema,
  createSupportMessageSchema,
  listSupportCasesQuerySchema,
  updateSupportCaseSchema,
} from '../support.schemas.js';

describe('support schemas', () => {
  it('validates and trims a new support case', () => {
    const parsed = createSupportCaseSchema.parse({
      case_type: 'order_issue',
      subject: '  Missing item  ',
      description: '  The order arrived without the salmon fillets.  ',
    });

    expect(parsed).toEqual({
      case_type: 'order_issue',
      subject: 'Missing item',
      description: 'The order arrived without the salmon fillets.',
    });
  });

  it('rejects unknown fields and invalid case input', () => {
    expect(() =>
      createSupportCaseSchema.parse({
        case_type: 'order_issue',
        subject: 'Missing item',
        description: 'The order arrived without the salmon fillets.',
        priority: 'urgent',
      }),
    ).toThrow();

    expect(() =>
      createSupportCaseSchema.parse({
        case_type: 'other',
        subject: 'Missing item',
        description: 'The order arrived without the salmon fillets.',
      }),
    ).toThrow();

    expect(() =>
      createSupportCaseSchema.parse({
        case_type: 'order_issue',
        subject: 'Missing item',
        description: 'too short',
      }),
    ).toThrow();
  });

  it('applies pagination defaults and coerces query strings', () => {
    expect(listSupportCasesQuerySchema.parse({})).toEqual({
      limit: 20,
      offset: 0,
    });

    expect(
      listSupportCasesQuerySchema.parse({
        limit: '50',
        offset: '10',
        status: 'open',
        q: 'salmon',
      }),
    ).toEqual({
      limit: 50,
      offset: 10,
      status: 'open',
      q: 'salmon',
    });

    expect(() => listSupportCasesQuerySchema.parse({ limit: '101' })).toThrow();
    expect(() =>
      listSupportCasesQuerySchema.parse({ unknown: 'value' }),
    ).toThrow();
  });

  it('validates support messages and URLs', () => {
    expect(
      createSupportMessageSchema.parse({
        message: '  Thanks for looking into this.  ',
        attachment_url: 'https://example.com/photo.jpg',
      }),
    ).toEqual({
      message: 'Thanks for looking into this.',
      attachment_url: 'https://example.com/photo.jpg',
    });

    expect(() =>
      createSupportMessageSchema.parse({
        message: 'See attached',
        attachment_url: 'not-a-url',
      }),
    ).toThrow();
  });

  it('allows staff to clear nullable case fields', () => {
    expect(
      updateSupportCaseSchema.parse({
        case_status: 'resolved',
        assigned_staff_id: null,
        resolution: null,
      }),
    ).toEqual({
      case_status: 'resolved',
      assigned_staff_id: null,
      resolution: null,
    });
  });
});
