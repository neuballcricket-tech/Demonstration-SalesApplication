import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  apiApprovalInbox, apiAskQuoteApproval, apiCancelApproval, apiDecideApproval, apiMarginLimits, apiMyApprovals,
  apiQuoteApproval, apiSetMarginLimits,
} from './approvals'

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
    return {
      path: String(url).replace(/^.*?(\/(approvals|quotations)\/)/, '$1'), method: init?.method ?? 'GET',
      body: init?.body ? JSON.parse(String(init.body)) : undefined,
    }
  }
}

const STATUS = { quote_id: 5, required: 'below_margin', lowest_margin_pct: '7.50', target_pct: '10.00', floor_pct: '5.00', request: null, can_send: false }

describe('approvals API', () => {
  it("reads a quote's approval status", async () => {
    const call = stubFetch(json(STATUS))
    expect(await apiQuoteApproval(5)).toEqual(STATUS)
    expect(call()).toEqual({ path: '/quotations/5/approval', method: 'GET', body: undefined })
  })

  it('asks for approval with the note', async () => {
    const call = stubFetch(json(STATUS))
    await apiAskQuoteApproval(5, 'Customer is comparing')
    expect(call()).toEqual({ path: '/quotations/5/approval', method: 'POST', body: { note: 'Customer is comparing' } })
  })

  it('lists the inbox and my requests', async () => {
    let call = stubFetch(json([]))
    await apiApprovalInbox()
    expect(call().path).toBe('/approvals/inbox')
    vi.unstubAllGlobals()
    call = stubFetch(json([]))
    await apiMyApprovals()
    expect(call().path).toBe('/approvals/mine')
  })

  it('decides and cancels', async () => {
    let call = stubFetch(json({ approval_id: 3, status: 'rejected' }))
    await apiDecideApproval(3, 'reject', 'Too thin')
    expect(call()).toEqual({ path: '/approvals/3/decision', method: 'POST', body: { decision: 'reject', reason: 'Too thin' } })
    vi.unstubAllGlobals()
    call = stubFetch(json({ approval_id: 3, status: 'cancelled' }))
    await apiCancelApproval(3)
    expect(call()).toMatchObject({ path: '/approvals/3/cancel', method: 'POST' })
  })

  it('reads and saves margin limits', async () => {
    let call = stubFetch(json({ current: null, history: [] }))
    await apiMarginLimits()
    expect(call()).toMatchObject({ path: '/approvals/margin-limits', method: 'GET' })
    vi.unstubAllGlobals()
    call = stubFetch(json({ current: null, history: [] }, 201))
    await apiSetMarginLimits({ target_pct: 10, floor_pct: 5, effective_from: '2027-01-01', decision_ref: 'BC minutes' })
    expect(call()).toEqual({
      path: '/approvals/margin-limits', method: 'POST',
      body: { target_pct: 10, floor_pct: 5, effective_from: '2027-01-01', decision_ref: 'BC minutes' },
    })
  })

  it("rejects with the server's message and code when refused", async () => {
    stubFetch(json({ detail: { error: 'self_approval', message: 'Someone else must approve this.' } }, 403))
    vi.spyOn(console, 'error').mockImplementation(() => {})
    await expect(apiDecideApproval(3, 'approve')).rejects.toMatchObject({
      status: 403, code: 'self_approval', message: 'Someone else must approve this.',
    })
  })

  it('keeps the code of a 409', async () => {
    stubFetch(json({ detail: { error: 'not_pending', message: 'This request is already approved' } }, 409))
    vi.spyOn(console, 'error').mockImplementation(() => {})
    await expect(apiCancelApproval(3)).rejects.toMatchObject({ status: 409, code: 'not_pending' })
  })
})
