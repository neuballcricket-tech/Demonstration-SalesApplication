import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { QuotationAnswerFormData } from '../../../api/assistant'
import QuotationAnswerForm from './QuotationAnswerForm'

const DRAFT: QuotationAnswerFormData = {
  form: 'quotation_answer', quote_id: 12, inq_id: 10, customer: 'Acme',
  containers: [
    { cont_id: 1, container_type: '40HC', qty: 2, options: [
      { option_id: 5, currency: 'USD', final_amt: '1320.00', vessel: 'ONE PROCESSION', voyage: '25N' },
      { option_id: 8, currency: 'USD', final_amt: '1375.00', vessel: 'MSC ANNA', voyage: '12W' },
    ] },
    { cont_id: 2, container_type: '20GP', qty: 1, options: [
      { option_id: 7, currency: 'USD', final_amt: '850.00', vessel: 'MSC ANNA', voyage: '12W' },
    ] },
  ],
}

function renderForm(sent = false) {
  const onSubmit = vi.fn()
  render(<QuotationAnswerForm draft={DRAFT} busy={false} sent={sent} onSubmit={onSubmit} />)
  return { onSubmit, user: userEvent.setup() }
}

describe("the customer's answer form", () => {
  it('needs one picked option to accept', async () => {
    const { user, onSubmit } = renderForm()
    const prepare = screen.getByRole('button', { name: 'Prepare' })
    expect(prepare).toBeDisabled()
    await user.click(screen.getByRole('radio', { name: 'Accepted' }))
    expect(prepare).toBeDisabled()
    await user.click(screen.getByRole('button', { name: /2 x 40HC$/ }))
    await user.click(screen.getByRole('option', { name: 'USD 1,375.00 - MSC ANNA 12W' }))
    await user.click(prepare)
    expect(onSubmit).toHaveBeenCalledWith({ quote_id: 12, status: 'accepted', accepted: [{ cont_id: 1, option_id: 8 }] },
      '/quotation answer - quotation #Q12, Acme: accepted (2 x 40HC: USD 1,375.00)')
  })

  it('takes no options to reject', async () => {
    const { user, onSubmit } = renderForm()
    await user.click(screen.getByRole('radio', { name: 'Rejected' }))
    expect(screen.queryByRole('button', { name: /2 x 40HC$/ })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Prepare' }))
    expect(onSubmit).toHaveBeenCalledWith({ quote_id: 12, status: 'rejected', accepted: [] },
      '/quotation answer - quotation #Q12, Acme: rejected')
  })

  it('a sent form cannot be sent again', () => {
    renderForm(true)
    expect(screen.queryByRole('button', { name: 'Prepare' })).not.toBeInTheDocument()
  })
})
