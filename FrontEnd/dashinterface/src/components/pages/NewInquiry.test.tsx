import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { I18nProvider } from 'react-aria-components'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { ClientRecord, LinerRecord } from '../../types'
import NewInquiry from './NewInquiry'

const api = vi.hoisted(() => ({ apiValidatePort: vi.fn(), apiGetLiners: vi.fn(), apiGetClientContacts: vi.fn() }))
vi.mock('../../api', async (importOriginal) => ({ ...(await importOriginal<typeof import('../../api')>()), ...api }))

type User = ReturnType<typeof userEvent.setup>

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

const LINERS = [{ lin_id: 2, name: 'MSC', scac: 'MSCU', is_on_intra: true, has_portal: false }] as LinerRecord[]

function renderForm(clientList: ClientRecord[] = []) {
  const onCreateInquiry = vi.fn().mockResolvedValue({})
  render(
    <I18nProvider locale="en-GB">
      <NewInquiry
        clientList={clientList}
        contactPersonList={[]}
        linerList={LINERS}
        hsCodes={[]}
        activeEmployee={{ id: 9, name: 'IT-AD' }}
        onCreateInquiry={onCreateInquiry}
        onFlash={vi.fn()}
        onGoBack={vi.fn()}
      />
    </I18nProvider>,
  )
  return { onCreateInquiry, user: userEvent.setup({ delay: null }) }
}

// Enter checks the port with the backend (mocked), which commits it
const typePort = async (user: User, name: 'Origin' | 'Destination', code: string) => {
  const input = screen.getByRole('combobox', { name })
  await user.clear(input)
  await user.type(input, `${code}{Enter}`)
  await waitFor(() => expect(input).toHaveValue(code))
  await user.keyboard('{Escape}')
}

beforeEach(() => {
  api.apiGetLiners.mockReset()
  api.apiGetClientContacts.mockReset().mockResolvedValue([])
  api.apiValidatePort.mockReset().mockImplementation(async (q: string) => ({
    status: 'valid', port: { port_code: q.toUpperCase(), port_name: q.toUpperCase(), country: '', country_code: '' },
  }))
})

describe('NewInquiry', () => {
  it('needs a customer, a contact person, an origin and a destination before it can be saved', async () => {
    const { user } = renderForm()
    const save = screen.getByRole('button', { name: 'Save Inquiry' })
    expect(save).toBeDisabled()
    await user.type(screen.getByRole('combobox', { name: 'Customer' }), 'Acme Exports')
    expect(save).toBeDisabled()
    await user.type(screen.getByRole('combobox', { name: 'Contact Person' }), 'John Doe')
    await user.keyboard('{Escape}')
    expect(save).toBeDisabled()
    await typePort(user, 'Origin', 'LKCMB')
    expect(save).toBeDisabled()
    await typePort(user, 'Destination', 'DEHAM')
    expect(save).toBeEnabled()
  })

  it('blocks a destination equal to the origin, with an error on the field', async () => {
    const { user } = renderForm()
    await user.type(screen.getByRole('combobox', { name: 'Customer' }), 'Acme Exports')
    await user.type(screen.getByRole('combobox', { name: 'Contact Person' }), 'John Doe')
    await user.keyboard('{Escape}')
    await typePort(user, 'Origin', 'LKCMB')
    await typePort(user, 'Destination', 'LKCMB')
    const destination = screen.getByRole('combobox', { name: 'Destination' })
    expect(screen.getByText('Destination must differ from origin.')).toBeInTheDocument()
    expect(destination).toHaveAttribute('aria-invalid', 'true')
    expect(destination).toHaveAccessibleDescription(/Destination must differ from origin\./)
    expect(screen.getByRole('button', { name: 'Save Inquiry' })).toBeDisabled()

    await typePort(user, 'Destination', 'DEHAM')
    expect(screen.queryByText('Destination must differ from origin.')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Save Inquiry' })).toBeEnabled()
  })

  it('saves the route and defaults the SBU to Ocean Exports, using the liners it is given', async () => {
    const { user, onCreateInquiry } = renderForm()
    expect(screen.getByRole('button', { name: /SBU/ })).toHaveTextContent('Ocean Exports')
    await user.type(screen.getByRole('combobox', { name: 'Customer' }), 'Acme Exports')
    await user.type(screen.getByRole('combobox', { name: 'Contact Person' }), 'John Doe')
    await user.keyboard('{Escape}')
    await typePort(user, 'Origin', 'LKCMB')
    await typePort(user, 'Destination', 'DEHAM')
    await user.click(screen.getByRole('button', { name: 'Save Inquiry' }))
    await waitFor(() => expect(onCreateInquiry).toHaveBeenCalledTimes(1))
    expect(onCreateInquiry.mock.calls[0][0]).toMatchObject({
      customer_name: 'Acme Exports', origin: 'LKCMB', destination: 'DEHAM', sbu: 'Ocean Exports',
    })
    // The liner list comes from the app, not a fetch of its own
    expect(api.apiGetLiners).not.toHaveBeenCalled()
  })

  it("reuses an existing client's contact instead of creating it again", async () => {
    api.apiGetClientContacts.mockResolvedValue([
      { cp_id: 70, name: 'Nimal Perera', email: null, whatsapp: null, wechat: null, cli_id: 5, client_name: 'Acme Exports' },
    ])
    const { user, onCreateInquiry } = renderForm([makeClient({ cli_id: 5, name: 'Acme Exports', kyc_completed: true })])
    await user.type(screen.getByRole('combobox', { name: 'Customer' }), 'Acme Exports')
    await user.keyboard('{Escape}')
    await waitFor(() => expect(api.apiGetClientContacts).toHaveBeenCalledWith({ cli_id: 5, name: 'Acme Exports' }))
    await user.type(screen.getByRole('combobox', { name: 'Contact Person' }), 'nimal perera')
    await user.keyboard('{Escape}')
    await typePort(user, 'Origin', 'LKCMB')
    await typePort(user, 'Destination', 'DEHAM')
    await user.click(screen.getByRole('button', { name: 'Save Inquiry' }))
    await waitFor(() => expect(onCreateInquiry).toHaveBeenCalledTimes(1))
    expect(onCreateInquiry.mock.calls[0][0]).toMatchObject({ cli_id: 5, cpid: 70, contact_person: undefined })
  })

  it("does not reuse a client's nameless contact when a different contact person is typed", async () => {
    api.apiGetClientContacts.mockResolvedValue([
      { cp_id: 71, name: null, email: null, whatsapp: null, wechat: null, cli_id: 5, client_name: 'Acme Exports' },
    ])
    const { user, onCreateInquiry } = renderForm([makeClient({ cli_id: 5, name: 'Acme Exports', kyc_completed: true })])
    await user.type(screen.getByRole('combobox', { name: 'Customer' }), 'Acme Exports')
    await user.keyboard('{Escape}')
    await waitFor(() => expect(api.apiGetClientContacts).toHaveBeenCalled())
    await user.type(screen.getByRole('combobox', { name: 'Contact Person' }), 'New Person')
    await user.keyboard('{Escape}')
    await typePort(user, 'Origin', 'LKCMB')
    await typePort(user, 'Destination', 'DEHAM')
    await user.click(screen.getByRole('button', { name: 'Save Inquiry' }))
    await waitFor(() => expect(onCreateInquiry).toHaveBeenCalledTimes(1))
    expect(onCreateInquiry.mock.calls[0][0]).toMatchObject({ cli_id: 5, contact_person: 'New Person' })
    expect(onCreateInquiry.mock.calls[0][0].cpid).toBeUndefined()
  })

  it('saves the contact as new when the client contacts cannot be loaded', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    api.apiGetClientContacts.mockRejectedValue(new Error('down'))
    const { user, onCreateInquiry } = renderForm([makeClient({ cli_id: 5, name: 'Acme Exports', kyc_completed: true })])
    await user.type(screen.getByRole('combobox', { name: 'Customer' }), 'Acme Exports')
    await user.keyboard('{Escape}')
    await user.type(screen.getByRole('combobox', { name: 'Contact Person' }), 'Nimal Perera')
    await user.keyboard('{Escape}')
    await typePort(user, 'Origin', 'LKCMB')
    await typePort(user, 'Destination', 'DEHAM')
    await user.click(screen.getByRole('button', { name: 'Save Inquiry' }))
    await waitFor(() => expect(onCreateInquiry).toHaveBeenCalledTimes(1))
    expect(onCreateInquiry.mock.calls[0][0]).toMatchObject({ cli_id: 5, contact_person: 'Nimal Perera' })
    expect(onCreateInquiry.mock.calls[0][0].cpid).toBeUndefined()
  })
})
