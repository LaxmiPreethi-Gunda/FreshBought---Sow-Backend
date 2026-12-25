export const round2 = (n: number): number =>
  Math.round((n + Number.EPSILON) * 100) / 100;
export const round3 = (n: number): number =>
  Math.round((n + Number.EPSILON) * 1000) / 1000;
export const calcTax = (amount: number): number =>
  round2(amount * Number(process.env.TAX_RATE ?? 0));
