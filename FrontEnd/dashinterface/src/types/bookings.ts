import type { DeliveryType } from './inquiry'

// ==================== BOOKINGS ====================
export type BookingStatus = 'Pending Liner' | 'RA Assigned' | 'Booking Request Successful' | 'Release Order Received' | 'Released' | 'Cancelled'

// Backend booking status enum - matches the API exactly
export type BackendBookingStatus =
  | 'request_initiated'
  | 'request_reviewed'
  | 'request_booking_success'
  | 'request_booking_failure'
  | 'release_order_received'
  | 'release_order_sent_to_customer'

export const FE_TO_BE_BOOKING_STATUS: Record<BookingStatus, BackendBookingStatus> = {
  'Pending Liner':    'request_initiated',
  'RA Assigned':      'request_reviewed',
  'Booking Request Successful':  'request_booking_success',
  'Release Order Received': 'release_order_received',
  'Released':         'release_order_sent_to_customer',
  'Cancelled':        'request_initiated',
}

export const BE_TO_FE_BOOKING_STATUS: Record<BackendBookingStatus, BookingStatus> = {
  request_initiated:        'Pending Liner',
  request_reviewed:         'RA Assigned',
  request_booking_success:  'Booking Request Successful',
  request_booking_failure:  'Pending Liner',
  release_order_received:          'Release Order Received',
  release_order_sent_to_customer:  'Released',
}

export function hasReceivedReleaseOrder(status: BookingStatus): boolean {
  return status === 'Release Order Received' || status === 'Released'
}

export interface Booking {
  id: string
  quote_id: string
  customer_name: string
  origin: string
  destination: string
  shipping_line: string
  vessel_name: string
  voyage_number: string
  container_type: string
  quantity: number
  container_summary?: string    // e.g. "1x20'GP, 2x40'HC" — computed from containers array
  status: BookingStatus
  is_urgent: boolean
  booked_by: number
  confirmed_by: number | null
  released_by: number | null
  created_at: string
  confirmed_at: string | null
  released_at: string | null
  procurement_notified: boolean
  notes: string
  si_cutoff_date?: string
  bl_cutoff_date?: string
  vgm_cutoff_date?: string
  filing_cutoff_date?: string
  si_requested?: boolean
  si_submitted?: boolean
  bl_vessel_confirmed?: boolean   // true after CS confirms vessel schedule (step 11)
  bl_booking_created?: boolean    // true after CS creates vessel booking in Gensoft (step 12)
  draft_bl_sent?: boolean
  job_reference_number?: string
  bl_status?: 'pending' | 'approved' | 'changes-requested'
  delivery_type?: DeliveryType
  master_bl_number?: string
  master_bl_shipper?: string
  master_bl_consignee?: string
  master_bl_recorded?: boolean
  house_bl_number?: string
  house_bl_shipper?: string
  house_bl_consignee?: string
  house_bl_created?: boolean
  liner_bl_instruction_generated?: boolean  // true after CS generates SI / Liner BL instruction
  pre_advice_sent?: boolean         // true after CS sends pre-advice to door agent (door-to-door / port-to-door)
  pre_alert_sent?: boolean          // true after CS sends pre-alert to destination agent
  release_order_attached?: boolean  // true after Procurement attaches release order and sends to CS
  release_order_fields?: ReleaseOrderFields
  // --- Backend integration IDs (internal, never rendered in UI) ---
  booking_id?: number       // Backend PK from POST /booking-requests
  inq_id?: number           // Inquiry PK - needed for booking & release-order API calls
  cli_id?: number           // Client PK - needed for booking & release-order API calls
  lin_id?: number           // Liner PK - resolved from LinerRecord by shipping_line name
  ro_id?: number            // Release order PK - set after POST /booking-requests/release-orders
  commodity_id?: number     // Commodity com_id - needed for POST /booking-requests
  // --- Structured fields stored alongside notes for API payloads ---
  vessel_etd?: string
  agreed_rate?: string
  rate_remark?: string
  delivery_term?: string
  commodity?: string        // Commodity description from booking_request
  contract_no?: string
  hs_code?: string
  bl_type?: string
  booking_type?: string
  ra_number?: string
  specific_routing?: string
  reefer_temp?: string
  delivery_agent?: string
  cargo_ready_date?: string
}

// ==================== RELEASE ORDER ====================
export interface ReleaseOrderFields {
  reference_nbr: string
  pickup_empty_date: string
  validity_expiration_date: string
  pickup_depot: string
  pickup_depot_address: string
  cargo_description: string
  cargo_weight: string
  cut_off_date: string
  etd: string
  eta: string
  next_port_of_discharge?: string
  transport_mode?: string
  transport_carrier?: string
}

// Maps frontend ReleaseOrderFields → backend POST /booking-requests/release-orders body
export interface BackendReleaseOrderPayload {
  inq_id: number
  booking_id: number
  cli_id: number
  liner_ref?: string         // ← reference_nbr
  empty_pickup?: string      // ← pickup_empty_date
  validity_exp?: string      // ← validity_expiration_date
  depot_name?: string        // ← pickup_depot
  depot_addr?: string        // ← pickup_depot_address
  vessel_cutoff?: string     // ← cut_off_date
  etd?: string               // ← etd
  eta_destination?: string   // ← eta
  next_port?: string         // ← next_port_of_discharge
  remark?: string            // ← transport_mode + transport_carrier concatenated
  cargo_weight?: number      // ← parseFloat(cargo_weight)
  cargo_desc?: string        // ← cargo_description
}
