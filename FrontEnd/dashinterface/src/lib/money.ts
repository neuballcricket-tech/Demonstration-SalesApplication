import type { QuoteLine } from '../types'

// Money helpers. Amounts are only added or compared within one currency: the app has no exchange
// rates, so nothing here converts between currencies.

/** The app's number and date locale (dates use 'en-GB' too). */
const LOCALE = 'en-GB'

export interface Money {
  amount: number
  currency: string | null | undefined
}

const ISO_CODES = new Set(Intl.supportedValuesOf('currency'))
const formatters = new Map<string, Intl.NumberFormat>()

/** The ISO 4217 code for `currency` ('usd ' -> 'USD'), or null when it is missing or not a known code. */
function isoCode(currency: string | null | undefined): string | null {
  const code = currency?.trim().toUpperCase()
  return code && ISO_CODES.has(code) ? code : null
}

/** Shared formatter: currency style with the code ("USD 2,100.00") for a known code, else a plain 2-decimal number. */
function formatter(code: string | null): Intl.NumberFormat {
  const key = code ?? ''
  let nf = formatters.get(key)
  if (!nf) {
    nf = code
      ? new Intl.NumberFormat(LOCALE, { style: 'currency', currency: code, currencyDisplay: 'code' })
      : new Intl.NumberFormat(LOCALE, { minimumFractionDigits: 2, maximumFractionDigits: 2 })
    formatters.set(key, nf)
  }
  return nf
}

/** Digits after the decimal point for the currency (USD 2, JPY 0); 2 when the code is unknown. */
export function minorDigits(currency: string | null | undefined): number {
  const code = isoCode(currency)
  return code ? formatter(code).resolvedOptions().maximumFractionDigits ?? 2 : 2
}

/** Rounds half away from zero, after trimming float noise (1.005 * 100 is 100.49999999999999). Never -0; NaN stays NaN. */
function roundHalfAway(value: number): number {
  const clean = Number(value.toPrecision(15))
  const rounded = Math.sign(clean) * Math.round(Math.abs(clean))
  return rounded === 0 ? 0 : rounded
}

/** The amount as an integer count of the currency's minor unit (USD 12.34 -> 1234, JPY 1234.5 -> 1235). */
export function toMinor(amount: number, currency: string | null | undefined): number {
  return roundHalfAway(amount * 10 ** minorDigits(currency))
}

/** The amount for an integer count of the currency's minor unit (USD 1234 -> 12.34). */
export function fromMinor(minor: number, currency: string | null | undefined): number {
  return minor / 10 ** minorDigits(currency)
}

/** The amount rounded to the currency's minor unit (USD 0.1 + 0.2 -> 0.3, JPY 99.5 -> 100). */
export function roundMoney(amount: number, currency: string | null | undefined): number {
  return fromMinor(toMinor(amount, currency), currency)
}

/**
 * The amount with its currency, e.g. "USD 2,100.00", "JPY 1,235", "-EUR 100.50". An unknown code
 * comes after the number ("2,100.00 XYZ"); a missing currency gives the number alone ("2,100.00").
 */
export function formatMoney(amount: number, currency: string | null | undefined): string {
  if (!Number.isFinite(amount)) return '-'
  const code = isoCode(currency)
  const raw = currency?.trim()
  const text = code
    ? formatter(code).format(roundMoney(amount, code))
    : `${formatter(null).format(roundMoney(amount, null))}${raw ? ` ${raw}` : ''}`
  // Intl may join the code and number with a no-break space; plain text (emails, logs) wants a normal one
  return text.replace(/[\u00a0\u202f]/g, ' ')
}

/** Currency key for grouping: trimmed and upper-cased, '' when missing. */
const currencyKey = (currency: string | null | undefined) => currency?.trim().toUpperCase() ?? ''

/** Whether two amounts are in the same currency (missing matches missing). */
export function sameCurrency(a: string | null | undefined, b: string | null | undefined): boolean {
  return currencyKey(a) === currencyKey(b)
}

/** One total per currency, in the order each currency first appears, summed in minor units. */
export function sumByCurrency(items: Money[]): Money[] {
  const totals = new Map<string, { currency: Money['currency']; minor: number }>()
  for (const item of items) {
    const key = currencyKey(item.currency)
    const total = totals.get(key) ?? { currency: item.currency, minor: 0 }
    total.minor += toMinor(item.amount, item.currency)
    totals.set(key, total)
  }
  return [...totals.values()].map(t => ({ amount: fromMinor(t.minor, t.currency), currency: t.currency }))
}

/** The total when every amount is in one currency; null when the currencies differ (or there is nothing to add). */
export function sumMoney(items: Money[]): Money | null {
  const totals = sumByCurrency(items)
  return totals.length === 1 ? totals[0] : null
}

/** Negative, zero or positive like a sort comparator; null when the currencies differ, as there is no order across them. */
export function compareMoney(a: Money, b: Money): number | null {
  if (!sameCurrency(a.currency, b.currency)) return null
  return toMinor(a.amount, a.currency) - toMinor(b.amount, b.currency)
}

type MoneyOf<T> = (item: T) => { amount: number | null | undefined; currency: string | null | undefined }

/** Currency keys of the items, the one with the most priced items first (ties alphabetical); items without an amount do not count. */
function currenciesByUse<T>(items: T[], money: MoneyOf<T>): string[] {
  const counts = new Map<string, number>()
  for (const item of items) {
    const { amount, currency } = money(item)
    const key = currencyKey(currency)
    counts.set(key, (counts.get(key) ?? 0) + (amount == null ? 0 : 1))
  }
  return [...counts.keys()].sort((a, b) => (counts.get(b)! - counts.get(a)!) || a.localeCompare(b))
}

/**
 * The items grouped by currency, the most common currency first (ties alphabetical), and cheapest
 * first within each currency. Items without an amount close their group. No order across currencies.
 */
export function sortWithinCurrency<T>(items: T[], money: MoneyOf<T>): T[] {
  const rank = new Map(currenciesByUse(items, money).map((key, i) => [key, i]))
  return [...items].sort((a, b) => {
    const ma = money(a), mb = money(b)
    const byCurrency = rank.get(currencyKey(ma.currency))! - rank.get(currencyKey(mb.currency))!
    if (byCurrency) return byCurrency
    if (ma.amount == null || mb.amount == null) return (ma.amount == null ? 1 : 0) - (mb.amount == null ? 1 : 0)
    return ma.amount - mb.amount
  })
}

/** The cheapest item in the most common currency (ties alphabetical); undefined for no items. */
export function lowestWithinCurrency<T>(items: T[], money: MoneyOf<T>): T | undefined {
  return sortWithinCurrency(items, money)[0]
}

/**
 * Cost and sell of a quote, all lines in USD: cost is every base rate plus destination charges,
 * sell is cost plus the margin percentage. Worked in integer cents, rounded half away from zero.
 */
export function quoteTotals(lines: Pick<QuoteLine, 'base_rate_usd' | 'destination_charges_usd'>[], marginPct: number) {
  const currency = 'USD'
  const costMinor = lines.reduce((sum, l) => sum + toMinor(l.base_rate_usd, currency) + toMinor(l.destination_charges_usd, currency), 0)
  const sellMinor = roundHalfAway(costMinor * (1 + marginPct / 100))
  return { currency, cost: fromMinor(costMinor, currency), sell: fromMinor(sellMinor, currency) }
}
