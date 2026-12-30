import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { I18nProvider } from 'react-aria-components'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { ClientRecord } from '../../types'
import RfqNew from './RfqNew'

const api = vi.hoisted(() => ({ apiCreateRfq: vi.fn(), apiPreviewRfq: vi.fn() }))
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
const CLIENTS = [makeClient({ cli_id: 11, name: 'Hayleys PLC', addr_city: 'Colombo' }), makeClient({ cli_id: 12, name: 'Brandix' })]
const PREVIEW = {
  destination: 'DEHAM', unknown_count: 1, skipped: [{ row: 9, reason: 'blank' }],
  rows: [
    { row: 2, origin: 'Colombo', origin_code: 'LKCMB', destination: 'Rotterdam', destination_code: 'NLRTM' },
    { row: 3, origin: 'Atlantis', origin_code: '', destination: '', destination_code: '' },
  ],
}
const FILE = new File(['x'], 'tender.xlsx')

function renderPage() {
  const onFlash = vi.fn(), onGoBack = vi.fn()
  const { container } = render(
    <I18nProvider locale="en-GB"><RfqNew clientList={CLIENTS} onFlash={onFlash} onGoBack={onGoBack} /></I18nProvider>,
  )
  const fileInput = container.querySelector<HTMLInputElement>('input[type=file]')!
  return { user: userEvent.setup({ delay: null }), onFlash, onGoBack, fileInput }
}

const route = (n: number) => within(screen.getByRole('group', { name: `Route ${n}` }))
const values = (n: number) => [
  (route(n).getByRole('combobox', { name: 'Origin' }) as HTMLInputElement).value,
  (route(n).getByRole('combobox', { name: 'Destination' }) as HTMLInputElement).value,
  route(n).getByRole('button', { name: /Container/ }).textContent,
  (route(n).getByRole('spinbutton', { name: 'Qty' }) as HTMLInputElement).value,
]

beforeEach(() => { api.apiCreateRfq.mockReset(); api.apiPreviewRfq.mockReset() })

describe('New RFQ upload', () => {
  it('takes one Excel file, fills the routes and reports what it found', async () => {
    let resolve!: (v: typeof PREVIEW) => void
    api.apiPreviewRfq.mockReturnValue(new Promise(r => { resolve = r }))
    const { user, onFlash, fileInput } = renderPage()
    expect(fileInput.accept).toBe('.xlsx,.xls')
    expect(fileInput.multiple).toBe(false)
    const choose = screen.getByRole('button', { name: 'Choose file' })
    expect(choose).toHaveAccessibleDescription('Upload tender spreadsheet')

    await user.upload(fileInput, FILE)
    expect(api.apiPreviewRfq).toHaveBeenCalledExactlyOnceWith(FILE)
    expect(screen.getByText('Reading…')).toBeInTheDocument()
    expect(choose).toBeDisabled()

    resolve(PREVIEW)
    const note = '2 routes loaded · 1 unrecognised port code(s) · 1 row(s) skipped'
    expect(await screen.findByText(note)).toBeInTheDocument()
    expect(onFlash).toHaveBeenLastCalledWith(note)
    expect(choose).toBeEnabled()
    expect(values(1)).toEqual(['LKCMB', 'NLRTM', '40 HC', '1'])
    expect(values(2)).toEqual(['Atlantis', 'DEHAM', '40 HC', '1'])
    expect(api.apiCreateRfq).not.toHaveBeenCalled()
  })

  it('keeps the routes when the file has none or cannot be read', async () => {
    api.apiPreviewRfq.mockResolvedValueOnce({ destination: null, rows: [], skipped: [], unknown_count: 0 })
    const { user, onFlash, fileInput } = renderPage()
    await user.upload(fileInput, FILE)
    await waitFor(() => expect(onFlash).toHaveBeenLastCalledWith('No routes found in that file'))
    api.apiPreviewRfq.mockRejectedValueOnce(new Error('bad sheet'))
    await user.upload(fileInput, new File(['y'], 'other.xlsx'))
    await waitFor(() => expect(onFlash).toHaveBeenLastCalledWith('Could not read the file: bad sheet'))
    expect(screen.getByText('Routes (1)')).toBeInTheDocument()
  })
})

describe('New RFQ form', () => {
  it('explains what is missing and sends nothing', async () => {
    const { user, onFlash } = renderPage()
    await user.click(screen.getByRole('button', { name: 'Create RFQ (1 routes)' }))
    expect(onFlash).toHaveBeenLastCalledWith('Please fix 4 field(s)')
    expect(screen.getByText('Pick an existing customer from the list')).toBeInTheDocument()
    expect(screen.getByRole('textbox', { name: /Contact Person/ })).toHaveAccessibleDescription('Contact person is required')
    expect(route(1).getAllByText('Required')).toHaveLength(2)
    expect(api.apiCreateRfq).not.toHaveBeenCalled()
    const customer = screen.getByRole('combobox', { name: 'Customer' })
    expect(customer).toBeInvalid()
    expect(customer).toHaveAccessibleDescription('Pick an existing customer from the list')
    for (const name of ['Origin', 'Destination']) {
      expect(route(1).getByRole('combobox', { name })).toBeInvalid()
      expect(route(1).getByRole('combobox', { name })).toHaveAccessibleDescription('Required')
    }
    expect(route(1).getByRole('spinbutton', { name: 'Qty' })).toBeValid()
  })

  it('rejects a route that is not a port code and one that repeats the origin', async () => {
    api.apiPreviewRfq.mockResolvedValue({ ...PREVIEW, rows: [PREVIEW.rows[1], { ...PREVIEW.rows[0], destination_code: 'LKCMB' }] })
    const { user, fileInput } = renderPage()
    await user.upload(fileInput, FILE)
    await screen.findByText('Routes (2)')
    await user.click(screen.getByRole('button', { name: 'Create RFQ (2 routes)' }))
    expect(route(1).getByText('"Atlantis" is not a port code - pick one')).toBeInTheDocument()
    expect(route(2).getByText('Same as origin')).toBeInTheDocument()
  })

  it('marks the starred fields as required', () => {
    renderPage()
    expect(screen.getByRole('combobox', { name: 'Customer' })).toBeRequired()
    expect(screen.getByRole('textbox', { name: 'Contact Person' })).toBeRequired()
    expect(screen.getByRole('textbox', { name: 'Contact Email' })).not.toBeRequired()
    expect(screen.getByRole('combobox', { name: 'Customer' })).toBeValid()
  })

  it('marks a known customer as found, ignoring case', async () => {
    const { user } = renderPage()
    const customer = screen.getByRole('combobox', { name: /Customer/ })
    await user.type(customer, 'hayleys')
    expect(screen.queryByText('✓ found')).not.toBeInTheDocument()
    await user.type(customer, ' plc')
    expect(screen.getByText('✓ found')).toBeInTheDocument()
  })

  it('adds routes with the first origin, removes them, and keeps the last one', async () => {
    api.apiPreviewRfq.mockResolvedValue({ ...PREVIEW, rows: [PREVIEW.rows[0]] })
    const { user, fileInput } = renderPage()
    expect(screen.getByRole('button', { name: 'Remove route 1' })).toBeDisabled()
    await user.upload(fileInput, FILE)
    await screen.findByText(/routes loaded/)
    await user.click(screen.getByRole('button', { name: 'Add route' }))
    expect(values(2)).toEqual(['LKCMB', '', '40 HC', '1'])
    await user.click(screen.getByRole('button', { name: 'Remove route 1' }))
    expect(screen.getByText('Routes (1)')).toBeInTheDocument()
    expect(values(1)).toEqual(['LKCMB', '', '40 HC', '1'])
  })

  it('copies the origin and the destination to every route and creates the RFQ', async () => {
    api.apiPreviewRfq.mockResolvedValue(PREVIEW)
    api.apiCreateRfq.mockResolvedValue({ rfq_ref: 7, line_count: 2 })
    const { user, onFlash, onGoBack, fileInput } = renderPage()
    await user.upload(fileInput, FILE)
    await screen.findByText('Routes (2)')
    await user.click(screen.getByRole('button', { name: 'Copy origin to all' }))
    await user.click(screen.getByRole('button', { name: 'Apply to all' }))

    await user.click(route(2).getByRole('button', { name: /Container/ }))
    await user.click(screen.getByRole('option', { name: '20 Reefer' }))
    const qty = route(2).getByRole('spinbutton', { name: 'Qty' })
    await user.clear(qty)
    expect(qty).toHaveValue(1)
    await user.type(qty, '4')
    expect(values(2)).toEqual(['LKCMB', 'DEHAM', '20 Reefer', '14'])

    await user.type(screen.getByRole('textbox', { name: /Contact Person/ }), ' John Silva ')
    await user.type(screen.getByRole('textbox', { name: 'Contact Email' }), ' john@acme.com ')
    await user.type(screen.getByRole('combobox', { name: /Customer/ }), 'hayleys plc{Escape}')
    await user.click(screen.getByRole('button', { name: 'Create RFQ (2 routes)' }))

    const line = (container_type: string, qty: number) => ({
      inquiry: { origin: 'LKCMB', service_mode: 'PORT_TO_PORT' },
      commodities: [{ com_type: 'General' }],
      containers: [{ commodity_index: 0, container_type, qty, destination: 'DEHAM' }],
    })
    expect(api.apiCreateRfq).toHaveBeenCalledExactlyOnceWith({
      cli_id: 11, contact: { name: 'John Silva', email: 'john@acme.com' }, lines: [line('40HC', 1), line('20RF', 14)],
    })
    await waitFor(() => expect(onGoBack).toHaveBeenCalledOnce())
    expect(onFlash).toHaveBeenLastCalledWith('RFQ-7 created - 2 routes')
  })

  it('stays on the page when the create fails and blocks a second click while saving', async () => {
    api.apiPreviewRfq.mockResolvedValue({ ...PREVIEW, rows: [PREVIEW.rows[0]] })
    let reject!: (e: Error) => void
    api.apiCreateRfq.mockReturnValue(new Promise((_, r) => { reject = r }))
    const { user, onFlash, onGoBack, fileInput } = renderPage()
    await user.upload(fileInput, FILE)
    await screen.findByText(/routes loaded/)
    await user.type(screen.getByRole('textbox', { name: /Contact Person/ }), 'Jo')
    await user.type(screen.getByRole('combobox', { name: /Customer/ }), 'brandix{Escape}')
    await user.click(screen.getByRole('button', { name: 'Create RFQ (1 routes)' }))
    const saving = screen.getByRole('button', { name: 'Creating…' })
    expect(saving).toBeDisabled()
    await user.click(saving)
    reject(new Error('down'))
    expect(await screen.findByRole('button', { name: 'Create RFQ (1 routes)' })).toBeEnabled()
    expect(api.apiCreateRfq).toHaveBeenCalledOnce()
    expect(api.apiCreateRfq.mock.calls[0][0].contact).toEqual({ name: 'Jo', email: undefined })
    expect(onFlash).toHaveBeenLastCalledWith('Failed: down')
    expect(onGoBack).not.toHaveBeenCalled()
  })

  it('goes back on Cancel', async () => {
    const { user, onGoBack } = renderPage()
    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(onGoBack).toHaveBeenCalledOnce()
  })
})
