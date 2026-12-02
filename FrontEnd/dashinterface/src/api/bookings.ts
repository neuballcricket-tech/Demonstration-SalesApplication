import type { BackendReleaseOrderPayload } from '../types'
import { get, post, patch } from './client'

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
  agreed_rate: number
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

/** Shape of a single booking request record returned by GET /booking-requests */
export interface BackendBookingRecord {
  booking_id: number
  inq_id: number
  cli_id: number
  lin_id: number
  origin: string
  destination: string
  vessel: string
  voyage: string
  status: string              // BackendBookingStatus enum value
  created_at: string
  vessel_etd?: string
  cargo_ready_date?: string
  delivery_type?: string
  agreed_rate?: number
  delivery_term?: string
  commodity?: number
  hs_code?: string
  bl_type?: string
  booking_type?: string
  ra_number?: string
  specific_routing?: string
  reefer_temp?: string
  delivery_agent?: string
  notes?: string
  rate_remark?: string
  contract_no?: string
}

/** Fetch all booking requests for the current user. */
export function apiGetBookingRequests(): Promise<BackendBookingRecord[]> {
  return get<BackendBookingRecord[]>('/booking-requests')
}

/** Shape of a release order record returned by GET /booking-requests/release-orders */
export interface BackendReleaseOrderRecord {
  ro_id: number
  booking_id: number
  inq_id: number
  cli_id: number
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
  return post<{ booking_id: number }>('/booking-requests', data)
}

/** Partial update of booking request fields (no status side-effect). */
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

/** Confirm booking with liner (status → request_booking_success, workflow → completed). */
export function apiConfirmBookingRequest(
  bookingId: number
): Promise<Record<string, unknown>> {
  return patch<Record<string, unknown>>(`/booking-requests/${bookingId}/confirm`)
}

// ---------------------------------------------------------------------------
// Release Orders
// ---------------------------------------------------------------------------

/** Create a release order for a confirmed booking. Auto-sets workflow → booking_confirmed. */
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
