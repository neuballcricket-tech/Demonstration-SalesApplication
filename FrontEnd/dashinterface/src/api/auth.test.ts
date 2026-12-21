import { afterEach, describe, expect, it, vi } from 'vitest'
import { apiAuthOptions, apiCompleteSso, apiLogout, apiMe, apiSignOut, apiStartSso, apiSwitchUser, backendSignIn } from './auth'
import { getSessionBearerToken, setSessionBearerToken } from './client'

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  apiSignOut()
})

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
const calls = (mock: ReturnType<typeof vi.fn>) => mock.mock.calls as [string, RequestInit][]

describe('Microsoft sign-in', () => {
  it('apiAuthOptions reads what the sign-in screen offers', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => json({ sso: true, dev_login: false })))
    await expect(apiAuthOptions()).resolves.toEqual({ sso: true, dev_login: false })
  })

  it('apiStartSso sends the browser to the Microsoft URL', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => json({ auth_url: 'https://login.microsoftonline.com/t/authorize?x=1' })))
    const assign = vi.fn()
    vi.stubGlobal('location', { ...window.location, assign })
    await apiStartSso()
    expect(assign).toHaveBeenCalledWith('https://login.microsoftonline.com/t/authorize?x=1')
  })

  it('apiCompleteSso posts code and stores token', async () => {
    const fetchMock = vi.fn(async () => json({ access_token: 'tok-7', token_type: 'bearer', expires_in: 900 }))
    vi.stubGlobal('fetch', fetchMock)
    await apiCompleteSso('one-time-code')
    const [url, init] = calls(fetchMock)[0]
    expect(url).toMatch(/\/auth\/session$/)
    expect(init.method).toBe('POST')
    expect(init.credentials).toBe('include')
    expect(JSON.parse(String(init.body))).toEqual({ code: 'one-time-code' })
    expect(getSessionBearerToken()).toBe('tok-7')
  })

  it('apiMe returns the signed-in user with roles and permissions', async () => {
    setSessionBearerToken('tok-7')
    const me = { emp_id: 7, name: 'Asha', dept: 'sales', roles: ['sales'], permissions: ['lookup.read'] }
    const fetchMock = vi.fn(async () => json(me))
    vi.stubGlobal('fetch', fetchMock)
    await expect(apiMe()).resolves.toEqual(me)
    expect(new Headers(calls(fetchMock)[0][1].headers).get('Authorization')).toBe('Bearer tok-7')
  })

  it('apiLogout ends the server session and forgets the token, even if the call fails', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    setSessionBearerToken('tok-7')
    const fetchMock = vi.fn(async () => json({ detail: 'down' }, 503))
    vi.stubGlobal('fetch', fetchMock)
    await apiLogout()
    const [url, init] = calls(fetchMock)[0]
    expect(url).toMatch(/\/auth\/logout$/)
    expect(init.credentials).toBe('include')
    expect(getSessionBearerToken()).toBeUndefined()
  })
})

describe('apiSwitchUser (dev login)', () => {
  it('resolves to null without logging when the backend has no switch-user route, and drops an old token', async () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {})
    setSessionBearerToken('old')
    const fetchMock = vi.fn().mockResolvedValueOnce(json({ detail: 'Not Found' }, 404))
    vi.stubGlobal('fetch', fetchMock)

    expect(await apiSwitchUser(9)).toBeNull()
    const [url, init] = calls(fetchMock)[0]
    expect(url).toMatch(/\/auth\/switch-user\/9$/)
    expect(init.method).toBe('POST')
    expect(init.credentials).toBe('include')
    expect(getSessionBearerToken()).toBeUndefined()
    expect(consoleError).not.toHaveBeenCalled()
  })

  it('rejects with the status on other failures', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(json({ detail: 'down' }, 500)))
    await expect(apiSwitchUser(9)).rejects.toMatchObject({ status: 500, message: 'down' })
  })

  it('keeps the token, and other calls wait for the sign-in in flight', async () => {
    let answer!: (res: Response) => void
    const fetchMock = vi.fn((url: string) => url.includes('/auth/switch-user/')
      ? new Promise<Response>(resolve => { answer = resolve })
      : Promise.resolve(json([])))
    vi.stubGlobal('fetch', fetchMock)
    void apiSwitchUser(3)
    let settled = false
    const waiting = backendSignIn().then(() => { settled = true })
    const { get } = await import('./client')
    const later = get('/x')
    await Promise.resolve()
    expect(settled).toBe(false)
    answer(json({ emp_id: 3, name: 'Carol CS', access_token: 'tok-3' }))
    await waiting
    await later
    expect(getSessionBearerToken()).toBe('tok-3')
    const [, init] = calls(fetchMock).find(([url]) => url.endsWith('/x'))!
    expect(new Headers(init.headers).get('Authorization')).toBe('Bearer tok-3')
  })
})
