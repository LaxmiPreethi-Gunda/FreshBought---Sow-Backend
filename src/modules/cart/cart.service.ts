import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PoolClient } from 'pg';
import { DatabaseService } from '../../database/database.service.js';
import { CartRepository } from './cart.repository.js';
import { AddCartItemDto, Substitution, UpdateCartItemDto } from './cart.dto.js';

const MAX_LINES = 30;
const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

@Injectable()
export class CartService {
  constructor(
    private readonly db: DatabaseService,
    private readonly repo: CartRepository,
  ) {}

  // ---------- read ----------
  getCart(userId: string) {
    return this.db.withTransaction(async (client) => {
      const cart = await this.repo.getOrCreateActiveCart(userId, client);
      return this.buildCart(cart, client);
    });
  }

  // ---------- add ----------
  addItem(userId: string, dto: AddCartItemDto) {
    return this.db.withTransaction(async (client) => {
      const cart = await this.repo.getOrCreateActiveCart(userId, client);
      await this.repo.lockCart(cart.cart_id, client);
      await this.addLine(cart.cart_id, dto, client);
      return this.buildCart(cart, client);
    });
  }

  // ---------- change ----------
  updateItem(userId: string, itemId: string, dto: UpdateCartItemDto) {
    return this.db.withTransaction(async (client) => {
      const line = await this.repo.getLineForUser(itemId, userId, client);
      if (!line) throw new NotFoundException('Cart item not found');
      await this.repo.lockCart(line.cart_id, client);

      const quantity = dto.quantity ?? Number(line.requested_quantity);
      const prepId: string | null =
        dto.prepOptionId === undefined ? line.prep_option_id : dto.prepOptionId;
      const substitution =
        dto.substitutionPreference ?? line.substitution_preference;
      if (
        dto.quantity === undefined &&
        dto.prepOptionId === undefined &&
        dto.substitutionPreference === undefined
      ) {
        throw new BadRequestException('Nothing to update');
      }

      const product = await this.requireProduct(line.product_id, client);
      if (prepId !== line.prep_option_id) {
        await this.checkPrep(prepId, product.product_id, client);
        // Another line already has this exact product + variant + prep? Then the customer should change that one instead.
        const clash = await this.repo.findLine(
          line.cart_id,
          line.product_id,
          line.variant_id,
          prepId,
          client,
        );
        if (clash)
          throw new ConflictException(
            'You already have this item with that preparation. Change its quantity instead.',
          );
      }
      this.checkQuantity(product, quantity);

      const price = await this.repo.unitPrice(
        line.product_id,
        line.variant_id,
        client,
      );
      await this.repo.updateLine(
        itemId,
        quantity,
        this.weightOf(product, quantity),
        prepId,
        price,
        substitution,
        client,
      );
      return this.buildCart({ cart_id: line.cart_id }, client);
    });
  }

  setSubstitutionForAll(userId: string, pref: Substitution) {
    return this.db.withTransaction(async (client) => {
      const cart = await this.repo.getOrCreateActiveCart(userId, client);
      await this.repo.setSubstitutionForAll(cart.cart_id, pref, client);
      return this.buildCart(cart, client);
    });
  }

  // ---------- remove ----------
  removeItem(userId: string, itemId: string) {
    return this.db.withTransaction(async (client) => {
      const line = await this.repo.getLineForUser(itemId, userId, client);
      if (!line) throw new NotFoundException('Cart item not found');
      await this.repo.lockCart(line.cart_id, client);
      await this.repo.deleteLine(itemId, client);
      return this.buildCart({ cart_id: line.cart_id }, client);
    });
  }

  clear(userId: string) {
    return this.db.withTransaction(async (client) => {
      const cart = await this.repo.getOrCreateActiveCart(userId, client);
      await this.repo.lockCart(cart.cart_id, client);
      await this.repo.clear(cart.cart_id, client);
      return this.buildCart(cart, client);
    });
  }

  // ---------- merge guest cart after login ----------
  async merge(userId: string, items: AddCartItemDto[]) {
    const skipped: { productId: string; reason: string }[] = [];
    let merged = 0;
    for (const item of items) {
      try {
        await this.addItem(userId, item);
        merged++;
      } catch (e: any) {
        // One bad item (sold out, over the limit...) must not stop the rest.
        skipped.push({
          productId: item.productId,
          reason: e?.response?.message ?? e?.message ?? 'Could not add item',
        });
      }
    }
    return { merged, skipped, cart: await this.getCart(userId) };
  }

  // ================= internals =================

  /** Adds quantity to an existing identical line, or creates a new line. Runs inside the caller's transaction. */
  private async addLine(
    cartId: string,
    dto: AddCartItemDto,
    client: PoolClient,
  ) {
    const product = await this.requireProduct(dto.productId, client);
    const variantId = dto.variantId ?? null;
    const prepId = dto.prepOptionId ?? null;
    await this.checkVariant(variantId, product.product_id, client);
    await this.checkPrep(prepId, product.product_id, client);

    const existing = await this.repo.findLine(
      cartId,
      product.product_id,
      variantId,
      prepId,
      client,
    );
    const quantity =
      Math.round(
        ((existing ? Number(existing.requested_quantity) : 0) + dto.quantity) *
          1000,
      ) / 1000;
    this.checkQuantity(product, quantity);

    const price = await this.repo.unitPrice(
      product.product_id,
      variantId,
      client,
    );
    const weight = this.weightOf(product, quantity);
    if (existing) {
      await this.repo.updateLine(
        existing.cart_item_id,
        quantity,
        weight,
        prepId,
        price,
        dto.substitutionPreference ?? existing.substitution_preference,
        client,
      );
    } else {
      if ((await this.repo.countLines(cartId, client)) >= MAX_LINES) {
        throw new BadRequestException(
          `A cart can hold at most ${MAX_LINES} different items`,
        );
      }
      await this.repo.insertLine(
        cartId,
        product.product_id,
        variantId,
        prepId,
        quantity,
        weight,
        price,
        dto.substitutionPreference ?? 'ask',
        client,
      );
    }
  }

  private async requireProduct(productId: string, client: PoolClient) {
    const p = await this.repo.getProduct(productId, client);
    if (!p || !p.is_available)
      throw new NotFoundException('This product is not available');
    return p;
  }

  private async checkVariant(
    variantId: string | null,
    productId: string,
    client: PoolClient,
  ) {
    if (!variantId) return;
    const v = await this.repo.getVariant(variantId, productId, client);
    if (!v || !v.is_available)
      throw new BadRequestException(
        'That variant is not available for this product',
      );
  }

  private async checkPrep(
    prepId: string | null,
    productId: string,
    client: PoolClient,
  ) {
    if (!prepId) return;
    const o = await this.repo.getPrepOption(prepId, productId, client);
    if (!o || !o.is_available)
      throw new BadRequestException(
        'That preparation option is not available for this product',
      );
  }

  /** Weight step, min/max order size and stock. `quantity` is the TOTAL for the line after the change. */
  private checkQuantity(product: any, quantity: number) {
    const a = product.attributes ?? {};
    if (product.pricing_basis === 'per_kg') {
      const step = Number(product.weight_step) || 0;
      if (step > 0) {
        const n = quantity / step;
        if (Math.abs(n - Math.round(n)) > 1e-6)
          throw new BadRequestException(
            `Quantity must be in steps of ${step} ${product.unit}`,
          );
      }
      const min = Number(a.minKg ?? step ?? 0);
      const max = Number(a.maxKg ?? 1000);
      if (quantity < min)
        throw new BadRequestException(
          `Minimum order is ${min} ${product.unit}`,
        );
      if (quantity > max)
        throw new BadRequestException(
          `Maximum order is ${max} ${product.unit}`,
        );
    } else if (!Number.isInteger(quantity)) {
      throw new BadRequestException(
        'Quantity must be a whole number for this product',
      );
    }
    const stock = Number(product.stock_kg);
    if (quantity > stock) {
      throw new ConflictException(
        stock <= 0
          ? 'This item is out of stock'
          : `Only ${stock} ${product.unit} available right now`,
      );
    }
  }

  private weightOf(product: any, quantity: number) {
    return product.pricing_basis === 'per_kg' ? quantity : null;
  }

  /** Builds the response, refreshes prices that changed, flags problems and saves the subtotal. */
  private async buildCart(
    cart: { cart_id: string; status?: string; currency?: string },
    client: PoolClient,
  ) {
    const rows = await this.repo.listLines(cart.cart_id, client);
    const items: any[] = [];
    let subtotal = 0;
    let totalQuantity = 0;

    for (const r of rows) {
      const quantity = Number(r.requested_quantity);
      const unitPrice = Number(r.current_unit_price);
      const stored = Number(r.stored_unit_price);
      const priceChanged = round2(unitPrice) !== round2(stored);
      if (priceChanged)
        await this.repo.syncPrice(r.cart_item_id, unitPrice, client);

      const issues: string[] = [];
      if (
        !r.product_available ||
        (r.variant_id && !r.variant_available) ||
        (r.prep_option_id && !r.prep_available)
      )
        issues.push('unavailable');
      else if (Number(r.stock_kg) <= 0) issues.push('out_of_stock');
      else if (quantity > Number(r.stock_kg)) issues.push('insufficient_stock');

      const prepFee = Number(r.prep_fee);
      const lineEstimate = round2(quantity * unitPrice + prepFee);
      subtotal += lineEstimate;
      totalQuantity += quantity;
      items.push({
        id: r.cart_item_id,
        productId: r.product_id,
        slug: r.slug,
        name: r.product_name,
        sku: r.sku,
        img: r.image_url,
        variantId: r.variant_id,
        variantName: r.variant_name,
        prepOptionId: r.prep_option_id,
        prep: r.prep_name,
        prepFee,
        quantity,
        unit: r.unit,
        unitPrice,
        lineEstimate,
        substitutionPreference: r.substitution_preference,
        stockKg: Number(r.stock_kg),
        issues,
        priceChanged,
        previousUnitPrice: priceChanged ? stored : undefined,
      });
    }

    subtotal = round2(subtotal);
    await this.repo.saveSubtotal(cart.cart_id, subtotal, client);
    return {
      id: cart.cart_id,
      currency: cart.currency ?? 'CAD',
      items,
      itemCount: items.length,
      totalQuantity: Math.round(totalQuantity * 1000) / 1000,
      estimatedSubtotal: subtotal,
      hasIssues: items.some((i) => i.issues.length > 0),
      note: 'Estimate only. Delivery fee, tax and the maximum charge are calculated at checkout.',
    };
  }
}
