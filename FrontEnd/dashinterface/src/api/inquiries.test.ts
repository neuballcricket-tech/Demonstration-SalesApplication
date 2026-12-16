import { afterEach, describe, expect, it, vi } from 'vitest'
import { BE_STAGE_TO_FE, apiAdvanceWorkflow, apiCreateInquiry, apiCreateInquiryOldNew, apiCreateInquiryOldOld } from './inquiries'
import { setSessionBearerToken } from './client'

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  setSessionBearerToken(undefined)
})

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
const sent = (fetchMock: ReturnType<typeof vi.fn>) => fetchMock.mock.calls.map(c => {
  const [url, init] = c as [string, RequestInit]
  return [init.method, url.replace(/^.*?\/inquiries\//, '/inquiries/'), JSON.parse(init.body as string)]
})

describe('inquiry creation validation', () => {
  it.each([
    ['new-new', () => apiCreateInquiry({ customer_name: 'Example' })],
    ['old-new', () => apiCreateInquiryOldNew({ cli_id: 1 })],
    ['old-old', () => apiCreateInquiryOldOld({ cli_id: 1, cp_id: 2 })],
  ] as const)('validates %s with the same payload and authorization as create', async (route, create) => {
    setSessionBearerToken('test-token')
    const fetchMock = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(json({ can_submit: true, issues: [{ severity: 'warning', message: 'Review this value' }] }))
      .mockResolvedValueOnce(json({ inq_id: 3 }, 201))
    vi.stubGlobal('fetch', fetchMock)

    await expect(create()).resolves.toEqual({ inq_id: 3 })
    expect(fetchMock).toHaveBeenCalledTimes(2)
    const [[validateUrl, validate], [createUrl, request]] = fetchMock.mock.calls
    expect(String(createUrl)).toMatch(new RegExp(`/inquiries/inquiries-${route}$`))
    expect(validateUrl).toBe(`${createUrl}/validate`)
    expect(validate?.body).toBe(request?.body)
    expect(new Headers(validate?.headers).get('Authorization')).toBe('Bearer test-token')
    expect(new Headers(request?.headers).get('Authorization')).toBe('Bearer test-token')
  })

  it.each([
    [200, { can_submit: false, issues: [{ field: 'containers[0].commodity_index', message: 'Select a commodity' }] }, 'Container 1.commodity_index: Select a commodity'],
    [422, { detail: [{ loc: ['inquiry', 'origin'], msg: 'Field required' }] }, 'inquiry.origin: Field required'],
  ] as const)('blocks creation when validation fails with status %d', async (status, body, message) => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValueOnce(json(body, status))
    vi.stubGlobal('fetch', fetchMock)

    await expect(apiCreateInquiryOldOld({ cli_id: 1, cp_id: 2 })).rejects.toThrow(message)
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })
})

describe('apiAdvanceWorkflow', () => {
  it('creates the missing workflow row and retries when the PATCH answers 404', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(json({ detail: 'Workflow not found' }, 404))
      .mockResolvedValueOnce(json({ wf_id: 1 }))
      .mockResolvedValueOnce(json({ success: true }))
    vi.stubGlobal('fetch', fetchMock)

    expect(await apiAdvanceWorkflow('INQ-1', 'completed', 12)).toEqual({ success: true })
    expect(sent(fetchMock)).toEqual([
      ['PATCH', '/inquiries/workflow/12', { stage: 'completed' }],
      ['POST', '/inquiries/workflow', { inq_id: 12, flow_id: 1, stage: 'rate_check_in_progress' }],
      ['PATCH', '/inquiries/workflow/12', { stage: 'completed' }],
    ])
  })

  it('rethrows other failures without creating a row', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const fetchMock = vi.fn().mockResolvedValueOnce(json({ detail: 'Stage 404 is not allowed' }, 422))
    vi.stubGlobal('fetch', fetchMock)

    await expect(apiAdvanceWorkflow('INQ-1', 'completed', 12)).rejects.toMatchObject({ status: 422, message: 'Stage 404 is not allowed' })
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })
})

describe('KYC workflow stages (DAT-06)', () => {
  it('shows an inquiry whose workflow is still kyc_pending at Rate Check', () => {
    expect(BE_STAGE_TO_FE.kyc_pending).toBe('rate-check')
  })

  it('never sends kyc_approved, which is not a backend stage', async () => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    expect(await apiAdvanceWorkflow('INQ-1', 'kyc-verification', 12)).toEqual({ success: false })
    expect(fetchMock).not.toHaveBeenCalled()
  })
})
