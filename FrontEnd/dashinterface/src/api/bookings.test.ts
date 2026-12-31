import { afterEach, describe, expect, it, vi } from 'vitest'
import { apiCreateBookingRequest, apiGetBookingRequests, apiGetPendingConfirmationBookings, apiSearchInttraBooking, apiValidateInttraBooking, type BookingRequestPayload } from './bookings'
import { setSessionBearerToken } from './client'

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

  it('reads the release-order queue from /booking-requests/pending-confirmation, with the session bearer token when there is one', async () => {
    const rows = [{ booking_id: 7 }]
    const fetchMock = vi.fn(async () => json(rows))
    vi.stubGlobal('fetch', fetchMock)
    expect(await apiGetPendingConfirmationBookings()).toEqual(rows)
    setSessionBearerToken('tok-1')
    try {
      await apiGetPendingConfirmationBookings()
    } finally {
      setSessionBearerToken(undefined)
    }
    const [[url, noToken], [, withToken]] = fetchMock.mock.calls as unknown as [string, RequestInit][]
    expect(url).toMatch(/\/booking-requests\/pending-confirmation$/)
    expect(new Headers(noToken.headers).get('Authorization')).toBeNull()
    expect(new Headers(withToken.headers).get('Authorization')).toBe('Bearer tok-1')
  })

  it('rejects with the backend message when the queue fails to load', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => json({ detail: 'Queue down' }, 500)))
    vi.spyOn(console, 'error').mockImplementation(() => {})
    await expect(apiGetPendingConfirmationBookings()).rejects.toThrow('Queue down')
    vi.restoreAllMocks()
  })

  it('assigns new booking requests to Procurement employee 6 until authentication is enabled', async () => {
    const fetchMock = vi.fn(async () => json({ booking_id: 77 }))
    vi.stubGlobal('fetch', fetchMock)
    await apiCreateBookingRequest({ inq_id: 40 } as BookingRequestPayload)
    const [, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit]
    expect(JSON.parse(String(init.body))).toEqual({ inq_id: 40, emp_id_proc: 6 })
  })
})
