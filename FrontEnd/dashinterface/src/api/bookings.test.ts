import { afterEach, describe, expect, it, vi } from 'vitest'
import { apiGetBookingRequests, apiSearchInttraBooking, apiValidateInttraBooking } from './bookings'

afterEach(() => {
  vi.unstubAllGlobals()
})

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

describe('apiValidateInttraBooking', () => {
  it('returns the validator result as sent', async () => {
    const result = { can_submit: true, errors: [], warnings: [] }
    const fetchMock = vi.fn(async () => json(result))
    vi.stubGlobal('fetch', fetchMock)
    expect(await apiValidateInttraBooking(12, { a: 1 })).toEqual(result)
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toMatch(/\/booking-requests\/12\/inttra-booking\/validate$/)
    expect(init.method).toBe('POST')
  })

  it('turns Pydantic 422 errors into blocking issues without the body prefix', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => json({ detail: [
      { loc: ['body', 'parties', 0, 'name'], msg: 'Field required' },
      { msg: 'Bad payload' },
    ] }, 422)))
    expect(await apiValidateInttraBooking(12, {})).toEqual({
      can_submit: false,
      errors: [
        { severity: 'error', code: 'PYDANTIC_VALIDATION', field: 'parties.0.name', message: 'Field required', source: 'PYDANTIC' },
        { severity: 'error', code: 'PYDANTIC_VALIDATION', field: '', message: 'Bad payload', source: 'PYDANTIC' },
      ],
      warnings: [],
    })
  })

  it('returns null when the validator fails or cannot be reached', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => json({}, 500)))
    expect(await apiValidateInttraBooking(12, {})).toBeNull()
    vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('Failed to fetch') }))
    expect(await apiValidateInttraBooking(12, {})).toBeNull()
  })

  it('rethrows an abort so the caller can drop a stale check', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new DOMException('aborted', 'AbortError') }))
    await expect(apiValidateInttraBooking(12, {})).rejects.toMatchObject({ name: 'AbortError' })
  })
})

describe('booking routes', () => {
  it('reads booking requests from /booking-requests/made and encodes an INTTRA reference', async () => {
    const fetchMock = vi.fn(async () => json([]))
    vi.stubGlobal('fetch', fetchMock)
    await apiGetBookingRequests()
    await apiSearchInttraBooking('A/B 1', 'id')
    const urls = fetchMock.mock.calls.map(c => (c as unknown as [string])[0])
    expect(urls[0]).toMatch(/\/booking-requests\/made$/)
    expect(urls[1]).toMatch(/\/booking-requests\/A%2FB%201\/inttra-booking\?search_by=id$/)
  })
})
