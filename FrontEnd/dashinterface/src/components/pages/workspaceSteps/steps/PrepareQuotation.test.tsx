import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { WorkspaceItem } from '../types'
import { PQ_GRID } from '../shared/styles'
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
    setFinalAmountDraft: () => {}, expandedOptionIds: new Set<number>(), setExpandedOptionIds: vi.fn(),
    globalAdditionalCharges: [], setGlobalAdditionalCharges: vi.fn(),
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
    // Header row is a direct PQ_ROW child; each option is wrapped in a `contents` div with PQ_ROW inside
    const headerRow = table.children[0]
    expect(headerRow.className).toContain('grid-cols-subgrid')
    const optionWrapper = table.children[1]
    expect(optionWrapper.className).toContain('contents')
    // The option data row inside the contents wrapper uses PQ_ROW
    expect(optionWrapper.children[0].className).toContain('grid-cols-subgrid')
    expect(table.children).toHaveLength(2)
  })
})
