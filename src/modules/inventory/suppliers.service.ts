import { Injectable, NotFoundException } from '@nestjs/common';
import { AuditService } from '../../lib/audit.service.js';
import { DatabaseService } from '../../database/database.service.js';
import { CreateSupplierDto, UpdateSupplierDto } from './dto/inventory.dto.js';

const SUPPLIER_COLS = `
  supplier_id AS id, supplier_name AS "supplierName", contact_name AS "contactName", email, phone, address,
  city, state, postal_code AS "postalCode", country, supplier_status AS "supplierStatus"`;

@Injectable()
export class SuppliersService {
  constructor(
    private readonly db: DatabaseService,
    private readonly audit: AuditService,
  ) {}

  async list() {
    const r = await this.db.query(
      `SELECT ${SUPPLIER_COLS} FROM suppliers ORDER BY supplier_name`,
    );
    return r.rows;
  }

  async create(dto: CreateSupplierDto, actorId: string) {
    const r = await this.db.query(
      `INSERT INTO suppliers (supplier_name, contact_name, email, phone, address, city, state, postal_code, country)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING ${SUPPLIER_COLS}`,
      [
        dto.supplierName,
        dto.contactName ?? null,
        dto.email ?? null,
        dto.phone ?? null,
        dto.address ?? null,
        dto.city ?? null,
        dto.state ?? null,
        dto.postalCode ?? null,
        dto.country ?? null,
      ],
    );
    const row = r.rows[0];
    await this.audit.log({
      actorUserId: actorId,
      action: 'supplier.create',
      entityType: 'supplier',
      entityId: row.id,
      newValues: dto,
    });
    return row;
  }

  async update(id: string, dto: UpdateSupplierDto, actorId: string) {
    const map: Record<string, string> = {
      supplierName: 'supplier_name',
      contactName: 'contact_name',
      email: 'email',
      phone: 'phone',
      address: 'address',
      city: 'city',
      state: 'state',
      postalCode: 'postal_code',
      country: 'country',
      supplierStatus: 'supplier_status',
    };
    const fields = Object.entries(dto).filter(
      ([key, value]) => value !== undefined && map[key],
    );
    if (!fields.length) throw new NotFoundException('Nothing to update');
    const sets = fields.map(([key], i) => `${map[key]} = $${i + 1}`).join(', ');
    const r = await this.db.query(
      `UPDATE suppliers SET ${sets} WHERE supplier_id = $${fields.length + 1} RETURNING ${SUPPLIER_COLS}`,
      [...fields.map(([, v]) => v), id],
    );
    if (!r.rows.length) throw new NotFoundException('Supplier not found');
    await this.audit.log({
      actorUserId: actorId,
      action: 'supplier.update',
      entityType: 'supplier',
      entityId: id,
      newValues: dto,
    });
    return r.rows[0];
  }
}
