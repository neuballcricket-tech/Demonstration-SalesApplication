import { afterEach, describe, expect, it, vi } from 'vitest'
import type { OceanSchedule } from '../types'
import { apiSwitchUser } from './auth'
import {
  apiApproveRateUpload, apiConfirmUploadFlags, apiCreateAdhocRate, apiFetchAllRates, apiCreatePort, apiCreateRateUpload, apiGetRateUploadReview, apiGetTradeLanes,
  apiEditUploadRows, apiIngestTariffRates, apiPatchUploadRow, apiPatchUploadSheet, apiReviewUploadRows, apiSetUploadRowsDecision, apiUploadBulkTariffRates, apiValidatePort, apiValidateTariffRates,
} from './rates'

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
const stubFetch = (...responses: Response[]) => {
  const fetchMock = vi.fn()
  for (const r of responses) fetchMock.mockResolvedValueOnce(r)
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}
const call = (fetchMock: ReturnType<typeof vi.fn>, i = 0) => {
  const [url, init] = fetchMock.mock.calls[i] as [string, RequestInit]
  return { url, init, headers: new Headers(init.headers) }
}

describe('apiGetTradeLanes', () => {
  it('reads both trln_* and tr_ln_* rows, trims names and drops rows without an id or name', async () => {
    const fetchMock = stubFetch(json([
      { trln_id: 1, trln_name: ' Asia - Europe ' },
      { tr_ln_id: 2, tr_ln_name: 'Asia - America' },
      { tr_ln_id: 3, tr_ln_name: '   ' },
      { tr_ln_name: 'No id' },
      { trln_id: 0, trln_name: 'Zero id' },
    ]))
    expect(await apiGetTradeLanes()).toEqual([
      { trln_id: 1, trln_name: 'Asia - Europe' },
      { trln_id: 2, trln_name: 'Asia - America' },
      { trln_id: 0, trln_name: 'Zero id' },
    ])
    expect(call(fetchMock).url).toMatch(/\/liners\/trade-lanes$/)
  })
})

describe('port validate and create', () => {
  it('sends the switch-user token as a bearer header, and a fresh switch drops the old one', async () => {
    const fetchMock = stubFetch(
      json({ emp_id: 6, access_token: 'tok-1' }),
      json({ status: 'not_found' }),
      json({ emp_id: 7 }),
      json({ unlocode: 'LKCMB', name: 'Colombo', country: 'LK' }),
    )
    await apiSwitchUser(6)
    expect(await apiValidatePort('  colombo ')).toEqual({ status: 'not_found' })
    const validate = call(fetchMock, 1)
    expect(validate.url).toMatch(/\/liners\/ports\/validate\?q=colombo$/)
    expect(validate.init.method).toBe('GET')
    expect(validate.headers.get('Authorization')).toBe('Bearer tok-1')
    expect(validate.headers.get('Content-Type')).toBeNull()

    await apiSwitchUser(7)
    await apiCreatePort({ unlocode: 'LKCMB', name: 'Colombo', country: 'LK' })
    const create = call(fetchMock, 3)
    expect(create.url).toMatch(/\/liners\/ports$/)
    expect(create.init.method).toBe('POST')
    expect(create.headers.get('Authorization')).toBeNull()
    expect(create.headers.get('Content-Type')).toBe('application/json')
    expect(JSON.parse(create.init.body as string)).toEqual({ unlocode: 'LKCMB', name: 'Colombo', country: 'LK' })
  })

  it('reports an unavailable port service on 503 and the backend message otherwise', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    stubFetch(json({}, 503), json({ detail: { error: 'constraint_violation', constraint: 'port_unique' } }, 422))
    await expect(apiValidatePort('x')).rejects.toThrow('The port service is unavailable. Please retry.')
    await expect(apiCreatePort({ unlocode: 'LKCMB', name: 'Colombo', country: 'LK' }))
      .rejects.toThrow('Duplicate entry - this record already exists')
  })
})

describe('apiUploadBulkTariffRates', () => {
  it('posts the standardized template to bulk-upload', async () => {
    const fetchMock = stubFetch(json({ inserted_count: 1, tar_ids: [9], failed_count: 0, failed_rows: [] }))
    await apiUploadBulkTariffRates(new File(['x'], 'rates.xlsx'), 'standardized')
    const { url, init } = call(fetchMock)
    expect(url).toMatch(/\/rates\/tariff-rates\/bulk-upload\?sheet_type=standardized$/)
    expect(init.body).toBeInstanceOf(FormData)
  })
})

describe('apiIngestTariffRates', () => {
  it('posts the reviewed rows with a longer timeout than the 15s default', async () => {
    const timeout = vi.spyOn(AbortSignal, 'timeout')
    const fetchMock = stubFetch(json({ inserted_count: 1, tar_ids: [9], failed_count: 0, failed_rows: [] }))
    const row = { liner: 'ONE', trade_lane: 'Asia - Europe', origin: 'LKCMB', destination: 'DEHAM', container_type: '40HC', rate: 1200, currency: 'USD', valid_from: '2026-12-01', valid_to: '2026-12-31', max_weight: 28000 }
    await apiIngestTariffRates([row])
    const { url, init } = call(fetchMock)
    expect(url).toMatch(/\/rates\/tariff-rates\/ingest$/)
    expect(JSON.parse(init.body as string)).toEqual([row])
    expect(timeout).toHaveBeenCalledWith(120_000)
  })
})

describe('AI rate uploads', () => {
  it('starts an upload for a carrier with the file as multipart', async () => {
    const fetchMock = stubFetch(json({ upload_id: 4, lin_id: 5, status: 'queued' }, 201))
    await apiCreateRateUpload(new File(['x'], 'one.xlsx'), 5)
    const { url, init } = call(fetchMock)
    expect(url).toMatch(/\/rates\/tariff-uploads\?lin_id=5$/)
    expect(init.method).toBe('POST')
    expect(init.body).toBeInstanceOf(FormData)
  })

  it('loads the review and approves with a longer timeout than the 15s default', async () => {
    const timeout = vi.spyOn(AbortSignal, 'timeout')
    const fetchMock = stubFetch(json({ rows: [] }), json({ upload_id: 4, inserted: 3 }))
    await apiGetRateUploadReview(4)
    await apiApproveRateUpload(4)
    expect(call(fetchMock, 0).url).toMatch(/\/rates\/tariff-uploads\/4\/review$/)
    expect(call(fetchMock, 1).url).toMatch(/\/rates\/tariff-uploads\/4\/approve$/)
    expect(timeout).toHaveBeenCalledWith(120_000)
  })

  it('confirms by change group and excludes many rows in one call', async () => {
    const fetchMock = stubFetch(json({ message: '27 flag(s) confirmed' }), json({ message: '2 row(s) set to exclude' }))
    await apiConfirmUploadFlags(4, { change_group: 'MED|40GP|USD|+1,140' })
    await apiSetUploadRowsDecision(4, [10, 11], 'exclude')
    expect(call(fetchMock, 0).url).toMatch(/\/4\/confirm$/)
    expect(JSON.parse(call(fetchMock, 0).init.body as string)).toEqual({ change_group: 'MED|40GP|USD|+1,140' })
    expect(call(fetchMock, 1).url).toMatch(/\/4\/rows\/decision$/)
    expect(JSON.parse(call(fetchMock, 1).init.body as string)).toEqual({ row_ids: [10, 11], decision: 'exclude' })
  })

  it('edits one row with PATCH, with the longer timeout (a port choice can change every rate of a large workbook)', async () => {
    const timeout = vi.spyOn(AbortSignal, 'timeout')
    const fetchMock = stubFetch(json({ rows: [{ row_id: 10 }, { row_id: 11 }] }))
    const out = await apiPatchUploadRow(4, 10, { rate: 1200, destination: 'DEHAM' })
    expect(out.rows.map(r => r.row_id)).toEqual([10, 11])
    const { url, init } = call(fetchMock)
    expect(url).toMatch(/\/4\/rows\/10$/)
    expect(init.method).toBe('PATCH')
    expect(JSON.parse(init.body as string)).toEqual({ rate: 1200, destination: 'DEHAM' })
    expect(timeout).toHaveBeenCalledWith(120_000)
  })

  it('rejects or brings back a sheet with the longer timeout', async () => {
    const timeout = vi.spyOn(AbortSignal, 'timeout')
    stubFetch(json({ sheet_id: 3 }))
    await apiPatchUploadSheet(4, 3, { skip: true })
    expect(timeout).toHaveBeenCalledWith(120_000)
  })

  it('approves, rejects or undoes rates in one call, and gets the changed rates back', async () => {
    const timeout = vi.spyOn(AbortSignal, 'timeout')
    const fetchMock = stubFetch(json({ rows: [{ row_id: 10 }] }))
    const out = await apiReviewUploadRows(4, [10, 11], 'approve')
    const { url, init } = call(fetchMock)
    expect(url).toMatch(/\/rates\/tariff-uploads\/4\/rows\/review$/)
    expect(init.method).toBe('POST')
    expect(JSON.parse(init.body as string)).toEqual({ row_ids: [10, 11], verdict: 'approve' })
    expect(out.rows).toEqual([{ row_id: 10 }])
    expect(timeout).toHaveBeenCalledWith(120_000)
  })

  it('sets other dates on the rates a question covers', async () => {
    const fetchMock = stubFetch(json({ rows: [] }))
    await apiEditUploadRows(4, [10, 11], { valid_from: '2026-07-08', valid_to: '2026-07-31' })
    const { url, init } = call(fetchMock)
    expect(url).toMatch(/\/4\/rows\/edit$/)
    expect(JSON.parse(init.body as string)).toEqual({ row_ids: [10, 11], changes: { valid_from: '2026-07-08', valid_to: '2026-07-31' } })
  })

  it('answers a question on rates by check, and rejects or brings back a sheet', async () => {
    const fetchMock = stubFetch(json({ message: '2 flag(s) confirmed' }), json({ sheet_id: 3 }), json({ sheet_id: 3 }))
    await apiConfirmUploadFlags(4, { row_ids: [10, 11], flag_code: 'validity_conflict' })
    await apiPatchUploadSheet(4, 3, { skip: true })
    await apiPatchUploadSheet(4, 3, { skip: false })
    expect(JSON.parse(call(fetchMock, 0).init.body as string)).toEqual({ row_ids: [10, 11], flag_code: 'validity_conflict' })
    expect(call(fetchMock, 1).url).toMatch(/\/4\/sheets\/3$/)
    expect(JSON.parse(call(fetchMock, 1).init.body as string)).toEqual({ skip: true })
    expect(JSON.parse(call(fetchMock, 2).init.body as string)).toEqual({ skip: false })
  })
})

describe('apiValidateTariffRates', () => {
  it('posts the file to the validate endpoint via FormData', async () => {
    const body = {
      total_rows: 2, valid_count: 1, invalid_count: 1,
      rows: [
        { row_number: 1, valid: true, errors: [], data: { liner: 'ONE' } },
        { row_number: 2, valid: false, errors: ["Liner 'ACME' not found", "Destination 'ZZZZZ' not found in port table"], data: { liner: 'ACME' } },
      ],
    }
    const fetchMock = stubFetch(json(body))
    const result = await apiValidateTariffRates(new File(['x'], 'rates.xlsx'))
    expect(result.valid_count).toBe(1)
    expect(result.invalid_count).toBe(1)
    expect(result.rows).toHaveLength(2)
    expect(result.rows[0].valid).toBe(true)
    expect(result.rows[1].errors).toContain("Liner 'ACME' not found")
    const { url, init } = call(fetchMock)
    expect(url).toMatch(/\/rates\/tariff-rates\/validate$/)
    expect(init.body).toBeInstanceOf(FormData)
  })
})

describe('apiCreateAdhocRate', () => {
  const schedule = {
    scac: 'MSCU', originUnloc: 'LKCMB', destinationUnloc: 'DEHAM', vesselName: 'MSC Anna', voyageNumber: null,
    originDepartureDate: '2026-12-10', allowsRORO: false, legs: null, linId: 5,
  } as unknown as OceanSchedule

  it('sends the schedule without empty fields, plus the adhoc rate', async () => {
    const fetchMock = stubFetch(json({ adhoc_id: 1, schedule_id: 2 }))
    const rate = { rate: 1200, valid_from: '2026-12-01', valid_to: '2026-12-31', remark: 'spot' }
    expect(await apiCreateAdhocRate(schedule, rate)).toEqual({ adhoc_id: 1, schedule_id: 2 })
    const { url, init } = call(fetchMock)
    expect(url).toMatch(/\/rates\/adhoc-rates$/)
    expect(JSON.parse(init.body as string)).toEqual({
      schedule: {
        scac: 'MSCU', lin_id: 5, origin_unloc: 'LKCMB', destination_unloc: 'DEHAM',
        vessel_name: 'MSC Anna', origin_departure_date: '2026-12-10', allows_roro: false,
      },
      adhoc_rate: rate,
    })
  })

  it('keeps the required schedule keys even when they are empty', async () => {
    const fetchMock = stubFetch(json({ adhoc_id: 1, schedule_id: 2 }))
    await apiCreateAdhocRate({ ...schedule, scac: null, linId: null }, { rate: 1, valid_from: 'a', valid_to: 'b' })
    const sent = JSON.parse(call(fetchMock).init.body as string).schedule
    expect(sent).toHaveProperty('scac', null)
    expect(sent).not.toHaveProperty('lin_id')
  })
})

describe('apiFetchAllRates', () => {
  const respond = (refused: string[]) => vi.fn(async (url: string) => {
    const path = String(url).replace(/^.*?(\/rates\/|\/liners|\/trade)/, '$1')
    if (refused.some(r => path.startsWith(r))) return new Response(JSON.stringify({ detail: { error: 'forbidden' } }), { status: 403 })
    return new Response('[]', { status: 200, headers: { 'Content-Type': 'application/json' } })
  })

  it('asks only for the lists of the types given', async () => {
    const fetchMock = respond([])
    vi.stubGlobal('fetch', fetchMock)
    await apiFetchAllRates(['FAK'])
    const paths = fetchMock.mock.calls.map(c => String(c[0]))
    expect(paths.some(p => p.includes('/rates/fak-rates'))).toBe(true)
    expect(paths.some(p => p.includes('/rates/tariff-rates') || p.includes('/rates/nac-rates'))).toBe(false)
  })

  it('rejects with 403 when every list asked for is refused, and keeps the others when only some are', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.stubGlobal('fetch', respond(['/rates/fak-rates', '/rates/nac-rates']))
    await expect(apiFetchAllRates(['FAK', 'NAC'])).rejects.toMatchObject({ status: 403 })
    vi.stubGlobal('fetch', respond(['/rates/nac-rates']))
    await expect(apiFetchAllRates(['FAK', 'NAC'])).resolves.toEqual([])
  })
})
