import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { I18nProvider } from 'react-aria-components'
import { describe, expect, it, vi } from 'vitest'
import type { Customer, Inquiry } from '../../types'
import Customers from './Customers'

const api = vi.hoisted(() => ({
  apiListAssignments: vi.fn().mockResolvedValue([]), apiGetEmployeesDb: vi.fn().mockResolvedValue([]),
}))
vi.mock('../../api', async (importOriginal) => ({ ...(await importOriginal<typeof import('../../api')>()), ...api }))

type User = ReturnType<typeof userEvent.setup>

const customer = (over: Partial<Customer>): Customer => ({
  id: '1', name: 'Acme Exports Ltd', location: '', tier: 'Regular', payment_terms: 'Pay Upfront',
  blacklisted: false, credit_hold: false, min_margin_pct: 0,
  ...over,
})

const CUSTOMERS: Customer[] = [
  customer({ id: '1', name: 'Acme Exports Ltd' }),
  customer({ id: '2', name: 'Global Trading Co', tier: 'Walk-in', customer_type: 'Buyer', blacklisted: true }),
  customer({
    id: '3', name: 'Hamburg Imports GmbH', tier: 'Key Account', payment_terms: '30-Day Credit', credit_hold: true, location: 'Hamburg, DE',
    customer_type: 'Shipper', assigned_salesperson_id: 8, contact_person: 'Anna Weber', notes: 'Prefers MSC', min_margin_pct: 7.5,
  }),
]

const INQUIRIES = [
  { id: 'INQ-1', customer_name: 'hamburg imports gmbh', status: 'pending', created_at: '2026-11-20', channel: 'Email' },
  { id: 'INQ-2', customer_name: 'Hamburg Imports GmbH', status: 'completed', created_at: '2026-11-25', channel: 'Phone' },
] as Inquiry[]

function renderPage(customers = CUSTOMERS, canEdit = true, rights = { sales: true, cs: true }) {
  const onUpdateCustomer = vi.fn().mockResolvedValue(undefined)
  const onFlash = vi.fn()
  render(
    <I18nProvider locale="en-GB">
      <Customers inquiries={INQUIRIES} customers={customers} onUpdateCustomer={onUpdateCustomer} onFlash={onFlash} canEdit={canEdit}
        canAssignSales={rights.sales} canAssignCs={rights.cs} />
    </I18nProvider>,
  )
  return { user: userEvent.setup({ delay: null }), onUpdateCustomer, onFlash }
}

const rowNames = () => screen.getAllByRole('row').slice(1).map(r => within(r).getAllByRole('cell')[0].firstChild?.textContent)
const pick = async (user: User, dialog: HTMLElement, field: RegExp, option: string) => {
  await user.click(within(dialog).getByRole('button', { name: field }))
  await user.click(screen.getByRole('option', { name: option }))
}

describe('Customers list', () => {
  it('sorts by tier with blacklisted last, and shows counts, badges and inquiry stats', () => {
    renderPage()
    expect(screen.getByText('3 customers · 1 blacklisted · 1 on credit hold')).toBeInTheDocument()
    expect(rowNames()).toEqual(['Hamburg Imports GmbH', 'Acme Exports Ltd', 'Global Trading Co'])

    const hamburg = screen.getAllByRole('row')[1]
    expect(within(hamburg).getByText('3 · Anna Weber')).toBeInTheDocument()
    expect(within(hamburg).getByText('Prefers MSC')).toBeInTheDocument()
    expect(within(hamburg).getByText('Shipper')).toHaveClass('ui-badge--info')
    expect(within(hamburg).getByText('Key Account')).toHaveClass('ui-badge--info')
    expect(within(hamburg).getByText('Credit Hold')).toHaveClass('ui-badge--warning')
    expect(within(hamburg).getByText('sales-test')).toBeInTheDocument()
    expect(within(hamburg).getByText('1 pending')).toHaveClass('ui-badge--warning')
    expect(within(hamburg).getByText('2026-11-25')).toBeInTheDocument()
    expect(within(hamburg).getByText('7.5%')).toBeInTheDocument()

    const global = screen.getAllByRole('row')[3]
    expect(within(global).getByText('Buyer')).toHaveClass('ui-badge--orange')
    expect(within(global).getByText('Walk-in')).toHaveClass('ui-badge--orange')
    expect(within(global).getByText('Blacklisted')).toHaveClass('ui-badge--danger')

    expect(screen.getByRole('button', { name: 'Preview portal' })).toBeDisabled()
  })

  it('shows the empty state across every column when there are no customers', () => {
    renderPage([])
    const cell = screen.getByText('No customers yet.').closest('td')
    expect(cell).toHaveAttribute('colspan', '11')
  })
})

describe('Customer edit dialog', () => {
  it('opens from the keyboard with focus inside, and Escape closes it and returns focus', async () => {
    const { user, onUpdateCustomer } = renderPage()
    const edit = screen.getByRole('button', { name: 'Edit customer Acme Exports Ltd' })
    edit.focus()
    await user.keyboard('{Enter}')
    const dialog = await screen.findByRole('dialog', { name: 'Edit Customer' })
    await waitFor(() => expect(dialog).toContainElement(document.activeElement as HTMLElement))
    expect(within(dialog).getByText('Acme Exports Ltd')).toBeInTheDocument()

    await user.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    await waitFor(() => expect(edit).toHaveFocus())
    expect(onUpdateCustomer).not.toHaveBeenCalled()
  })

  it('round-trips the selects, inputs and checkboxes into one update on a double click', async () => {
    const { user, onUpdateCustomer, onFlash } = renderPage()
    await user.click(screen.getByRole('button', { name: 'Edit customer Acme Exports Ltd' }))
    const dialog = await screen.findByRole('dialog', { name: 'Edit Customer' })

    await pick(user, dialog, /Tier/, 'Key Account')
    await pick(user, dialog, /Payment Terms/, '30-Day Credit')
    await pick(user, dialog, /Customer Type/, 'Shipper')
    await pick(user, dialog, /Assigned Salesperson/, 'sales-test')
    expect(within(dialog).getByRole('button', { name: /Tier/ })).toHaveTextContent('Key Account')
    expect(within(dialog).getByRole('button', { name: /Assigned Salesperson/ })).toHaveTextContent('sales-test')

    await user.type(within(dialog).getByRole('textbox', { name: 'Location' }), 'Colombo, Sri Lanka')
    await user.type(within(dialog).getByRole('textbox', { name: 'Contact Person' }), 'Nimal Perera')
    await user.type(within(dialog).getByRole('textbox', { name: 'Contact Email' }), 'nimal@acme.test')
    await user.type(within(dialog).getByRole('textbox', { name: 'Contact Phone' }), '+94 77 123 4567')
    const margin = within(dialog).getByRole('spinbutton', { name: 'Min Margin %' })
    await user.clear(margin)
    await user.type(margin, '12.5')
    await user.type(within(dialog).getByRole('textbox', { name: 'Notes' }), 'Prefers MSC sailings')

    const credit = within(dialog).getByRole('checkbox', { name: 'Credit Hold' })
    await user.click(credit)
    expect(credit).toBeChecked()
    // Space toggles from the keyboard
    const blacklisted = within(dialog).getByRole('checkbox', { name: 'Blacklisted' })
    blacklisted.focus()
    await user.keyboard(' ')
    expect(blacklisted).toBeChecked()
    await user.keyboard(' ')
    expect(blacklisted).not.toBeChecked()

    await user.dblClick(within(dialog).getByRole('button', { name: 'Save Changes' }))
    expect(onUpdateCustomer).toHaveBeenCalledTimes(1)
    expect(onUpdateCustomer).toHaveBeenCalledWith('Acme Exports Ltd', {
      tier: 'Key Account',
      payment_terms: '30-Day Credit',
      location: 'Colombo, Sri Lanka',
      min_margin_pct: 12.5,
      blacklisted: false,
      credit_hold: true,
      notes: 'Prefers MSC sailings',
      contact_email: 'nimal@acme.test',
      contact_phone: '+94 77 123 4567',
      contact_person: 'Nimal Perera',
      customer_type: 'Shipper',
      assigned_salesperson_id: 8,
    })
    await waitFor(() => expect(onFlash).toHaveBeenCalledTimes(1))
    expect(onFlash).toHaveBeenCalledWith('Updated customer Acme Exports Ltd')
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })

  it('prefills an existing customer and sends undefined when the empty options are picked again', async () => {
    const { user, onUpdateCustomer } = renderPage()
    await user.click(screen.getByRole('button', { name: 'Edit customer Hamburg Imports GmbH' }))
    const dialog = await screen.findByRole('dialog', { name: 'Edit Customer' })
    expect(within(dialog).getByRole('button', { name: /Customer Type/ })).toHaveTextContent('Shipper')
    expect(within(dialog).getByRole('button', { name: /Payment Terms/ })).toHaveTextContent('30-Day Credit')
    expect(within(dialog).getByRole('checkbox', { name: 'Credit Hold' })).toBeChecked()
    expect(within(dialog).getByRole('spinbutton', { name: 'Min Margin %' })).toHaveValue(7.5)

    await pick(user, dialog, /Customer Type/, 'Not set')
    await pick(user, dialog, /Assigned Salesperson/, 'Not assigned')
    expect(within(dialog).getByRole('button', { name: /Customer Type/ })).toHaveTextContent('Not set')

    // Keyboard: Enter on Save
    within(dialog).getByRole('button', { name: 'Save Changes' }).focus()
    await user.keyboard('{Enter}')
    expect(onUpdateCustomer).toHaveBeenCalledTimes(1)
    const [, patch] = onUpdateCustomer.mock.calls[0]
    expect(patch.customer_type).toBeUndefined()
    expect(patch.assigned_salesperson_id).toBeUndefined()
    expect(patch).toMatchObject({ tier: 'Key Account', payment_terms: '30-Day Credit', credit_hold: true, contact_person: 'Anna Weber', notes: 'Prefers MSC', location: 'Hamburg, DE' })
  })

  it('Cancel closes without saving, and a reopened dialog can save again', async () => {
    const { user, onUpdateCustomer } = renderPage()
    await user.click(screen.getByRole('button', { name: 'Edit customer Acme Exports Ltd' }))
    let dialog = await screen.findByRole('dialog', { name: 'Edit Customer' })
    await pick(user, dialog, /Tier/, 'Walk-in')
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(onUpdateCustomer).not.toHaveBeenCalled()

    await user.click(screen.getByRole('button', { name: 'Edit customer Acme Exports Ltd' }))
    dialog = await screen.findByRole('dialog', { name: 'Edit Customer' })
    expect(within(dialog).getByRole('button', { name: /Tier/ })).toHaveTextContent('Regular')
    await user.click(within(dialog).getByRole('button', { name: 'Save Changes' }))
    await user.click(screen.getByRole('button', { name: 'Edit customer Acme Exports Ltd' }))
    dialog = await screen.findByRole('dialog', { name: 'Edit Customer' })
    await user.click(within(dialog).getByRole('button', { name: 'Save Changes' }))
    expect(onUpdateCustomer).toHaveBeenCalledTimes(2)
  })

  it('shows no Updated message when the save fails (App shows the error)', async () => {
    const { user, onUpdateCustomer, onFlash } = renderPage()
    onUpdateCustomer.mockRejectedValueOnce(new Error('down'))
    await user.click(screen.getByRole('button', { name: 'Edit customer Acme Exports Ltd' }))
    const dialog = await screen.findByRole('dialog', { name: 'Edit Customer' })
    await user.click(within(dialog).getByRole('button', { name: 'Save Changes' }))
    await waitFor(() => expect(onUpdateCustomer).toHaveBeenCalledTimes(1))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(onFlash).not.toHaveBeenCalled()
  })

  it('two presses that land before the dialog unmounts still send one update', async () => {
    const { user, onUpdateCustomer } = renderPage()
    await user.click(screen.getByRole('button', { name: 'Edit customer Acme Exports Ltd' }))
    const dialog = await screen.findByRole('dialog', { name: 'Edit Customer' })
    const save = within(dialog).getByRole('button', { name: 'Save Changes' })
    // Both clicks are dispatched inside one act, so React has not re-rendered (or unmounted) in between
    act(() => {
      fireEvent.click(save)
      fireEvent.click(save)
    })
    expect(onUpdateCustomer).toHaveBeenCalledTimes(1)
  })
})

describe('Customers editing', () => {
  it('offers Edit Customer only to those who may edit customers', () => {
    renderPage(CUSTOMERS, false)
    expect(screen.getAllByRole('row').length).toBeGreaterThan(1)
    expect(screen.queryAllByRole('button', { name: /^Edit customer/ })).toEqual([])
  })
})

describe('Customer owners', () => {
  it('opens the Owners window for the row, even for someone who may not edit or assign', async () => {
    const { user } = renderPage(CUSTOMERS, false, { sales: false, cs: false })
    await user.click(screen.getByRole('button', { name: 'Owners of Hamburg Imports GmbH' }))
    const dialog = await screen.findByRole('dialog', { name: 'Owners · Hamburg Imports GmbH' })
    await waitFor(() => expect(api.apiListAssignments).toHaveBeenCalledWith(3))
    expect(await within(dialog).findByText('No sales owner yet.')).toBeInTheDocument()
    expect(within(dialog).queryByRole('button', { name: /^Add/ })).not.toBeInTheDocument()
  })

  it('passes the assignment rights into the window', async () => {
    const { user } = renderPage(CUSTOMERS, true, { sales: false, cs: true })
    await user.click(screen.getByRole('button', { name: 'Owners of Acme Exports Ltd' }))
    const dialog = await screen.findByRole('dialog', { name: 'Owners · Acme Exports Ltd' })
    expect(await within(dialog).findByRole('button', { name: 'Add CS owner' })).toBeInTheDocument()
    expect(within(dialog).queryByRole('button', { name: 'Add sales owner' })).not.toBeInTheDocument()
  })
})
