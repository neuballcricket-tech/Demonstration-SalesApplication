import { fetchWithSession, throwApiError } from './client'

/** Amounts and percentages in a snapshot are decimal strings, e.g. "1400.00", "7.50". */
export interface ApprovalSnapshotOption {
  container_type: string | null
  qty: number | null
  currency: string | null
  amt: string | null
  final_amt: string | null
  margin_pct: string | null
}

/** What the approver sees: the quote as it was when approval was asked for. */
export interface ApprovalSnapshot {
  quote_id?: number
  inq_id?: number
  customer?: string | null
  origin?: string | null
  destination?: string | null
  lowest_margin_pct?: string | null
  target_pct?: string | null
  floor_pct?: string | null
  options?: ApprovalSnapshotOption[]
}

export type ApprovalStatus = 'pending' | 'approved' | 'rejected' | 'cancelled'

/** One approval request (GET /approvals/inbox, /approvals/mine). kind: quote_below_margin | quote_low_margin | kyc_activation … */
export interface ApprovalRow {
  approval_id: number
  kind: string
  subject_type: string
  subject_id: number
  status: ApprovalStatus
  requested_by: number
  requested_by_name: string | null
  snapshot: ApprovalSnapshot
  note: string | null
  decided_by: number | null
  decided_by_name: string | null
  decided_at: string | null
  reason: string | null
  due_at: string | null
  created_at: string | null
  /** Past its turnaround time (inbox only). */
  overdue: boolean
  /** The caller decides as the kind's backup, e.g. the Sales Head for a Sales Manager's request (inbox only). */
  as_backup: boolean
}

/** Whether a quote needs a margin approval before it is sent (GET /quotations/{id}/approval). */
export interface QuoteApprovalStatus {
  quote_id: number
  /** below_margin: a Sales Manager (or the Sales Head) approves; low_margin: the Sales Head. */
  required: 'below_margin' | 'low_margin' | null
  lowest_margin_pct: string | null
  target_pct: string | null
  floor_pct: string | null
  /** The latest request for the quote as it is now, if any. */
  request: ApprovalRow | null
  can_send: boolean
}

export interface MarginLimitRow {
  margin_id: number
  target_pct: string
  floor_pct: string
  effective_from: string
  decision_ref: string
  recorded_by: number
  recorded_by_name: string | null
  recorded_at: string
}

export interface MarginLimitsView {
  current: MarginLimitRow | null
  history: MarginLimitRow[]
}

export interface MarginLimitsSet {
  target_pct: number
  floor_pct: number
  /** yyyy-mm-dd, today or later */
  effective_from: string
  decision_ref: string
}

/** The error carries the server's own message and code (e.g. self_approval, not_pending), not the general access message. */
async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
  const res = await fetchWithSession(method, path, body)
  if (res.status === 403 || res.status === 409) {
    const data = await res.json().catch(() => null) as { detail?: { error?: string; message?: string } } | null
    console.error(`${method} ${path} failed ${res.status}`)
    throw Object.assign(new Error(data?.detail?.message ?? `Request refused (${res.status})`),
      { status: res.status, code: data?.detail?.error })
  }
  if (!res.ok) await throwApiError(method, path, res)
  return await res.json() as T
}

export function apiQuoteApproval(quoteId: number): Promise<QuoteApprovalStatus> {
  return call('GET', `/quotations/${quoteId}/approval`)
}
export function apiAskQuoteApproval(quoteId: number, note?: string): Promise<QuoteApprovalStatus> {
  return call('POST', `/quotations/${quoteId}/approval`, { note: note?.trim() || undefined })
}
export function apiApprovalInbox(): Promise<ApprovalRow[]> {
  return call('GET', '/approvals/inbox')
}
export function apiMyApprovals(): Promise<ApprovalRow[]> {
  return call('GET', '/approvals/mine')
}
export function apiDecideApproval(id: number, decision: 'approve' | 'reject', reason?: string): Promise<ApprovalRow> {
  return call('POST', `/approvals/${id}/decision`, { decision, reason: reason?.trim() || undefined })
}
export function apiCancelApproval(id: number): Promise<ApprovalRow> {
  return call('POST', `/approvals/${id}/cancel`)
}
export function apiMarginLimits(): Promise<MarginLimitsView> {
  return call('GET', '/approvals/margin-limits')
}
export function apiSetMarginLimits(body: MarginLimitsSet): Promise<MarginLimitsView> {
  return call('POST', '/approvals/margin-limits', body)
}

/** Fired after asking, deciding or cancelling, so the menu's count refreshes. */
export const APPROVALS_CHANGED = 'approvals:changed'
export function announceApprovalsChanged(): void {
  window.dispatchEvent(new Event(APPROVALS_CHANGED))
}
