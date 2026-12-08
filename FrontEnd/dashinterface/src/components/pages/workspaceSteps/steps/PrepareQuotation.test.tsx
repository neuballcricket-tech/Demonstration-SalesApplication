import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { WorkspaceItem } from '../types'
import { PQ_GRID, PQ_ROW } from '../shared/styles'
import type { StepContext } from './context'
import { renderPrepareQuotationStep } from './PrepareQuotation'

vi.mock('html2pdf.js', () => ({ default: vi.fn() }))

const item = {
  type: 'inquiry', refId: '7', customerName: 'ACME', title: '', subtitle: '', urgentFlag: false, createdAt: '',
  previousContext: null, actionLabel: '', actionKind: 'prepare-quotation',
  sourceData: {
    inquiry: { customer_name: 'ACME', origin: 'Colombo', destination: 'Hamburg', containers: [] },
    container: { quantity: 1, containerType: '20GP' },
    rateRequest: {
      options: [{ option_id: 1, rate_type: 'spot_rates', rate_id: 1, rate: { rate: 1234567.5, currency: 'USD', container_type: '20GP' } }],
    },
  },
} as unknown as WorkspaceItem

function renderStep() {
  const ctx = {
    selectedRateOptionIds: new Set<number>([1]), setSelectedRateOptionIds: () => {}, bestRateOptionId: null,
    setBestRateOptionId: () => {}, optionOverrides: {}, setOptionOverrides: () => {}, quotationContent: '',
    setQuotationContent: () => {}, quoteCopied: false, setQuoteCopied: () => {}, formNote: '', setFormNote: () => {},
    linerList: [], activeEmployee: { name: 'Sam' }, handleModalSubmit: () => {}, finalAmountDraft: null,
    setFinalAmountDraft: () => {},
  } as unknown as StepContext
  return render(<>{renderPrepareQuotationStep(ctx, item)}</>)
}

describe('Prepare Quotation rate table', () => {
  it('keeps the base rate on one line', () => {
    renderStep()
    expect(screen.getByText('USD 1,234,567.50')).toHaveClass('whitespace-nowrap')
  })

  it('shares one set of tracks between the header and the rows, with a base rate track that grows', () => {
    const { container } = renderStep()
    expect(PQ_GRID).toContain('minmax(108px,max-content)')
    const table = container.querySelector('.grid-cols-subgrid')!.parentElement!
    expect(table.className).toBe(PQ_GRID)
    for (const row of table.children) expect(row.className).toContain(PQ_ROW)
    expect(table.children).toHaveLength(2)
  })
})
