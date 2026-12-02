import { afterEach, describe, expect, it, vi } from 'vitest'
import type { OceanSchedule } from '../types'
import { apiGetEnrichedScheduleRates, apiSaveSchedules } from './schedules'

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

const stubFetch = (body: unknown) => {
  const fetchMock = vi.fn(async (_url: string) => new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } }))
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

describe('apiSaveSchedules', () => {
  it('posts snake_case schedules without null or missing fields', async () => {
    const fetchMock = stubFetch([11])
    const schedule = {
      scac: 'MSCU', linId: 5, vesselName: 'MSC Anna', voyageNumber: null, originUnloc: 'LKCMB',
      destinationUnloc: 'DEHAM', totalDuration: 21, allowsRORO: false, legs: [{ seq: 1 }],
    } as unknown as OceanSchedule
    expect(await apiSaveSchedules([schedule])).toEqual([11])
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toMatch(/\/inquiries\/schedules$/)
    expect(init.method).toBe('POST')
    expect(JSON.parse(init.body as string)).toEqual([{
      scac: 'MSCU', lin_id: 5, vessel_name: 'MSC Anna', origin_unloc: 'LKCMB', destination_unloc: 'DEHAM',
      total_duration: 21, allows_roro: false, legs: [{ seq: 1 }],
    }])
  })

  it('allows a longer timeout than the 15s default for a large selection', async () => {
    stubFetch([])
    const timeout = vi.spyOn(AbortSignal, 'timeout')
    await apiSaveSchedules([])
    expect(timeout).toHaveBeenCalledWith(60_000)
  })
})

describe('apiGetEnrichedScheduleRates', () => {
  it('adds the search filters, upper-cases the SCAC and skips empty ones', async () => {
    const fetchMock = stubFetch({})
    await apiGetEnrichedScheduleRates({ inq_id: 4, cargo_ready_date: '2026-12-05', weeks_out: 0, direct_only: true, scac: ' mscu ' })
    expect(fetchMock.mock.calls[0][0]).toMatch(/\/inquiries\/schedules\/enriched\?inq_id=4&cargo_ready_date=2026-12-05&weeks_out=0&direct_only=true&scac=MSCU$/)

    await apiGetEnrichedScheduleRates({ direct_only: false, scac: '  ' })
    expect(fetchMock.mock.calls[1][0]).toMatch(/\/inquiries\/schedules\/enriched$/)
  })
})
