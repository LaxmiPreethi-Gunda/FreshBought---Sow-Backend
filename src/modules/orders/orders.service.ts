import {
  Injectable,
  BadRequestException,
  InternalServerErrorException,
} from '@nestjs/common';
import { DatabaseService } from '../../database/database.service.js';
import { CartService } from '../cart/cart.service.js';
import { OrdersRepository } from './orders.repository.js';
import { PaymentsService } from '../payments/payments.service.js';
import { ReservationsService } from '../reservations/reservations.service.js';
import type {
  ReserveOrderDto,
  AdjustOrderDto,
  FinalizeOrderDto,
} from './orders.dto.js';

@Injectable()
export class OrdersService {
  constructor(
    private readonly db: DatabaseService,
    private readonly cartService: CartService,
    private readonly ordersRepository: OrdersRepository,
    private readonly paymentsService: PaymentsService,
    private readonly reservationsService: ReservationsService,
  ) {}

  async reserveOrder(userId: string, dto: ReserveOrderDto) {
    const cart = await this.cartService.getCart(userId);

    if (cart.items.length === 0) {
      throw new BadRequestException('Cart is empty');
    }

    if (cart.hasIssues) {
      throw new BadRequestException(
        'Some items in your cart have availability issues. Please review before reserving.',
      );
    }

    const deliveryFee = 0;
    const taxAmount = 0;
    const estimatedSubtotal = cart.estimatedSubtotal;
    const totalAmount = estimatedSubtotal + deliveryFee + taxAmount;
    const ttlMinutes = Number(
      process.env.ORDER_RESERVATION_TTL_MINUTES ?? 1440,
    );

    const order = await this.db.withTransaction(async (client) => {
      const orderResult = await client.query(
        `
        INSERT INTO orders (
          order_number,
          user_id,
          address_id,
          slot_id,
          order_status,
          estimated_subtotal,
          final_subtotal,
          delivery_fee,
          tax_amount,
          total_amount,
          currency,
          delivery_address_snapshot
        )
        VALUES (
          'FB-' || to_char(CURRENT_TIMESTAMP, 'YYYYMMDDHH24MISS') || '_' || substr(gen_random_uuid()::text, 1, 8),
          $1, $2, $3, 'pending_review', $4, NULL, $5, $6, $7, $8, $9
        )
        RETURNING order_id, order_number, order_status, estimated_subtotal,
          final_subtotal, delivery_fee, tax_amount, total_amount, currency,
          placed_at, updated_at
        `,
        [
          userId,
          dto.addressId,
          dto.slotId ?? null,
          estimatedSubtotal,
          deliveryFee,
          taxAmount,
          totalAmount,
          cart.currency,
          JSON.stringify({ deliveryInstructions: dto.deliveryInstructions ?? null }),
        ],
      );

      const createdOrder = orderResult.rows[0];

      for (const item of cart.items) {
        await client.query(
          `INSERT INTO order_items (
            order_id, product_id, prep_option_id, product_name_snapshot,
            sku_snapshot, requested_quantity, estimated_weight,
            estimated_unit_price, preparation_fee, line_total
          ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
          [
            createdOrder.order_id,
            item.productId,
            item.prepOptionId,
            item.name,
            item.sku,
            item.quantity,
            item.quantity,
            item.unitPrice,
            item.prepFee,
            item.lineEstimate,
          ],
        );
      }

      await this.reservationsService.reserve(client, {
        userId,
        orderId: createdOrder.order_id,
        items: cart.items.map((item) => ({
          productId: item.productId,
          quantity: item.quantity,
        })),
        idempotencyKey: `order:${createdOrder.order_id}`,
        ttlMinutes,
      });

      await client.query(
        `UPDATE carts SET status = 'converted', updated_at = CURRENT_TIMESTAMP WHERE user_id = $1 AND status = 'active'`,
        [userId],
      );

      return createdOrder;
    });

    return {
      orderId: order.order_id,
      orderNumber: order.order_number,
      status: order.order_status,
      estimatedTotal: Number(order.estimated_subtotal),
      finalTotal: order.final_subtotal ? Number(order.final_subtotal) : null,
      currency: order.currency,
      message:
        'Order reserved. Our team will review and confirm your final price.',
    };
  }

  async getOrder(userId: string, orderId: string) {
    const order = await this.ordersRepository.getOrderById(orderId, userId);
    const items = await this.ordersRepository.getOrderItems(orderId);

    return {
      orderId: order.order_id,
      orderNumber: order.order_number,
      status: order.order_status,
      estimatedTotal: Number(order.estimated_subtotal),
      finalTotal: order.final_subtotal ? Number(order.final_subtotal) : null,
      deliveryFee: Number(order.delivery_fee),
      taxAmount: Number(order.tax_amount),
      totalAmount: Number(order.total_amount),
      currency: order.currency,
      customerConsent: order.customer_consent,
      consentAt: order.consent_at,
      placedAt: order.placed_at,
      updatedAt: order.updated_at,
      items: items.rows.map((item) => ({
        itemId: item.cart_item_id,
        productId: item.product_id,
        productName: item.product_name,
        sku: item.sku,
        imageUrl: item.image_url,
        variantName: item.variant_name,
        prepName: item.prep_name,
        quantity: Number(item.quantity),
        unit: item.unit,
        unitPrice: Number(item.unit_price),
        lineEstimate: Number(item.line_estimate),
        stockKg: Number(item.stock_kg),
      })),
    };
  }

  async listOrders(limit: number, offset: number) {
    const result = await this.ordersRepository.listOrders(limit, offset);
    return result.rows;
  }

  async listCustomerOrders(userId: string, limit: number, offset: number) {
    const result = await this.ordersRepository.listCustomerOrders(
      userId,
      limit,
      offset,
    );
    return result.rows.map((order) => ({
      orderId: order.order_id,
      orderNumber: order.order_number,
      status: order.order_status,
      estimatedTotal: Number(order.estimated_subtotal),
      finalTotal: order.final_subtotal ? Number(order.final_subtotal) : null,
      totalAmount: Number(order.total_amount),
      currency: order.currency,
      placedAt: order.placed_at,
      updatedAt: order.updated_at,
    }));
  }

  async getOrderForReview(orderId: string) {
    const order = await this.ordersRepository.getOrderForReview(orderId);
    const items = await this.ordersRepository.getOrderItems(orderId);
    return {
      ...order,
      items: items.rows.map((item) => ({
        ...item,
        quantity: Number(item.quantity),
        unit_price: Number(item.unit_price),
        line_estimate: Number(item.line_estimate),
        stock_kg: Number(item.stock_kg),
      })),
    };
  }

  async adjustOrder(orderId: string, dto: AdjustOrderDto) {
    const order = await this.ordersRepository.getOrderForReview(orderId);

    if (!['pending_review', 'price_adjusted'].includes(order.order_status)) {
      throw new BadRequestException(
        `Order is not adjustable. Current status: ${order.order_status}`,
      );
    }

    await this.ordersRepository.adjustOrderItems(orderId, dto.adjustments);

    const estimatedSubtotal = dto.adjustments.reduce(
      (total, adjustment) => total + adjustment.newAmount,
      0,
    );
    const deliveryFee = Number(order.delivery_fee);
    const taxAmount = Number(order.tax_amount);
    const totalAmount = estimatedSubtotal + deliveryFee + taxAmount;

    await this.ordersRepository.updateOrderTotals(
      orderId,
      estimatedSubtotal,
      null,
      deliveryFee,
      taxAmount,
      totalAmount,
    );

    const updated = await this.ordersRepository.getOrderForReview(orderId);

    return {
      orderId: updated.order_id,
      orderNumber: updated.order_number,
      status: updated.order_status,
      estimatedTotal: Number(updated.estimated_subtotal),
      finalTotal: updated.final_subtotal
        ? Number(updated.final_subtotal)
        : null,
      totalAmount: Number(updated.total_amount),
      currency: updated.currency,
      message: 'Order adjusted. Waiting for team finalization.',
    };
  }

  async finalizeOrder(orderId: string, dto: FinalizeOrderDto) {
    const order = await this.ordersRepository.getOrderForReview(orderId);

    if (order.order_status !== 'price_adjusted') {
      throw new BadRequestException(
        `Order must be price adjusted before finalization. Current status: ${order.order_status}`,
      );
    }

    const result = await this.ordersRepository.finalizeOrder(
      orderId,
      dto.finalTotal,
      dto.notes ?? null,
    );

    return {
      orderId: result.rows[0].order_id,
      orderNumber: result.rows[0].order_number,
      status: result.rows[0].order_status,
      finalTotal: Number(result.rows[0].final_subtotal),
      totalAmount: Number(result.rows[0].total_amount),
      currency: order.currency,
      message: 'Order finalized. Ready for customer payment.',
    };
  }

  async cancelOrder(orderId: string, userId: string) {
    return this.db.withTransaction(async (client) => {
      const result = await client.query(
        `
        UPDATE orders
        SET order_status = 'cancelled',
            updated_at = CURRENT_TIMESTAMP
        WHERE order_id = $1 AND user_id = $2
          AND order_status IN ('pending_review', 'price_adjusted')
        RETURNING order_id, order_status, updated_at
        `,
        [orderId, userId],
      );

      if (result.rowCount === 0) {
        throw new BadRequestException('Order cannot be cancelled');
      }

      await this.reservationsService.release(
        client,
        { orderId },
        'cancelled',
        userId,
      );

      return result.rows[0];
    });
  }

  async proceedToPayment(orderId: string, userId: string) {
    const order = await this.ordersRepository.getOrderById(orderId, userId);

    if (!['ready_for_payment', 'payment_pending'].includes(order.order_status)) {
      throw new BadRequestException(
        `Order is not ready for payment. Current status: ${order.order_status}`,
      );
    }

    const amountInCents = Math.round(Number(order.total_amount) * 100);
    const currency = order.currency.toLowerCase();

    if (currency !== 'cad') {
      throw new BadRequestException('Unsupported currency');
    }

    if (amountInCents <= 0) {
      throw new BadRequestException('Invalid order amount');
    }

    const wasReadyForPayment = order.order_status === 'ready_for_payment';

    // Mark order as payment pending
    if (wasReadyForPayment) {
      await this.ordersRepository.markOrderPaymentPending(orderId);
    }

    // Create Stripe checkout session
    try {
      const session = await this.paymentsService.createStripeCheckout(
        orderId,
        userId,
        amountInCents,
        currency,
      );

      return {
        paymentId: session.paymentId,
        checkoutUrl: session.checkoutUrl,
        orderId,
        amount: amountInCents / 100,
        currency,
      };
    } catch (error) {
      // Revert order status on failure
      if (wasReadyForPayment) {
        await this.ordersRepository.markOrderReadyForPayment(orderId);
      }
      throw new InternalServerErrorException(
        'Unable to create checkout session',
        {
          cause: error,
        },
      );
    }
  }
}
