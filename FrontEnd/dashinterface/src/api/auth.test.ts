import { afterEach, describe, expect, it, vi } from 'vitest'
import { apiRenewSignIn, apiSignOut, apiSwitchUser, backendSignIn } from './auth'
import { getSessionBearerToken, setSessionBearerToken } from './client'

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  apiSignOut()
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

  it('keeps the token, and backendSignIn waits for the sign-in in flight', async () => {
    let answer!: (res: Response) => void
    vi.stubGlobal('fetch', vi.fn(() => new Promise<Response>(resolve => { answer = resolve })))
    void apiSwitchUser(3)
    let settled = false
    const waiting = backendSignIn().then(() => { settled = true })
    await Promise.resolve()
    expect(settled).toBe(false)
    answer(json({ emp_id: 3, name: 'Carol CS', access_token: 'tok-3' }))
    await waiting
    expect(getSessionBearerToken()).toBe('tok-3')
  })

  it('renews the sign-in as the same employee, and not after sign-out', async () => {
    const fetchMock = vi.fn(async () => json({ emp_id: 2, access_token: 'tok-2' }))
    vi.stubGlobal('fetch', fetchMock)
    await apiSwitchUser(2)
    expect(await apiRenewSignIn()).toBe(true)
    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(String((fetchMock.mock.calls as unknown[][])[1][0])).toMatch(/\/auth\/switch-user\/2$/)

    apiSignOut()
    expect(getSessionBearerToken()).toBeUndefined()
    expect(await apiRenewSignIn()).toBe(false)
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })
})
