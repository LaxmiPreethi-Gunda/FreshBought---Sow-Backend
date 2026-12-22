import { z } from 'zod';

export const PRICING_BASES = ['per_kg', 'per_unit', 'fixed'] as const;
export const PRODUCT_SORTS = [
  'name',
  'price_low',
  'price_high',
  'newest',
] as const;

export const pricingBasisSchema = z.enum(PRICING_BASES);
export const productSortSchema = z.enum(PRODUCT_SORTS);

export type PricingBasis = z.infer<typeof pricingBasisSchema>;
export type ProductSort = z.infer<typeof productSortSchema>;

export const productIdSchema = z.string().uuid();
export const variantIdSchema = z.string().uuid();
export const prepOptionIdSchema = z.string().uuid();

export type ProductId = z.infer<typeof productIdSchema>;
export type VariantId = z.infer<typeof variantIdSchema>;
export type PrepOptionId = z.infer<typeof prepOptionIdSchema>;

export const productAttributesSchema = z
  .strictObject({
    category: z.string().trim().min(2).max(100),
    image_url: z.string().trim().url().max(2048).optional(),
    image_alt: z.string().trim().min(1).max(255).optional(),
    tag: z.string().trim().min(1).max(100).optional(),
    origin: z.string().trim().min(1).max(150).optional(),
    featured: z.boolean().optional(),
    min_order_quantity: z.number().finite().positive().max(1000000).optional(),
    max_order_quantity: z.number().finite().positive().max(1000000).optional(),
  })
  .refine(
    (value) =>
      value.min_order_quantity === undefined ||
      value.max_order_quantity === undefined ||
      value.min_order_quantity <= value.max_order_quantity,
    {
      message:
        'max_order_quantity must be greater than or equal to min_order_quantity',
    },
  );

export type ProductAttributes = z.infer<typeof productAttributesSchema>;

const productNameSchema = z.string().trim().min(3).max(150);
const skuSchema = z.string().trim().min(1).max(50);
const productDescriptionSchema = z.string().trim().min(1).max(5000).nullable();
const speciesSchema = z.string().trim().min(1).max(100).nullable();
const unitSchema = z.string().trim().min(1).max(30);
const weightStepSchema = z.number().finite().positive().max(9999999).nullable();
const basePriceSchema = z.number().finite().min(0).max(99999999);

export const createProductSchema = z.strictObject({
  product_name: productNameSchema,
  description: productDescriptionSchema.optional(),
  sku: skuSchema,
  species: speciesSchema.optional(),
  unit: unitSchema,
  weight_step: weightStepSchema.optional(),
  pricing_basis: pricingBasisSchema,
  base_price: basePriceSchema,
  attributes: productAttributesSchema,
  is_available: z.boolean().optional(),
});

export type CreateProduct = z.infer<typeof createProductSchema>;

export const updateProductSchema = z
  .strictObject({
    product_name: productNameSchema.optional(),
    description: productDescriptionSchema.optional(),
    sku: skuSchema.optional(),
    species: speciesSchema.optional(),
    unit: unitSchema.optional(),
    weight_step: weightStepSchema.optional(),
    pricing_basis: pricingBasisSchema.optional(),
    base_price: basePriceSchema.optional(),
    attributes: productAttributesSchema.optional(),
    is_available: z.boolean().optional(),
  })
  .refine((value) => Object.keys(value).length > 0, {
    message: 'At least one field is required',
  });

export type UpdateProduct = z.infer<typeof updateProductSchema>;

const variantNameSchema = z.string().trim().min(1).max(100);
const priceAdjustmentSchema = z.number().finite().min(-99999999).max(99999999);
const variantWeightSchema = z
  .number()
  .finite()
  .positive()
  .max(9999999)
  .nullable();

export const createVariantSchema = z.strictObject({
  variant_name: variantNameSchema,
  sku: skuSchema,
  price_adjustment: priceAdjustmentSchema.optional(),
  weight: variantWeightSchema.optional(),
  is_available: z.boolean().optional(),
});

export type CreateVariant = z.infer<typeof createVariantSchema>;

export const updateVariantSchema = z
  .strictObject({
    variant_name: variantNameSchema.optional(),
    sku: skuSchema.optional(),
    price_adjustment: priceAdjustmentSchema.optional(),
    weight: variantWeightSchema.optional(),
    is_available: z.boolean().optional(),
  })
  .refine((value) => Object.keys(value).length > 0, {
    message: 'At least one field is required',
  });

export type UpdateVariant = z.infer<typeof updateVariantSchema>;

const prepOptionNameSchema = z.string().trim().min(1).max(100);
const prepOptionDescriptionSchema = z
  .string()
  .trim()
  .min(1)
  .max(5000)
  .nullable();
const preparationFeeSchema = z.number().finite().min(0).max(99999999);

export const createPrepOptionSchema = z.strictObject({
  option_name: prepOptionNameSchema,
  description: prepOptionDescriptionSchema.optional(),
  preparation_fee: preparationFeeSchema.optional(),
  is_available: z.boolean().optional(),
});

export type CreatePrepOption = z.infer<typeof createPrepOptionSchema>;

export const updatePrepOptionSchema = z
  .strictObject({
    option_name: prepOptionNameSchema.optional(),
    description: prepOptionDescriptionSchema.optional(),
    preparation_fee: preparationFeeSchema.optional(),
    is_available: z.boolean().optional(),
  })
  .refine((value) => Object.keys(value).length > 0, {
    message: 'At least one field is required',
  });

export type UpdatePrepOption = z.infer<typeof updatePrepOptionSchema>;

const listFilters = {
  q: z.string().trim().min(1).max(100).optional(),
  category: z.string().trim().min(1).max(100).optional(),
  species: z.string().trim().min(1).max(100).optional(),
  pricing_basis: pricingBasisSchema.optional(),
  sort: productSortSchema.default('newest'),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  offset: z.coerce.number().int().min(0).default(0),
};

export const publicListProductsQuerySchema = z.strictObject(listFilters);

export type PublicListProductsQuery = z.infer<
  typeof publicListProductsQuerySchema
>;

export const listAdminProductsQuerySchema = z.strictObject({
  ...listFilters,
  is_available: z
    .enum(['true', 'false'])
    .transform((value) => value === 'true')
    .optional(),
});

export type ListAdminProductsQuery = z.infer<
  typeof listAdminProductsQuerySchema
>;
