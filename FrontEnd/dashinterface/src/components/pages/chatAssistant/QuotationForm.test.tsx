import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { I18nProvider } from 'react-aria-components'
import { describe, expect, it, vi } from 'vitest'
import type { NewQuotationForm, QuotationRateOption } from '../../../api/assistant'
import QuotationForm from './QuotationForm'

const option = (over: Partial<QuotationRateOption> = {}): QuotationRateOption => ({
  option_id: 5, rate_type: 'tariff_rates', liner: 'ONE', vessel: 'ONE PROCESSION', voyage: '25N',
  etd: '2026-12-22T00:00:00Z', eta: '2027-01-20T00:00:00Z', rate: '1200.00', currency: 'USD', quotable: true, ...over,
})

const DRAFT: NewQuotationForm = {
  form: 'new_quotation', inq_id: 10, customer: 'Acme', origin: 'LKCMB',
  containers: [
    { cont_id: 1, container_type: '40HC', options: [option(), option({ option_id: 6, liner: 'MSC', rate: null, quotable: false })] },
    { cont_id: 2, container_type: '20GP', options: [option({ option_id: 7, liner: 'MSC', vessel: 'MSC ANNA', voyage: '12W', rate: '800.00' })] },
  ],
  values: { acceptance_deadline: '2026-12-30', options: [{ option_id: 5, margin: '10.00', is_percentage: true }] },
}

function renderForm(props: Partial<Parameters<typeof QuotationForm>[0]> = {}) {
  const onSubmit = vi.fn()
  render(
    <I18nProvider locale="en-GB">
      <QuotationForm draft={DRAFT} busy={false} sent={false} onSubmit={onSubmit} {...props} />
    </I18nProvider>,
  )
  return { onSubmit, user: userEvent.setup() }
}

// Each option is named as the app's quotation screen names it: carrier, vessel, " / voyage".
const NAMES: Record<number, string> = { 5: 'ONE ONE PROCESSION / 25N', 6: 'MSC ONE PROCESSION / 25N', 7: 'MSC MSC ANNA / 12W' }
const row = (id: number) => screen.getByRole('group', { name: NAMES[id] })
const HINT = 'Put at least one option on the quotation, each with a margin above 0.'
const MARGIN_ERROR = 'A number above 0 and up to 1,000,000, with at most 2 decimals'

describe('the new quotation form', () => {
  it('shows the final amount as the margin is typed', async () => {
    const { user } = renderForm()
    expect(within(row(5)).getByText('= USD 1,320.00')).toBeInTheDocument()       // the margin the message stated
    expect(within(row(5)).getByText(/Tariff · ONE ONE PROCESSION \/ 25N · ETD 2026-12-22 · ETA 2027-01-20/)).toBeInTheDocument()
    const margin = within(row(7)).getByRole('textbox', { name: 'Margin' })
    await user.type(margin, '50')
    await user.click(within(row(7)).getByRole('button', { name: /Margin type$/ }))
    await user.click(screen.getByRole('option', { name: 'Flat' }))
    expect(within(row(7)).getByText('= USD 850.00')).toBeInTheDocument()
    expect(within(row(6)).getByText('No rate')).toBeInTheDocument()
    expect(within(row(6)).getByRole('checkbox')).toBeDisabled()
  })

  it('blocks Prepare until every included option has a valid margin', async () => {
    const { user, onSubmit } = renderForm()
    const prepare = screen.getByRole('button', { name: 'Prepare' })
    expect(prepare).toBeDisabled()                                               // option 7 has no margin yet
    expect(prepare).toHaveAccessibleDescription(HINT)
    expect(within(row(7)).getByRole('textbox', { name: 'Margin' })).toHaveAttribute('aria-invalid', 'true')
    expect(within(row(5)).getByRole('textbox', { name: 'Margin' })).not.toHaveAttribute('aria-invalid')
    const margin = within(row(7)).getByRole('textbox', { name: 'Margin' })
    for (const bad of ['10%', '1,5', '2000000', '0']) {
      await user.clear(margin)
      await user.type(margin, bad)
      expect(margin).toHaveAttribute('aria-invalid', 'true')
      expect(margin).toHaveAccessibleDescription(MARGIN_ERROR)
      expect(prepare).toBeDisabled()
    }
    await user.click(prepare)
    expect(onSubmit).not.toHaveBeenCalled()
    await user.click(within(row(7)).getByRole('checkbox'))                       // leave option 7 off instead
    expect(prepare).toBeEnabled()
  })

  it('sends only the included options with their margins', async () => {
    const { user, onSubmit } = renderForm()
    await user.type(within(row(7)).getByRole('textbox', { name: 'Margin' }), '50')
    await user.type(within(row(7)).getByRole('textbox', { name: 'Remark' }), 'Valid to Jan')
    await user.click(screen.getByRole('button', { name: 'Prepare' }))
    expect(onSubmit).toHaveBeenCalledWith({
      inq_id: 10, acceptance_deadline: '2026-12-30',
      options: [
        { option_id: 5, margin: '10.00', is_percentage: true },
        { option_id: 7, margin: '50', is_percentage: true, remark: 'Valid to Jan' },
      ],
    }, '/new quotation - inquiry #10, Acme: 2 options, accept by 2026-12-30')
  })

  it('names each option by carrier, vessel and voyage, keeping the voyage without a vessel', () => {
    renderForm({ draft: { ...DRAFT, containers: [{ cont_id: 1, container_type: '40HC', options: [
      option({ option_id: 8, liner: 'CMA', vessel: null, voyage: '30E' }),
      option({ option_id: 9, liner: null, vessel: null, voyage: null }),
    ] }] } })
    expect(screen.getByRole('checkbox', { name: 'Include CMA / 30E' })).toBeInTheDocument()
    expect(screen.getByRole('group', { name: 'Option 9' })).toBeInTheDocument()
  })

  it('a sent form cannot be sent again', () => {
    renderForm({ sent: true })
    expect(screen.getByText('Sent. Confirm it on the card below.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Prepare' })).not.toBeInTheDocument()
  })
})
