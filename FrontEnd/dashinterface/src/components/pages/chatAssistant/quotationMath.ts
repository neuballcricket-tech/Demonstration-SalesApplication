/** The largest margin the server takes (a percentage or a flat amount). */
export const MAX_MARGIN = 1_000_000

/** A margin as the quotation form takes it: a plain amount with up to 2 decimals (no %, no comma), above 0 as the
 * app's quotation screen requires, and at most MAX_MARGIN, so the server never refuses what the form let through. */
export function isValidMargin(margin: string): boolean {
  return /^\d{1,7}(\.\d{1,2})?$/.test(margin) && Number(margin) > 0 && Number(margin) <= MAX_MARGIN
}

/**
 * What the customer is quoted: the base rate plus the margin (a percentage of it, or a flat amount), rounded half up
 * to cents, as the server computes it. Worked in whole cents and hundredths of a margin, so 999.99 + 7.5% is 1074.99.
 */
export function finalAmount(base: number, margin: number, isPercentage: boolean): number {
  const baseCents = Math.round(base * 100)
  const marginHundredths = Math.round(margin * 100)
  if (!isPercentage) return (baseCents + marginHundredths) / 100
  return Math.floor((baseCents * (10000 + marginHundredths) + 5000) / 10000) / 100
}
