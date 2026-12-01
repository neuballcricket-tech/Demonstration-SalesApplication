import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { I18nProvider } from 'react-aria-components'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { RoleContext, type RoleContextValue } from '../../RoleContext'
import type { Customer, UserRole } from '../../types'
import ChatAssistant from './ChatAssistant'

vi.mock('../../api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../api')>()),
  apiGetLiners: vi.fn().mockResolvedValue([]),
}))

// A stand-in for the browser WebSocket, so the real useWebSocket hook runs against it
class FakeSocket {
  static OPEN = 1
  static instances: FakeSocket[] = []
  static online = true
  readyState = 0
  sent: string[] = []
  onopen: (() => void) | null = null
  onmessage: ((e: { data: string }) => void) | null = null
  onclose: (() => void) | null = null
  onerror: (() => void) | null = null
  url: string
  constructor(url: string) {
    this.url = url
    FakeSocket.instances.push(this)
    if (FakeSocket.online) queueMicrotask(() => { this.readyState = FakeSocket.OPEN; this.onopen?.() })
  }
  send(text: string) { this.sent.push(text) }
  close() { this.readyState = 3 }
  reply(data: string) { act(() => this.onmessage?.({ data })) }
}
const socket = () => FakeSocket.instances[FakeSocket.instances.length - 1]
// Punctuation the AI service may send, which the thread normalises for display
const DASH = String.fromCharCode(0x2014)
const PREFIX = '[ROLE: Admin (All Access) | User: IT-AD] '

const customer = (id: string, name: string): Customer => ({
  id, name, location: '', tier: 'Regular', payment_terms: 'Pay Upfront', blacklisted: false, credit_hold: false, min_margin_pct: 0,
})
const CUSTOMERS = [customer('1', 'Acme Exports Ltd'), customer('2', 'Global Trading Co'), customer('3', 'Acme Exports Ltd')]

const roleFor = (activeRole: UserRole) => ({
  activeEmployee: { id: 9, name: 'IT-AD', role: activeRole },
  activeRole,
  hasPermission: () => true,
  canAccessPage: () => true,
} as unknown as RoleContextValue)

async function renderPage(role: UserRole = 'Admin') {
  const onRefreshData = vi.fn()
  render(
    <I18nProvider locale="en-GB">
      <RoleContext.Provider value={roleFor(role)}>
        <ChatAssistant inquiries={[]} customers={CUSTOMERS} onRefreshData={onRefreshData} />
      </RoleContext.Provider>
    </I18nProvider>,
  )
  if (FakeSocket.online) await screen.findByText('AI online')
  return { user: userEvent.setup({ delay: null }), onRefreshData }
}

beforeEach(() => {
  localStorage.clear()
  FakeSocket.instances = []
  FakeSocket.online = true
  vi.stubGlobal('WebSocket', FakeSocket)
  if (!Element.prototype.scrollTo) Element.prototype.scrollTo = () => {}
})
afterEach(() => vi.unstubAllGlobals())

describe('Command Center thread and composer', () => {
  it('sends a typed message on Enter with the role prefix, clears the composer and shows the reply', async () => {
    const { user, onRefreshData } = await renderPage()
    const composer = screen.getByRole('textbox', { name: 'Message' })
    const send = screen.getByRole('button', { name: 'Send' })
    expect(send).toBeDisabled()

    await user.type(composer, 'Show me pending inquiries')
    expect(send).toBeEnabled()
    await user.keyboard('{Enter}')

    expect(socket().sent).toEqual([PREFIX + 'Show me pending inquiries'])
    expect(composer).toHaveValue('')
    expect(composer).toHaveFocus()
    expect(screen.getByText('Show me pending inquiries')).toBeInTheDocument()
    expect(screen.getByText('Thinking...')).toBeInTheDocument()
    expect(screen.getByText('AI thinking...')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Waiting...' })).toBeDisabled()

    socket().reply('Found 3 pending inquiries.')
    expect(await screen.findByText('Found 3 pending inquiries.')).toBeInTheDocument()
    expect(screen.queryByText('Thinking...')).not.toBeInTheDocument()
    expect(onRefreshData).toHaveBeenCalledTimes(1)
  })

  it('inserts a new line on Shift+Enter, ignores blank drafts, and keeps focus in the composer after a Send click', async () => {
    const { user } = await renderPage()
    const composer = screen.getByRole('textbox', { name: 'Message' })

    await user.type(composer, '   ')
    await user.keyboard('{Enter}')
    expect(socket().sent).toEqual([])

    await user.clear(composer)
    await user.type(composer, 'line one{Shift>}{Enter}{/Shift}line two')
    expect(composer).toHaveValue('line one\nline two')
    expect(socket().sent).toEqual([])

    await user.click(screen.getByRole('button', { name: 'Send' }))
    expect(socket().sent).toEqual([PREFIX + 'line one\nline two'])
    expect(composer).toHaveValue('')
    expect(composer).toHaveFocus()
  })

  it('normalises message punctuation for display only', async () => {
    const { user } = await renderPage()
    // The seeded greeting already uses a plain hyphen
    expect(screen.getByText(/^Hi - I'm an AI assistant/)).toBeInTheDocument()

    await user.type(composer(), 'Hello{Enter}')
    socket().reply(`Hi ${DASH} I can help.\nSecond line ${DASH} done.`)

    const bubble = await screen.findByText(/^Hi - I can help\./)
    expect(bubble.textContent).toBe('Hi - I can help.\nSecond line - done.')
    expect(document.body.textContent).not.toContain(DASH)
    // What is stored keeps the original text
    const stored = JSON.parse(localStorage.getItem('mvp-demo:chat-messages')!) as { content: string }[]
    expect(stored[stored.length - 1].content).toBe(`Hi ${DASH} I can help.\nSecond line ${DASH} done.`)
  })

  it('shows the offline badge and an offline reply without sending anything', async () => {
    FakeSocket.online = false
    const { user } = await renderPage()
    expect(screen.getByText('AI offline')).toBeInTheDocument()

    await user.type(composer(), 'Are you there?{Enter}')
    expect(screen.getByText('AI assistant is offline. Please make sure the backend server is running.')).toBeInTheDocument()
    expect(socket().sent).toEqual([])
  })

  it('shows a failed reply when the socket closes mid-request', async () => {
    const { user } = await renderPage()
    await user.type(composer(), 'Hello{Enter}')
    act(() => socket().onclose?.())
    expect(await screen.findByText("The AI assistant didn't respond. Please try again.")).toBeInTheDocument()
  })

  it('locks the commands a role may not use', async () => {
    await renderPage('Finance')
    expect(screen.getByRole('button', { name: '/new customer' })).toBeDisabled()
    expect(screen.getByRole('button', { name: '/new customer' })).toHaveAttribute('title', 'Restricted - requires different role')
    expect(screen.getByRole('button', { name: '/lookup' })).toBeEnabled()
    expect(screen.getByRole('button', { name: '/lookup' })).toHaveAttribute('title', 'Look up customer or inquiry')
  })
})

function composer() {
  return screen.getByRole('textbox', { name: 'Message' })
}

type User = ReturnType<typeof userEvent.setup>
const form = () => screen.getByRole('region', { name: /form$/ })
const open = (user: User, cmd: string) => user.click(screen.getByRole('button', { name: cmd }))
const pick = async (user: User, label: string, option: string, nth = 0) => {
  await user.click(within(form()).getAllByRole('button', { name: new RegExp(` ${label.replace(/[/()]/g, '\\$&')}$`) })[nth])
  await user.click(screen.getByRole('option', { name: option }))
}
const field = (name: string, nth = 0) =>
  within(form()).getAllByLabelText(new RegExp(`^${name.replace(/[/()]/g, '\\$&')}`))[nth]
const typeIn = (user: User, name: string, text: string, nth = 0) => user.type(field(name, nth), text)
// For long text: every typed character re-renders the whole form
const pasteIn = async (user: User, name: string, text: string) => {
  await user.click(field(name))
  await user.paste(text)
}
const submit = async (user: User) => {
  await user.click(within(form()).getByRole('button', { name: 'Send to AI' }))
  const sent = socket().sent.slice()
  socket().reply('Done.')
  return sent
}

describe('Command Center quick-command forms', () => {
  it('/new customer sends every field, the empty channel can be picked again, and focus returns to the composer', async () => {
    const { user } = await renderPage()
    await open(user, '/new customer')
    const name = within(form()).getByRole('textbox', { name: 'Customer Name' })
    expect(name).toHaveFocus()
    await user.type(name, 'Acme')
    expect(within(form()).getByRole('status')).toHaveTextContent('Possible duplicates detected')
    await user.clear(name)
    await user.type(name, 'TEST Chat Co')
    await pick(user, 'Customer Type', 'Agent')
    await typeIn(user, 'Contact Person', 'Jane Roe')
    await pick(user, 'Contact Channel', 'WhatsApp')
    await typeIn(user, 'WhatsApp Number', '+94 77 000 0000')
    await typeIn(user, 'Location', 'Galle, Sri Lanka')
    await pick(user, 'Tier', 'Key Account')
    await pick(user, 'Payment Terms', '30-Day Credit')

    expect(await submit(user)).toEqual([PREFIX + '[CMD /new customer] name=TEST Chat Co | location=Galle, Sri Lanka | tier=Key Account | payment_terms=30-Day Credit | customer_type=Agent | contact_person=Jane Roe | contact_channel=WhatsApp | contact_channel_value=+94 77 000 0000'])
    expect(screen.queryByRole('region', { name: /form$/ })).not.toBeInTheDocument()
    expect(composer()).toHaveFocus()

    await open(user, '/new customer')
    await user.type(within(form()).getByRole('textbox', { name: 'Customer Name' }), 'TEST Min Co')
    await pick(user, 'Contact Channel', 'Email')
    expect(within(form()).getByRole('textbox', { name: 'Email Address' })).toBeInTheDocument()
    await pick(user, 'Contact Channel', '- None -')
    expect(within(form()).queryByRole('textbox', { name: 'Email Address' })).not.toBeInTheDocument()
    expect((await submit(user)).slice(-1)).toEqual([PREFIX + '[CMD /new customer] name=TEST Min Co | location=Colombo, Sri Lanka | tier=Regular | payment_terms=Pay Upfront | customer_type=Shipper | contact_person= | contact_channel= | contact_channel_value='])
  })

  it('/new inquiry picks a customer from de-duplicated suggestions and sends both containers', async () => {
    const { user } = await renderPage()
    await open(user, '/new inquiry')
    const customer = within(form()).getByRole('combobox', { name: 'Customer Name' })
    expect(customer).toHaveFocus()
    await user.type(customer, 'acm')
    expect(screen.getAllByRole('option').map(o => o.textContent)).toEqual(['Acme Exports Ltd'])
    await user.click(screen.getByRole('option', { name: 'Acme Exports Ltd' }))
    await pasteIn(user, 'Contact Person', 'Ravi Perera')
    await pasteIn(user, 'Request / Description', '2x 40HC Colombo to Hamburg - garments')
    await pasteIn(user, 'Origin', 'Colombo/Sri Lanka')
    await pick(user, 'Priority', 'High')
    await pick(user, 'Channel', 'WhatsApp')
    await pasteIn(user, 'WhatsApp Number', '+94 77 123 4567')
    await pick(user, 'SBU', 'Ocean Imports')
    await pick(user, 'Delivery Type', 'Door to Door')
    await pasteIn(user, 'Remarks', 'Handle with care')
    await pick(user, 'Commodity Type', 'Textiles and textile articles')
    await pasteIn(user, 'Commodity Name', 'Cotton T-shirts')
    await pasteIn(user, 'Destination', 'Hamburg/Germany')
    await pick(user, 'Container Type', '40HC')
    const qty = within(form()).getByRole('spinbutton', { name: 'Qty' })
    // Replace the 1 (clearing the field snaps it back to 1, as before)
    await user.type(qty, '2', { initialSelectionStart: 0, initialSelectionEnd: 1 })
    await typeIn(user, 'Weight (kg)', '18000')
    await pick(user, 'FCL / LCL', 'LCL')
    await typeIn(user, 'Zip Code', '20095')
    await typeIn(user, 'Free Time (days)', '14')

    // A third container is added and removed again; the second copies the first's commodity and destination
    await user.click(within(form()).getByRole('button', { name: 'Add Container' }))
    await user.click(within(form()).getByRole('button', { name: 'Add Container' }))
    await user.click(within(form()).getByRole('button', { name: 'Remove container 3' }))
    expect(within(form()).queryByRole('button', { name: 'Remove container 3' })).not.toBeInTheDocument()
    const qty2 = within(form()).getAllByRole('spinbutton', { name: 'Qty' })[1]
    await user.type(qty2, '3', { initialSelectionStart: 0, initialSelectionEnd: 1 })
    await pick(user, 'Container Type', '20GP', 1)

    expect(await submit(user)).toEqual([PREFIX + '[CMD /new inquiry] customer=Acme Exports Ltd | request=2x 40HC Colombo to Hamburg - garments | origin=Colombo/Sri Lanka | channel=WhatsApp | sbu=Ocean Imports | delivery_type=door-to-door | priority=High | contact_person=Ravi Perera | contact_channel_id=+94 77 123 4567 | preferred_liners= | remark=Handle with care | container_1=[type=40HC, qty=2, weight=18000, commodity_type=Textiles and textile articles, commodity_name=Cotton T-shirts, destination=Hamburg/Germany, fcl_lcl=LCL, zip_code=20095, door_agents=, free_time=14] | container_2=[type=20GP, qty=3, weight=, commodity_type=Textiles and textile articles, commodity_name=Cotton T-shirts, destination=Hamburg/Germany, fcl_lcl=FCL, zip_code=, door_agents=, free_time=]'])
  })

  it('/follow up toggles the checkbox with Space, and /new task sends a typed date and a custom customer', async () => {
    const { user } = await renderPage()
    await open(user, '/follow up')
    await user.keyboard('Global Trading Co')
    await typeIn(user, 'Follow-up Note', 'Called.{Shift>}{Enter}{/Shift}Second line.')
    within(form()).getByRole('checkbox', { name: 'Mark inquiry as complete' }).focus()
    await user.keyboard(' ')
    expect(within(form()).getByRole('checkbox', { name: 'Mark inquiry as complete' })).toBeChecked()
    expect(await submit(user)).toEqual([PREFIX + '[CMD /follow up] customer=Global Trading Co | note=Called.\nSecond line. | mark_complete=true'])

    await open(user, '/new task')
    await user.keyboard('TEST Custom Customer')
    await typeIn(user, 'Task Description', 'Send quotation')
    await user.click(within(screen.getByRole('group', { name: 'Due Date' })).getAllByRole('spinbutton')[0])
    await user.keyboard('15122026')
    expect((await submit(user)).slice(-1)).toEqual([PREFIX + '[CMD /new task] customer=TEST Custom Customer | task=Send quotation | due_date=2026-12-15'])
  })

  it('sends the Select choices of /blacklist, /credit hold and /change tier', async () => {
    const { user } = await renderPage()
    const cases: Array<[string, string, string, string, string]> = [
      ['/blacklist', 'Pacific Freight Inc', 'Action', 'Remove from Blacklist', '[CMD /blacklist] customer=Pacific Freight Inc | action=remove'],
      ['/credit hold', 'Tokyo Container Corp', 'Action', 'Clear Credit Hold', '[CMD /credit hold] customer=Tokyo Container Corp | action=remove'],
      ['/change tier', 'Dubai Trade Hub FZE', 'New Tier', 'Walk-in', '[CMD /change tier] customer=Dubai Trade Hub FZE | tier=Walk-in'],
    ]
    for (const [cmd, customer, label, option, expected] of cases) {
      await open(user, cmd)
      await user.keyboard(customer)
      await pick(user, label, option)
      expect((await submit(user)).slice(-1)).toEqual([PREFIX + expected])
    }
  })

  it('sends /new booking, /confirm booking, /release booking, /quote, /lookup and /complete', async () => {
    const { user } = await renderPage()
    await open(user, '/new booking')
    await user.keyboard('Lanka Clearing Services')
    await typeIn(user, 'Quote ID', 'QUO-501')
    await typeIn(user, 'Shipping Line', 'Maersk')
    const type = within(form()).getByRole('textbox', { name: 'Container Type' })
    await user.clear(type)
    await user.type(type, "40'HC")
    const quantity = within(form()).getByRole('spinbutton', { name: 'Quantity' })
    await user.clear(quantity)
    await user.type(quantity, '2')
    await user.click(within(form()).getByRole('checkbox', { name: 'Urgent - book directly with liner (skip Procurement)' }))
    expect((await submit(user)).slice(-1)).toEqual([PREFIX + "[CMD /new booking] customer=Lanka Clearing Services | quote_id=QUO-501 | shipping_line=Maersk | container_type=40'HC | quantity=2 | is_urgent=true"])

    await open(user, '/confirm booking')
    await user.keyboard('BKG-901')
    await typeIn(user, 'Vessel Name', 'Ever Given')
    await typeIn(user, 'Voyage Number', 'VOY-2026-042')
    expect((await submit(user)).slice(-1)).toEqual([PREFIX + '[CMD /confirm booking] booking_id=BKG-901 | vessel_name=Ever Given | voyage_number=VOY-2026-042'])

    await open(user, '/release booking')
    await user.keyboard('BKG-902')
    await typeIn(user, 'Instructions / Note', 'Collect by May 20')
    expect((await submit(user)).slice(-1)).toEqual([PREFIX + '[CMD /release booking] booking_id=BKG-902 | note=Collect by May 20'])

    await open(user, '/quote')
    await user.keyboard('Hamburg Imports GmbH')
    expect((await submit(user)).slice(-1)).toEqual([PREFIX + '[CMD /quote] customer=Hamburg Imports GmbH'])

    await open(user, '/lookup')
    await user.keyboard('INQ-1041')
    expect((await submit(user)).slice(-1)).toEqual([PREFIX + '[CMD /lookup] query=INQ-1041'])

    await open(user, '/complete')
    await user.keyboard('Oceanic Transport Pty')
    await typeIn(user, 'Note (optional)', 'Booking confirmed')
    expect((await submit(user)).slice(-1)).toEqual([PREFIX + '[CMD /complete] customer=Oceanic Transport Pty | note=Booking confirmed'])
  })

  it('sends nothing while a required field is empty, and Cancel or Close closes the form without sending', async () => {
    const { user } = await renderPage()
    await open(user, '/new booking')
    await user.keyboard('Lanka Clearing Services')
    await user.click(within(form()).getByRole('button', { name: 'Send to AI' }))
    expect(socket().sent).toEqual([])
    expect(form()).toBeInTheDocument()

    await user.click(within(form()).getByRole('button', { name: 'Cancel' }))
    expect(screen.queryByRole('region', { name: /form$/ })).not.toBeInTheDocument()
    expect(composer()).toHaveFocus()

    await open(user, '/lookup')
    await user.keyboard('typed but closed')
    await user.click(within(form()).getByRole('button', { name: 'Close form' }))
    expect(screen.queryByRole('region', { name: /form$/ })).not.toBeInTheDocument()
    expect(composer()).toHaveFocus()
    expect(socket().sent).toEqual([])

    // Reopening starts from a clean form
    await open(user, '/lookup')
    expect(within(form()).getByRole('textbox', { name: 'Search Query' })).toHaveValue('')
  })
})
