export const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function slugify(input: string): string {
  return input
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 120);
}

export function buildUpdate(
  table: string,
  idColumn: string,
  id: string,
  columns: Record<string, string>,
  dto: Record<string, unknown>,
  extraSet: string[] = [],
): { text: string; params: unknown[] } | null {
  const sets: string[] = [];
  const params: unknown[] = [];
  for (const [key, col] of Object.entries(columns)) {
    if (dto[key] !== undefined) {
      params.push(dto[key]);
      sets.push(`${col} = $${params.length}`);
    }
  }
  if (!sets.length) return null;
  params.push(id);
  return {
    text: `UPDATE ${table} SET ${[...sets, ...extraSet].join(', ')} WHERE ${idColumn} = $${params.length} RETURNING *`,
    params,
  };
}
