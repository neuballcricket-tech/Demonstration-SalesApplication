import { describe, expect, it } from 'vitest'
import { formatResult } from './commands'

describe('read command results as tables', () => {
  it('lists customers in a table', () => {
    expect(formatResult('find_customer', { customers: [{ cli_id: 1, name: 'Acme Exports Ltd' }], count: 1, close_match: false }))
      .toBe('Found 1 customer:\n\n| # | Customer |\n|---|---|\n| 1 | Acme Exports Ltd |')
  })

  it('says the customers found are only close to what was typed', () => {
    expect(formatResult('find_customer', { customers: [{ cli_id: 1, name: 'Acme Exports Ltd' }], count: 1, close_match: true }))
      .toBe('No exact match. Did you mean:\n\n| # | Customer |\n|---|---|\n| 1 | Acme Exports Ltd |')
  })

  it('names the customer whose inquiries are shown when the typed name was only close, and words the stage', () => {
    expect(formatResult('find_inquiry', {
      inquiries: [{ inq_id: 7, customer: 'Acme Exports Ltd', origin: 'CNSHA', destinations: 'SGSIN', workflow_stage: 'rate_check_in_progress' }],
      count: 1, close_to: ['Acme Exports Ltd'],
    })).toBe('No exact match. Showing 1 inquiry for Acme Exports Ltd:\n\n| # | Customer | Route | Stage |\n|---|---|---|---|\n'
      + '| 7 | Acme Exports Ltd | CNSHA to SGSIN | rate check in progress |')
  })

  it('lists rates in a table', () => {
    expect(formatResult('find_rates', {
      pol: 'LKCMB', pod: 'DEHAM', total: 1,
      rates: [{ rate_type: 'tariff', liner: 'MSC', container_type: '40HC', rate: 1850, currency: 'USD', valid_to: '2026-12-31' }],
    })).toBe('1 rate from LKCMB to DEHAM:\n\n| Container | Carrier | Rate | Type | Valid to |\n|---|---|---|---|---|\n'
      + '| 40HC | MSC | USD 1850 | tariff | 2026-12-31 |')
  })

  it('keeps names exactly as stored: markdown characters in them are escaped', () => {
    expect(formatResult('find_customer', { customers: [{ cli_id: 2, name: 'A|B *Ltd*_x' }], count: 1 }))
      .toBe('Found 1 customer:\n\n| # | Customer |\n|---|---|\n| 2 | A\\|B \\*Ltd\\*\\_x |')
  })
})
