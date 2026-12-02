import { describe, expect, it } from 'vitest'
import {
  compareMoney, formatMoney, fromMinor, lowestWithinCurrency, minorDigits, quoteTotals, roundMoney,
  sameCurrency, sortWithinCurrency, sumByCurrency, sumMoney, toMinor,
} from './money'

describe('formatMoney', () => {
  it('shows a known currency by its code with its own minor digits', () => {
    expect(formatMoney(2100, 'USD')).toBe('USD 2,100.00')
    expect(formatMoney(100.5, 'EUR')).toBe('EUR 100.50')
    expect(formatMoney(123456.789, 'LKR')).toBe('LKR 123,456.79')
    expect(formatMoney(1234.5, 'JPY')).toBe('JPY 1,235')
    expect(formatMoney(12.3456, 'KWD')).toBe('KWD 12.346')
  })

  it('reads a lower-case or padded code as the ISO code', () => {
    expect(formatMoney(5, ' usd ')).toBe('USD 5.00')
  })

  it('puts an unknown code after the number, and shows the number alone without a currency', () => {
    expect(formatMoney(2100, 'XYZ')).toBe('2,100.00 XYZ')
    expect(formatMoney(2100, 'Dollars')).toBe('2,100.00 Dollars')
    expect(formatMoney(2100, null)).toBe('2,100.00')
    expect(formatMoney(2100, undefined)).toBe('2,100.00')
    expect(formatMoney(2100, '  ')).toBe('2,100.00')
  })

  it('shows negative amounts with a leading minus', () => {
    expect(formatMoney(-100.5, 'EUR')).toBe('-EUR 100.50')
    expect(formatMoney(-3, null)).toBe('-3.00')
  })

  it('rounds to the minor unit without float noise', () => {
    expect(formatMoney(0.1 + 0.2, 'USD')).toBe('USD 0.30')
    expect(formatMoney(1.005, 'USD')).toBe('USD 1.01')
    expect(formatMoney(-1.005, 'USD')).toBe('-USD 1.01')
  })

  it('shows a negative amount that rounds to zero as zero, with no minus', () => {
    expect(formatMoney(-0.004, 'USD')).toBe('USD 0.00')
    expect(formatMoney(-0.4, 'JPY')).toBe('JPY 0')
    expect(Object.is(toMinor(-0.004, 'USD'), 0)).toBe(true)
  })

  it('uses plain spaces only, and a dash for a value that is not a number', () => {
    expect(formatMoney(1, 'USD')).not.toMatch(/[\u00a0\u202f]/)
    expect(formatMoney(Number.NaN, 'USD')).toBe('-')
  })

  it('keeps NaN as NaN, but never -0', () => {
    expect(toMinor(Number.NaN, 'USD')).toBeNaN()
    expect(Object.is(toMinor(-0, 'USD'), 0)).toBe(true)
    expect(Object.is(toMinor(-0.4, 'JPY'), 0)).toBe(true)
    expect(Object.is(toMinor(0, 'USD'), 0)).toBe(true)
  })
})

describe('minor units', () => {
  it('knows the minor digits of each currency', () => {
    expect(minorDigits('USD')).toBe(2)
    expect(minorDigits('LKR')).toBe(2)
    expect(minorDigits('JPY')).toBe(0)
    expect(minorDigits('XYZ')).toBe(2)
    expect(minorDigits(null)).toBe(2)
  })

  it('converts to and from integer minor units', () => {
    expect(toMinor(12.34, 'USD')).toBe(1234)
    expect(toMinor(0.1 + 0.2, 'USD')).toBe(30)
    expect(toMinor(1234.5, 'JPY')).toBe(1235)
    expect(fromMinor(1234, 'USD')).toBe(12.34)
    expect(fromMinor(1235, 'JPY')).toBe(1235)
    expect(roundMoney(0.1 + 0.2, 'USD')).toBe(0.3)
    expect(roundMoney(99.5, 'JPY')).toBe(100)
  })
})

describe('sums', () => {
  it('adds in minor units, so 0.1 + 0.2 is exactly 0.3', () => {
    expect(sumMoney([{ amount: 0.1, currency: 'USD' }, { amount: 0.2, currency: 'USD' }])).toEqual({ amount: 0.3, currency: 'USD' })
  })

  it('gives a NaN total when an amount is not a number, instead of counting it as 0', () => {
    const [total] = sumByCurrency([{ amount: 100, currency: 'USD' }, { amount: Number.NaN, currency: 'USD' }])
    expect(total.amount).toBeNaN()
    expect(formatMoney(total.amount, total.currency)).toBe('-')
    // other currencies are not affected
    expect(sumByCurrency([{ amount: Number.NaN, currency: 'USD' }, { amount: 5, currency: 'EUR' }])[1]).toEqual({ amount: 5, currency: 'EUR' })
  })

  it('refuses to add across currencies, and has no total for nothing', () => {
    expect(sumMoney([{ amount: 2000, currency: 'USD' }, { amount: 100, currency: 'EUR' }])).toBeNull()
    expect(sumMoney([])).toBeNull()
  })

  it('gives one total per currency in first-seen order', () => {
    expect(sumByCurrency([
      { amount: 2000, currency: 'USD' }, { amount: 100, currency: 'EUR' }, { amount: 50.25, currency: 'usd' }, { amount: 5, currency: 'EUR' },
    ])).toEqual([{ amount: 2050.25, currency: 'USD' }, { amount: 105, currency: 'EUR' }])
  })

  it('matches currencies ignoring case and padding, and missing with missing', () => {
    expect(sameCurrency('usd', 'USD ')).toBe(true)
    expect(sameCurrency(null, undefined)).toBe(true)
    expect(sameCurrency('USD', 'EUR')).toBe(false)
  })
})

describe('comparing', () => {
  it('orders amounts within one currency only', () => {
    expect(compareMoney({ amount: 100, currency: 'USD' }, { amount: 200, currency: 'USD' })).toBeLessThan(0)
    expect(compareMoney({ amount: 0.1 + 0.2, currency: 'USD' }, { amount: 0.3, currency: 'USD' })).toBe(0)
    expect(compareMoney({ amount: 100, currency: 'USD' }, { amount: 50, currency: 'EUR' })).toBeNull()
  })

  const rates = [
    { id: 'a', rate: 1500, currency: 'USD' },
    { id: 'b', rate: 900, currency: 'EUR' },
    { id: 'c', rate: null, currency: 'USD' },
    { id: 'd', rate: 1400, currency: 'USD' },
    { id: 'e', rate: 1000, currency: 'EUR' },
    { id: 'f', rate: 1300, currency: 'USD' },
  ]
  const money = (r: typeof rates[number]) => ({ amount: r.rate, currency: r.currency })

  it('sorts cheapest first within each currency, the most common currency first, missing amounts last', () => {
    expect(sortWithinCurrency(rates, money).map(r => r.id)).toEqual(['f', 'd', 'a', 'c', 'b', 'e'])
  })

  it('breaks a tie in currency use alphabetically', () => {
    const tie = [{ id: 'u', rate: 1, currency: 'USD' }, { id: 'e', rate: 9, currency: 'EUR' }]
    expect(sortWithinCurrency(tie, money).map(r => r.id)).toEqual(['e', 'u'])
  })

  it('counts only priced items when picking the most common currency', () => {
    const unpriced = [
      { id: 'n1', rate: null, currency: 'EUR' }, { id: 'n2', rate: null, currency: 'EUR' },
      { id: 'e', rate: 500, currency: 'EUR' }, { id: 'u1', rate: 900, currency: 'USD' }, { id: 'u2', rate: 800, currency: 'USD' },
    ]
    expect(sortWithinCurrency(unpriced, money).map(r => r.id)).toEqual(['u2', 'u1', 'e', 'n1', 'n2'])
    expect(lowestWithinCurrency(unpriced, money)?.id).toBe('u2')
  })

  it('takes the lowest rate in the most common currency, not a cheaper-looking one in another', () => {
    expect(lowestWithinCurrency(rates, money)?.id).toBe('f')
    expect(lowestWithinCurrency([], money)).toBeUndefined()
  })
})

describe('quoteTotals', () => {
  it('adds every line in cents and applies the margin to the cent', () => {
    const lines = [
      { base_rate_usd: 1200, destination_charges_usd: 150 },
      { base_rate_usd: 1100, destination_charges_usd: 100 },
    ]
    expect(quoteTotals(lines, 5)).toEqual({ currency: 'USD', cost: 2550, sell: 2677.5 })
  })

  it('has no float drift on cents', () => {
    expect(quoteTotals([{ base_rate_usd: 0.1, destination_charges_usd: 0.2 }], 0)).toEqual({ currency: 'USD', cost: 0.3, sell: 0.3 })
    expect(quoteTotals([{ base_rate_usd: 10.05, destination_charges_usd: 0 }], 10)).toEqual({ currency: 'USD', cost: 10.05, sell: 11.06 })
  })

  it('gives NaN totals when a line amount is not a number, instead of counting it as 0', () => {
    const { cost, sell } = quoteTotals([{ base_rate_usd: 100, destination_charges_usd: Number.NaN }], 5)
    expect(cost).toBeNaN()
    expect(sell).toBeNaN()
  })

  it('is zero for no lines', () => {
    expect(quoteTotals([], 7)).toEqual({ currency: 'USD', cost: 0, sell: 0 })
  })
})
