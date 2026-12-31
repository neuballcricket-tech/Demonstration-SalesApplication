import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  ACCESS_DENIED_MESSAGE, SERVER_UNREACHABLE_MESSAGE, del, formatBackendError, get, getSessionBearerToken, onSignedOut,
  patch, post, postFile, refreshSession, setSessionBearerToken,
} from './client'

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  vi.useRealTimers()
  setSessionBearerToken(undefined)
})

const respond = (status: number, body: unknown) =>
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })))

describe('formatBackendError', () => {
  it('lists Pydantic field errors without the body prefix', () => {
    const body = { detail: [{ loc: ['body', 'containers', 0, 'qty'], msg: 'must be positive' }, { loc: ['body'], msg: 'bad body' }] }
    expect(formatBackendError(422, body)).toBe('Validation error - containers.0.qty: must be positive; bad body')
  })

  it('names a duplicate for a unique constraint and quotes other constraint messages', () => {
    expect(formatBackendError(422, { detail: { error: 'constraint_violation', constraint: 'client_name_unique' } }))
      .toBe('Duplicate entry - this record already exists')
    expect(formatBackendError(422, { detail: { error: 'constraint_violation', constraint: 'fk_lin', message: 'Unknown liner' } }))
      .toBe('Constraint violation - Unknown liner')
    expect(formatBackendError(422, { detail: { error: 'constraint_violation', constraint: 'fk_lin' } }))
      .toBe('Constraint violation - fk_lin')
  })

  it('reports an unavailable database', () => {
    expect(formatBackendError(503, { detail: { error: 'database_unavailable', message: 'down' } }))
      .toBe('Database unavailable - please try again later')
  })

  it('uses a message or a plain string detail, else the status', () => {
    expect(formatBackendError(400, { detail: { message: 'Inquiry is closed' } })).toBe('Inquiry is closed')
    expect(formatBackendError(404, { detail: 'Not found' })).toBe('Not found')
    expect(formatBackendError(500, { detail: [] })).toBe('Server error (500)')
    expect(formatBackendError(502, null)).toBe('Server error (502)')
    expect(formatBackendError(502, 'gateway')).toBe('Server error (502)')
  })
})

describe('request helpers', () => {
  it.each([
    ['GET', () => get('/x')],
    ['POST', () => post('/x', {})],
    ['PATCH', () => patch('/x', {})],
    ['DELETE', () => del('/x')],
  ])('%s throws the readable backend message and logs the body', async (method, call) => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {})
    respond(404, { detail: 'Not found' })
    await expect(call()).rejects.toMatchObject({ message: 'Not found', status: 404 })
    expect(consoleError).toHaveBeenCalledWith(`${method} /x failed 404:`, { detail: 'Not found' })
  })

  it('falls back to the status when the error body is not JSON', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.stubGlobal('fetch', vi.fn(async () => new Response('oops', { status: 500 })))
    await expect(get('/x')).rejects.toThrow('Server error (500)')
  })

  it('DELETE resolves to undefined on 204 No Content or an empty 200, and still parses a JSON body', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(null, { status: 204 })))
    await expect(del('/x')).resolves.toBeUndefined()
    vi.stubGlobal('fetch', vi.fn(async () => new Response('', { status: 200 })))
    await expect(del('/x')).resolves.toBeUndefined()
    respond(200, { deleted: 3 })
    await expect(del('/x')).resolves.toEqual({ deleted: 3 })
  })

  // The 3 Dec backend build returns decimals as strings ("1550.00"); the app works with numbers
  it('turns decimal-string money fields into numbers, in lists and nested rows, and leaves other fields alone', async () => {
    respond(200, [{
      crate_id: 6, rate: '1550.00', surcharge_amt: '-12.5', currency: 'USD', voyage: '123', credit_limit: null,
      options: [{ amt: '100.00', margin: '10', final_amt: '110.00', agreed_rate: 'n/a' }],
    }])
    await expect(get('/rates/contracted-rates')).resolves.toEqual([{
      crate_id: 6, rate: 1550, surcharge_amt: -12.5, currency: 'USD', voyage: '123', credit_limit: null,
      options: [{ amt: 100, margin: 10, final_amt: 110, agreed_rate: 'n/a' }],
    }])
    respond(200, { cancellationfee: '75.00', preferred_rate: '900.5' })
    await expect(post('/x', {})).resolves.toEqual({ cancellationfee: 75, preferred_rate: 900.5 })
    respond(200, { amt: '5.00' })
    await expect(patch('/x', {})).resolves.toEqual({ amt: 5 })
    respond(200, { rate: '1.10' })
    await expect(del('/x')).resolves.toEqual({ rate: 1.1 })
  })

  it('turns the rate review\'s previous rate and price move into numbers too', async () => {
    respond(200, { rows: [{ rate: '10506.00', prev_rate: '9006.00', delta: '1500.00' }] })
    await expect(get('/rates/tariff-uploads/14/review')).resolves.toEqual({ rows: [{ rate: 10506, prev_rate: 9006, delta: 1500 }] })
  })

  it('gives every GET a timeout signal', async () => {
    respond(200, [])
    await get('/x')
    const init = vi.mocked(fetch).mock.calls[0][1] as RequestInit
    expect(init.signal).toBeInstanceOf(AbortSignal)
  })
})

const reply = (status: number, body: unknown = {}) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
const calls = () => (vi.mocked(fetch).mock.calls as [string, RequestInit][])
const authHeader = (init: RequestInit) => new Headers(init.headers).get('Authorization')

describe('signed-in requests', () => {
  it.each([
    ['GET', () => get('/x')],
    ['PATCH', () => patch('/x', {})],
    ['DELETE', () => del('/x')],
    ['POST file', () => postFile('/x', new File(['a'], 'a.txt'))],
    ['POST', () => post('/x', {})],
  ])('attaches bearer on %s', async (_, call) => {
    setSessionBearerToken('tok-1')
    vi.stubGlobal('fetch', vi.fn(async () => reply(200, {})))
    await call()
    expect(authHeader(calls()[0][1])).toBe('Bearer tok-1')
  })

  it('sends no Authorization header when signed out', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => reply(200, [])))
    await get('/x')
    expect(authHeader(calls()[0][1])).toBeNull()
  })

  it('401 triggers one refresh then retries once with the new token', async () => {
    setSessionBearerToken('old')
    vi.stubGlobal('fetch', vi.fn()
      .mockResolvedValueOnce(reply(401, { detail: 'Token expired' }))
      .mockResolvedValueOnce(reply(200, { access_token: 'new', token_type: 'bearer', expires_in: 900 }))
      .mockResolvedValueOnce(reply(200, { ok: true })))
    await expect(get('/x')).resolves.toEqual({ ok: true })
    const [first, refresh, retry] = calls()
    expect(authHeader(first[1])).toBe('Bearer old')
    expect(refresh[0]).toMatch(/\/auth\/refresh$/)
    expect(refresh[1].method).toBe('POST')
    expect(refresh[1].credentials).toBe('include')
    expect(authHeader(retry[1])).toBe('Bearer new')
    expect(calls()).toHaveLength(3)
  })

  it('concurrent 401s share one refresh', async () => {
    setSessionBearerToken('old')
    vi.stubGlobal('fetch', vi.fn(async (url: string, init: RequestInit) => {
      if (url.endsWith('/auth/refresh')) return reply(200, { access_token: 'new' })
      return authHeader(init) === 'Bearer new' ? reply(200, { ok: true }) : reply(401, {})
    }))
    await Promise.all([get('/a'), get('/b'), patch('/c', {})])
    expect(calls().filter(([url]) => url.endsWith('/auth/refresh'))).toHaveLength(1)
  })

  it('refresh 409 retries once then succeeds', async () => {
    vi.useFakeTimers()
    vi.stubGlobal('fetch', vi.fn()
      .mockResolvedValueOnce(reply(409, { detail: { error: 'refresh_stale' } }))
      .mockResolvedValueOnce(reply(200, { access_token: 'new' })))
    const result = refreshSession()
    await vi.advanceTimersByTimeAsync(300)
    await expect(result).resolves.toBe(true)
    expect(calls()).toHaveLength(2)
  })

  it('failed refresh emits signed-out and throws status 401', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    setSessionBearerToken('old')
    const signedOut = vi.fn()
    const stop = onSignedOut(signedOut)
    vi.stubGlobal('fetch', vi.fn()
      .mockResolvedValueOnce(reply(401, {}))
      .mockResolvedValueOnce(reply(401, { detail: { error: 'session_expired', message: 'ended' } })))
    await expect(get('/x')).rejects.toMatchObject({ status: 401 })
    expect(signedOut).toHaveBeenCalledTimes(1)
    expect(calls()).toHaveLength(2)
    stop()
  })

  it.each([
    ['a 503', () => Promise.resolve(reply(503, { detail: { error: 'database_unavailable' } }))],
    ['a network error', () => Promise.reject(new TypeError('Failed to fetch'))],
  ])('keeps the session when the refresh fails with %s, and throws a retryable error', async (_, refreshAnswer) => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    setSessionBearerToken('old')
    const signedOut = vi.fn()
    const stop = onSignedOut(signedOut)
    vi.stubGlobal('fetch', vi.fn(async (url: string) => url.endsWith('/auth/refresh') ? refreshAnswer() : reply(401, {})))
    await expect(get('/x')).rejects.toMatchObject({ status: 503, message: SERVER_UNREACHABLE_MESSAGE })
    expect(signedOut).not.toHaveBeenCalled()
    expect(getSessionBearerToken()).toBe('old')
    stop()
  })

  it('does not refresh for a 401 from an /auth/ call', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.stubGlobal('fetch', vi.fn(async () => reply(401, { detail: { error: 'invalid_handoff', message: 'expired' } })))
    await expect(post('/auth/session', { code: 'c' })).rejects.toMatchObject({ status: 401, message: 'expired' })
    expect(calls()).toHaveLength(1)
  })

  it('403 throws access message with status 403', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.stubGlobal('fetch', vi.fn(async () => reply(403, { detail: 'Missing permission' })))
    await expect(get('/x')).rejects.toMatchObject({ status: 403, message: ACCESS_DENIED_MESSAGE })
    expect(ACCESS_DENIED_MESSAGE).toBe("You don't have access to this. Ask your administrator if you need it.")
  })

  // RBAC Phase 6: they have access, a colleague must approve (e.g. completing KYC they prepared)
  it("403 self_approval keeps the server's message", async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.stubGlobal('fetch', vi.fn(async () => reply(403, { detail: { error: 'self_approval', message: 'Someone else must approve this.' } })))
    await expect(patch('/kyc/kyc-requests/clients/6/stage?stage=kyc_completed')).rejects.toMatchObject({
      status: 403, message: 'Someone else must approve this.',
    })
  })

  it('403 for any other reason still shows the access message', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.stubGlobal('fetch', vi.fn(async () => reply(403, { detail: { error: 'forbidden', message: 'Missing customer.kyc_approve:A' } })))
    await expect(get('/x')).rejects.toMatchObject({ status: 403, message: ACCESS_DENIED_MESSAGE })
  })
})
