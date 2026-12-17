import { afterEach, describe, expect, it, vi } from 'vitest'
import { del, formatBackendError, get, patch, post } from './client'

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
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
