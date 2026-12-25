import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AuditService } from '../../lib/audit.service.js';
import { round2 } from '../../lib/money.js';
import { DatabaseService } from '../../database/database.service.js';
import { ReservationsService } from '../reservations/reservations.service.js';
import { ProposeSubstitutionDto } from './dto/fulfilment.dto.js';
import { OrderStateService } from './order-state.service.js';

@Injectable()
export class SubstitutionService {
  constructor(
    private readonly db: DatabaseService,
    private readonly state: OrderStateService,
    private readonly reservations: ReservationsService,
    private readonly audit: AuditService,
  ) {}

  async propose(
    orderId: string,
    itemId: string,
    dto: ProposeSubstitutionDto,
    actorId: string,
  ) {
    return this.db.withTransaction(async (client) => {
      const order = await this.state.lockOrder(client, orderId);
      if (!['accepted', 'picking', 'preparing'].includes(order.order_status)) {
        throw new ConflictException(
          `A substitute cannot be offered while the order is "${order.order_status}"`,
        );
      }
      const itemR = await client.query(
        `SELECT order_item_id, product_id, item_status, substitution_preference FROM order_items
         WHERE order_item_id = $1 AND order_id = $2 FOR UPDATE`,
        [itemId, orderId],
      );
      const item = itemR.rows[0];
      if (!item) throw new NotFoundException('Order item not found');
      if (
        [
          'weighed',
          'fulfilled',
          'rejected',
          'unavailable',
          'refunded',
        ].includes(item.item_status)
      ) {
        throw new ConflictException(
          `This item is "${item.item_status}" and cannot be substituted`,
        );
      }
      if (item.substitution_preference === 'no_substitute') {
        throw new BadRequestException(
          'The customer does not allow substitutions. Mark the item unavailable instead.',
        );
      }
      if (dto.substituteProductId === item.product_id)
        throw new BadRequestException(
          'The substitute must be a different product',
        );
      const subR = await client.query(
        `SELECT product_id FROM products WHERE product_id = $1 AND is_available`,
        [dto.substituteProductId],
      );
      if (!subR.rows[0])
        throw new BadRequestException(
          'The substitute product is not available',
        );
      await client.query(
        `UPDATE order_items SET item_status = 'substituted_pending_approval', substitution_status = 'proposed',
             substitute_product_id = $2, substitution_note = $3, substitution_responded_at = NULL
         WHERE order_item_id = $1`,
        [itemId, dto.substituteProductId, dto.note ?? null],
      );
      await this.audit.log(
        {
          actorUserId: actorId,
          action: 'order_item.substitution_proposed',
          entityType: 'order_item',
          entityId: itemId,
          newValues: dto,
        },
        client,
      );
      return { orderId, itemId, substitutionStatus: 'proposed' };
    });
  }

  async respond(
    orderId: string,
    itemId: string,
    approve: boolean,
    userId: string,
  ) {
    return this.db.withTransaction(async (client) => {
      const order = await this.state.lockOrder(client, orderId);
      if (order.user_id !== userId)
        throw new NotFoundException('Order not found');

      const itemR = await client.query(
        `SELECT order_item_id, product_id, prep_option_id, requested_quantity, substitution_status, substitute_product_id
         FROM order_items WHERE order_item_id = $1 AND order_id = $2 FOR UPDATE`,
        [itemId, orderId],
      );
      const item = itemR.rows[0];
      if (!item || item.substitution_status !== 'proposed') {
        throw new ConflictException(
          'There is no substitute waiting for your answer',
        );
      }

      if (!approve) {
        await this.reservations.release(
          client,
          { orderId, productId: item.product_id },
          'released',
          userId,
        );
        await client.query(
          `UPDATE order_items SET substitution_status = 'rejected', item_status = 'unavailable', substitution_responded_at = NOW() WHERE order_item_id = $1`,
          [itemId],
        );
        await client.query(
          `INSERT INTO order_exceptions (order_id, order_item_id, exception_type, description, raised_by) VALUES ($1,$2,'out_of_stock','Customer refused the substitute',$3)`,
          [orderId, itemId, userId],
        );
        await this.refreshEstimate(orderId, client);
        await this.audit.log(
          {
            actorUserId: userId,
            action: 'order_item.substitution_rejected',
            entityType: 'order_item',
            entityId: itemId,
          },
          client,
        );
        return {
          orderId,
          itemId,
          substitutionStatus: 'rejected',
          itemStatus: 'unavailable',
        };
      }

      const subR = await client.query(
        `SELECT product_id, product_name, sku, base_price FROM products WHERE product_id = $1 AND is_available`,
        [item.substitute_product_id],
      );
      const substitute = subR.rows[0];
      if (!substitute)
        throw new ConflictException('The substitute is no longer available');

      const oldPrepR = item.prep_option_id
        ? await client.query(
            `SELECT option_name FROM prep_options WHERE prep_option_id = $1`,
            [item.prep_option_id],
          )
        : null;
      const oldPrep = oldPrepR?.rows[0];
      const newPrepR = oldPrep
        ? await client.query(
            `SELECT prep_option_id, preparation_fee FROM prep_options WHERE product_id = $1 AND option_name = $2 AND is_available`,
            [substitute.product_id, oldPrep.option_name],
          )
        : null;
      const newPrep = newPrepR?.rows[0];

      await this.reservations.release(
        client,
        { orderId, productId: item.product_id },
        'released',
        userId,
      );
      await this.reservations.reserve(client, {
        userId: order.user_id,
        orderId,
        items: [
          {
            productId: substitute.product_id,
            quantity: Number(item.requested_quantity),
          },
        ],
        idempotencyKey: `sub:${itemId}`,
      });
      await this.reservations.confirmByKey(client, `sub:${itemId}`);

      await client.query(
        `UPDATE order_items
         SET product_id = $2, product_name_snapshot = $3, sku_snapshot = $4, variant_id = NULL,
             estimated_unit_price = $5, prep_option_id = $6, preparation_fee = $7,
             estimated_weight = NULL, line_total = $8,
             substitution_status = 'approved', item_status = 'reserved', substitution_responded_at = NOW()
         WHERE order_item_id = $1`,
        [
          itemId,
          substitute.product_id,
          substitute.product_name,
          substitute.sku,
          substitute.base_price,
          newPrep?.prep_option_id ?? null,
          newPrep?.preparation_fee ?? 0,
          round2(
            Number(item.requested_quantity) * Number(substitute.base_price) +
              Number(newPrep?.preparation_fee ?? 0),
          ),
        ],
      );
      await this.refreshEstimate(orderId, client);
      await this.audit.log(
        {
          actorUserId: userId,
          action: 'order_item.substitution_approved',
          entityType: 'order_item',
          entityId: itemId,
        },
        client,
      );
      return {
        orderId,
        itemId,
        substitutionStatus: 'approved',
        itemStatus: 'reserved',
      };
    });
  }

  private async refreshEstimate(orderId: string, client: any) {
    await client.query(
      `UPDATE orders SET estimated_subtotal = COALESCE((
         SELECT SUM(requested_quantity * estimated_unit_price + COALESCE(preparation_fee, 0))
         FROM order_items WHERE order_id = $1 AND item_status NOT IN ('rejected', 'unavailable', 'refunded')
       ), 0) WHERE order_id = $1`,
      [orderId],
    );
  }
}
