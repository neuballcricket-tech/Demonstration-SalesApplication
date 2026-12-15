import { afterEach, describe, expect, it, vi } from 'vitest'
import { getCapabilities, sendMessage, type AssistantEvent } from './assistant'
import { apiSignOut, apiSwitchUser } from './auth'

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  apiSignOut()
})

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

describe('assistant API', () => {
  it('signs in again once when the token has expired, and repeats the call with the new token', async () => {
    const tokens = ['tok-old', 'tok-new']
    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      if (url.includes('/auth/switch-user/')) return json({ emp_id: 1, access_token: tokens.shift() })
      const auth = (init?.headers as Record<string, string>).Authorization
      return auth === 'Bearer tok-new' ? json({ commands: [] }) : json({ detail: { error: 'token_expired', message: 'Expired' } }, 401)
    })
    vi.stubGlobal('fetch', fetchMock)
    vi.spyOn(console, 'error').mockImplementation(() => {})
    await apiSwitchUser(1)

    expect(await getCapabilities()).toEqual({ commands: [] })
    expect(fetchMock.mock.calls.map(([url]) => String(url).replace(/^.*?(\/(auth|assistant))/, '$1'))).toEqual([
      '/auth/switch-user/1', '/assistant/capabilities', '/auth/switch-user/1', '/assistant/capabilities',
    ])
  })

  it('gives up with the status and code when nobody is signed in', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => json({ detail: { error: 'not_authenticated', message: 'Sign in first' } }, 401)))
    vi.spyOn(console, 'error').mockImplementation(() => {})
    await expect(getCapabilities()).rejects.toMatchObject({ status: 401, code: 'not_authenticated', message: 'Sign in first' })
  })

  it('reads events framed with CRLF and a last event with no blank line after it', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('event: delta\r\ndata: {"text":"a"}\r\n\r\nevent: done\r\ndata: {"message_id":1}')))
    const events: AssistantEvent[] = []
    await sendMessage(7, 'hi', e => events.push(e))
    expect(events).toEqual([{ event: 'delta', data: { text: 'a' } }, { event: 'done', data: { message_id: 1 } }])
  })
})
