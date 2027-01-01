import type { BackendReleaseOrderPayload, BackendValidationResult } from '../types'
import { BASE, get, post, patch, getSessionBearerToken } from './client'

// ---------------------------------------------------------------------------
// Booking Requests
// ---------------------------------------------------------------------------

export interface BookingContainer {
  container_type: string
  qty: number
}

export interface BookingRequestPayload {
  inq_id: number
  cli_id: number
  lin_id: number
  origin: string
  destination: string
  vessel: string
  vessel_etd: string
  voyage: string
  cargo_ready_date: string
  delivery_type: string
  agreed_rate: string
  delivery_term: string
  commodity: number
  hs_code: string
  bl_type: string
  notes: string
  containers: BookingContainer[]
  rate_remark?: string
  contract_no?: string
  ra_number?: string
  specific_routing?: string
  booking_type?: string
  reefer_temp?: string
  delivery_agent?: string
}

/** Shape of a single booking request record returned by GET /booking-requests/made */
export interface BackendBookingRecord {
  booking_id: number
  inq_id: number
  cli_id: number
  emp_id_cs: number
  emp_id_proc: number | null
  lin_id: number | null
  origin: string
  destination: string
  vessel: string | null
  vessel_etd: string | null
  voyage: string | null
  cargo_ready_date: string | null
  delivery_type: string | null
  agreed_rate: string | null
  rate_remark: string | null
  delivery_term: string | null
  commodity: string | null
  hs_code: string | null
  contract_no: string | null
  ra_number: string | null
  specific_routing: string | null
  bl_type: string | null
  booking_type: string | null
  reefer_temp: string | null
  delivery_agent: string | null
  status: string              // BackendBookingStatus enum value
  notes: string | null
  created_at: string
  reviewed_at: string | null
  updated_at: string | null
  updated_by: number | null
  // Joined fields
  client_name: string
  inq_origin: string
  cont_destination: string
  qty: number
  container_type: string
}

/** Fetch initiated booking requests. */
export function apiGetBookingRequests(): Promise<BackendBookingRecord[]> {
  return get<BackendBookingRecord[]>('/booking-requests/made')
}

/** Fetch reviewed requests assigned to the current procurement employee. */
export function apiGetReviewedBookingRequests(): Promise<BackendBookingRecord[]> {
  return get<BackendBookingRecord[]>('/booking-requests/reviewed')
}

/** A booking request whose liner booking succeeded and that still waits for its release order (GET /booking-requests/pending-confirmation). */
export interface PendingConfirmationBooking {
  booking_id: number
  inq_id: number
  cli_id: number
  client_name: string
  lin_id: number | null
  origin: string
  destination: string
  vessel: string | null
  voyage: string | null
  vessel_etd: string | null
  status: 'request_booking_success'
  stage: 'booking_request'
  inttra_reference_number: string | null
  containers: {
    cont_id: number
    inq_id: number | null
    com_id: number | null
    container_type: string | null
    qty: number | null
    destination: string
    zip_code: string | null
    is_fully_loaded: boolean | null
    free_time: string | null
    temperature: number | null
    address: string | null
  }[]
  commodities: {
    com_id: number
    inq_id: number
    name: string | null
    com_type: string | null
    description: string | null
    weight: number | null
    remark: string | null
    hs_code: string | null
  }[]
}

/** Procurement's release-order queue. Sends the session bearer token when there is one. */
export function apiGetPendingConfirmationBookings(): Promise<PendingConfirmationBooking[]> {
  const token = getSessionBearerToken()
  const headers = token ? { Authorization: `Bearer ${token}` } : undefined
  return get<PendingConfirmationBooking[]>('/booking-requests/pending-confirmation', undefined, headers)
}

// ---------------------------------------------------------------------------
// All Bookings (admin/master view)
// ---------------------------------------------------------------------------

export interface BookingAllContainer {
  cont_id: number
  inq_id: number
  com_id: number | null
  container_type: string
  qty: number
  destination: string
  zip_code: string | null
  address: string | null
  temperature: string | null
  is_fully_loaded: boolean | null
  free_time: number | null
  internal_reference: string | null
}

export interface BookingAllCommodity {
  com_id: number
  inq_id: number
  name: string | null
  com_type: string | null
  hs_code: string | null
  weight: string | null
  description: string | null
}

export interface BookingAllResponse {
  booking_id: number
  inq_id: number
  cli_id: number
  client_name: string
  lin_id: number | null
  liner_name: string | null
  origin: string
  destination: string
  vessel: string | null
  voyage: string | null
  vessel_etd: string | null
  status: string
  failure_reason: string | null
  stage: string | null
  is_inttra_booking: boolean
  inttra_reference_number: string | null
  created_at: string
  containers: BookingAllContainer[]
  commodities: BookingAllCommodity[]
}

/** Fetch all booking requests (admin view, capped at 1000). */
export function apiGetAllBookings(): Promise<BookingAllResponse[]> {
  const token = getSessionBearerToken()
  const headers = token ? { Authorization: `Bearer ${token}` } : undefined
  return get<BookingAllResponse[]>('/booking-requests/all', undefined, headers)
}

/** Shape of a release order record returned by GET /booking-requests/release-orders */
export interface BackendReleaseOrderRecord {
  ro_id: number
  booking_id: number
  inq_id: number
  cli_id: number
  emp_id?: number
  client_name?: string
  origin?: string
  destination?: string
  qty?: number
  container_type?: string
  created_at?: string
  liner_ref?: string
  empty_pickup?: string
  validity_exp?: string
  depot_name?: string
  depot_addr?: string
  vessel_cutoff?: string
  etd?: string
  eta_destination?: string
  next_port?: string
  remark?: string
  cargo_weight?: number
  cargo_desc?: string
}

/** Create a booking request. Auto-sets workflow → booking_request. */
export function apiCreateBookingRequest(
  data: BookingRequestPayload
): Promise<{ booking_id: number }> {
  // TODO: Remove this temporary Procurement assignment when authentication is enabled.
  return post<{ booking_id: number }>('/booking-requests', { ...data, emp_id_proc: 6 })
}

/** Partial update of booking request fields. */
export function apiPatchBookingRequest(
  bookingId: number,
  data: Partial<BookingRequestPayload>
): Promise<Record<string, unknown>> {
  return patch<Record<string, unknown>>(`/booking-requests/${bookingId}`, data)
}

/** Mark booking as reviewed (status → request_reviewed). */
export function apiReviewBookingRequest(
  bookingId: number,
  data?: Partial<BookingRequestPayload>
): Promise<Record<string, unknown>> {
  return patch<Record<string, unknown>>(`/booking-requests/${bookingId}/review`, data)
}

/** Confirm booking with liner (status → request_booking_success; inquiry stage is unchanged). */
export function apiConfirmBookingRequest(
  bookingId: number
): Promise<Record<string, unknown>> {
  return patch<Record<string, unknown>>(`/booking-requests/${bookingId}/confirm`)
}

// ---------------------------------------------------------------------------
// INTTRA Booking
// ---------------------------------------------------------------------------

/** Submit an INTTRA booking request for the given inquiry. */
export function apiSubmitInttraBooking(
  inqId: number,
  payload: Record<string, unknown>
): Promise<Record<string, unknown>> {
  return post<Record<string, unknown>>(`/booking-requests/${inqId}/inttra-booking`, payload)
}

/** Validate an INTTRA booking payload without submitting to INTTRA. */
export async function apiValidateInttraBooking(
  inqId: number,
  payload: Record<string, unknown>,
  signal?: AbortSignal,
): Promise<BackendValidationResult | null> {
  try {
    const res = await fetch(`${BASE}/booking-requests/${inqId}/inttra-booking/validate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal,
    })
    if (res.ok) return res.json()
    if (res.status === 422) {
      const detail = await res.json().catch(() => null)
      const pydanticErrors = Array.isArray(detail?.detail) ? detail.detail : []
      return {
        can_submit: false,
        errors: pydanticErrors.map((e: Record<string, unknown>) => ({
          severity: 'error' as const,
          code: 'PYDANTIC_VALIDATION',
          field: Array.isArray(e.loc) ? (e.loc as string[]).filter(s => s !== 'body').join('.') : '',
          message: String(e.msg),
          source: 'PYDANTIC',
        })),
        warnings: [],
      }
    }
    return null
  } catch (err: unknown) {
    if (err instanceof DOMException && err.name === 'AbortError') throw err
    return null
  }
}

/** Shape of an INTTRA booking record returned by GET /booking-requests/inttra-bookings */
export interface InttraBookingRecord {
  bkg_id: number
  booking_id: number
  inq_id: number
  cli_id: number
  lin_id: number | null
  origin: string
  destination: string
  status: string
  inttra_reference_number: string
  inttra_acceptence: boolean
  inttra_booking_reference_id: string | null
  inttra_response: Record<string, unknown> | null
  liner_name: string | null
  liner_scac: string | null
  client_name: string
  incoterm: string | null
  cargo_ready_date: string | null
  service_mode: string | null
  inq_origin: string | null
  priority: string | null
}

/** Fetch all bookings that have an INTTRA reference number. */
export function apiFetchAllInttraBookings(): Promise<InttraBookingRecord[]> {
  return get<InttraBookingRecord[]>('/booking-requests/inttra-bookings')
}

/** Search an INTTRA booking by reference number or reference ID. */
export function apiSearchInttraBooking(
  inttraRef: string,
  searchBy: 'number' | 'id' = 'number'
): Promise<Record<string, unknown>> {
  return get<Record<string, unknown>>(`/booking-requests/${encodeURIComponent(inttraRef)}/inttra-booking?search_by=${searchBy}`)
}

// ---------------------------------------------------------------------------
// Release Orders
// ---------------------------------------------------------------------------

/** Create a release order for a confirmed booking. Sets booking status and inquiry stage to release_order_received. */
export function apiCreateReleaseOrder(
  data: BackendReleaseOrderPayload
): Promise<Record<string, unknown>> {
  return post<Record<string, unknown>>('/booking-requests/release-orders', data)
}

/** Update release order fields. */
export function apiPatchReleaseOrder(
  roId: number,
  data: Partial<BackendReleaseOrderPayload>
): Promise<Record<string, unknown>> {
  return patch<Record<string, unknown>>(`/booking-requests/release-orders/${roId}`, data)
}

/** Fetch pending release orders for the current user. */
export function apiFetchPendingReleaseOrders(): Promise<BackendReleaseOrderRecord[]> {
  return get<BackendReleaseOrderRecord[]>('/booking-requests/release-orders')
}
