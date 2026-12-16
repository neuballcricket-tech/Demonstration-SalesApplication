import { afterEach, describe, expect, it, vi } from 'vitest'
import { apiRecordQuotationResponse, type AcceptedQuotationRow } from '../../../api'
import { matchRateContainers } from '../rateContainerMatching'
import { buildAcceptedOptions, canBookAcceptedOptionsTogether } from './quotationAcceptance'

afterEach(() => vi.unstubAllGlobals())

describe('container-scoped options', () => {
  it('matches every same-type line at the rate destination and excludes other destinations', () => {
    expect(matchRateContainers([
      { id: 10, type: "20'GP", destination: 'SGSIN' },
      { id: 11, type: '20GP', destination: 'sgsin' },
      { id: 12, type: '20GP', destination: 'MYPKG' },
      { id: 13, type: '40HC', destination: 'SGSIN' },
    ], '20GP', 'SGSIN')).toEqual([10, 11])
    expect(matchRateContainers([{ id: 10, type: '20GP', destination: 'SGSIN' }], '40HC', 'SGSIN')).toEqual([])
  })

  const quoted = [
    { option_id: 201, rate_id: 45, cont_id: 10 },
    { option_id: 202, rate_id: 78, cont_id: 10 },
    { option_id: 203, rate_id: 45, cont_id: 11 },
  ]

  it('uses option IDs when a rate ID is reused across containers', () => {
    expect(buildAcceptedOptions(quoted, { 10: 201, 11: 203 })).toEqual([
      { option_id: 201, rate_id: 45, cont_id: 10, is_accepted: true },
      { option_id: 203, rate_id: 45, cont_id: 11, is_accepted: true },
    ])
    expect(buildAcceptedOptions(quoted, { 10: 203, 11: 203 })).toBeNull()
    expect(buildAcceptedOptions(quoted, { 10: 201 })).toBeNull()
    expect(buildAcceptedOptions([{ ...quoted[0], cont_id: null }], { 10: 201 })).toBeNull()
  })

  it('sends all selected containers and propagates a failed response save', async () => {
    const fetch = vi.fn().mockResolvedValue(new Response(
      JSON.stringify({ detail: 'Option validation failed' }), { status: 422 },
    ))
    vi.stubGlobal('fetch', fetch)
    const accepted_options = buildAcceptedOptions(quoted, { 10: 201, 11: 203 })!
    const payload = { quote_id: 1, status: 'accepted' as const, accepted_options }
    await expect(apiRecordQuotationResponse(1, payload)).rejects.toThrow('Option validation failed')
    expect(fetch).toHaveBeenCalledWith(expect.stringContaining('/quotations/1/response'), expect.objectContaining({
      method: 'PATCH',
      body: JSON.stringify(payload),
    }))
  })

  it('keeps accepted rates for separate sailings out of a single booking', () => {
    const first = { cont_id: 10, schedule_id: 1, agreed_rate: '850' } as AcceptedQuotationRow
    expect(canBookAcceptedOptionsTogether([first, { ...first, cont_id: 11 }])).toBe(true)
    expect(canBookAcceptedOptionsTogether([first, { ...first, cont_id: 11, schedule_id: 2 }])).toBe(false)
  })
})
