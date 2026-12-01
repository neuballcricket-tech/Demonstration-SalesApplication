import { act, render, screen } from '@testing-library/react'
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
