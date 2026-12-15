import { Injectable } from "@nestjs/common";
import { DatabaseService } from "../../database/database.service.js";

@Injectable()
export class PaymentRepository {

    constructor( private readonly db: DatabaseService) {}

    async createCheckout(orderId: string, userId: string){
         const orderResult = await this.db.query(
      `
      SELECT
        order_id,
        user_id,
        order_status,
        total_amount,
        currency
      FROM orders
      WHERE order_id = $1
        AND user_id = $2
      `,
      [orderId, userId],
    );
    return orderResult
    }
    async paymentAttempt(
        order_id: string,
        userId: string,
        provider: string,
        amount:number,
        currency: string,
        status:string,
        idempotency_key: string
    ){
         const paymentResult = await this.db.query(
      `
      INSERT INTO payments (
        order_id,
        user_id,
        payment_provider,
        authorized_amount,
        currency,
        payment_status,
        idempotency_key
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7)
      RETURNING payment_id
      `,
      [
        order_id,
        userId,
        provider,
        amount,
        currency,
        status,
        idempotency_key,
      ],
    );
    return paymentResult;
    }

    async storeSession(session_Id:string, payment_Id:string){
        await this.db.query(
        `
        UPDATE payments
        SET stripe_checkout_session_id = $1,
            updated_at = CURRENT_TIMESTAMP
        WHERE payment_id = $2
        `,
        [session_Id, payment_Id],
      );
    }
    async failedPayment(payment_Id:string){
        await this.db.query(
        `
        UPDATE payments
        SET payment_status = 'failed',
            updated_at = CURRENT_TIMESTAMP
        WHERE payment_id = $1
        `,
        [payment_Id],
      );
    }
}