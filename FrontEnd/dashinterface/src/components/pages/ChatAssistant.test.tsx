import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { I18nProvider } from 'react-aria-components'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { RoleContext, type RoleContextValue } from '../../RoleContext'
import type { AssistantAction, AssistantCapabilities } from '../../api/assistant'
import { setSessionBearerToken } from '../../api/client'
import type { Customer, LinerRecord, UserRole } from '../../types'
import ChatAssistant from './ChatAssistant'

// Punctuation the AI service may send, which the thread normalises for display
const DASH = String.fromCharCode(0x2014)

const customer = (id: string, name: string): Customer => ({
  id, name, location: '', tier: 'Regular', payment_terms: 'Pay Upfront', blacklisted: false, credit_hold: false, min_margin_pct: 0,
})
const CUSTOMERS = [customer('1', 'Acme Exports Ltd'), customer('2', 'Global Trading Co'), customer('3', 'Acme Exports Ltd')]
const LINERS: LinerRecord[] = [{ lin_id: 4, name: 'MSC', scac: 'MSCU', is_on_intra: true, has_portal: false }]

const CAPS: AssistantCapabilities = {
  roles: ['sales'],
  permissions: ['inquiry.create', 'lookup.read'],
  tools: [
    { name: 'find_customers', label: 'Find customers', kind: 'read', description: '' },
    { name: 'create_inquiry', label: 'New inquiry', kind: 'write', description: '' },
  ],
  commands: ['new_inquiry', 'find_customer', 'find_inquiry', 'find_rates'],
  unavailable_modules: [],
}

const action = (over: Partial<AssistantAction> = {}): AssistantAction => ({
  action_id: 5,
  conv_id: 7,
  tool_name: 'create_inquiry',
  args: {},
  preview: { title: 'New inquiry', fields: [{ label: 'Customer', value: 'Acme Exports Ltd' }, { label: 'Containers', value: ['2x 40HC to DEHAM'] }], note: 'Saved only when you confirm.' },
  status: 'proposed',
  result: null,
  error: null,
  expires_at: '2026-12-14T10:15:00Z',
  ...over,
})

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
const sse = (...events: [string, unknown][]) => events.map(([event, data]) => `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`).join('')

type Handler = (body: unknown, init: RequestInit, url: URL) => Response | Promise<Response>
const routeOf = (url: string, init?: RequestInit) => `${init?.method ?? 'GET'} ${new URL(url, 'http://localhost').pathname.replace(/^\/api/, '')}`
/** A fake backend: "METHOD /path" -> handler. An unlisted call fails. */
function stubBackend(routes: Record<string, Handler>) {
  const fetchMock = vi.fn(async (url: string, init: RequestInit = {}) => {
    const handler = routes[routeOf(url, init)]
    if (!handler) throw new Error(`unexpected call ${routeOf(url, init)}`)
    return handler(init.body ? JSON.parse(String(init.body)) : undefined, init, new URL(url, 'http://localhost'))
  })
  vi.stubGlobal('fetch', fetchMock)
  const calls = (route: string) => fetchMock.mock.calls
    .filter(([url, init]) => routeOf(url, init) === route)
    .map(([, init]) => init?.body ? JSON.parse(String(init.body)) : undefined)
  return { fetchMock, calls }
}

// The ports the fake backend knows, by name or code (GET /liners/ports/validate)
const PORTS: Record<string, [string, string, string]> = {
  colombo: ['LKCMB', 'Colombo', 'Sri Lanka'],
  hamburg: ['DEHAM', 'Hamburg', 'Germany'],
  singapore: ['SGSIN', 'Singapore', 'Singapore'],
}
const validatePort: Handler = (_body, _init, url) => {
  const q = (url.searchParams.get('q') ?? '').toLowerCase()
  const found = Object.entries(PORTS).find(([name, [code]]) => name === q || code.toLowerCase() === q)
  if (!found) return json({ status: 'not_found' })
  const [port_code, port_name, country] = found[1]
  return json({ status: 'valid', port: { port_code, port_name, country } })
}

const online = (more: Record<string, Handler> = {}, caps = CAPS) => stubBackend({
  'GET /assistant/capabilities': () => json(caps),
  'GET /liners/ports/validate': validatePort,
  'POST /assistant/conversations': () => json({ conv_id: 7 }, 201),
  ...more,
})

const roleFor = (activeRole: UserRole) => ({
  activeEmployee: { id: 8, name: 'sales-test', role: activeRole },
  activeRole,
  hasPermission: () => true,
  canAccessPage: () => true,
} as unknown as RoleContextValue)

async function renderPage(role: UserRole = 'Sales', status = 'AI online') {
  const onRefreshData = vi.fn()
  render(
    <I18nProvider locale="en-GB">
      <RoleContext.Provider value={roleFor(role)}>
        <ChatAssistant inquiries={[]} customers={CUSTOMERS} linerList={LINERS} onRefreshData={onRefreshData} />
      </RoleContext.Provider>
    </I18nProvider>,
  )
  await screen.findByText(status)
  return { user: userEvent.setup({ delay: null }), onRefreshData }
}

const composer = () => screen.getByRole('textbox', { name: 'Message' })

beforeEach(() => {
  localStorage.clear()
  vi.spyOn(console, 'error').mockImplementation(() => {})
  if (!Element.prototype.scrollTo) Element.prototype.scrollTo = () => {}
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  setSessionBearerToken(undefined)
})

describe('Command Center thread and composer', () => {
  it('sends a typed message as it is, shows the reply as it streams, and clears the composer', async () => {
    let stream!: ReadableStreamDefaultController<Uint8Array>
    const encode = (text: string) => new TextEncoder().encode(text)
    const { calls } = online({
      'POST /assistant/conversations/7/messages': () => new Response(new ReadableStream({ start: c => { stream = c } }), { headers: { 'Content-Type': 'text/event-stream' } }),
    })
    const { user, onRefreshData } = await renderPage()
    const send = screen.getByRole('button', { name: 'Send' })
    expect(send).toBeDisabled()

    await user.type(composer(), 'Show me Acme')
    await user.keyboard('{Enter}')

    expect(await screen.findByRole('status', { name: 'Thinking…' })).toBeInTheDocument()
    expect(calls('POST /assistant/conversations/7/messages')).toEqual([{ text: 'Show me Acme' }])
    expect(composer()).toHaveValue('')
    expect(composer()).toHaveFocus()
    expect(screen.getByText('Show me Acme')).toBeInTheDocument()
    expect(screen.getByText('AI thinking...')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Waiting...' })).toBeDisabled()

    // Each step shows while it runs, then is ticked off while the AI thinks again
    await act(async () => { stream.enqueue(encode(sse(['step', { id: 'c1', name: 'find_customers', status: 'running' }]))) })
    expect(await screen.findByRole('status', { name: 'Looking up customers…' })).toBeInTheDocument()
    await act(async () => { stream.enqueue(encode(sse(['tool', { id: 'c1', name: 'find_customers', status: 'ok' }]))) })
    expect(await screen.findByRole('status', { name: 'Thinking…' })).toHaveTextContent('Looked up customers')
    // An event split across chunks still arrives whole
    await act(async () => { stream.enqueue(encode('event: delta\ndata: {"text": "Acme Exports Ltd is #1."}')) })
    await act(async () => { stream.enqueue(encode('\n\n' + sse(['done', { message_id: 3, input_tokens: 10, output_tokens: 5 }]))); stream.close() })

    expect(await screen.findByText('Acme Exports Ltd is #1.')).toBeInTheDocument()
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
    expect(screen.getByText('1 step')).toBeInTheDocument()                     // folded away once answered
    expect(await screen.findByText('AI online')).toBeInTheDocument()
    // A look-up changes nothing, so the page's data is not reloaded
    expect(onRefreshData).not.toHaveBeenCalled()
  })

  it('sends the token with every assistant call', async () => {
    const { fetchMock } = online({ 'POST /assistant/conversations/7/messages': () => new Response(sse(['delta', { text: 'Hi.' }])) })
    setSessionBearerToken('tok-1')
    const { user } = await renderPage()
    await user.type(composer(), 'Hello{Enter}')
    await screen.findByText('Hi.')
    expect(fetchMock.mock.calls.length).toBe(3)
    for (const [, init] of fetchMock.mock.calls) expect((init?.headers as Record<string, string>).Authorization).toBe('Bearer tok-1')
  })

  it('inserts a new line on Shift+Enter and ignores blank drafts', async () => {
    const { calls } = online({ 'POST /assistant/conversations/7/messages': () => new Response(sse(['delta', { text: 'OK.' }])) })
    const { user } = await renderPage()

    await user.type(composer(), '   ')
    await user.keyboard('{Enter}')
    await user.clear(composer())
    await user.type(composer(), 'line one{Shift>}{Enter}{/Shift}line two')
    expect(composer()).toHaveValue('line one\nline two')
    expect(calls('POST /assistant/conversations/7/messages')).toEqual([])

    await user.click(screen.getByRole('button', { name: 'Send' }))
    expect(await screen.findByText('OK.')).toBeInTheDocument()
    expect(calls('POST /assistant/conversations/7/messages')).toEqual([{ text: 'line one\nline two' }])
    expect(composer()).toHaveFocus()
  })

  it('grows the composer with a pasted message, and shrinks it again once sent', async () => {
    // jsdom has no layout: pretend each line is 20px tall
    vi.spyOn(HTMLTextAreaElement.prototype, 'scrollHeight', 'get').mockImplementation(function (this: HTMLTextAreaElement) {
      return this.value.split('\n').length * 20
    })
    online({ 'POST /assistant/conversations/7/messages': () => new Response(sse(['delta', { text: 'OK.' }])) })
    const { user } = await renderPage()

    await user.click(composer())
    await user.paste('ONE rates\nCMB - SIN 20GP 450\nCMB - JEA 20GP 900\nCMB - NSA 40HC 650\nValid to 31/12/2026')
    expect(composer().style.height).toBe('100px')

    await user.keyboard('{Enter}')
    expect(await screen.findByText('OK.')).toBeInTheDocument()
    expect(composer().style.height).toBe('20px')
  })

  it('normalises message punctuation for display only, and keeps the thread per user', async () => {
    online({ 'POST /assistant/conversations/7/messages': () => new Response(sse(['delta', { text: `Hi ${DASH} I can help.` }])) })
    const { user } = await renderPage()
    expect(screen.getByText(/^Hi - I'm an AI assistant/)).toBeInTheDocument()

    await user.type(composer(), 'Hello{Enter}')
    const bubble = await screen.findByText(/^Hi - I can help\./)
    expect(bubble.textContent).toBe('Hi - I can help.')
    const stored = JSON.parse(localStorage.getItem('mvp-demo:chat-messages-8')!) as { content: string }[]
    expect(stored[stored.length - 1].content).toBe(`Hi ${DASH} I can help.`)
    expect(localStorage.getItem('mvp-demo:chat-conversation-8')).toBe('7')
  })

  it('shows an error the assistant sends, and a failed reply when the request breaks', async () => {
    let turn = 0
    online({
      'POST /assistant/conversations/7/messages': () => ++turn === 1
        ? new Response(sse(['error', { error: 'turn_failed', message: 'Something went wrong; nothing was saved' }]))
        : Promise.reject(new TypeError('Failed to fetch')),
    })
    const { user } = await renderPage()
    await user.type(composer(), 'One{Enter}')
    expect(await screen.findByText('Something went wrong; nothing was saved')).toBeInTheDocument()
    await user.type(composer(), 'Two{Enter}')
    expect(await screen.findByText('Failed to fetch')).toBeInTheDocument()
  })

  it('starts a new conversation when the saved one belongs to an earlier sign-in', async () => {
    localStorage.setItem('mvp-demo:chat-conversation-8', '99')
    const { calls } = online({
      'POST /assistant/conversations/99/messages': () => json({ detail: { error: 'conversation_not_found', message: 'Conversation 99 not found' } }, 404),
      'POST /assistant/conversations/7/messages': () => new Response(sse(['delta', { text: 'Fresh start.' }])),
    })
    const { user } = await renderPage()
    await user.type(composer(), 'Hello{Enter}')
    expect(await screen.findByText('Fresh start.')).toBeInTheDocument()
    expect(calls('POST /assistant/conversations')).toHaveLength(1)
  })

  it('asks for a sign-in when the backend does not know the user, and sends nothing', async () => {
    const { calls } = stubBackend({ 'GET /assistant/capabilities': () => json({ detail: { error: 'not_authenticated', message: 'Sign in' } }, 401) })
    const { user } = await renderPage('Admin', 'Sign-in needed')
    expect(screen.getByText('Quick commands appear once the AI assistant is online.')).toBeInTheDocument()

    await user.type(composer(), 'Are you there?{Enter}')
    expect(await screen.findByText(/needs a backend sign-in/)).toBeInTheDocument()
    expect(calls('POST /assistant/conversations')).toEqual([])
  })

  it('shows the offline badge and an offline reply when the backend is down', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('Failed to fetch') }))
    const { user } = await renderPage('Sales', 'AI offline')
    await user.type(composer(), 'Are you there?{Enter}')
    expect(await screen.findByText('AI assistant is offline. Please make sure the backend server is running.')).toBeInTheDocument()
  })
})

describe('Command Center pickers', () => {
  const CARRIERS = [{ value: '9', label: 'CMA CGM' }, { value: '45', label: 'MSC' }]

  it('shows every carrier to pick from, and sends the pick as the answer', async () => {
    let turn = 0
    const { calls } = online({
      'POST /assistant/conversations/7/messages': () => new Response(++turn === 1
        ? sse(['choice', { pick: 'carrier', question: 'Which carrier are these rates from?', options: CARRIERS }], ['done', { message_id: null }])
        : sse(['delta', { text: 'Thanks.' }], ['done', { message_id: null }])),
    })
    const { user } = await renderPage('Procurement')
    await user.type(composer(), 'Tariff rates CMB-SIN 20GP 210{Enter}')
    const picker = await screen.findByRole('group', { name: 'Which carrier are these rates from?' })
    await user.click(within(picker).getByRole('combobox', { name: 'Carrier' }))
    expect(screen.getAllByRole('option').map(o => o.textContent)).toEqual(['CMA CGM', 'MSC'])     // all of them, before typing
    await user.keyboard('cma')
    await user.click(screen.getByRole('option', { name: 'CMA CGM' }))
    expect(await screen.findByText('Thanks.')).toBeInTheDocument()
    expect(calls('POST /assistant/conversations/7/messages')).toEqual([{ text: 'Tariff rates CMB-SIN 20GP 210' }, { text: 'CMA CGM' }])
    expect(within(picker).getByText('Picked: CMA CGM')).toBeInTheDocument()
    expect(within(picker).queryByRole('combobox')).not.toBeInTheDocument()
  })

  it('shows the rate types as buttons', async () => {
    let turn = 0
    const { calls } = online({
      'POST /assistant/conversations/7/messages': () => new Response(++turn === 1
        ? sse(['choice', { pick: 'rate_type', question: 'What kind of rates are these?',
            options: [{ value: 'tariff', label: 'Tariff' }, { value: 'nac', label: 'NAC' }] }], ['done', { message_id: null }])
        : sse(['delta', { text: 'OK.' }], ['done', { message_id: null }])),
    })
    const { user } = await renderPage('Procurement')
    await user.type(composer(), 'MSC rates CMB-SIN 20GP 210{Enter}')
    const picker = await screen.findByRole('group', { name: 'What kind of rates are these?' })
    await user.click(within(picker).getByRole('button', { name: 'Tariff' }))
    expect(await screen.findByText('OK.')).toBeInTheDocument()
    expect(calls('POST /assistant/conversations/7/messages')[1]).toEqual({ text: 'Tariff' })
    expect(within(picker).queryByRole('button', { name: 'NAC' })).not.toBeInTheDocument()
  })

  it('offers answers to any question as buttons, and a typed answer works too', async () => {
    let turn = 0
    const { calls } = online({
      'POST /assistant/conversations/7/messages': () => new Response(++turn === 1
        ? sse(['choice', { pick: 'answer', question: 'Which Colombo do you mean?',
            options: [{ value: 'Colombo, Sri Lanka', label: 'Colombo, Sri Lanka' }, { value: 'Colombo, Brazil', label: 'Colombo, Brazil' }] }],
          ['done', { message_id: null }])
        : sse(['delta', { text: 'Got it.' }], ['done', { message_id: null }])),
    })
    const { user } = await renderPage('Sales')
    await user.type(composer(), 'rates CMB to HAM{Enter}')
    const picker = await screen.findByRole('group', { name: 'Which Colombo do you mean?' })
    expect(within(picker).getAllByRole('button').map(b => b.textContent)).toEqual(['Colombo, Sri Lanka', 'Colombo, Brazil'])
    expect(within(picker).getByText('Or type your own answer.')).toBeInTheDocument()
    await user.type(composer(), 'the one in Sri Lanka{Enter}')
    expect(await screen.findByText('Got it.')).toBeInTheDocument()
    expect(calls('POST /assistant/conversations/7/messages')[1]).toEqual({ text: 'the one in Sri Lanka' })
    expect(within(picker).getByRole('button', { name: 'Colombo, Brazil' })).toBeDisabled()       // only the latest question
    expect(within(picker).queryByText('Or type your own answer.')).not.toBeInTheDocument()
  })
})

describe('Command Center confirm cards', () => {
  const proposing = (more: Record<string, Handler> = {}) => online({
    'POST /assistant/conversations/7/messages': () => new Response(sse(
      ['tool', { name: 'find_customers', status: 'ok' }],
      ['action_proposed', { action: action() }],
      ['done', { message_id: null, input_tokens: 1, output_tokens: 1 }],
    )),
    ...more,
  })
  const propose = async (user: ReturnType<typeof userEvent.setup>) => {
    await user.type(composer(), 'New inquiry for Acme, CMB to HAM, 2x40HC{Enter}')
    return screen.findByRole('region', { name: 'New inquiry' })
  }

  it('shows what will be saved, and saves it on Confirm', async () => {
    const { calls } = proposing({ 'POST /assistant/actions/5/confirm': () => json(action({ status: 'executed', result: { inq_id: 12 } })) })
    const { user, onRefreshData } = await renderPage()
    const card = await propose(user)
    expect(within(card).getByText('Acme Exports Ltd')).toBeInTheDocument()
    expect(within(card).getByText('2x 40HC to DEHAM')).toBeInTheDocument()
    expect(within(card).getByText('Saved only when you confirm.')).toBeInTheDocument()

    await user.click(within(card).getByRole('button', { name: 'Confirm' }))
    expect(await within(card).findByText('Inquiry #12 created.')).toBeInTheDocument()
    expect(within(card).queryByRole('button', { name: 'Confirm' })).not.toBeInTheDocument()
    expect(calls('POST /assistant/actions/5/confirm')).toHaveLength(1)
    expect(onRefreshData).toHaveBeenCalledTimes(1)
  })

  it('saves nothing on Reject', async () => {
    proposing({ 'POST /assistant/actions/5/reject': () => json(action({ status: 'rejected', error: { error: 'rejected_by_user' } })) })
    const { user, onRefreshData } = await renderPage()
    const card = await propose(user)
    await user.click(within(card).getByRole('button', { name: 'Reject' }))
    expect(await within(card).findByText('Rejected. Nothing was saved.')).toBeInTheDocument()
    expect(onRefreshData).not.toHaveBeenCalled()
  })

  it('rejects a rates card and leaves throwing away what was read to the server', async () => {
    const rates = action({ tool_name: 'submit_rate_text', preview: { title: 'Save rates to Rate List', upload_id: 9,
      fields: [{ label: 'Carrier', value: 'MSC' }, { label: 'Rate type', value: 'Tariff' }] } })
    const { calls } = online({
      'POST /assistant/conversations/7/messages': () => new Response(sse(['action_proposed', { action: rates }], ['done', { message_id: null }])),
      'GET /rates/tariff-uploads/9': () => json({ upload_id: 9, lin_id: 4, filename: 'pasted-text.txt', status: 'processing', progress: {}, error: null, stale: false }),
      'POST /assistant/actions/5/reject': () => json({ ...rates, status: 'rejected', error: { error: 'rejected_by_user' } }),
      'POST /rates/tariff-uploads/9/discard': () => json({ message: 'discarded' }),
    })
    const { user } = await renderPage('Procurement')
    await user.type(composer(), 'MSC tariff: CMB-JEA 20GP 620{Enter}')
    const card = await screen.findByRole('region', { name: 'Save rates to Rate List' })
    expect(await within(card).findByText('Reading the rates...')).toBeInTheDocument()
    await user.click(within(card).getByRole('button', { name: 'Reject' }))
    expect(await within(card).findByText('Rejected. Nothing was saved.')).toBeInTheDocument()
    expect(calls('POST /assistant/actions/5/reject')).toHaveLength(1)
    expect(calls('POST /rates/tariff-uploads/9/discard')).toHaveLength(0)        // the backend discards it on reject
  })

  it('says why a Confirm failed and shows where the action stands', async () => {
    proposing({
      'POST /assistant/actions/5/confirm': () => json({ detail: { error: 'action_expired', message: 'This action was expired' } }, 409),
      'GET /assistant/actions/5': () => json(action({ status: 'expired' })),
    })
    const { user } = await renderPage()
    const card = await propose(user)
    await user.click(within(card).getByRole('button', { name: 'Confirm' }))
    expect(await within(card).findByText('This action was expired')).toBeInTheDocument()
    expect(within(card).getByText('Expired before it was confirmed. Nothing was saved.')).toBeInTheDocument()
  })

  it('closes a card left open when the next message is sent', async () => {
    let turn = 0
    proposing({
      'POST /assistant/conversations/7/messages': () => new Response(++turn === 1
        ? sse(['action_proposed', { action: action() }])
        : sse(['delta', { text: 'Never mind then.' }])),
      'GET /assistant/actions/5': () => json(action({ status: 'rejected', error: { error: 'superseded' } })),
    })
    const { user } = await renderPage()
    const card = await propose(user)
    await user.type(composer(), 'Actually, forget it{Enter}')
    expect(await within(card).findByText('Closed: you sent a new message before confirming. Nothing was saved.')).toBeInTheDocument()
  })
})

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
/** Types a port's name and leaves the field, which has the backend check it. */
const typePort = async (user: User, name: string, text: string, nth = 0) => {
  await user.click(field(name, nth))
  await user.keyboard(text)
  await user.tab()
  await within(form()).findAllByText(new RegExp(`✓ ${PORTS[text.toLowerCase()][1]}`))
}

describe('Command Center quick commands', () => {
  it('lists only the commands the backend gives the role, and says what is down', async () => {
    online({}, { ...CAPS, commands: ['find_customer'], unavailable_modules: ['rate_ingestion'] })
    await renderPage()
    expect(screen.getByRole('button', { name: '/find customer' })).toBeInTheDocument()
    for (const hidden of ['/new inquiry', '/rates from text', '/find inquiry', '/find rates']) {
      expect(screen.queryByRole('button', { name: hidden })).not.toBeInTheDocument()
    }
    expect(screen.getByText('Unavailable right now: rate ingestion. Everything else works.')).toBeInTheDocument()
  })

  it('/find customer answers at once in the thread and closes the form', async () => {
    const { calls } = online({
      'POST /assistant/commands': () => json({ kind: 'result', conv_id: 7, action: null, result: { customers: [{ cli_id: 1, name: 'Acme Exports Ltd' }], count: 1 } }, 201),
    })
    const { user } = await renderPage()
    await open(user, '/find customer')
    expect(within(form()).getByRole('button', { name: 'Search' })).toBeDisabled()
    await user.keyboard('acme')
    await user.click(within(form()).getByRole('button', { name: 'Search' }))

    expect(await screen.findByText('Found 1 customer: • Acme Exports Ltd (#1)', { normalizer: s => s.replace(/\s+/g, ' ') })).toBeInTheDocument()
    expect(screen.getByText('/find customer - acme')).toBeInTheDocument()
    expect(calls('POST /assistant/commands')).toEqual([{ command: 'find_customer', args: { query: 'acme' }, conv_id: null }])
    expect(screen.queryByRole('region', { name: /form$/ })).not.toBeInTheDocument()
    expect(composer()).toHaveFocus()
  })

  it('/find rates finds the ports by name, sends their codes and lists the rates', async () => {
    const { calls } = online({
      'POST /assistant/commands': () => json({
        kind: 'result', conv_id: 7, action: null,
        result: { pol: 'LKCMB', pod: 'DEHAM', total: 1, rates: [{ rate_type: 'tariff', liner: 'MSC', container_type: '40HC', rate: 1850, currency: 'USD', valid_to: '2026-12-31' }] },
      }, 201),
    })
    const { user } = await renderPage()
    await open(user, '/find rates')
    await typePort(user, 'Port of Loading', 'colombo')
    await typePort(user, 'Port of Discharge', 'Hamburg')
    await pick(user, 'Container Type', '40HC')
    await user.click(within(form()).getByRole('button', { name: 'Search' }))

    expect(await screen.findByText('1 rate from LKCMB to DEHAM: • 40HC MSC - USD 1850 (tariff, valid to 2026-12-31)', { normalizer: s => s.replace(/\s+/g, ' ') })).toBeInTheDocument()
    expect(calls('POST /assistant/commands')).toEqual([{ command: 'find_rates', args: { pol: 'LKCMB', pod: 'DEHAM', container_type: '40HC' }, conv_id: null }])
  })

  it('/new inquiry picks the customer and its contact, and comes back as a card to confirm', async () => {
    const { calls } = online({
      'GET /clients/clients/1/contacts': () => json([{ cpid: 31, name: 'Ravi Perera' }]),
      'POST /assistant/commands': () => json({ kind: 'action', conv_id: 7, action: action(), result: null }, 201),
    })
    const { user } = await renderPage()
    await open(user, '/new inquiry')
    const customerBox = within(form()).getByRole('combobox', { name: 'Customer' })
    expect(customerBox).toHaveFocus()
    await user.type(customerBox, 'acm')
    expect(screen.getAllByRole('option').map(o => o.textContent)).toEqual(['Acme Exports Ltd'])
    await user.click(screen.getByRole('option', { name: 'Acme Exports Ltd' }))
    expect(await within(form()).findByRole('button', { name: /Ravi Perera Contact Person$/ })).toBeInTheDocument()
    await typePort(user, 'Origin Port', 'colombo')
    await typeIn(user, 'Commodity', 'Garments')
    const qty = within(form()).getByRole('spinbutton', { name: 'Qty' })
    await user.type(qty, '2', { initialSelectionStart: 0, initialSelectionEnd: 1 })
    expect(within(form()).getByRole('button', { name: 'Prepare' })).toBeDisabled()
    await typePort(user, 'Destination Port', 'hamburg')
    // A second, reefer container
    await user.click(within(form()).getByRole('button', { name: 'Add Container' }))
    await pick(user, 'Type', '40RF', 1)
    await typeIn(user, 'Temperature', '-18')
    await user.click(within(form()).getByRole('button', { name: 'Prepare' }))

    expect(await screen.findByRole('region', { name: 'New inquiry' })).toBeInTheDocument()
    expect(calls('POST /assistant/commands')).toEqual([{
      command: 'new_inquiry',
      conv_id: null,
      args: {
        cli_id: 1, cp_id: 31, origin: 'LKCMB', commodity: 'Garments',
        containers: [{ container_type: '40HC', qty: 2, destination: 'DEHAM' }, { container_type: '40RF', qty: 1, destination: 'DEHAM', temperature: -18 }],
      },
    }])
  })

  it('/new customer sends the company and its main contact, leaving out empty fields', async () => {
    const { calls } = online({
      'POST /assistant/commands': () => json({ kind: 'action', conv_id: 7, action: action({ tool_name: 'create_customer', preview: { title: 'New customer', fields: [{ label: 'Customer', value: 'Acme Trading' }] } }), result: null }, 201),
    }, { ...CAPS, commands: ['new_customer'] })
    const { user } = await renderPage()
    await open(user, '/new customer')
    expect(field('Company Name')).toHaveFocus()
    await user.keyboard('Acme Trading')
    await typeIn(user, 'Street', '12 Galle Road')
    await typeIn(user, 'City', 'Colombo')
    await typeIn(user, 'Country', 'Sri Lanka')
    expect(within(form()).getByRole('button', { name: 'Prepare' })).toBeDisabled()        // the contact is needed too
    await typeIn(user, 'Contact Name', 'Ravi Perera')
    await typeIn(user, 'Email', 'ravi@acme.lk')
    await user.click(within(form()).getByRole('button', { name: 'Prepare' }))

    expect(await screen.findByRole('region', { name: 'New customer' })).toBeInTheDocument()
    expect(calls('POST /assistant/commands')).toEqual([{
      command: 'new_customer',
      conv_id: null,
      args: {
        name: 'Acme Trading', addr_street_ln: '12 Galle Road', addr_city: 'Colombo', addr_country: 'Sri Lanka',
        contact: { name: 'Ravi Perera', email: 'ravi@acme.lk' },
      },
    }])
  })

  it('/new inquiry takes a new contact when the customer has none', async () => {
    const { calls } = online({
      'GET /clients/clients/2/contacts': () => json([]),
      'POST /assistant/commands': () => json({ kind: 'action', conv_id: 7, action: action(), result: null }, 201),
    })
    const { user } = await renderPage()
    await open(user, '/new inquiry')
    await user.keyboard('Global Trading Co')
    await typeIn(user, 'New Contact Name', 'Jane Roe')
    await typePort(user, 'Origin Port', 'colombo')
    await typePort(user, 'Destination Port', 'singapore')
    await user.click(within(form()).getByRole('button', { name: 'Prepare' }))
    await screen.findByRole('region', { name: 'New inquiry' })
    expect(calls('POST /assistant/commands')[0].args).toMatchObject({ cli_id: 2, contact_name: 'Jane Roe' })
  })

  it('/rates from text sends the carrier, the rate type and the pasted text', async () => {
    const { calls } = online({
      'POST /assistant/commands': () => json({ kind: 'action', conv_id: 7, action: action({ tool_name: 'submit_rate_text', preview: { title: 'Send rates to review', fields: [] } }), result: null }, 201),
    }, { ...CAPS, commands: ['rates_from_text'] })
    const { user } = await renderPage('Procurement')
    await open(user, '/rates from text')
    await pick(user, 'Carrier', 'MSC – MSCU')
    await user.click(field('Rates'))
    await user.paste('CMB-HAM 40HC USD 1850\nvalid till 31 Dec')
    expect(within(form()).getByRole('button', { name: 'Prepare' })).toBeDisabled()     // the rate type is not assumed
    await pick(user, 'Rate type', 'Tariff')
    await user.click(within(form()).getByRole('button', { name: 'Prepare' }))
    expect(await screen.findByRole('region', { name: 'Send rates to review' })).toBeInTheDocument()
    expect(calls('POST /assistant/commands')).toEqual([{ command: 'rates_from_text', args: { lin_id: 4, rate_type: 'tariff', text: 'CMB-HAM 40HC USD 1850\nvalid till 31 Dec' }, conv_id: null }])
    expect(screen.getByText(/\/rates from text - MSC – MSCU, Tariff/)).toBeInTheDocument()
  })

  it('/rates from text says other rate types are not available yet and sends nothing', async () => {
    const { calls } = online({}, { ...CAPS, commands: ['rates_from_text'] })
    const { user } = await renderPage('Procurement')
    await open(user, '/rates from text')
    await pick(user, 'Carrier', 'MSC – MSCU')
    await user.click(field('Rates'))
    await user.paste('NAC for Acme: CMB-HAM 40HC USD 1650')
    await pick(user, 'Rate type', 'NAC')
    expect(within(form()).getByText('Saving NAC rates here is not available yet. Only Tariff rates can be sent for now.')).toBeInTheDocument()
    expect(within(form()).getByRole('button', { name: 'Prepare' })).toBeDisabled()
    await pick(user, 'Rate type', 'Tariff')
    expect(within(form()).queryByText(/not available yet/)).not.toBeInTheDocument()
    expect(calls('POST /assistant/commands')).toEqual([])
  })

  it('keeps the form open and names the bad fields when the backend refuses them', async () => {
    online({
      'POST /assistant/commands': () => json({ detail: { error: 'invalid_arguments', message: 'Some fields are missing or invalid', fields: [{ loc: ['cargo_ready_date'], msg: 'must not be in the past' }] } }, 422),
    })
    const { user } = await renderPage()
    await open(user, '/find rates')
    await typePort(user, 'Port of Loading', 'colombo')
    await typePort(user, 'Port of Discharge', 'hamburg')
    await user.click(within(form()).getByRole('button', { name: 'Search' }))
    expect(await screen.findByText('Some fields are missing or invalid: cargo_ready_date must not be in the past')).toBeInTheDocument()
    expect(form()).toBeInTheDocument()
  })

  it('Cancel or Close closes the form without sending, and a reopened form starts clean', async () => {
    const { calls } = online()
    const { user } = await renderPage()
    await open(user, '/find inquiry')
    await user.keyboard('typed but closed')
    await user.click(within(form()).getByRole('button', { name: 'Close form' }))
    expect(screen.queryByRole('region', { name: /form$/ })).not.toBeInTheDocument()
    expect(composer()).toHaveFocus()

    await open(user, '/find inquiry')
    expect(within(form()).getByRole('textbox', { name: 'Search' })).toHaveValue('')
    await user.click(within(form()).getByRole('button', { name: 'Cancel' }))
    expect(screen.queryByRole('region', { name: /form$/ })).not.toBeInTheDocument()
    expect(calls('POST /assistant/commands')).toEqual([])
  })
})

describe('Command Center reply formatting', () => {
  const reply = (text: string) => online({
    'POST /assistant/conversations/7/messages': () => new Response(sse(['delta', { text }], ['done', { message_id: null }])),
  })

  it("shows the AI's markdown as formatting, not as symbols", async () => {
    reply('Fresh Corp has 2 bookings:\n\n- **Booking 3** - *ONE PROCESSION*, voyage 25N\n- **Booking 1** - booked')
    const { user } = await renderPage()
    await user.type(composer(), 'which bookings does Fresh Corp have?{Enter}')
    const first = await screen.findByText('Booking 3')
    expect(first.tagName).toBe('STRONG')
    expect(screen.getByText('ONE PROCESSION').tagName).toBe('EM')
    const list = first.closest('ul')!
    expect(within(list).getAllByRole('listitem')).toHaveLength(2)
    expect(screen.queryByText(/\*\*/)).not.toBeInTheDocument()
  })

  it('never renders HTML from a reply, and drops unsafe links', async () => {
    reply('Done <img src="x" alt="pic"> see [this](javascript:alert(1)) or [the docs](https://example.com/docs)')
    const { user } = await renderPage()
    await user.type(composer(), 'hi{Enter}')
    const safe = await screen.findByRole('link', { name: 'the docs' })
    expect(safe).toHaveAttribute('href', 'https://example.com/docs')
    expect(safe).toHaveAttribute('target', '_blank')
    expect(safe).toHaveAttribute('rel', 'noopener noreferrer')
    expect(document.querySelector('img')).toBeNull()
    expect(screen.getByText('this').closest('a')?.getAttribute('href') ?? '').not.toMatch(/javascript/i)
  })

  it('keeps a quick command result as it was written, line by line', async () => {
    online({
      'POST /assistant/commands': () => json({ kind: 'result', conv_id: 7, action: null, result: { customers: [
        { cli_id: 1, name: 'Acme_Exports *Ltd*' }, { cli_id: 2, name: 'Global' }] }, count: 2 }, 201),
    })
    const { user } = await renderPage()
    await open(user, '/find customer')
    await user.keyboard('a')
    await user.click(within(form()).getByRole('button', { name: 'Search' }))
    expect(await screen.findByText(/• Acme_Exports \*Ltd\* \(#1\)\n• Global \(#2\)/, { normalizer: s => s })).toBeInTheDocument()
  })
})

describe('Command Center booking commands', () => {
  const caps = (commands: string[]) => ({ ...CAPS, commands })
  /** POST /assistant/commands answered per command. */
  const commandsRoute = (answers: Record<string, (args: Record<string, unknown>) => unknown>): Handler =>
    body => {
      const { command, args } = body as { command: string; args: Record<string, unknown> }
      return json(answers[command](args), 201)
    }

  it('slash /close inquiry sends the picked inquiry and reason', async () => {
    const { calls } = online({
      'POST /assistant/commands': commandsRoute({
        find_inquiry: () => ({ kind: 'result', conv_id: null, action: null, result: { inquiries: [
          { inq_id: 9, customer: 'Acme Exports Ltd', origin: 'LKCMB', destinations: 'DEHAM', workflow_stage: 'quotation_rejected' },
          { inq_id: 4, customer: 'Global Trading Co', origin: 'LKCMB', destinations: 'SGSIN', workflow_stage: 'closed' },
        ] } }),
        close_inquiry: () => ({ kind: 'action', conv_id: 7, result: null, action: action({ tool_name: 'close_inquiry',
          preview: { title: 'Close inquiry', fields: [{ label: 'Inquiry', value: '#9' }] } }) }),
      }),
    }, caps(['close_inquiry', 'find_inquiry']))
    const { user } = await renderPage()
    await open(user, '/close inquiry')
    expect(within(form()).getByRole('button', { name: 'Prepare' })).toBeDisabled()
    await user.click(within(form()).getByRole('button', { name: / Inquiry$/ }))
    // A closed inquiry is not offered
    expect(screen.queryByRole('option', { name: /#4/ })).not.toBeInTheDocument()
    await user.click(screen.getByRole('option', { name: '#9 Acme Exports Ltd - LKCMB to DEHAM (quotation rejected)' }))
    await typeIn(user, 'Reason', 'Customer went with another forwarder')
    await user.click(within(form()).getByRole('button', { name: 'Prepare' }))

    expect(await screen.findByText('Close inquiry')).toBeInTheDocument()
    expect(calls('POST /assistant/commands')).toEqual([
      { command: 'find_inquiry', args: {}, conv_id: null },
      { command: 'close_inquiry', args: { inq_id: 9, reason: 'Customer went with another forwarder' }, conv_id: null },
    ])
  })

  it('/new booking loads the draft into the thread, sends the form for a card, and marks the form sent', async () => {
    const DRAFT = {
      form: 'new_booking', inq_id: 8, customer: 'Fresh Corp', options: [],
      commodities: [{ com_id: 7, name: 'Coconut milk', hs_code: '2106.90' }],
      values: {
        inq_id: 8, cli_id: 3, lin_id: 4, origin: 'LKCMB', destination: 'SGSIN', vessel: 'MSC ANNA', voyage: '611W',
        vessel_etd: '2026-12-20T00:00:00', cargo_ready_date: '2026-12-18', delivery_type: 'PORT_TO_PORT', delivery_term: 'FOB',
        agreed_rate: '1351.00', commodity: 7, hs_code: '2106.90', containers: [{ container_type: '20GP', qty: 1 }],
      },
    }
    const { calls } = online({
      'POST /assistant/commands': commandsRoute({
        bookable_inquiries: () => ({ kind: 'result', conv_id: null, action: null, result: { inquiries: [
          { inq_id: 8, customer: 'Fresh Corp', origin: 'LKCMB', quote_id: 3 },
        ] } }),
        booking_draft: () => ({ kind: 'result', conv_id: null, action: null, result: DRAFT }),
        new_booking: () => ({ kind: 'action', conv_id: 7, result: null, action: action({ tool_name: 'create_booking',
          preview: { title: 'New booking request', fields: [{ label: 'Inquiry', value: '#8' }] } }) }),
      }),
    }, caps(['new_booking', 'booking_draft', 'bookable_inquiries']))
    const { user } = await renderPage('CS')
    await open(user, '/new booking')
    await pick(user, 'Inquiry', '#8 Fresh Corp - from LKCMB')
    await user.click(within(form()).getByRole('button', { name: 'Prepare' }))

    const booking = await screen.findByRole('region', { name: 'New booking request for inquiry 8' })
    await user.click(within(booking).getAllByRole('button', { name: / B\/L Type$/ })[0])
    await user.click(screen.getByRole('option', { name: 'OBL' }))
    await user.type(within(booking).getByRole('textbox', { name: 'Notes' }), 'Morning slot')
    await user.click(within(booking).getByRole('button', { name: 'Send' }))

    expect(await screen.findByText('New booking request')).toBeInTheDocument()
    expect(within(booking).getByText('Sent. Confirm it on the card below.')).toBeInTheDocument()
    const sent = calls('POST /assistant/commands')
    expect(sent.map(c => c.command)).toEqual(['bookable_inquiries', 'booking_draft', 'new_booking'])
    expect(sent[1].args).toEqual({ inq_id: 8 })
    expect(sent[2].args).toMatchObject({ inq_id: 8, cli_id: 3, lin_id: 4, bl_type: 'OBL', notes: 'Morning slot' })
  })
})

describe('Command Center forms the assistant opens', () => {
  it('a form event shows the release message to copy', async () => {
    online({
      'POST /assistant/conversations/7/messages': () => new Response(sse(
        ['form', { form: 'release_message', booking_id: 1, values: { message: 'Dear Jane,\n\nBooking no.: MSCU123' } }],
        ['done', { message_id: null }])),
    })
    const { user } = await renderPage('Sales')
    await user.type(composer(), 'release message for booking 1{Enter}')
    const box = await screen.findByRole('textbox', { name: 'Release message for booking 1' })
    expect(box).toHaveValue('Dear Jane,\n\nBooking no.: MSCU123')
    expect(screen.queryByText("The AI assistant didn't respond. Please try again.")).not.toBeInTheDocument()
  })
})
