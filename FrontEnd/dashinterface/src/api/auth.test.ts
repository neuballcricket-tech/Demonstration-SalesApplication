import { afterEach, describe, expect, it, vi } from 'vitest'
import { apiSwitchUser } from './auth'
import { getSessionBearerToken, setSessionBearerToken } from './client'

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  setSessionBearerToken(undefined)
})

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

describe('apiSwitchUser', () => {
  it('resolves to null without logging when the backend has no switch-user route, and drops an old token', async () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {})
    setSessionBearerToken('old')
    const fetchMock = vi.fn().mockResolvedValueOnce(json({ detail: 'Not Found' }, 404))
    vi.stubGlobal('fetch', fetchMock)

    expect(await apiSwitchUser(9)).toBeNull()
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect(url).toMatch(/\/auth\/switch-user\/9$/)
    expect(init.method).toBe('POST')
    expect(getSessionBearerToken()).toBeUndefined()
    expect(consoleError).not.toHaveBeenCalled()
  })

  it('rejects with the status on other failures', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(json({ detail: 'down' }, 500)))
    await expect(apiSwitchUser(9)).rejects.toMatchObject({ status: 500, message: 'down' })
  })
})
