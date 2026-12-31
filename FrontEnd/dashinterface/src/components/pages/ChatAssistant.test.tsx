import { act, render, screen, waitFor, within } from '@testing-library/react'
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
const CUSTOMERS = [customer('1', 'Acme Exports Ltd'), customer('2', 'Global Trading Co')]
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
  'GET /assistant/conversations': () => json([]),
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

  it('shows the reply as it is written, piece by piece, as one text', async () => {
    let stream!: ReadableStreamDefaultController<Uint8Array>
    const encode = (text: string) => new TextEncoder().encode(text)
    online({
      'POST /assistant/conversations/7/messages': () => new Response(new ReadableStream({ start: c => { stream = c } }), { headers: { 'Content-Type': 'text/event-stream' } }),
    })
    const { user } = await renderPage()
    await user.type(composer(), 'Show me Acme')
    await user.keyboard('{Enter}')
    await act(async () => { stream.enqueue(encode(sse(['delta', { text: 'Acme Exports ' }]))) })
    expect(await screen.findByText('Acme Exports')).toBeInTheDocument()
    await act(async () => { stream.enqueue(encode(sse(['delta', { text: 'Ltd is #1.' }], ['done', { message_id: 3 }]))); stream.close() })
    expect(await screen.findByText('Acme Exports Ltd is #1.')).toBeInTheDocument()
  })

  it('sends the token with every assistant call', async () => {
    const { fetchMock } = online({ 'POST /assistant/conversations/7/messages': () => new Response(sse(['delta', { text: 'Hi.' }])) })
    setSessionBearerToken('tok-1')
    const { user } = await renderPage()
    await user.type(composer(), 'Hello{Enter}')
    await screen.findByText('Hi.')
    expect(fetchMock.mock.calls.length).toBe(5)        // capabilities, chat list, new conversation, message, chat list again
    for (const [, init] of fetchMock.mock.calls) expect(new Headers(init?.headers).get('Authorization')).toBe('Bearer tok-1')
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
    const { calls } = stubBackend({
      'GET /assistant/capabilities': () => json({ detail: { error: 'not_authenticated', message: 'Sign in' } }, 401),
      'POST /auth/refresh': () => json({ detail: { error: 'session_expired', message: 'Sign in' } }, 401),
    })
    const { user } = await renderPage('Admin', 'Sign-in needed')
    await user.click(screen.getByRole('button', { name: 'Commands' }))
    expect(within(menu()).getByText('Commands appear once the AI assistant is online.')).toBeInTheDocument()
    await user.keyboard('{Escape}')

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
const menu = () => screen.getByRole('listbox', { name: 'Commands' })
const option = (cmd: string) => within(menu()).getByRole('option', { name: new RegExp(`^${cmd.replace(/[/()]/g, '\\$&')}( |$)`) })
const open = async (user: User, cmd: string) => {
  await user.click(screen.getByRole('button', { name: 'Commands' }))
  await user.click(option(cmd))
}
/** The backend's replies to the next messages: each fills the open form (set, or null for no change) and says a line. */
const replies = (...turns: ([Record<string, unknown> | null, string] | string)[]): Handler => {
  const form = typeof turns[turns.length - 1] === 'string' ? turns.pop() as string : 'new_customer'
  const queue = turns as [Record<string, unknown> | null, string][]
  let i = 0
  return () => {
    const [set, line] = queue[Math.min(i++, queue.length - 1)]
    return new Response(sse(...(set ? [['form_fill', { form, set }] as [string, unknown]] : []), ['delta', { text: line }], ['done', { message_id: null }]))
  }
}
/** A form field's control, by its label (the asterisk of a required one aside). */
const control = (label: string) => within(form()).getAllByLabelText(new RegExp(`^${label.replace(/[/()]/g, '\\$&')}\\*?$`))[0]
/** What a field shows: a text box's value, or a dropdown's chosen option. */
const valueOf = (label: string) => {
  const el = control(label)
  return el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement ? el.value : (el.textContent ?? '').trim()
}
const isChanged = (label: string) => (control(label).closest('[data-field]') as HTMLElement).dataset.changed === 'true'
const pick = async (user: User, label: string, option: string, nth = 0) => {
  await user.click(within(form()).getAllByRole('button', { name: new RegExp(` ${label.replace(/[/()]/g, '\\$&')}$`) })[nth])
  await user.click(screen.getByRole('option', { name: option }))
}
const field = (name: string, nth = 0) =>
  within(form()).getAllByLabelText(new RegExp(`^${name.replace(/[/()]/g, '\\$&')}`))[nth]
const typeIn = (user: User, name: string, text: string, nth = 0) => user.type(field(name, nth), text)

describe('Command Center quick commands', () => {
  it('lists only the commands the backend gives the role in the / menu, and says what is down', async () => {
    online({}, { ...CAPS, commands: ['find_customer'], unavailable_modules: ['rate_ingestion'] })
    const { user } = await renderPage()
    expect(screen.queryByText(/quick commands/i)).not.toBeInTheDocument()          // no side panel any more
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Commands' }))
    expect(within(menu()).getAllByRole('option').map(o => o.textContent)).toEqual(['/find customerLook up a customer'])
    expect(screen.getByText('Unavailable right now: rate ingestion. Everything else works.')).toBeInTheDocument()     // the menu's footer
  })

  it('a role without commands still gets the menu, saying so', async () => {
    online({}, { ...CAPS, commands: [] })
    const { user } = await renderPage()
    await user.click(screen.getByRole('button', { name: 'Commands' }))
    expect(within(menu()).getByText('No commands for your role yet.')).toBeInTheDocument()
  })

  it('picking /find inquiry puts it in the box; its text and Enter run it without the AI', async () => {
    const { calls } = online({
      'POST /assistant/commands': () => json({ kind: 'result', conv_id: 7, action: null, result: { inquiries: [
        { inq_id: 7, customer: 'Acme Exports Ltd', origin: 'CNSHA', destinations: 'SGSIN', workflow_stage: 'rate_check_in_progress' }] } }, 201),
    })
    const { user } = await renderPage()
    await open(user, '/find inquiry')
    expect(composer()).toHaveValue('/find inquiry ')
    expect(composer()).toHaveFocus()
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument()
    expect(screen.queryByRole('region', { name: /form$/ })).not.toBeInTheDocument()
    await user.keyboard('acme{Enter}')

    expect(await screen.findByText('/find inquiry - acme')).toBeInTheDocument()
    expect(within(await screen.findByRole('table')).getByRole('row', { name: '7 Acme Exports Ltd CNSHA to SGSIN rate check in progress' })).toBeInTheDocument()
    expect(calls('POST /assistant/commands')).toEqual([{ command: 'find_inquiry', args: { query: 'acme' }, conv_id: null, label: '/find inquiry - acme' }])
    expect(calls('POST /assistant/conversations')).toEqual([])
    expect(composer()).toHaveValue('')
  })

  it('/find inquiry with nothing after it shows the latest inquiries', async () => {
    const { calls } = online({
      'POST /assistant/commands': () => json({ kind: 'result', conv_id: 7, action: null, result: { inquiries: [] } }, 201),
    })
    const { user } = await renderPage()
    await user.type(composer(), '/find inquiry{Enter}')
    expect(await screen.findByText('/find inquiry - latest')).toBeInTheDocument()
    expect(calls('POST /assistant/commands')).toEqual([{ command: 'find_inquiry', args: {}, conv_id: null, label: '/find inquiry - latest' }])
  })

  it('/find customer without a name sends nothing and says what to type', async () => {
    const { calls } = online()
    const { user } = await renderPage()
    await open(user, '/find customer')
    await user.keyboard('{Enter}')
    expect(screen.getByRole('status')).toHaveTextContent('Type a customer name after /find customer')
    expect(calls('POST /assistant/commands')).toEqual([])
    expect(calls('POST /assistant/conversations')).toEqual([])
    await user.keyboard('a')
    expect(screen.queryByText('Type a customer name after /find customer')).not.toBeInTheDocument()
  })

  it('typing / opens the menu filtered as you type; arrows and Enter pick, Esc closes and keeps the text', async () => {
    const { calls } = online()
    const { user } = await renderPage()
    await user.type(composer(), '/fi')
    expect(within(menu()).getAllByRole('option').map(o => o.textContent?.split(/[A-Z]/)[0])).toEqual(['/find customer', '/find inquiry', '/find rates'])
    await user.keyboard('{ArrowDown}{Enter}')
    expect(composer()).toHaveValue('/find inquiry ')
    expect(calls('POST /assistant/conversations')).toEqual([])        // Enter picked; nothing was sent

    await user.clear(composer())
    await user.type(composer(), '/new')
    expect(menu()).toBeInTheDocument()
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument()
    expect(composer()).toHaveValue('/new')
  })

  it('/find customer answers at once in the thread', async () => {
    const { calls } = online({
      'POST /assistant/commands': () => json({ kind: 'result', conv_id: 7, action: null, result: { customers: [{ cli_id: 1, name: 'Acme Exports Ltd' }], count: 1 } }, 201),
    })
    const { user } = await renderPage()
    await open(user, '/find customer')
    await user.keyboard('acme{Enter}')

    expect(await screen.findByText('Found 1 customer:')).toBeInTheDocument()
    expect(within(screen.getByRole('table')).getByRole('row', { name: '1 Acme Exports Ltd' })).toBeInTheDocument()
    expect(screen.getByText('/find customer - acme')).toBeInTheDocument()
    expect(calls('POST /assistant/commands')).toEqual([{ command: 'find_customer', args: { query: 'acme' }, conv_id: null, label: '/find customer - acme' }])
    expect(composer()).toHaveFocus()
  })

  it('picking a command with fields opens its form as the AI\'s turn in the same thread', async () => {
    online()
    const { user } = await renderPage()
    await open(user, '/new inquiry')
    expect(composer()).toHaveValue('')
    expect(composer()).toHaveFocus()
    const thread = screen.getByRole('log', { name: 'Conversation' })
    expect(within(thread).getByRole('region', { name: '/new inquiry form' })).toBeInTheDocument()
    expect(within(thread).getByText(/press \/ for commands/)).toBeInTheDocument()       // the earlier messages stay
    const turn = form().closest('[data-turn]')
    expect(turn).toHaveAttribute('data-turn', 'assistant')
    expect(within(turn as HTMLElement).getByText("Type the details in the chat and I'll fill this in.")).toBeInTheDocument()
  })

  it('the form keeps its own fields: typed values go with the next message, so the AI builds on them', async () => {
    const { calls } = online({
      'POST /assistant/conversations/7/messages': replies([{ addr_city: 'Colombo' }, 'Filled the city.']),
    }, { ...CAPS, commands: ['new_customer'] })
    const { user } = await renderPage()
    await open(user, '/new customer')
    expect(valueOf('Company Name')).toBe('')
    expect(valueOf('VAT No')).toBe('')
    expect(within(form()).getByRole('note', { name: 'Suggested prompt' }))
      .toHaveTextContent('Add customer <company name>, <street>, <city>, <country>. Main contact <contact name>.')
    expect(within(form()).getByRole('button', { name: 'Prepare' })).toBeDisabled()
    await user.type(control('Company Name'), 'Acme Trading')
    await user.type(composer(), 'city colombo{Enter}')
    await screen.findByText('Filled the city.')
    expect(calls('POST /assistant/conversations/7/messages')[0].form).toEqual({ name: 'new_customer', values: { name: 'Acme Trading' } })
    expect([valueOf('Company Name'), valueOf('City')]).toEqual(['Acme Trading', 'Colombo'])
    expect([isChanged('Company Name'), isChanged('City')]).toEqual([false, true])
    expect(within(form()).getByRole('button', { name: 'Prepare' })).toBeDisabled()
  })

  it('three messages fill three parts of the form; each changes only its own fields', async () => {
    const { calls } = online({
      'POST /assistant/conversations/7/messages': replies(
        [{ name: 'acme trders' }, 'Filled company name. Still needed: street, city, country, contact name.'],
        [{ addr_city: 'Colombo', addr_country: 'Sri Lanka' }, 'Filled city and country. Still needed: street, contact name.'],
        [{ addr_street_ln: '12 Marine Drive', contact_name: 'Ravi', contact_phone: '0771234567' }, "That's everything; press Prepare."],
      ),
    }, { ...CAPS, commands: ['new_customer'] })
    const { user } = await renderPage()
    await open(user, '/new customer')

    await user.type(composer(), 'put company name as acme trders{Enter}')
    await screen.findByText(/Filled company name/)
    expect(valueOf('Company Name')).toBe('acme trders')                 // as typed: a new name is never corrected
    expect(isChanged('Company Name')).toBe(true)
    expect(within(form()).getByRole('note', { name: 'Suggested prompt' })).toHaveTextContent('Add customer acme trders, <street>')

    await user.type(composer(), "it's in colombo, sri lanka{Enter}")
    await screen.findByText(/Filled city and country/)
    expect(valueOf('Company Name')).toBe('acme trders')                 // kept
    expect([valueOf('City'), valueOf('Country')]).toEqual(['Colombo', 'Sri Lanka'])
    expect([isChanged('Company Name'), isChanged('City'), isChanged('Country')]).toEqual([false, true, true])
    expect(within(form()).getByRole('button', { name: 'Prepare' })).toBeDisabled()

    await user.type(composer(), 'street 12 marine drive, contact Ravi 0771234567{Enter}')
    await screen.findByText(/press Prepare/)
    expect(within(form()).getByRole('button', { name: 'Prepare' })).toBeEnabled()

    // Each message went with what the form held when it was sent
    expect(calls('POST /assistant/conversations/7/messages').map(b => b.form)).toEqual([
      { name: 'new_customer', values: {} },
      { name: 'new_customer', values: { name: 'acme trders' } },
      { name: 'new_customer', values: { name: 'acme trders', addr_city: 'Colombo', addr_country: 'Sri Lanka' } },
    ])
    // The form stays where it was opened; the messages that filled it follow, grouped under it, in order
    const filling = screen.getByRole('group', { name: 'Filling /new customer' })
    expect(form().compareDocumentPosition(filling) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    const turns = [...filling.querySelectorAll('[data-turn]')].map(t => t.getAttribute('data-turn'))
    expect(turns).toEqual(['user', 'assistant', 'user', 'assistant', 'user', 'assistant'])
    expect(filling.querySelectorAll('[data-turn]')[5]).toHaveTextContent("That's everything; press Prepare.")
    expect(within(filling).queryByText(/press \/ for commands/)).not.toBeInTheDocument()     // the greeting stays above
  })

  it('Prepare sends exactly what /new customer takes, leaving out empty fields, and closes the form', async () => {
    const { calls } = online({
      'POST /assistant/conversations/7/messages': replies([{
        name: 'Acme Trading', addr_street_ln: '12 Galle Road', addr_city: 'Colombo', addr_country: 'Sri Lanka',
        contact_name: 'Ravi Perera', contact_email: 'ravi@acme.lk',
      }, 'All filled in.']),
      'POST /assistant/commands': () => json({ kind: 'action', conv_id: 7, action: action({ tool_name: 'create_customer', preview: { title: 'New customer', fields: [{ label: 'Customer', value: 'Acme Trading' }] } }), result: null }, 201),
    }, { ...CAPS, commands: ['new_customer'] })
    const { user } = await renderPage()
    await open(user, '/new customer')
    await user.type(composer(), 'Acme Trading, 12 Galle Road, Colombo, Sri Lanka, contact Ravi Perera ravi@acme.lk{Enter}')
    await screen.findByText('All filled in.')
    await user.click(within(form()).getByRole('button', { name: 'Prepare' }))

    expect(await screen.findByRole('region', { name: 'New customer' })).toBeInTheDocument()
    expect(calls('POST /assistant/commands')).toEqual([{
      command: 'new_customer', conv_id: 7, label: '/new customer - Acme Trading, Colombo, Sri Lanka; contact Ravi Perera',
      args: {
        name: 'Acme Trading', addr_street_ln: '12 Galle Road', addr_city: 'Colombo', addr_country: 'Sri Lanka',
        contact: { name: 'Ravi Perera', email: 'ravi@acme.lk' },
      },
    }])
    expect(screen.queryByRole('region', { name: /form$/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()          // sending is not losing it
    // After Prepare the chat goes on as normal: the messages stay, no longer grouped under a form
    expect(screen.queryByRole('group', { name: /^Filling/ })).not.toBeInTheDocument()
    expect(screen.getByText('All filled in.')).toBeInTheDocument()
    expect(composer()).toHaveAttribute('placeholder', expect.stringMatching(/^Ask a question/))
  })

  it('/new inquiry shows the customer, contact and ports by name, and sends their ids and codes', async () => {
    const { calls } = online({
      'POST /assistant/conversations/7/messages': replies([{
        cli_id: 1, customer: 'Acme Exports Ltd', cp_id: 31, contact: 'Ravi Perera', origin: 'LKCMB', commodity: 'Garments',
        containers: [{ container_type: '40HC', qty: 2, destination: 'DEHAM', temperature: null },
          { container_type: '40RF', qty: 1, destination: 'DEHAM', temperature: -18 }],
        ports: { LKCMB: 'Colombo', DEHAM: 'Hamburg' },
      }, 'Filled it in.'], 'new_inquiry'),
      'POST /assistant/commands': () => json({ kind: 'action', conv_id: 7, action: action(), result: null }, 201),
      'GET /clients/clients/1/contacts': () => json([{ cpid: 30, name: 'Nimal Silva' }, { cpid: 31, name: 'Ravi Perera' }]),
    })
    const { user } = await renderPage()
    await open(user, '/new inquiry')
    await user.type(composer(), 'acme, ravi, colombo to hamburg 2x40HC and a 40RF at -18, garments{Enter}')
    await screen.findByText('Filled it in.')
    expect(valueOf('Customer')).toBe('Acme Exports Ltd')
    expect(valueOf('Contact Person')).toContain('Ravi Perera')            // the dropdown, with the customer's contacts
    expect(valueOf('Origin Port')).toBe('LKCMB')
    expect(within(form()).getAllByRole('combobox', { name: /^Destination Port/ }).map(el => (el as HTMLInputElement).value)).toEqual(['DEHAM', 'DEHAM'])
    expect((field('Temperature') as HTMLInputElement).value).toBe('-18')
    await user.click(within(form()).getByRole('button', { name: 'Prepare' }))

    expect(await screen.findByRole('region', { name: 'New inquiry' })).toBeInTheDocument()
    expect(calls('POST /assistant/commands')).toEqual([{
      command: 'new_inquiry', conv_id: 7, label: '/new inquiry - Acme Exports Ltd, from LKCMB: 2x 40HC to DEHAM, 1x 40RF to DEHAM',
      args: {
        cli_id: 1, cp_id: 31, origin: 'LKCMB', commodity: 'Garments',
        containers: [{ container_type: '40HC', qty: 2, destination: 'DEHAM' }, { container_type: '40RF', qty: 1, destination: 'DEHAM', temperature: -18 }],
      },
    }])
  })

  it('/new inquiry typed in the form: the picked customer brings its contacts, the first one chosen as before', async () => {
    const { calls } = online({
      'GET /clients/clients/2/contacts': () => json([{ cpid: 40, name: 'Mala Fernando' }]),
      'POST /assistant/conversations/7/messages': replies([{ origin: 'LKCMB' }, 'Filled the port of loading.'], 'new_inquiry'),
    })
    const { user } = await renderPage()
    await open(user, '/new inquiry')
    await user.type(control('Customer'), 'Global')
    await user.click(await screen.findByRole('option', { name: 'Global Trading Co' }))
    await waitFor(() => expect(valueOf('Contact Person')).toContain('Mala Fernando'))
    await user.type(composer(), 'from colombo{Enter}')
    await screen.findByText('Filled the port of loading.')
    expect(calls('POST /assistant/conversations/7/messages')[0].form).toEqual({
      name: 'new_inquiry', values: { customer: 'Global Trading Co', cli_id: 2, cp_id: 40, contact: 'Mala Fernando' },
    })
    expect(valueOf('Origin Port')).toBe('LKCMB')
  })

  it('a customer the chat picks leaves the contact for the user to name, so the form matches the AI\'s reply', async () => {
    const { calls } = online({
      'GET /clients/clients/1/contacts': () => json([{ cpid: 30, name: 'Nimal Silva' }]),
      'POST /assistant/conversations/7/messages': replies(
        [{ cli_id: 1, customer: 'Acme Exports Ltd' }, 'Filled the customer. Contact is still missing.'],
        [{ origin: 'LKCMB' }, 'Filled the port.'],
        'new_inquiry'),
    })
    const { user } = await renderPage()
    await open(user, '/new inquiry')
    await user.type(composer(), 'customer acme{Enter}')
    await screen.findByText('Filled the customer. Contact is still missing.')
    await user.type(composer(), 'from colombo{Enter}')
    await screen.findByText('Filled the port.')
    expect(valueOf('Contact Person')).toContain('New contact')
    expect(calls('POST /assistant/conversations/7/messages')[1].form).toEqual({
      name: 'new_inquiry', values: { cli_id: 1, customer: 'Acme Exports Ltd' },
    })
  })

  it('/find rates is filled from the chat and Search lists the rates', async () => {
    const { calls } = online({
      'POST /assistant/conversations/7/messages': replies([{ pol: 'LKCMB', pod: 'DEHAM', container_type: '40HC' }, 'Ready to search.'], 'find_rates'),
      'POST /assistant/commands': () => json({
        kind: 'result', conv_id: 7, action: null,
        result: { pol: 'LKCMB', pod: 'DEHAM', total: 1, rates: [{ rate_type: 'tariff', liner: 'MSC', container_type: '40HC', rate: 1850, currency: 'USD', valid_to: '2026-12-31' }] },
      }, 201),
    })
    const { user } = await renderPage()
    await open(user, '/find rates')
    await user.type(composer(), 'colombo to hamburg 40HC{Enter}')
    await screen.findByText('Ready to search.')
    await user.click(within(form()).getByRole('button', { name: 'Search' }))

    expect(await screen.findByText('1 rate from LKCMB to DEHAM:')).toBeInTheDocument()
    expect(within(screen.getByRole('table')).getByRole('row', { name: '40HC MSC USD 1850 tariff 2026-12-31' })).toBeInTheDocument()
    expect(calls('POST /assistant/commands')).toEqual([{ command: 'find_rates', args: { pol: 'LKCMB', pod: 'DEHAM', container_type: '40HC' }, conv_id: 7, label: '/find rates - LKCMB to DEHAM, 40HC' }])
  })

  it('/rates from text: the pasted rates fill the form, stay in the browser, and only Tariff can be sent', async () => {
    const paste = 'MSC rates\nCMB-HAM 40HC USD 1850\nvalid till 31 Dec'
    const { calls } = online({
      'POST /assistant/conversations/7/messages': replies(
        [{ text: paste, lin_id: 4, carrier: 'MSC', rate_type: 'tariff' }, 'Filled carrier, rate type and rates.'],
        [{ rate_type: 'nac' }, 'Changed the rate type to NAC.'],
        [{ rate_type: 'tariff' }, 'Back to Tariff.'],
        'rates_from_text'),
      'POST /assistant/commands': () => json({ kind: 'action', conv_id: 7, action: action({ tool_name: 'submit_rate_text', preview: { title: 'Send rates to review', fields: [] } }), result: null }, 201),
    }, { ...CAPS, commands: ['rates_from_text'] })
    const { user } = await renderPage('Procurement')
    await open(user, '/rates from text')
    await user.click(composer())
    await user.paste(paste)
    await user.keyboard('{Enter}')
    await screen.findByText('Filled carrier, rate type and rates.')
    expect(valueOf('Rates')).toBe(paste)
    expect(valueOf('Carrier')).toContain('MSC')

    await user.type(composer(), "actually it's NAC{Enter}")
    await screen.findByText('Changed the rate type to NAC.')
    expect(within(form()).getByText('Saving NAC rates here is not available yet. Only Tariff rates can be sent for now.')).toBeInTheDocument()
    expect(within(form()).getByRole('button', { name: 'Prepare' })).toBeDisabled()
    expect(calls('POST /assistant/conversations/7/messages')[1].form)       // the paste is not sent back
      .toEqual({ name: 'rates_from_text', values: { lin_id: 4, carrier: 'MSC', rate_type: 'tariff', has_text: true } })

    await user.type(composer(), 'no, tariff{Enter}')
    await screen.findByText('Back to Tariff.')
    await user.click(within(form()).getByRole('button', { name: 'Prepare' }))
    expect(await screen.findByRole('region', { name: 'Send rates to review' })).toBeInTheDocument()
    expect(calls('POST /assistant/commands')).toEqual([{ command: 'rates_from_text', args: { lin_id: 4, rate_type: 'tariff', text: paste }, conv_id: 7, label: `/rates from text - MSC, Tariff\n${paste}` }])
    expect(screen.getByText(/\/rates from text - MSC, Tariff/)).toBeInTheDocument()
  })

  it('a question while the form is open is answered and the form stays as it was', async () => {
    online({
      'POST /assistant/conversations/7/messages': replies([{ name: 'Acme Trading' }, 'Filled company name.'], [null, 'Acme Exports is in Colombo.']),
    }, { ...CAPS, commands: ['new_customer'] })
    const { user } = await renderPage()
    await open(user, '/new customer')
    await user.type(composer(), 'company Acme Trading{Enter}')
    await screen.findByText('Filled company name.')
    await user.type(composer(), "where is Acme Exports?{Enter}")
    await screen.findByText('Acme Exports is in Colombo.')
    expect(valueOf('Company Name')).toBe('Acme Trading')
    expect(isChanged('Company Name')).toBe(false)
  })

  it('a message that fails leaves the form as it was', async () => {
    let turn = 0
    online({
      'POST /assistant/conversations/7/messages': () => ++turn === 1
        ? new Response(sse(['form_fill', { form: 'new_customer', set: { name: 'Acme Trading' } }], ['delta', { text: 'Filled company name.' }], ['done', { message_id: null }]))
        : json({ detail: { error: 'daily_budget_exceeded', message: "You have used today's assistant allowance" } }, 429),
    }, { ...CAPS, commands: ['new_customer'] })
    const { user } = await renderPage()
    await open(user, '/new customer')
    await user.type(composer(), 'company Acme Trading{Enter}')
    await screen.findByText('Filled company name.')
    await user.type(composer(), 'city Colombo{Enter}')
    expect(await screen.findByText(/today's assistant allowance/)).toBeInTheDocument()
    expect(valueOf('Company Name')).toBe('Acme Trading')
    expect(valueOf('City')).toBe('')
  })

  it('a fill that arrives after the form was closed is ignored, and a reopened form starts clean', async () => {
    let stream!: ReadableStreamDefaultController<Uint8Array>
    online({
      'POST /assistant/conversations/7/messages': () => new Response(new ReadableStream({ start: c => { stream = c } })),
    }, { ...CAPS, commands: ['new_customer'] })
    const { user } = await renderPage()
    await open(user, '/new customer')
    await user.type(composer(), 'company Acme Trading{Enter}')
    await user.click(within(form()).getByRole('button', { name: 'Cancel' }))          // empty: closes at once
    expect(screen.queryByRole('region', { name: /form$/ })).not.toBeInTheDocument()
    await act(async () => {
      stream.enqueue(new TextEncoder().encode(sse(['form_fill', { form: 'new_customer', set: { name: 'Acme Trading' } }], ['done', { message_id: null }])))
      stream.close()
    })
    await screen.findByText('AI online')
    await open(user, '/new customer')
    expect(valueOf('Company Name')).toBe('')
  })

  it('Cancel or Close on a filled form asks first: Keep editing keeps it, Discard closes it', async () => {
    const { calls } = online({
      'POST /assistant/conversations/7/messages': replies([{ name: 'Acme Trading' }, 'Filled company name.']),
    }, { ...CAPS, commands: ['new_customer'] })
    const { user } = await renderPage()
    await open(user, '/new customer')
    await user.type(composer(), 'company Acme Trading{Enter}')
    await screen.findByText('Filled company name.')

    await user.click(within(form()).getByRole('button', { name: 'Cancel' }))
    const dialog = screen.getByRole('dialog', { name: 'Discard this form?' })
    expect(within(dialog).getByText('The details you gave for /new customer will be lost.')).toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', { name: 'Keep editing' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(valueOf('Company Name')).toBe('Acme Trading')

    await user.click(within(form()).getByRole('button', { name: 'Close form' }))
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Discard' }))
    expect(screen.queryByRole('region', { name: /form$/ })).not.toBeInTheDocument()
    expect(composer()).toHaveFocus()
    expect(calls('POST /assistant/commands')).toEqual([])
  })

  it('a lookup typed while a form is filled answers and leaves the form as it was', async () => {
    online({
      'POST /assistant/conversations/7/messages': replies([{ name: 'Acme Trading' }, 'Filled company name.']),
      'POST /assistant/commands': () => json({ kind: 'result', conv_id: 7, action: null, result: { customers: [], count: 0 } }, 201),
    }, { ...CAPS, commands: ['new_customer', 'find_customer'] })
    const { user } = await renderPage()
    await open(user, '/new customer')
    await user.type(composer(), 'company Acme Trading{Enter}')
    await screen.findByText('Filled company name.')

    await open(user, '/find customer')
    await user.keyboard('acme{Enter}')
    await screen.findByText('/find customer - acme')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(valueOf('Company Name')).toBe('Acme Trading')
  })

  it('clicking the chat already open does not ask about the form', async () => {
    online({
      'POST /assistant/conversations/7/messages': replies([{ name: 'Acme Trading' }, 'Filled company name.']),
      'GET /assistant/conversations': () => json([{ conv_id: 7, title: 'company Acme Trading', created_at: '2026-12-15T10:00:00Z', last_message_at: '2026-12-15T10:00:00Z' }]),
    }, { ...CAPS, commands: ['new_customer'] })
    const { user } = await renderPage()
    await open(user, '/new customer')
    await user.type(composer(), 'company Acme Trading{Enter}')
    await screen.findByText('Filled company name.')

    const history = screen.getByRole('navigation', { name: 'Chat history' })
    await user.click(await within(history).findByRole('button', { name: /company Acme Trading/ }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(valueOf('Company Name')).toBe('Acme Trading')
  })

  it('an empty form closes at once, without asking', async () => {
    online()
    const { user } = await renderPage()
    await open(user, '/new inquiry')
    await user.click(within(form()).getByRole('button', { name: 'Close form' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.queryByRole('region', { name: /form$/ })).not.toBeInTheDocument()
  })

  it('New chat or another command asks before a filled form is lost', async () => {
    online({
      'POST /assistant/conversations/7/messages': replies([{ name: 'Acme Trading' }, 'Filled company name.']),
    }, { ...CAPS, commands: ['new_customer', 'new_inquiry'] })
    const { user } = await renderPage()
    await open(user, '/new customer')
    await user.type(composer(), 'company Acme Trading{Enter}')
    await screen.findByText('Filled company name.')

    await user.click(within(screen.getByRole('navigation', { name: 'Chat history' })).getByRole('button', { name: 'New chat' }))
    await user.click(within(screen.getByRole('dialog', { name: 'Discard this form?' })).getByRole('button', { name: 'Keep editing' }))
    expect(screen.getByText('Filled company name.')).toBeInTheDocument()         // still the same chat
    expect(valueOf('Company Name')).toBe('Acme Trading')

    await open(user, '/new inquiry')
    await user.click(within(screen.getByRole('dialog', { name: 'Discard this form?' })).getByRole('button', { name: 'Discard' }))
    expect(screen.getByRole('region', { name: '/new inquiry form' })).toBeInTheDocument()
    expect(valueOf('Customer')).toBe('')
  })

  it('keeps the form open and names the bad fields when the backend refuses them', async () => {
    online({
      'POST /assistant/conversations/7/messages': replies([{ pol: 'LKCMB', pod: 'DEHAM', cargo_ready_date: '2026-01-01' }, 'Ready.'], 'find_rates'),
      'POST /assistant/commands': () => json({ detail: { error: 'invalid_arguments', message: 'Some fields are missing or invalid', fields: [{ loc: ['cargo_ready_date'], msg: 'must not be in the past' }] } }, 422),
    })
    const { user } = await renderPage()
    await open(user, '/find rates')
    await user.type(composer(), 'colombo hamburg ready 1 jan{Enter}')
    await screen.findByText('Ready.')
    await user.click(within(form()).getByRole('button', { name: 'Search' }))
    expect(await screen.findByText('Some fields are missing or invalid: cargo_ready_date must not be in the past')).toBeInTheDocument()
    expect(valueOf('Port of Loading')).toBe('LKCMB')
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

  it('copies a reply as text, a table as tab-separated rows', async () => {
    reply('Fresh Corp has 2 bookings:\n\n| # | Status |\n|---|---|\n| **3** | release order received |\n| 1 | booked |')
    const { user } = await renderPage()
    await user.type(composer(), 'which bookings does Fresh Corp have?{Enter}')
    await screen.findByRole('table')
    await user.click(screen.getAllByRole('button', { name: 'Copy reply' }).at(-1)!)        // the newest reply's
    expect(await navigator.clipboard.readText()).toBe('Fresh Corp has 2 bookings:\n\n#\tStatus\n3\trelease order received\n1\tbooked')
    expect(screen.getByRole('button', { name: 'Copied' })).toBeInTheDocument()
  })

  it('shows a quick command result as a table, with names exactly as stored', async () => {
    online({
      'POST /assistant/commands': () => json({ kind: 'result', conv_id: 7, action: null, result: { customers: [
        { cli_id: 1, name: 'Acme_Exports *Ltd*' }, { cli_id: 2, name: 'Global' }] }, count: 2 }, 201),
    })
    const { user } = await renderPage()
    await user.type(composer(), '/find customer a{Enter}')
    const table = await screen.findByRole('table')
    expect(within(table).getAllByRole('row').slice(1).map(r => r.textContent)).toEqual(['1Acme_Exports *Ltd*', '2Global'])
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
      { command: 'close_inquiry', args: { inq_id: 9, reason: 'Customer went with another forwarder' }, conv_id: null,
        label: '/close inquiry - #9 Acme Exports Ltd - LKCMB to DEHAM (quotation rejected): Customer went with another forwarder' },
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

describe('Command Center chat history', () => {
  const chat = (conv_id: number, title: string, at: string): { conv_id: number; title: string; created_at: string; last_message_at: string; pinned?: boolean } =>
    ({ conv_id, title, created_at: at, last_message_at: at })
  const history = () => screen.getByRole('navigation', { name: 'Chat history' })

  it('lists every chat on the right, newest first, and opens one with its messages and cards', async () => {
    const { calls } = online({
      'GET /assistant/conversations': () => json([chat(20, "show Acme's inquiries", '2026-12-15T10:32:00Z'), chat(17, '/new_booking', '2026-12-15T08:22:00Z')]),
      'GET /assistant/conversations/20': () => json({
        ...chat(20, "show Acme's inquiries", '2026-12-15T10:32:00Z'),
        messages: [
          { msg_id: 1, role: 'user', content: "show Acme's inquiries", created_at: '2026-12-15T10:30:00Z' },
          { msg_id: 2, role: 'assistant', content: 'Acme has **3** inquiries.', created_at: '2026-12-15T10:30:09Z' },
        ],
        actions: [],
      }),
      'POST /assistant/conversations/20/messages': () => new Response(sse(['delta', { text: 'More.' }], ['done', { message_id: null }])),
    })
    const { user } = await renderPage()
    const items = await within(history()).findAllByRole('button', { name: /show Acme's inquiries|\/new booking/ })
    expect(items.map(b => b.textContent?.split('2026')[0])).toEqual(["show Acme's inquiries", '/new booking'])

    await user.click(items[0])
    expect((await screen.findByText('3')).tagName).toBe('STRONG')                 // the reply, formatted
    expect(screen.getAllByText("show Acme's inquiries")).toHaveLength(2)          // in the list and in the thread
    expect(within(history()).getByRole('button', { name: /show Acme's inquiries/ })).toHaveAttribute('aria-current', 'true')

    await user.type(composer(), 'and more?{Enter}')
    expect(await screen.findByText('More.')).toBeInTheDocument()
    expect(calls('POST /assistant/conversations')).toEqual([])          // the reopened chat goes on
  })

  it('New chat starts a clean thread; the next message opens a new conversation', async () => {
    const { calls } = online({
      'GET /assistant/conversations': () => json([chat(20, 'old chat', '2026-12-15T10:32:00Z')]),
      'POST /assistant/conversations/7/messages': () => new Response(sse(['delta', { text: 'Hello again.' }], ['done', { message_id: null }])),
    })
    const { user } = await renderPage()
    await user.type(composer(), 'first{Enter}')
    expect(await screen.findByText('Hello again.')).toBeInTheDocument()
    await user.click(within(history()).getByRole('button', { name: 'New chat' }))
    expect(screen.queryByText('Hello again.')).not.toBeInTheDocument()
    expect(screen.getByText(/press \/ for commands/)).toBeInTheDocument()
    await user.type(composer(), 'second{Enter}')
    await screen.findByText('Hello again.')
    expect(calls('POST /assistant/conversations')).toHaveLength(2)
  })

  it('shows older chats on request, from before the oldest one listed', async () => {
    const page = Array.from({ length: 50 }, (_, i) => chat(100 - i, `chat ${100 - i}`, `2026-12-15T10:${String(59 - i).padStart(2, '0')}:00Z`))
    const { fetchMock } = online({
      'GET /assistant/conversations': (_b, _i, url) => json(url.searchParams.get('before') ? [chat(3, 'very old', '2026-11-01T09:00:00Z')] : page),
    })
    const { user } = await renderPage()
    await user.click(await within(history()).findByRole('button', { name: 'Show older chats' }))
    expect(await within(history()).findByRole('button', { name: /very old/ })).toBeInTheDocument()
    const urls = fetchMock.mock.calls.map(([u]) => String(u)).filter(u => u.includes('/assistant/conversations?'))
    expect(urls.at(-1)).toContain('before=2026-12-15T10%3A10%3A00Z')
    expect(within(history()).queryByRole('button', { name: 'Show older chats' })).not.toBeInTheDocument()
  })

  const rowOfChat = async (title: RegExp) =>
    (await within(history()).findByRole('button', { name: title })).closest('li') as HTMLElement
  const pinned = (c: ReturnType<typeof chat>) => ({ ...c, pinned: true })

  it('pins a chat: it moves under Pinned, and can be unpinned again', async () => {
    let list = [chat(20, 'rates for MSC', '2026-12-15T10:32:00Z'), chat(17, 'Acme inquiry', '2026-12-15T08:22:00Z')]
    const { calls } = online({
      'GET /assistant/conversations': () => json(list),
      'PATCH /assistant/conversations/17': body => {
        const want = (body as { pinned: boolean }).pinned
        list = want ? [pinned(list[1]), list[0]] : [list[1], { ...list[0], pinned: false }]
        return json(want ? list[0] : list[1])
      },
    })
    const { user } = await renderPage()
    await user.click(within(await rowOfChat(/Acme inquiry/)).getByRole('button', { name: 'Pin chat' }))
    const group = await within(history()).findByRole('list', { name: 'Pinned' })
    expect(within(group).getByRole('button', { name: /Acme inquiry/ })).toBeInTheDocument()
    expect(within(within(history()).getByRole('list', { name: 'Recent' })).getByRole('button', { name: /rates for MSC/ })).toBeInTheDocument()

    await user.click(within(await rowOfChat(/Acme inquiry/)).getByRole('button', { name: 'Unpin chat' }))
    await waitFor(() => expect(within(history()).queryByRole('list', { name: 'Pinned' })).not.toBeInTheDocument())
    expect(calls('PATCH /assistant/conversations/17')).toEqual([{ pinned: true }, { pinned: false }])
  })

  it('deletes a chat only after asking; Cancel keeps it', async () => {
    const { calls } = online({
      'GET /assistant/conversations': () => json([chat(20, 'rates for MSC', '2026-12-15T10:32:00Z'), chat(17, 'Acme inquiry', '2026-12-15T08:22:00Z')]),
      'DELETE /assistant/conversations/17': () => json({ message: 'Chat deleted' }),
    })
    const { user } = await renderPage()
    await user.click(within(await rowOfChat(/Acme inquiry/)).getByRole('button', { name: 'Delete chat' }))
    const dialog = screen.getByRole('dialog', { name: 'Delete this chat?' })
    expect(within(dialog).getByText(/Acme inquiry/)).toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }))
    expect(calls('DELETE /assistant/conversations/17')).toEqual([])

    await user.click(within(await rowOfChat(/Acme inquiry/)).getByRole('button', { name: 'Delete chat' }))
    await user.click(within(screen.getByRole('dialog', { name: 'Delete this chat?' })).getByRole('button', { name: 'Delete' }))
    await waitFor(() => expect(within(history()).queryByRole('button', { name: /Acme inquiry/ })).not.toBeInTheDocument())
    expect(within(history()).getByRole('button', { name: /rates for MSC/ })).toBeInTheDocument()
    expect(calls('DELETE /assistant/conversations/17')).toHaveLength(1)
  })

  it('deleting the open chat starts a new one', async () => {
    online({
      'GET /assistant/conversations': () => json([chat(7, 'first', '2026-12-15T10:32:00Z')]),
      'POST /assistant/conversations/7/messages': () => new Response(sse(['delta', { text: 'Hello again.' }], ['done', { message_id: null }])),
      'DELETE /assistant/conversations/7': () => json({ message: 'Chat deleted' }),
    })
    const { user } = await renderPage()
    await user.type(composer(), 'first{Enter}')
    await screen.findByText('Hello again.')
    await user.click(within(await rowOfChat(/first/)).getByRole('button', { name: 'Delete chat' }))
    await user.click(within(screen.getByRole('dialog', { name: 'Delete this chat?' })).getByRole('button', { name: 'Delete' }))
    await waitFor(() => expect(screen.queryByText('Hello again.')).not.toBeInTheDocument())
    expect(screen.getByText(/press \/ for commands/)).toBeInTheDocument()
  })

  it('a chat that could not be deleted stays, with a note', async () => {
    online({
      'GET /assistant/conversations': () => json([chat(17, 'Acme inquiry', '2026-12-15T08:22:00Z')]),
      'DELETE /assistant/conversations/17': () => json({ detail: { error: 'conversation_not_found', message: 'gone' } }, 404),
    })
    const { user } = await renderPage()
    await user.click(within(await rowOfChat(/Acme inquiry/)).getByRole('button', { name: 'Delete chat' }))
    await user.click(within(screen.getByRole('dialog', { name: 'Delete this chat?' })).getByRole('button', { name: 'Delete' }))
    expect(await within(history()).findByText("Couldn't delete that chat. Please try again.")).toBeInTheDocument()
    expect(within(history()).getByRole('button', { name: /Acme inquiry/ })).toBeInTheDocument()
  })

  it('older chats page back from the oldest recent chat, never from a pinned one', async () => {
    const page = [pinned(chat(1, 'pinned long ago', '2026-01-01T09:00:00Z')),
      ...Array.from({ length: 50 }, (_, i) => chat(100 - i, `chat ${100 - i}`, `2026-12-15T10:${String(59 - i).padStart(2, '0')}:00Z`))]
    const { fetchMock } = online({
      'GET /assistant/conversations': (_b, _i, url) => json(url.searchParams.get('before') ? [] : page),
    })
    const { user } = await renderPage()
    await user.click(await within(history()).findByRole('button', { name: 'Show older chats' }))
    const urls = fetchMock.mock.calls.map(([u]) => String(u)).filter(u => u.includes('/assistant/conversations?'))
    await waitFor(() => expect(urls.length).toBeGreaterThan(1))
    expect(fetchMock.mock.calls.map(([u]) => String(u)).filter(u => u.includes('before=')).at(-1)).toContain('before=2026-12-15T10%3A10%3A00Z')
  })
})

