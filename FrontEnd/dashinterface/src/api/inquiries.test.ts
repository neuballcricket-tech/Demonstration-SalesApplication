import { afterEach, describe, expect, it, vi } from 'vitest'
import { BE_STAGE_TO_FE, apiAdvanceWorkflow } from './inquiries'

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
const sent = (fetchMock: ReturnType<typeof vi.fn>) => fetchMock.mock.calls.map(c => {
  const [url, init] = c as [string, RequestInit]
  return [init.method, url.replace(/^.*?\/inquiries\//, '/inquiries/'), JSON.parse(init.body as string)]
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
