import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { apiAskQuoteApproval, apiCancelApproval, apiQuoteApproval, APPROVALS_CHANGED, type ApprovalRow, type QuoteApprovalStatus } from '../../../../api'
import { RoleContext, type RoleContextValue } from '../../../../RoleContext'
import { QuoteApprovalGate } from './QuoteApprovalGate'

vi.mock('../../../../api', async importOriginal => ({
  ...(await importOriginal<typeof import('../../../../api')>()),
  apiQuoteApproval: vi.fn(),
  apiAskQuoteApproval: vi.fn(),
  apiCancelApproval: vi.fn(),
}))

const ME = 1
const request = (over: Partial<ApprovalRow> = {}): ApprovalRow => ({
  approval_id: 9, kind: 'quote_below_margin', subject_type: 'quotation', subject_id: 5, status: 'pending',
  requested_by: ME, requested_by_name: 'Test Sales', snapshot: {}, note: null, decided_by: null, decided_by_name: null,
  decided_at: null, reason: null, due_at: null, created_at: '2026-12-30T10:42:00Z', overdue: false, as_backup: false, ...over,
})
const status = (over: Partial<QuoteApprovalStatus> = {}): QuoteApprovalStatus => ({
  quote_id: 5, required: 'below_margin', lowest_margin_pct: '7.50', target_pct: '10.00', floor_pct: '5.00',
  request: null, can_send: false, ...over,
})

function renderGate(quoteId: number | null = 5, onFlash = vi.fn()) {
  const role = { activeEmployee: { id: ME, name: 'Test Sales', role: 'Sales Executive' } } as unknown as RoleContextValue
  render(
    <RoleContext.Provider value={role}>
      <QuoteApprovalGate quoteId={quoteId} onFlash={onFlash}>
        {canSend => <button type="button" disabled={!canSend}>Send via Email</button>}
      </QuoteApprovalGate>
    </RoleContext.Provider>,
  )
  return { user: userEvent.setup(), onFlash }
}
const send = () => screen.getByRole('button', { name: 'Send via Email' })

beforeEach(() => { vi.mocked(apiQuoteApproval).mockReset(); vi.mocked(apiAskQuoteApproval).mockReset(); vi.mocked(apiCancelApproval).mockReset() })
afterEach(() => { vi.useRealTimers() })

describe('QuoteApprovalGate', () => {
  it("shows \"needs a Sales Manager's approval\" and disables sending", async () => {
    vi.mocked(apiQuoteApproval).mockResolvedValue(status())
    renderGate()
    expect(await screen.findByText("This quote needs a Sales Manager's approval")).toBeInTheDocument()
    expect(screen.getByText(/Lowest margin is 7.5%, below the 10% target/)).toBeInTheDocument()
    expect(send()).toBeDisabled()
  })

  it('asks for approval with the note', async () => {
    vi.mocked(apiQuoteApproval).mockResolvedValueOnce(status()).mockResolvedValue(status({ request: request() }))
    vi.mocked(apiAskQuoteApproval).mockResolvedValue(status({ request: request() }))
    const changed = vi.fn()
    window.addEventListener(APPROVALS_CHANGED, changed)
    const { user } = renderGate()
    await user.type(await screen.findByLabelText('Note for the approver (optional)'), 'note')
    await user.click(screen.getByRole('button', { name: 'Ask for approval' }))
    expect(apiAskQuoteApproval).toHaveBeenCalledWith(5, 'note')
    expect(await screen.findByText('Waiting for approval')).toBeInTheDocument()
    expect(screen.getByText(/the Sales Manager of this customer's sales team or the Sales Head can approve/)).toBeInTheDocument()
    expect(changed).toHaveBeenCalled()
    expect(send()).toBeDisabled()
    window.removeEventListener(APPROVALS_CHANGED, changed)
  })

  it('cancels my waiting request', async () => {
    vi.mocked(apiQuoteApproval).mockResolvedValueOnce(status({ request: request() })).mockResolvedValue(status())
    vi.mocked(apiCancelApproval).mockResolvedValue(request({ status: 'cancelled' }))
    const { user } = renderGate()
    await user.click(await screen.findByRole('button', { name: 'Cancel request' }))
    expect(apiCancelApproval).toHaveBeenCalledWith(9)
    expect(await screen.findByRole('button', { name: 'Ask for approval' })).toBeInTheDocument()
  })

  it("offers no cancel on someone else's request", async () => {
    vi.mocked(apiQuoteApproval).mockResolvedValue(status({ request: request({ requested_by: 99 }) }))
    renderGate()
    expect(await screen.findByText('Waiting for approval')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Cancel request' })).toBeNull()
  })

  it('approved quote can be sent', async () => {
    vi.mocked(apiQuoteApproval).mockResolvedValue(status({
      can_send: true,
      request: request({ status: 'approved', decided_by: 11, decided_by_name: 'Sam Head', decided_at: '2026-12-30T11:05:00Z', reason: 'OK this time' }),
    }))
    renderGate()
    expect(await screen.findByText('Approved by Sam Head')).toBeInTheDocument()
    expect(screen.getByText(/"OK this time" You can send it now\./)).toBeInTheDocument()
    expect(send()).toBeEnabled()
  })

  it('not approved shows the reason', async () => {
    vi.mocked(apiQuoteApproval).mockResolvedValue(status({
      request: request({ status: 'rejected', decided_by: 11, decided_by_name: 'Sam Head', reason: 'Margin too thin' }),
    }))
    renderGate()
    expect(await screen.findByText('Not approved by Sam Head')).toBeInTheDocument()
    expect(screen.getByText(/"Margin too thin" Change the margins in Prepare Quotation, then ask again\./)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Ask for approval' })).toBeNull()
    expect(send()).toBeDisabled()
  })

  it('zero margin names the Sales Head', async () => {
    vi.mocked(apiQuoteApproval).mockResolvedValue(status({ required: 'low_margin', lowest_margin_pct: '0.00', target_pct: null, floor_pct: null }))
    renderGate()
    expect(await screen.findByText("This quote needs the Sales Head's approval")).toBeInTheDocument()
    expect(screen.getByText(/Lowest margin is 0%\. Zero or negative margin always needs the Sales Head\./)).toBeInTheDocument()
  })

  it('below the floor names the floor', async () => {
    vi.mocked(apiQuoteApproval).mockResolvedValue(status({ required: 'low_margin', lowest_margin_pct: '3.25' }))
    renderGate()
    expect(await screen.findByText(/Lowest margin is 3.25%, below the 5% floor/)).toBeInTheDocument()
  })

  it('a price with no base cost names the Sales Head', async () => {
    vi.mocked(apiQuoteApproval).mockResolvedValue(status({ required: 'low_margin', lowest_margin_pct: null }))
    renderGate()
    expect(await screen.findByText(/has no base cost, so its margin can't be worked out/)).toBeInTheDocument()
  })

  it('asks again when an approval no longer covers the quote', async () => {
    vi.mocked(apiQuoteApproval).mockResolvedValue(status({
      required: 'low_margin', lowest_margin_pct: '3.00',
      request: request({ status: 'approved', decided_by_name: 'Test Manager' }),
    }))
    renderGate()
    expect(await screen.findByRole('button', { name: 'Ask for approval' })).toBeInTheDocument()
    expect(send()).toBeDisabled()
  })

  it('shows the decision when it arrives while waiting', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    vi.mocked(apiQuoteApproval).mockResolvedValueOnce(status({ request: request() })).mockResolvedValue(status({
      can_send: true, request: request({ status: 'approved', decided_by_name: 'Sam Head' }),
    }))
    renderGate()
    expect(await screen.findByText('Waiting for approval')).toBeInTheDocument()
    await act(async () => { await vi.advanceTimersByTimeAsync(30_000) })
    expect(await screen.findByText('Approved by Sam Head')).toBeInTheDocument()
  })

  it('a quote that needs nothing shows no panel', async () => {
    vi.mocked(apiQuoteApproval).mockResolvedValue(status({ required: null, can_send: true }))
    renderGate()
    await waitFor(() => expect(send()).toBeEnabled())
    expect(screen.queryByRole('region', { name: 'Approval' })).toBeNull()
  })

  it('no quote id: no panel, sending works as before', () => {
    renderGate(null)
    expect(apiQuoteApproval).not.toHaveBeenCalled()
    expect(send()).toBeEnabled()
  })

  it('when the status cannot load, sending is left to the server', async () => {
    vi.mocked(apiQuoteApproval).mockRejectedValue(new Error('down'))
    vi.spyOn(console, 'error').mockImplementation(() => {})
    renderGate()
    await waitFor(() => expect(send()).toBeEnabled())
  })

  it("shows the server's message when asking fails", async () => {
    vi.mocked(apiQuoteApproval).mockResolvedValue(status())
    vi.mocked(apiAskQuoteApproval).mockRejectedValue(Object.assign(new Error("This quote doesn't need approval"), { status: 409 }))
    const { user, onFlash } = renderGate()
    await user.click(await screen.findByRole('button', { name: 'Ask for approval' }))
    await waitFor(() => expect(onFlash).toHaveBeenCalledWith("This quote doesn't need approval"))
  })
})
