import { render, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { QuotationOptionRow } from '../../../api'
import { QuotationResponseOptions } from './QuotationResponseOptions'

const option = (over: Partial<QuotationOptionRow>): QuotationOptionRow => ({
  cont_id: 11, lin_id: null, liner_name: 'Liner A', rate_type: 'fak_rates', vessel_etd: null, quote_id: 5, inq_id: 4,
  quote_date: '2026-12-01', sent_via: 'email', acceptence_deadline: null, status: 'sent', is_follow_up: false,
  option_id: 1, rate_id: 7, amt: 900, option_currency: 'USD', option_inq_id: 4, vessel: null, voyage: null, remark: null,
  margin: 10, is_percentage: true, final_amt: 990, client_name: 'Acme Synthetic', origin: 'LKCMB', destination: 'SGSIN',
  qty: 1, container_type: '20GP',
  ...over,
} as QuotationOptionRow)

const renderOptions = (options: QuotationOptionRow[]) =>
  render(<QuotationResponseOptions options={options} liners={[]} selected={{}} onSelect={vi.fn()} />)

describe('QuotationResponseOptions', () => {
  it('shows the sell price even when the buy price and margin are hidden', () => {
    renderOptions([option({ amt: null, margin: null, is_percentage: null, masked_fields: ['margin', 'is_percentage', 'amt'] })])
    expect(within(screen.getByRole('row', { name: /Liner A/ })).getByText('USD 990.00')).toBeInTheDocument()
  })

  it('says Hidden, not -, when the only price there is was hidden', () => {
    renderOptions([option({ amt: null, final_amt: null, vessel_etd: '2026-12-10', masked_fields: ['amt'] })])
    const row = screen.getByRole('row', { name: /Liner A/ })
    expect(within(row).getByText('Hidden')).toBeInTheDocument()
    expect(within(row).queryByText('-', { exact: true })).not.toBeInTheDocument()
  })
})
