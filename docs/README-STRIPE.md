# Stripe Payment Integration – FreshBought Backend

This document explains how to configure, run, and test Stripe payments in the FreshBought NestJS backend.

## 1. Tech Stack

- **Backend:** NestJS
- **Database:** PostgreSQL
- **Database Driver:** `pg`
- **Payment Gateway:** Stripe
- **Webhook Testing:** Stripe CLI

## 2. Install Stripe Dependencies

Install the Stripe SDK:

```bash
npm install stripe
```

Install Stripe CLI separately by following the official installation guide:

https://docs.stripe.com/stripe-cli

Verify the installation:

```bash
stripe --version
```

## 3. Stripe Account Setup

1. Create an account at https://dashboard.stripe.com/
2. Open the Stripe Dashboard.
3. Enable Test Mode.
4. Navigate to Developers → API keys.
5. Copy the Secret Key (`sk_test_...`).

**Never expose the Stripe Secret Key in frontend code or commit it to GitHub.**

## 4. Environment Variables

Add the following variables to your backend `.env` file:

```env
# Stripe Configuration
STRIPE_SECRET_KEY=sk_test_your_secret_key
STRIPE_WEBHOOK_SECRET=whsec_your_webhook_secret

# Frontend URL
FRONTEND_URL=http://localhost:3001
```

Replace the placeholder values with your actual credentials.

Do not commit `.env` to Git. Add it to `.gitignore`.

Each developer should configure their own local Stripe credentials and webhook secret.

## 5. NestJS Configuration

Enable raw request body support in `src/main.ts`.

```typescript
const app = await NestFactory.create(AppModule, {
  rawBody: true,
});
```

Raw body access is required for Stripe webhook signature verification.

## 6. Payment Flow

The payment process follows this sequence:

1. Customer places an order.
2. Backend retrieves the order and calculates the payable amount using database values.
3. Backend creates a Stripe Checkout Session.
4. Backend creates a payment record in PostgreSQL.
5. Backend returns the Checkout URL to the frontend.
6. Frontend redirects the customer to Stripe Checkout.
7. Customer completes payment.
8. Stripe sends a webhook event to the backend.
9. Backend verifies the webhook signature.
10. Backend updates payment and order status in PostgreSQL. Expired Checkout Sessions and asynchronous payment results update the corresponding payment attempt.

Repeated checkout requests reuse the order's pending payment attempt and its Stripe idempotency key. A new attempt is created after the previous attempt becomes failed or cancelled, so an expired session can be retried without duplicate attempts from ordinary API retries.

## 7. API Endpoints

### Create Checkout Session

**Method:** POST

```http
POST /payments/checkout/:orderId
```

This endpoint creates a Stripe Checkout Session for an existing order.

**Authentication:** Required.

**Example response:**

```json
{
  "paymentId": "payment-uuid",
  "checkoutUrl": "https://checkout.stripe.com/..."
}
```

The frontend should redirect the customer to the returned `checkoutUrl`.

### Stripe Webhook

**Method:** POST

```http
POST /webhooks/stripe
```

This endpoint receives payment events directly from Stripe.

**Required header:**

```http
stripe-signature: <stripe-signature>
```

The backend verifies the signature using `STRIPE_WEBHOOK_SECRET`.

Do not call this endpoint manually from the frontend.

## 8. Configure Stripe Webhook Locally

First, authenticate Stripe CLI:

```bash
stripe login
```

Then start webhook forwarding:

```bash
stripe listen --events checkout.session.completed,checkout.session.expired,checkout.session.async_payment_failed,checkout.session.async_payment_succeeded,payment_intent.payment_failed --forward-to localhost:3000/webhooks/stripe
```

The terminal will display something similar to:

```text
Ready! Your webhook signing secret is:

whsec_xxxxxxxxxxxxxxxxx
```

Copy this secret into your `.env`:

```env
STRIPE_WEBHOOK_SECRET=whsec_xxxxxxxxxxxxxxxxx
```

Restart your NestJS server after updating the environment variable.

**Important:**

- Keep Stripe CLI running while testing.
- Every developer should run their own Stripe CLI listener.
- If the CLI generates a new webhook secret, update the local `.env`.

## 9. Test Payment Details

Use the following Stripe test card to simulate a successful payment.

| Field       | Value                 |
| ----------- | --------------------- |
| Card Number | `4242 4242 4242 4242` |
| Expiry Date | Any future date       |
| CVC         | Any 3 digits          |
| ZIP Code    | Any valid test ZIP    |

This card works only in Stripe Test Mode.

Official documentation:

https://docs.stripe.com/testing

## 10. Testing the Complete Flow

1. Start PostgreSQL.
2. Start the NestJS backend.
3. Start Stripe CLI webhook forwarding.
4. Log in to the frontend.
5. Place an order.
6. Call the checkout API.
7. Open the returned Stripe Checkout URL.
8. Enter the test card details.
9. Complete the payment.
10. Check the backend and Stripe CLI logs.

### Expected Database Changes

After a successful payment:

**payments table**

```text
payment_status = captured
provider_payment_id = Stripe PaymentIntent ID
captured_amount = Order Amount
```

**orders table**

```text
order_status = confirmed
```

**reservations table**

```text
status = confirmed
```

**webhook_events table**

```text
event_type = checkout.session.completed
processing_status = processed
```

`checkout.session.expired` marks a pending payment attempt as `cancelled`;
`checkout.session.async_payment_failed` marks it as `failed`. Both leave the
order pending so the customer can start another checkout attempt.
`checkout.session.async_payment_succeeded` follows the same capture and
order-confirmation flow as `checkout.session.completed`. A verified paid
session can move a previously failed or cancelled attempt to `captured`. If
the order cannot be fulfilled because it is no longer pending, its reservations
are unavailable, or the amount/currency does not match, the payment is recorded
as captured and an open `payment_reconciliation_cases` record is created for
manual review; the order and reservations are not confirmed.

`payment_intent.payment_failed` records the failure reason but does not by
itself mark the attempt terminal, since the Checkout Session may still permit
another payment attempt. `charge.refunded` is not currently handled; refund
webhook processing remains pending.

## 11. Database Tables Used

Schemas used for intigration

| Table                          | Purpose                                                                   |
| ------------------------------ | ------------------------------------------------------------------------- |
| `orders`                       | Stores customer orders and payable amounts                                |
| `payments`                     | Stores payment information and Stripe PaymentIntent ID                    |
| `webhook_events`               | Tracks Stripe webhook events and prevents duplicate processing            |
| `payment_reconciliation_cases` | Queues captured payments that require manual fulfillment or refund review |
| `reservations`                 | Tracks reserved inventory associated with orders                          |

No separate Stripe payment database is required.

---

**Note:** Refund handling is not implemented by this Checkout Session flow.
