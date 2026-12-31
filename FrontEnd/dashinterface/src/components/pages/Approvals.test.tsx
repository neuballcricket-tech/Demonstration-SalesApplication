import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { I18nProvider } from 'react-aria-components'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { APPROVALS_CHANGED, type ApprovalRow } from '../../api'
import { RoleContext, type RoleContextValue } from '../../RoleContext'
import type { Features } from '../../lib/access'
import { grant, SE_LIKE } from '../../test/personas'
import Approvals from './Approvals'

const api = vi.hoisted(() => ({ apiApprovalInbox: vi.fn(), apiMyApprovals: vi.fn(), apiDecideApproval: vi.fn() }))
vi.mock('../../api', async importOriginal => ({ ...(await importOriginal<typeof import('../../api')>()), ...api }))

// Synthetic people and customers
const row = (over: Partial<ApprovalRow>): ApprovalRow => ({
  approval_id: 1, kind: 'quote_below_margin', subject_type: 'quotation', subject_id: 1047, status: 'pending',
  requested_by: 1, requested_by_name: 'Alice Test', note: null, decided_by: null, decided_by_name: null, decided_at: null,
  reason: null, due_at: null, created_at: '2026-12-30T10:42:00Z', overdue: false, as_backup: false,
  snapshot: {
    quote_id: 1047, inq_id: 889, customer: 'Global Trading Test', origin: 'LKCMB', destination: 'AEJEA',
    lowest_margin_pct: '7.50', target_pct: '10.00', floor_pct: '5.00',
    options: [
      { container_type: '20GP', qty: 2, currency: 'USD', amt: '820.00', final_amt: '910.00', margin_pct: '10.98' },
      { container_type: '40GP', qty: 1, currency: 'USD', amt: '1400.00', final_amt: '1505.00', margin_pct: '7.50' },
    ],
  },
  ...over,
})
const LOW = row({
  approval_id: 2, kind: 'quote_low_margin', subject_id: 1042, overdue: true,
  snapshot: { quote_id: 1042, inq_id: 881, customer: 'Acme Test', origin: 'LKCMB', destination: 'SGSIN', lowest_margin_pct: '0.00', target_pct: null, floor_pct: null, options: [] },
})
const BACKUP = row({ as_backup: true, note: 'Customer is comparing' })

const DECIDER: Features = { ...SE_LIKE, ...grant({ 'quotation.approve_below_margin': 3, 'quotation.approve_low_margin': 3 }) }

function open(features: Features = DECIDER) {
  const onFlash = vi.fn()
  const role = { activeEmployee: { id: 11, name: 'Head Test' }, features } as unknown as RoleContextValue
  render(
    <I18nProvider locale="en-GB">
      <RoleContext.Provider value={role}><Approvals onFlash={onFlash} /></RoleContext.Provider>
    </I18nProvider>,
  )
  return { onFlash, user: userEvent.setup({ delay: null }) }
}
const rowOf = (text: string) => screen.getByRole('row', { name: new RegExp(text) })

beforeEach(() => {
  vi.clearAllMocks()
  api.apiApprovalInbox.mockResolvedValue([LOW, BACKUP])
  api.apiMyApprovals.mockResolvedValue([])
})

describe('Approvals', () => {
  it('lists requests to decide with backup and overdue badges', async () => {
    open()
    const low = rowOf(await screen.findByText('Q-1042').then(() => 'Q-1042'))
    expect(within(low).getByText('INQ-881 · LKCMB → SGSIN')).toBeInTheDocument()
    expect(within(low).getByText('Acme Test')).toBeInTheDocument()
    expect(within(low).getByText('0%')).toBeInTheDocument()
    expect(within(low).getByText('Sales Head')).toBeInTheDocument()
    expect(within(low).getByText('Overdue')).toBeInTheDocument()
    const below = rowOf('Q-1047')
    expect(within(below).getByText('7.5%')).toBeInTheDocument()
    expect(within(below).getByText('/ 10%')).toBeInTheDocument()
    expect(within(below).getByText('Sales Manager')).toBeInTheDocument()
    expect(within(below).getByText('You: backup')).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: /To decide/ })).toHaveTextContent('2')
  })

  it('shows what is being approved in the decide window', async () => {
    const { user } = open()
    await user.click(await screen.findByRole('button', { name: 'Approve Q-1047' }))
    const dialog = await screen.findByRole('dialog', { name: 'Approve Q-1047?' })
    expect(within(dialog).getByText(/Global Trading Test · asked by Alice Test/)).toBeInTheDocument()
    expect(within(dialog).getByText('"Customer is comparing"')).toBeInTheDocument()
    const r40 = within(dialog).getByRole('row', { name: /40GP/ })
    expect(within(r40).getByText('USD 1,400.00')).toBeInTheDocument()
    expect(within(r40).getByText('USD 1,505.00')).toBeInTheDocument()
    expect(within(r40).getByText('7.5%')).toBeInTheDocument()
  })

  it('reject needs a reason', async () => {
    api.apiDecideApproval.mockResolvedValue({ ...BACKUP, status: 'rejected' })
    const { user, onFlash } = open()
    await user.click(await screen.findByRole('button', { name: 'Reject Q-1047' }))
    const dialog = await screen.findByRole('dialog')
    const reject = within(dialog).getByRole('button', { name: 'Reject' })
    expect(reject).toBeDisabled()
    await user.type(within(dialog).getByLabelText(/Reason/), 'Too thin')
    expect(reject).toBeEnabled()
    await user.click(reject)
    expect(api.apiDecideApproval).toHaveBeenCalledWith(1, 'reject', 'Too thin')
    await waitFor(() => expect(onFlash).toHaveBeenCalledWith('Not approved'))
  })

  it('approve calls the API and reloads', async () => {
    api.apiDecideApproval.mockResolvedValue({ ...BACKUP, status: 'approved' })
    const changed = vi.fn()
    window.addEventListener(APPROVALS_CHANGED, changed)
    const { user, onFlash } = open()
    await user.click(await screen.findByRole('button', { name: 'Approve Q-1047' }))
    api.apiApprovalInbox.mockResolvedValue([LOW])
    await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Approve' }))
    expect(api.apiDecideApproval).toHaveBeenCalledWith(1, 'approve', undefined)
    await waitFor(() => expect(onFlash).toHaveBeenCalledWith('Approved'))
    await waitFor(() => expect(screen.queryByText('Q-1047')).toBeNull())
    expect(changed).toHaveBeenCalled()
    window.removeEventListener(APPROVALS_CHANGED, changed)
  })

  it("shows the server's refusal in the window", async () => {
    api.apiDecideApproval.mockRejectedValue(Object.assign(new Error('Someone else must approve this.'), { status: 403 }))
    const { user } = open()
    await user.click(await screen.findByRole('button', { name: 'Approve Q-1047' }))
    const dialog = await screen.findByRole('dialog')
    await user.click(within(dialog).getByRole('button', { name: 'Approve' }))
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('Someone else must approve this.')
  })

  it('my requests shows status badges', async () => {
    api.apiMyApprovals.mockResolvedValue([
      row({ approval_id: 5 }),
      row({ approval_id: 6, subject_id: 1031, status: 'approved', decided_by_name: 'Head Test', reason: 'OK this time',
        snapshot: { quote_id: 1031, customer: 'Hamburg Test', lowest_margin_pct: '8.20' } }),
      row({ approval_id: 7, subject_id: 1029, status: 'rejected', decided_by_name: 'Head Test', reason: 'Margin too thin',
        snapshot: { quote_id: 1029, customer: 'Fresh Test', lowest_margin_pct: '-2.00' } }),
      row({ approval_id: 8, subject_id: 1020, status: 'cancelled', snapshot: { quote_id: 1020, customer: 'Acme Test', lowest_margin_pct: '6.00' } }),
    ])
    const { user } = open()
    await user.click(await screen.findByRole('tab', { name: /My requests/ }))
    expect(within(await screen.findByRole('row', { name: /Q-1047/ })).getByText('Waiting')).toBeInTheDocument()
    expect(within(rowOf('Q-1031')).getByText('Approved')).toBeInTheDocument()
    expect(within(rowOf('Q-1031')).getByText('OK this time')).toBeInTheDocument()
    expect(within(rowOf('Q-1029')).getByText('Not approved')).toBeInTheDocument()
    expect(within(rowOf('Q-1029')).getByText('-2%')).toBeInTheDocument()
    expect(within(rowOf('Q-1020')).getByText('Cancelled')).toBeInTheDocument()
  })

  // Final review #3: a KYC completion is recorded as an approval with the preparer as requester; it isn't their request
  it('my requests leaves out KYC decisions', async () => {
    api.apiMyApprovals.mockResolvedValue([
      row({ approval_id: 5 }),
      row({ approval_id: 9, kind: 'kyc_activation', subject_type: 'client', subject_id: 7, status: 'approved',
        decided_by_name: 'Finance Test', snapshot: { cli_id: 7 } as never }),
    ])
    const { user } = open()
    await user.click(await screen.findByRole('tab', { name: /My requests/ }))
    expect(await screen.findByRole('row', { name: /Q-1047/ })).toBeInTheDocument()
    expect(screen.queryByText('Q-7')).toBeNull()
  })

  it("a person who can't decide sees only My requests", async () => {
    open(SE_LIKE)
    expect(await screen.findByText("You haven't asked for any approvals.")).toBeInTheDocument()
    expect(screen.queryByRole('tab', { name: /To decide/ })).toBeNull()
    expect(api.apiApprovalInbox).not.toHaveBeenCalled()
  })

  it('says when nothing waits', async () => {
    api.apiApprovalInbox.mockResolvedValue([])
    open()
    expect(await screen.findByText('Nothing waiting for you.')).toBeInTheDocument()
  })
})
