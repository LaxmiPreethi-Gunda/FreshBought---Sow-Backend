const BASIS_LABEL: Record<string, string> = {
  per_kg: 'Price per kg',
  per_unit: 'Price per unit',
  fixed: 'Fixed price per pack',
};

export function toProductDto(r: Record<string, unknown>) {
  const a = (r.attributes as Record<string, unknown>) ?? {};
  return {
    id: r.id,
    slug: r.slug,
    sku: r.sku,
    category: r.category,
    categorySlug: r.category_slug,
    name: r.name,
    img: r.image_url ?? null,
    alt: r.image_alt ?? r.name,
    tag: (a.tag as string) ?? '',
    origin: (a.origin as string) ?? '',
    species: r.species,
    unit: r.unit,
    description: r.description,
    pricingBasis:
      (a.pricingLabel as string) ??
      BASIS_LABEL[r.pricing_basis as string] ??
      r.pricing_basis,
    pricingBasisCode: r.pricing_basis,
    pricePerKg: r.base_price,
    weightStep: r.weight_step,
    minKg: a.minKg ?? 1,
    maxKg: a.maxKg ?? 10,
    stock: r.stock_status as 'in' | 'low' | 'out',
    stockKg: r.stock_kg,
    prep: r.prep ?? [],
    isAvailable: r.is_available,
  };
}
