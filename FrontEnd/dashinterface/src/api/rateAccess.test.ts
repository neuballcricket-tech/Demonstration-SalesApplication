import { afterEach, describe, expect, it, vi } from 'vitest'
import { apiListRateAccess, apiSetRateAccess } from './rateAccess'

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

function stubFetch(response: Response) {
  const fetchMock = vi.fn(async (_url: string, _init?: RequestInit) => response)
  vi.stubGlobal('fetch', fetchMock)
  return () => {
    const [url, init] = fetchMock.mock.calls[0]
    return { path: String(url).replace(/^.*?(\/access\/)/, '$1'), method: init?.method ?? 'GET', body: init?.body ? JSON.parse(String(init.body)) : undefined }
  }
}

const ROW = { emp_id: 21, name: 'Dilini Test', primary_role: 'SE', rate_types: ['fak_rates'], valid_to: null, reason: 'FAK desk' }

describe('rate access API', () => {
  it('lists the staff the caller may set rate types for', async () => {
    const call = stubFetch(json([ROW]))
    expect(await apiListRateAccess()).toEqual([ROW])
    expect(call()).toEqual({ path: '/access/rate-types/staff', method: 'GET', body: undefined })
  })

  it("replaces a person's rate types with a PUT carrying the types, reason and end", async () => {
    const call = stubFetch(json(ROW))
    await apiSetRateAccess(21, { rate_types: ['fak_rates', 'nac'], reason: 'FAK desk', valid_to: '2099-01-31T18:29:59.000Z' })
    expect(call()).toEqual({
      path: '/access/rate-types/21', method: 'PUT',
      body: { rate_types: ['fak_rates', 'nac'], reason: 'FAK desk', valid_to: '2099-01-31T18:29:59.000Z' },
    })
  })

  it("rejects with the server's message when the change is refused", async () => {
    stubFetch(json({ detail: { error: 'self_assignment', message: "You can't set your own rate types" } }, 403))
    vi.spyOn(console, 'error').mockImplementation(() => {})
    await expect(apiSetRateAccess(21, { rate_types: [], reason: 'x' })).rejects.toMatchObject({
      status: 403, message: "You can't set your own rate types",
    })
  })
})
