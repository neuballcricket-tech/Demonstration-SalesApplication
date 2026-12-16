import { afterEach, expect, it, vi } from 'vitest'
import { apiFetchCompletedRateRequests } from './rateRequests'

afterEach(() => vi.unstubAllGlobals())

it('adapts grouped completed requests for Workspace and preserves legacy flat options', async () => {
  const first = { option_id: 41, rate_id: 7, rate_type: 'fak_rates', rate: null }
  const second = { ...first, option_id: 42 }
  vi.stubGlobal('fetch', vi.fn(async () => Response.json({ requests: [
    { request_id: 1, containers: [{ cont_id: 10, options: [first] }, { cont_id: 11, options: [second] }] },
    { request_id: 2, options: [first] },
    { request_id: 3, containers: [] },
  ] })))

  const { requests } = await apiFetchCompletedRateRequests()
  expect(requests.map(request => request.options)).toEqual([
    [{ ...first, cont_id: 10 }, { ...second, cont_id: 11 }],
    [first],
    [],
  ])
})
