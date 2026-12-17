import { describe, expect, it } from 'vitest'
import { finalAmount, isValidMargin } from './quotationMath'

describe('the quoted amount', () => {
  it('adds a percentage or a flat margin, in cents, as the server does', () => {
    expect(finalAmount(1200, 10, true)).toBe(1320)
    expect(finalAmount(1200, 50, false)).toBe(1250)
    expect(finalAmount(999.99, 7.5, true)).toBe(1074.99)
    expect(finalAmount(100, 0, true)).toBe(100)
  })

  it('takes a margin only as a plain amount above 0 with up to 2 decimals, at most 1,000,000 as the server allows', () => {
    for (const ok of ['0.01', '10', '7.5', '12.25', '1000000', '1000000.00']) expect(isValidMargin(ok)).toBe(true)
    for (const bad of ['', '0', '0.00', '10%', '1,5', '-1', '1.234', 'ten', '1000000.01', '2000000', '9999999999']) {
      expect(isValidMargin(bad)).toBe(false)
    }
  })
})
