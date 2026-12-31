import { act, renderHook, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import * as api from '../api/approvals'
import { grant, SE_LIKE } from '../test/personas'
import { useApprovalCount } from './useApprovalCount'

const row = (id: number) => ({ approval_id: id, status: 'pending' }) as api.ApprovalRow

beforeEach(() => { vi.useFakeTimers({ shouldAdvanceTime: true }) })
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks() })

describe('useApprovalCount', () => {
  it('counts the pending approvals waiting for a decider', async () => {
    vi.spyOn(api, 'apiApprovalInbox').mockResolvedValue([row(1), row(2)])
    const { result } = renderHook(() => useApprovalCount(grant({ 'quotation.approve_below_margin': 3 })))
    await waitFor(() => expect(result.current).toBe(2))
  })

  it('asks nothing for someone who cannot decide', async () => {
    const inbox = vi.spyOn(api, 'apiApprovalInbox').mockResolvedValue([row(1)])
    const { result } = renderHook(() => useApprovalCount(SE_LIKE))
    await act(async () => { await vi.advanceTimersByTimeAsync(61_000) })
    expect(inbox).not.toHaveBeenCalled()
    expect(result.current).toBe(0)
  })

  it('refreshes every minute and when approvals change', async () => {
    const inbox = vi.spyOn(api, 'apiApprovalInbox').mockResolvedValue([row(1)])
    renderHook(() => useApprovalCount(grant({ 'quotation.approve_low_margin': 3 })))
    await waitFor(() => expect(inbox).toHaveBeenCalledTimes(1))
    await act(async () => { await vi.advanceTimersByTimeAsync(60_000) })
    expect(inbox).toHaveBeenCalledTimes(2)
    act(() => api.announceApprovalsChanged())
    await waitFor(() => expect(inbox).toHaveBeenCalledTimes(3))
  })

  it('keeps the last count when a refresh fails', async () => {
    const inbox = vi.spyOn(api, 'apiApprovalInbox').mockResolvedValueOnce([row(1), row(2)]).mockRejectedValueOnce(new Error('down'))
    const { result } = renderHook(() => useApprovalCount(grant({ 'quotation.approve_low_margin': 3 })))
    await waitFor(() => expect(result.current).toBe(2))
    act(() => api.announceApprovalsChanged())
    await waitFor(() => expect(inbox).toHaveBeenCalledTimes(2))
    expect(result.current).toBe(2)
  })
})
