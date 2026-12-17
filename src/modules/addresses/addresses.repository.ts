import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { QueryResultRow } from 'pg';
import { DatabaseService } from '../../database/database.service.js';
import type { AddAddresses, UpdateAddresses } from './addresses.schema.js';

const addressColumns =
  'address_id, address_line, city, state, postal_code, address_label, recipient_name, recipient_phone, delivery_instructions, country, is_default, created_at, updated_at';

interface AddressRow extends QueryResultRow {
  address_id: string;
  address_line: string;
  city: string;
  state: string;
  postal_code: string;
  address_label: string;
  recipient_name: string | null;
  recipient_phone: string | null;
  delivery_instructions: string | null;
  country: string | null;
  is_default: boolean | null;
  created_at: Date | null;
  updated_at: Date | null;
}

export interface Address {
  address_id: string;
  address_line: string;
  city: string;
  state: string;
  postal_code: string;
  address_label: string;
  recipient_name: string | null;
  recipient_phone: string | null;
  delivery_instructions: string | null;
  country: string | null;
  is_default: boolean | null;
  created_at: Date | null;
  updated_at: Date | null;
}

const editableAddressFields = [
  'address_line',
  'city',
  'state',
  'postal_code',
  'address_label',
  'recipient_name',
  'recipient_phone',
  'delivery_instructions',
] as const;

function mapAddress(row: AddressRow): Address {
  return {
    address_id: row.address_id,
    address_line: row.address_line,
    city: row.city,
    state: row.state,
    postal_code: row.postal_code,
    address_label: row.address_label,
    recipient_name: row.recipient_name,
    recipient_phone: row.recipient_phone,
    delivery_instructions: row.delivery_instructions,
    country: row.country,
    is_default: row.is_default,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

@Injectable()
export class AddressesRepository {
  constructor(private readonly db: DatabaseService) {}

  async addAddresses(userId: string, body: AddAddresses): Promise<Address> {
    const fields = editableAddressFields.filter(
      (field) => body[field] !== undefined,
    );
    if (fields.length === 0) {
      throw new BadRequestException('At least one field is required');
    }

    const columns = fields.join(', ');
    const placeholders = fields.map((_, index) => `$${index + 1}`).join(', ');
    const values = fields.map((field) => body[field]);
    const result = await this.db.query<AddressRow>(
      `INSERT INTO addresses (${columns}, user_id) SELECT ${placeholders}, user_id FROM users WHERE user_id = $${fields.length + 1} RETURNING ${addressColumns}`,
      [...values, userId],
    );
    const row = result.rows[0];
    if (!row) {
      throw new NotFoundException('User not found');
    }
    return mapAddress(row);
  }

  async getAddresses(userId: string): Promise<Address[]> {
    const result = await this.db.query<AddressRow>(
      `SELECT ${addressColumns} FROM addresses WHERE user_id = $1 ORDER BY is_default DESC, created_at DESC`,
      [userId],
    );
    return result.rows.map(mapAddress);
  }

  async getAddressById(userId: string, addressId: string): Promise<Address> {
    const result = await this.db.query<AddressRow>(
      `SELECT ${addressColumns} FROM addresses WHERE user_id = $1 AND address_id = $2`,
      [userId, addressId],
    );
    const row = result.rows[0];
    if (!row) {
      throw new NotFoundException('Address not found');
    }
    return mapAddress(row);
  }

  async updateAddress(
    userId: string,
    addressId: string,
    body: UpdateAddresses,
  ): Promise<Address> {
    const fields = editableAddressFields.filter(
      (field) => body[field] !== undefined,
    );
    if (fields.length === 0) {
      throw new BadRequestException('At least one field is required');
    }

    const assignments = fields
      .map((field, index) => `${field} = $${index + 1}`)
      .join(', ');
    const values = fields.map((field) => body[field]);
    const result = await this.db.query<AddressRow>(
      `UPDATE addresses SET ${assignments}, updated_at = CURRENT_TIMESTAMP WHERE user_id = $${fields.length + 1} AND address_id = $${fields.length + 2} RETURNING ${addressColumns}`,
      [...values, userId, addressId],
    );
    const row = result.rows[0];
    if (!row) {
      throw new NotFoundException('Address not found');
    }
    return mapAddress(row);
  }

  async deleteAddressById(userId: string, addressId: string): Promise<Address> {
    const result = await this.db.query<AddressRow>(
      `DELETE FROM addresses WHERE user_id = $1 AND address_id = $2 RETURNING ${addressColumns}`,
      [userId, addressId],
    );
    const row = result.rows[0];
    if (!row) {
      throw new NotFoundException('Address not found');
    }
    return mapAddress(row);
  }

  async setDefaultAddress(userId: string, addressId: string): Promise<Address> {
    return this.db.withTransaction(async (client) => {
      const userResult = await client.query(
        'SELECT user_id FROM users WHERE user_id = $1 FOR UPDATE',
        [userId],
      );
      if (userResult.rowCount === 0) {
        throw new NotFoundException('Address not found');
      }

      const addressResult = await client.query<AddressRow>(
        `SELECT ${addressColumns} FROM addresses WHERE user_id = $1 AND address_id = $2`,
        [userId, addressId],
      );
      if (!addressResult.rows[0]) {
        throw new NotFoundException('Address not found');
      }

      await client.query(
        'UPDATE addresses SET is_default = FALSE WHERE user_id = $1 AND is_default = TRUE',
        [userId],
      );
      const result = await client.query<AddressRow>(
        `UPDATE addresses SET is_default = TRUE, updated_at = CURRENT_TIMESTAMP WHERE user_id = $1 AND address_id = $2 RETURNING ${addressColumns}`,
        [userId, addressId],
      );
      const row = result.rows[0];
      if (!row) {
        throw new NotFoundException('Address not found');
      }
      return mapAddress(row);
    });
  }
}
