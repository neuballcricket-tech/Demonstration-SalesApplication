import type { Inquiry, Customer, Task, MissingItem, Followup, Quote, Shipment, Employee, Booking, ActivityEntry, TrackingContainer } from '../types'
import { get, post } from './client'

// ---------------------------------------------------------------------------
// Dashboard bulk load
// ---------------------------------------------------------------------------

export interface DashboardInit {
  customers: Customer[]
  inquiries: Inquiry[]
  tasks: Task[]
  missing_items: MissingItem[]
  followups: Followup[]
  quotes: Quote[]
  shipments: Shipment[]
  employees: Employee[]
  bookings: Booking[]
  activity_log: ActivityEntry[]
}

export function fetchDashboardInit(): Promise<DashboardInit> {
  return get<DashboardInit>('/dashboard/init')
}

// ---------------------------------------------------------------------------
// Followups
// ---------------------------------------------------------------------------

export function apiCreateFollowup(data: {
  customer_name: string
  note?: string
  completion_flag?: boolean
  employee_id?: number
}): Promise<Followup> {
  return post<Followup>('/followups', data)
}

// ---------------------------------------------------------------------------
// Shipments
// ---------------------------------------------------------------------------

// ---------------------------------------------------------------------------
// Email sending (Resend)
// ---------------------------------------------------------------------------

export function apiSendKyc(data: {
  customer_name: string
  recipient_email: string
}): Promise<{ success: boolean; message: string }> {
  return post<{ success: boolean; message: string }>('/send-kyc', data)
}

export function apiSendQuotation(data: {
  customer_name: string
  recipient_email: string
  quote_id: string
  quotation_content: string
}): Promise<{ success: boolean; message: string }> {
  return post<{ success: boolean; message: string }>('/send-quotation', data)
}

// ---------------------------------------------------------------------------
// Tracking Events (Track & Trace)
// ---------------------------------------------------------------------------

/** Search tracking events by reference number(s). At least one parameter required. */
export function apiTrackingEvents(params: {
  inttra_booking_reference?: string
  carrier_booking_reference?: string
  bill_of_lading_number?: string
  equipment_reference?: string
}): Promise<TrackingContainer[]> {
  const qs = new URLSearchParams()
  if (params.inttra_booking_reference) qs.set('inttra_booking_reference', params.inttra_booking_reference)
  if (params.carrier_booking_reference) qs.set('carrier_booking_reference', params.carrier_booking_reference)
  if (params.bill_of_lading_number) qs.set('bill_of_lading_number', params.bill_of_lading_number)
  if (params.equipment_reference) qs.set('equipment_reference', params.equipment_reference)
  return get<TrackingContainer[]>(`/tracking/events?${qs.toString()}`)
}

// ---------------------------------------------------------------------------
// Activity Log
// ---------------------------------------------------------------------------

export function apiCreateActivity(_data: {
  actor_role: string
  actor_id: number
  action: string
  ref_type: string
  ref_id: string
  customer_name: string
  pushed_to: string
  notes?: string
}): Promise<ActivityEntry> {
  // No general activity-log endpoint exists in the backend yet.
  // Activity log state is maintained in the frontend; this is a no-op to suppress 404s.
  return Promise.resolve({} as ActivityEntry)
}
