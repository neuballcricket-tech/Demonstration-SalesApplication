import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { I18nProvider } from 'react-aria-components'
import { describe, expect, it, vi } from 'vitest'
import type { Inquiry, ClientRecord } from '../../types'
import Customers from './Customers'

const api = vi.hoisted(() => ({
  apiListAssignments: vi.fn().mockResolvedValue([]), apiGetEmployeesDb: vi.fn().mockResolvedValue([]),
}))
vi.mock('../../api', async (importOriginal) => ({ ...(await importOriginal<typeof import('../../api')>()), ...api }))

const makeClient = (overrides: Partial<ClientRecord> & Pick<ClientRecord, 'cli_id' | 'name'>): ClientRecord => ({
  vat_no: null, tin: null, credit_limit: null, kyc_completed: false,
  addr_street_ln: null, addr_city: null, addr_country: null,
  assigned_to: null, updated_by: null, updated_at: null, emp_id: null,
  client_type: null, contacts: [],
  document_submission_deadline: null, country_code: null, postal_code: null, inttra_company_id: null,
  sea_imports: false, sea_exports: false, trade_lanes: false, forwarding: false,
  cross_trade: false, air_imports: false, air_exports: false,
  general_cargo: false, dangerous_goods: false, perishable_goods: false,
  ...overrides,
})

const CLIENTS: ClientRecord[] = [
  makeClient({ cli_id: 1, name: 'Acme Exports Ltd' }),
  makeClient({ cli_id: 2, name: 'Global Trading Co', client_type: 'Buyer' }),
  makeClient({
    cli_id: 3, name: 'Hamburg Imports GmbH', client_type: 'Shipper', addr_city: 'Hamburg', addr_country: 'DE',
    assigned_to: 8, kyc_completed: true, credit_limit: 50000,
    contacts: [{ cpid: 10, cli_id: 3, emp_id: null, name: 'Anna Weber', email: 'anna@hamburg.test', whatsapp: null, wechat: null, updated_by: null, updated_at: null, designation: 'Logistics Manager', phone: '+49 123' }],
  }),
]

const INQUIRIES = [
  { id: 'INQ-1', customer_name: 'hamburg imports gmbh', status: 'pending', created_at: '2026-11-20', channel: 'Email' },
  { id: 'INQ-2', customer_name: 'Hamburg Imports GmbH', status: 'completed', created_at: '2026-11-25', channel: 'Phone' },
] as Inquiry[]

function renderPage(clientList = CLIENTS, canEdit = true, rights = { sales: true, cs: true }) {
  const onUpdateCustomer = vi.fn().mockResolvedValue(undefined)
  const onFlash = vi.fn()
  render(
    <I18nProvider locale="en-GB">
      <Customers inquiries={INQUIRIES} clientList={clientList} onUpdateCustomer={onUpdateCustomer} onFlash={onFlash} canEdit={canEdit}
        canAssignSales={rights.sales} canAssignCs={rights.cs} />
    </I18nProvider>,
  )
  return { user: userEvent.setup({ delay: null }), onUpdateCustomer, onFlash }
}

describe('Customers list', () => {
  it('shows backend columns: type, location, KYC, credit limit, contacts, assigned to, and inquiry stats', () => {
    renderPage()
    expect(screen.getByText('3 customers')).toBeInTheDocument()

    // Hamburg has the most recent inquiry, so it sorts first
    const hamburg = screen.getAllByRole('row')[1]
    expect(within(hamburg).getByText('Hamburg Imports GmbH')).toBeInTheDocument()
    expect(within(hamburg).getByText('Shipper')).toHaveClass('ui-badge--info')
    expect(within(hamburg).getByText('Hamburg, DE')).toBeInTheDocument()
    expect(within(hamburg).getByText('Approved')).toBeInTheDocument()
    expect(within(hamburg).getByText('50,000')).toBeInTheDocument()
    expect(within(hamburg).getByText('Anna Weber')).toBeInTheDocument()
    expect(within(hamburg).getByText(/Logistics Manager/)).toBeInTheDocument()
    expect(within(hamburg).getByText('sales-test')).toBeInTheDocument()
    expect(within(hamburg).getByText('1 pending')).toHaveClass('ui-badge--warning')

    // Acme and Global both have no inquiries, so they keep clientList order (cli_id ascending)
    const acme = screen.getAllByRole('row')[2]
    expect(within(acme).getByText('Acme Exports Ltd')).toBeInTheDocument()
    expect(within(acme).getByText('Pending')).toBeInTheDocument()

    const global = screen.getAllByRole('row')[3]
    expect(within(global).getByText('Buyer')).toHaveClass('ui-badge--orange')
    expect(within(global).getByText('Pending')).toBeInTheDocument()

    expect(screen.queryByRole('button', { name: 'Preview portal' })).not.toBeInTheDocument()
  })

  it('shows the empty state across every column when there are no customers', () => {
    renderPage([])
    const cell = screen.getByText('No customers yet.').closest('td')
    expect(cell).toHaveAttribute('colspan', '10')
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
    expect(within(dialog).getByDisplayValue('Acme Exports Ltd')).toBeInTheDocument()

    await user.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    await waitFor(() => expect(edit).toHaveFocus())
    expect(onUpdateCustomer).not.toHaveBeenCalled()
  })

  it('sends only the six supported fields by client ID', async () => {
    const { user, onUpdateCustomer, onFlash } = renderPage()
    await user.click(screen.getByRole('button', { name: 'Edit customer Acme Exports Ltd' }))
    const dialog = within(await screen.findByRole('dialog'))
    const save = dialog.getByRole('button', { name: 'Save Changes' })
    expect(save).toBeDisabled()
    expect(dialog.getAllByRole('textbox')).toHaveLength(5)
    await user.type(dialog.getByLabelText('Customer name'), ' UK')
    await user.type(dialog.getByLabelText('VAT number'), ' VAT1 ')
    await user.type(dialog.getByLabelText('TIN'), '0012')
    await user.type(dialog.getByLabelText('Street address'), 'Main St')
    await user.type(dialog.getByLabelText('City'), 'Colombo')
    await user.click(dialog.getByRole('checkbox', { name: 'KYC completed' }))
    await user.dblClick(save)
    expect(onUpdateCustomer).toHaveBeenCalledTimes(1)
    expect(onUpdateCustomer).toHaveBeenCalledWith(1, {
      name: 'Acme Exports Ltd UK', vat_no: 'VAT1', tin: '0012',
      addr_street_ln: 'Main St', addr_city: 'Colombo', kyc_completed: true,
    })
    expect(onFlash).toHaveBeenCalledWith('Updated customer Acme Exports Ltd UK')
  })

  it('prefills the record and sends only changes including cleared values', async () => {
    const { user, onUpdateCustomer } = renderPage()
    await user.click(screen.getByRole('button', { name: 'Edit customer Hamburg Imports GmbH' }))
    const dialog = within(await screen.findByRole('dialog'))
    expect(dialog.getByLabelText('City')).toHaveValue('Hamburg')
    expect(dialog.getByRole('checkbox')).toBeChecked()
    await user.clear(dialog.getByLabelText('City'))
    await user.click(dialog.getByRole('checkbox'))
    await user.click(dialog.getByRole('button', { name: 'Save Changes' }))
    expect(onUpdateCustomer).toHaveBeenCalledWith(3, { addr_city: null, kyc_completed: false })
  })

  it('blocks blank names and discards edits on cancel', async () => {
    const { user, onUpdateCustomer } = renderPage()
    await user.click(screen.getByRole('button', { name: 'Edit customer Acme Exports Ltd' }))
    const dialog = within(await screen.findByRole('dialog'))
    await user.clear(dialog.getByLabelText('Customer name'))
    expect(dialog.getByRole('button', { name: 'Save Changes' })).toBeDisabled()
    await user.click(dialog.getByRole('button', { name: 'Cancel' }))
    expect(onUpdateCustomer).not.toHaveBeenCalled()
  })

  it('keeps edits available for retry on failure', async () => {
    const { user, onUpdateCustomer, onFlash } = renderPage()
    onUpdateCustomer.mockRejectedValueOnce(new Error('conflict'))
    await user.click(screen.getByRole('button', { name: 'Edit customer Acme Exports Ltd' }))
    const dialog = within(await screen.findByRole('dialog'))
    await user.type(dialog.getByLabelText('TIN'), '123')
    await user.click(dialog.getByRole('button', { name: 'Save Changes' }))
    expect(await dialog.findByRole('alert')).toHaveTextContent('Could not save')
    expect(dialog.getByLabelText('TIN')).toHaveValue('123')
    expect(onFlash).not.toHaveBeenCalled()
    await user.click(dialog.getByRole('button', { name: 'Save Changes' }))
    expect(onFlash).toHaveBeenCalledOnce()
  })
})

describe('Customers credit limit', () => {
  it('shows Hidden, not a dash, for a credit limit the server hid', () => {
    renderPage([makeClient({ cli_id: 3, name: 'Hamburg Imports GmbH', credit_limit: null, masked_fields: ['credit_limit'] })])
    const creditCell = within(screen.getAllByRole('row')[1]).getAllByRole('cell')[4]
    expect(creditCell).toHaveTextContent('Hidden')
  })
})

describe('Customers editing', () => {
  it('offers Edit Customer only to those who may edit customers', () => {
    renderPage(CLIENTS, false)
    expect(screen.getAllByRole('row').length).toBeGreaterThan(1)
    expect(screen.queryAllByRole('button', { name: /^Edit customer/ })).toEqual([])
  })
})

describe('Customer owners', () => {
  it('opens the Owners window for the row, even for someone who may not edit or assign', async () => {
    const { user } = renderPage(CLIENTS, false, { sales: false, cs: false })
    await user.click(screen.getByRole('button', { name: 'Owners of Hamburg Imports GmbH' }))
    const dialog = await screen.findByRole('dialog', { name: 'Owners · Hamburg Imports GmbH' })
    await waitFor(() => expect(api.apiListAssignments).toHaveBeenCalledWith(3))
    expect(await within(dialog).findByText('No sales owner yet.')).toBeInTheDocument()
    expect(within(dialog).queryByRole('button', { name: /^Add/ })).not.toBeInTheDocument()
  })

  it('passes the assignment rights into the window', async () => {
    const { user } = renderPage(CLIENTS, true, { sales: false, cs: true })
    await user.click(screen.getByRole('button', { name: 'Owners of Acme Exports Ltd' }))
    const dialog = await screen.findByRole('dialog', { name: 'Owners · Acme Exports Ltd' })
    expect(await within(dialog).findByRole('button', { name: 'Add CS owner' })).toBeInTheDocument()
    expect(within(dialog).queryByRole('button', { name: 'Add sales owner' })).not.toBeInTheDocument()
  })
})
