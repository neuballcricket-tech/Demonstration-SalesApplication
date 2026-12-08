import type { CompletedRateOption, CompletedRateRequest, CompletedRateRequestsResponse, SchedulePayload, IncomingRateRequest, AggregateScheduleRatesResponse } from '../types'
import { get, post, patch, del } from './client'

// ---------------------------------------------------------------------------
// Rate Requests
// ---------------------------------------------------------------------------

export interface RateRequestRecord {
  request_id: number
  emp_id_requested: number
  is_given: boolean
  remark: string
}

/**
 * Create a new rate request.
 * Used when:
 *  • CS/Sales escalates to Procurement (is_given=false)
 *  • Procurement receives a sourcing task (is_given=false, patched to true on submit)
 *  • CS/Sales completes rate check themselves (is_given=true)
 */
export function apiCreateRateRequest(data: {
  inq_id: number              // required in backend RateRequestNew
  emp_id_requested: number
  is_given?: boolean
  remark: string
  selected_schedules: SchedulePayload[]  // required by the backend (send [] when none)
}): Promise<RateRequestRecord> {
  return post<RateRequestRecord>('/rate-requests', data)
}

/**
 * Patch a rate request as Customer Service - updates remark and is_given flag.
 * Backend route: PATCH /rate-requests/{request_id}/cs
 */
export function apiPatchRateRequestCs(requestId: number, data: {
  is_given?: boolean
  remark: string
  selected_schedules?: SchedulePayload[]
}): Promise<Record<string, unknown>> {
  return patch<Record<string, unknown>>(`/rate-requests/${requestId}/cs`, data)
}

/**
 * Patch a rate request as Procurement - updates remark and is_given flag.
 * Backend route: PATCH /rate-requests/{request_id}/proc
 */
export function apiPatchRateRequestProc(requestId: number, data: {
  is_given?: boolean
  remark: string
  options?: { cont_id: number; rate_type: string; rate_id: number; schedule_id?: number }[]
}): Promise<Record<string, unknown>> {
  return patch<Record<string, unknown>>(`/rate-requests/${requestId}/proc`, data)
}

/** Delete a rate request. */
export function apiDeleteRateRequest(requestId: number): Promise<Record<string, unknown>> {
  return del<Record<string, unknown>>(`/rate-requests/${requestId}`)
}

/** Fetch incoming rate requests for the current procurement employee. */
export function apiGetIncomingRateRequests(): Promise<IncomingRateRequest[]> {
  return get<IncomingRateRequest[]>('/rate-requests/incoming')
}

/** Fetch aggregate schedule + rate data for the given schedule IDs and client. */
export function apiGetAggregateScheduleRates(params: {
  cli_id: number
  schedule_ids?: number[]
  request_id: number
}): Promise<AggregateScheduleRatesResponse> {
  const qs = new URLSearchParams()
  qs.set('cli_id', String(params.cli_id))
  if (params.schedule_ids && params.schedule_ids.length > 0) {
    qs.set('schedule_ids', params.schedule_ids.join(','))
  }
  qs.set('request_id', String(params.request_id))
  return get<AggregateScheduleRatesResponse>(`/inquiries/schedules/aggregate-rates?${qs.toString()}`)
}

// ---------------------------------------------------------------------------
// Rate Request Options
// ---------------------------------------------------------------------------

export interface RateRequestOptionRecord {
  option_id: number
  request_id: number
  rate_type: string
  rate_id: number
}

/** Add a rate option to a request. Backend auto-advances workflow to quotation_prep. */
export function apiAddRateRequestOption(requestId: number, data: {
  cont_id: number
  request_id: number
  rate_type: string
  rate_id: number
  schedule_id?: number
}): Promise<RateRequestOptionRecord> {
  return post<RateRequestOptionRecord>(`/rate-requests/${requestId}/options`, data)
}

/** Patch a rate request option. */
export function apiPatchRateRequestOption(requestId: number, optionId: number, data: {
  updated_by: number
  rate_type?: string
  rate_id?: number
}): Promise<Record<string, unknown>> {
  return patch<Record<string, unknown>>(`/rate-requests/${requestId}/options/${optionId}`, data)
}

/** Delete a rate request option. If last option, backend rolls back workflow to escalated_to_procurement. */
export function apiDeleteRateRequestOption(requestId: number, optionId: number): Promise<Record<string, unknown>> {
  return del<Record<string, unknown>>(`/rate-requests/${requestId}/options/${optionId}`)
}

/**
 * Fetch completed rate requests ready for quotation prep.
 * Returns requests with is_given=true at quotation_prep stage for the current user,
 * with full rate details attached to each option.
 */
type CompletedRateRequestRow = Omit<CompletedRateRequest, 'options'> & {
  options?: CompletedRateOption[]
  containers?: { cont_id: number; options: CompletedRateOption[] }[]
}

export async function apiFetchCompletedRateRequests(): Promise<CompletedRateRequestsResponse> {
  const { requests } = await get<{ requests: CompletedRateRequestRow[] }>('/rate-requests/completed-for-quoting')
  return {
    requests: requests.map(({ containers, options, ...request }) => ({
      ...request,
      options: containers?.flatMap(({ cont_id, options: containerOptions }) =>
        containerOptions.map(option => ({ ...option, cont_id })),
      ) ?? options ?? [],
    })),
  }
}
