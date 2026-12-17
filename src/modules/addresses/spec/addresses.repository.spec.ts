import { BadRequestException, NotFoundException } from '@nestjs/common';
import { vi } from 'vitest';
import { DatabaseService } from '../../../database/database.service.js';
import { AddressesRepository } from '../addresses.repository.js';

describe('AddressesRepository', () => {
  const query = vi.fn();
  const clientQuery = vi.fn();
  const client = { query: clientQuery };
  const withTransaction = vi.fn(
    async <T>(callback: (client: typeof client) => Promise<T>) =>
      callback(client),
  );
  const repository = new AddressesRepository({
    query,
    withTransaction,
  } as unknown as DatabaseService);
  const addressRow = {
    address_id: '690ef8d8-9946-4f82-a89d-d40d19c3a231',
    address_line: '12 Sample Street',
    city: 'Toronto',
    state: 'Ontario',
    postal_code: 'M5V 2T6',
    address_label: 'Home',
    recipient_name: 'Sample User',
    recipient_phone: '1234567890',
    delivery_instructions: null,
    country: 'Canada',
    is_default: false,
    created_at: new Date('2026-01-01T00:00:00.000Z'),
    updated_at: new Date('2026-01-01T00:00:00.000Z'),
  };
  const userId = 'c0a80123-4567-4890-abcd-ef0123456789';

  beforeEach(() => {
    query.mockReset();
    clientQuery.mockReset();
    withTransaction.mockClear();
  });

  it('inserts address fields with parameter placeholders and scopes the user', async () => {
    query.mockResolvedValue({ rows: [addressRow] });

    await expect(
      repository.addAddresses(userId, {
        address_line: addressRow.address_line,
        city: addressRow.city,
        state: addressRow.state,
        postal_code: addressRow.postal_code,
        recipient_name: addressRow.recipient_name,
        recipient_phone: addressRow.recipient_phone,
      }),
    ).resolves.toMatchObject({ address_id: addressRow.address_id });

    expect(query).toHaveBeenCalledWith(
      expect.stringContaining(
        'INSERT INTO addresses (address_line, city, state, postal_code, recipient_name, recipient_phone, user_id) SELECT $1, $2, $3, $4, $5, $6, user_id FROM users WHERE user_id = $7',
      ),
      [
        addressRow.address_line,
        addressRow.city,
        addressRow.state,
        addressRow.postal_code,
        addressRow.recipient_name,
        addressRow.recipient_phone,
        userId,
      ],
    );
  });

  it('rejects empty updates and scopes updates to the owner', async () => {
    await expect(
      repository.updateAddress(userId, addressRow.address_id, {}),
    ).rejects.toBeInstanceOf(BadRequestException);

    query.mockResolvedValue({ rows: [addressRow] });
    await repository.updateAddress(userId, addressRow.address_id, {
      city: 'Ottawa',
    });

    expect(query).toHaveBeenCalledWith(
      expect.stringContaining(
        'UPDATE addresses SET city = $1, updated_at = CURRENT_TIMESTAMP WHERE user_id = $2 AND address_id = $3',
      ),
      ['Ottawa', userId, addressRow.address_id],
    );
  });

  it('returns not found when the address is not owned by the user', async () => {
    query.mockResolvedValue({ rows: [] });

    await expect(
      repository.getAddressById(userId, addressRow.address_id),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('changes the default address under a per-user transaction lock', async () => {
    clientQuery
      .mockResolvedValueOnce({ rowCount: 1, rows: [] })
      .mockResolvedValueOnce({ rows: [addressRow] })
      .mockResolvedValueOnce({ rowCount: 1, rows: [] })
      .mockResolvedValueOnce({
        rows: [{ ...addressRow, is_default: true }],
      });

    await expect(
      repository.setDefaultAddress(userId, addressRow.address_id),
    ).resolves.toMatchObject({ is_default: true });

    expect(clientQuery).toHaveBeenNthCalledWith(
      1,
      'SELECT user_id FROM users WHERE user_id = $1 FOR UPDATE',
      [userId],
    );
    expect(clientQuery).toHaveBeenNthCalledWith(
      3,
      'UPDATE addresses SET is_default = FALSE WHERE user_id = $1 AND is_default = TRUE',
      [userId],
    );
  });
});
