import type { Dispatch, SetStateAction } from 'react'
import {
  nowStamp,
  type Booking, type Employee, type ReleaseOrderFields, type VesselSchedule,
  type BackendReleaseOrderPayload, type WorkflowStage,
} from '../../types'
import {
  apiCreateBookingRequest, apiPatchBookingRequest, apiReviewBookingRequest,
  apiConfirmBookingRequest, apiCreateReleaseOrder, apiPatchReleaseOrder,
  type PendingConfirmationBooking, type AcceptedQuotationRow,
} from '../../api'
import type { Flash } from '../types'

// What these handlers read from App's render: state values and setters, and App's own handlers.
export type BookingActionDeps = {
  bookings: Booking[]
  setBookings: Dispatch<SetStateAction<Booking[]>>
  activeEmployeeId: number
  activeEmployee: Employee
  refreshPendingConfirmation: () => Promise<void>
  setPendingConfirmationBookings: Dispatch<SetStateAction<PendingConfirmationBooking[]>>
  advanceWorkflow: (inquiryId: string, nextStage: WorkflowStage, skipApi?: boolean) => void
  flash: Flash
  setVesselSchedules: Dispatch<SetStateAction<VesselSchedule[]>>
  setAcceptedQuotations: Dispatch<SetStateAction<AcceptedQuotationRow[]>>
}

// The booking handlers the Workspace calls. Called in App's render with that render's values, so each
// handler sees the same state its closure in App saw.
export function createBookingActions(deps: BookingActionDeps) {
  const {
    bookings, setBookings, activeEmployeeId, activeEmployee, refreshPendingConfirmation,
    setPendingConfirmationBookings, advanceWorkflow, flash, setVesselSchedules, setAcceptedQuotations,
  } = deps
  const confirmBooking = async (bookingId: string, vesselName: string, voyageNumber: string, skipApi = false) => {
    const booking = bookings.find(b => b.id === bookingId)
    if (!booking?.booking_id) throw new Error('Booking has not been saved')
    if (!skipApi) await apiConfirmBookingRequest(booking.booking_id)
    setBookings(prev => prev.map(b =>
      b.id === bookingId
        ? { ...b, status: 'Booking Request Successful' as const, vessel_name: vesselName, voyage_number: voyageNumber, confirmed_by: activeEmployeeId, confirmed_at: nowStamp() }
        : b
    ))
    void refreshPendingConfirmation()
  }

  const markRaAssigned = async (bookingId: string, raNumber: string, vessel: string, carrier: string) => {
    const booking = bookings.find(b => b.id === bookingId)
    if (!booking?.booking_id) throw new Error('Booking has not been saved')
    await apiReviewBookingRequest(booking.booking_id, {
      inq_id: booking.inq_id,
      cli_id: booking.cli_id,
      bl_type: booking.bl_type || 'OBL',
      ra_number: raNumber || undefined,
      vessel: vessel || undefined,
    })
    setBookings(prev => prev.map(b => b.id === bookingId
      ? { ...b, status: 'RA Assigned' as const, voyage_number: raNumber, vessel_name: vessel, shipping_line: carrier || b.shipping_line, ra_number: raNumber }
      : b))
  }

  const revertBookingRequest = (bookingId: string) => {
    setBookings(prev => {
      const bkg = prev.find(b => b.id === bookingId)
      if (bkg?.booking_id) {
        // No dedicated revert endpoint - clear fields via PATCH
        apiPatchBookingRequest(bkg.booking_id, {
          inq_id: bkg.inq_id,
          cli_id: bkg.cli_id,
          bl_type: bkg.bl_type || 'OBL',
          ra_number: '', vessel: '',
        }).catch(err => console.error('[revertBookingRequest] API failed:', err))
      }
      return prev.map(b =>
        b.id === bookingId
          ? { ...b, status: 'Pending Liner' as const, voyage_number: '', vessel_name: '' }
          : b
      )
    })
  }

  // Takes the booking itself: a queue row from pending-confirmation may not be in `bookings` yet
  const attachReleaseOrder = async (bkg: Booking, fields: ReleaseOrderFields) => {
    if (!bkg?.booking_id || !bkg.inq_id || !bkg.cli_id) throw new Error('Booking has not been saved')
    const roPayload: BackendReleaseOrderPayload = {
      inq_id: bkg.inq_id,
      booking_id: bkg.booking_id,
      cli_id: bkg.cli_id,
      liner_ref: fields.reference_nbr || undefined,
      empty_pickup: fields.pickup_empty_date || undefined,
      validity_exp: fields.validity_expiration_date || undefined,
      depot_name: fields.pickup_depot || undefined,
      depot_addr: fields.pickup_depot_address || undefined,
      vessel_cutoff: fields.cut_off_date || undefined,
      etd: fields.etd || undefined,
      eta_destination: fields.eta || undefined,
      next_port: fields.next_port_of_discharge || undefined,
      remark: [fields.transport_mode, fields.transport_carrier].filter(Boolean).join(' / ') || undefined,
      cargo_weight: fields.cargo_weight ? parseFloat(fields.cargo_weight) : undefined,
      cargo_desc: fields.cargo_description || undefined,
    }
    const result = await apiCreateReleaseOrder(roPayload)
    setBookings(prev => {
      const existing = prev.find(b => b.booking_id === bkg.booking_id)
      const updated: Booking = {
        ...(existing ?? bkg),
        status: 'Release Order Received', release_order_attached: true, release_order_fields: fields,
        ro_id: typeof result.ro_id === 'number' ? result.ro_id : existing?.ro_id,
      }
      return existing ? prev.map(b => b === existing ? updated : b) : [updated, ...prev]
    })
    setPendingConfirmationBookings(prev => prev.filter(b => b.booking_id !== bkg.booking_id))
    void refreshPendingConfirmation()
    // Inquiry ids are String(inq_id) (mapInquiryRows); the backend has already moved the stage
    advanceWorkflow(String(bkg.inq_id), 'release-order-received', true)
  }

  const releaseBooking = async (bookingId: string, note: string) => {
    const booking = bookings.find(b => b.id === bookingId)
    if (!booking?.release_order_attached || booking.status !== 'Release Order Received') {
      throw new Error('A received release order is required')
    }
    if (booking.ro_id && note) await apiPatchReleaseOrder(booking.ro_id, { remark: note })

    // Record the existing UI handoff separately from the server-provided status.
    setBookings(prev => prev.map(b => b.id === bookingId
      ? { ...b, released_by: activeEmployee.id, released_at: nowStamp(), notes: note || b.notes }
      : b))
  }

  const acknowledgeProcurement = (bookingId: string) => {
    setBookings(prev => prev.map(b =>
      b.id === bookingId ? { ...b, procurement_notified: true } : b
    ))
    flash(`${bookingId} → Procurement acknowledged`)
  }

  const setBookingSiCutoff = (bookingId: string, date: string) => {
    setBookings(prev => prev.map(b =>
      b.id === bookingId ? { ...b, si_cutoff_date: date } : b
    ))
  }

  const markSiRequested = (bookingId: string) => {
    setBookings(prev => prev.map(b =>
      b.id === bookingId ? { ...b, si_requested: true } : b
    ))
  }

  const setBookingBlCutoff = (bookingId: string, date: string) => {
    setBookings(prev => prev.map(b =>
      b.id === bookingId ? { ...b, bl_cutoff_date: date } : b
    ))
  }

  const setBookingVgmCutoff = (bookingId: string, date: string) => {
    setBookings(prev => prev.map(b =>
      b.id === bookingId ? { ...b, vgm_cutoff_date: date } : b
    ))
  }

  const setBookingFilingCutoff = (bookingId: string, date: string) => {
    setBookings(prev => prev.map(b =>
      b.id === bookingId ? { ...b, filing_cutoff_date: date } : b
    ))
  }

  const markSiSubmitted = (bookingId: string) => {
    setBookings(prev => prev.map(b =>
      b.id === bookingId ? { ...b, si_submitted: true } : b
    ))
  }

  const addVesselSchedule = (vs: Omit<VesselSchedule, 'id'>) => {
    const id = `VS-${Date.now()}`
    setVesselSchedules(prev => [...prev, { ...vs, id }])
  }

  const markBlVesselConfirmed = (bookingId: string) => {
    setBookings(prev => prev.map(b =>
      b.id === bookingId ? { ...b, bl_vessel_confirmed: true } : b
    ))
  }

  const markBlBookingCreated = (bookingId: string) => {
    setBookings(prev => prev.map(b =>
      b.id === bookingId ? { ...b, bl_booking_created: true } : b
    ))
  }

  const markDraftBlSent = (bookingId: string, jobReferenceNumber?: string) => {
    setBookings(prev => prev.map(b =>
      b.id === bookingId ? { ...b, draft_bl_sent: true, ...(jobReferenceNumber ? { job_reference_number: jobReferenceNumber } : {}) } : b
    ))
  }

  const markLinerBlGenerated = (bookingId: string) => {
    setBookings(prev => prev.map(b =>
      b.id === bookingId ? { ...b, liner_bl_instruction_generated: true } : b
    ))
  }

  const markPreAdviceSent = (bookingId: string) => {
    setBookings(prev => prev.map(b =>
      b.id === bookingId ? { ...b, pre_advice_sent: true } : b
    ))
  }

  const markPreAlertSent = (bookingId: string) => {
    setBookings(prev => prev.map(b =>
      b.id === bookingId ? { ...b, pre_alert_sent: true } : b
    ))
  }

  const setBlStatus = (bookingId: string, status: 'pending' | 'approved' | 'changes-requested') => {
    setBookings(prev => prev.map(b =>
      b.id === bookingId ? { ...b, bl_status: status } : b
    ))
  }

  const recordMasterBl = (bookingId: string, data: { master_bl_number: string; shipper: string; consignee: string }) => {
    setBookings(prev => prev.map(b =>
      b.id === bookingId ? { ...b, master_bl_number: data.master_bl_number, master_bl_shipper: data.shipper, master_bl_consignee: data.consignee, master_bl_recorded: true } : b
    ))
  }

  const createHouseBl = (bookingId: string, data: { house_bl_number: string; shipper: string; consignee: string }) => {
    setBookings(prev => prev.map(b =>
      b.id === bookingId ? { ...b, house_bl_number: data.house_bl_number, house_bl_shipper: data.shipper, house_bl_consignee: data.consignee, house_bl_created: true } : b
    ))
  }

  const createBooking = async (payload: {
    customer_name: string; quote_id: string; shipping_line: string;
    container_type: string; quantity: number; origin: string; destination: string;
    is_urgent: boolean; booked_by: number; notes: string; delivery_type?: 'port-to-port' | 'door-to-door';
    // Backend integration fields (internal, never shown to user)
    inq_id?: number; cli_id?: number; lin_id?: number; commodity_id?: number;
    vessel_etd?: string; agreed_rate?: string; delivery_term?: string;
    hs_code?: string; bl_type?: string; cargo_ready_date?: string;
    contract_no?: string; ra_number?: string; specific_routing?: string;
    booking_type?: string; reefer_temp?: string; delivery_agent?: string;
    vessel?: string; voyage?: string; rate_remark?: string;
    containers?: { type: string; qty: number }[];
  }) => {
    const stamp = nowStamp()
    const newBooking: Booking = {
      id: '',
      quote_id: payload.quote_id,
      customer_name: payload.customer_name,
      origin: payload.origin,
      destination: payload.destination,
      shipping_line: payload.shipping_line,
      vessel_name: payload.vessel || '',
      voyage_number: payload.voyage || '',
      container_type: payload.container_type,
      quantity: payload.quantity,
      container_summary: payload.containers?.length
        ? payload.containers.map(c => `${c.qty}x${c.type}`).join(', ')
        : undefined,
      status: 'Pending Liner',
      is_urgent: payload.is_urgent,
      booked_by: payload.booked_by,
      confirmed_by: null,
      released_by: null,
      created_at: stamp,
      confirmed_at: null,
      released_at: null,
      procurement_notified: false,
      notes: payload.notes,
      delivery_type: payload.delivery_type,
      // Store backend IDs for subsequent API calls
      inq_id: payload.inq_id,
      cli_id: payload.cli_id,
      lin_id: payload.lin_id,
      commodity_id: payload.commodity_id,
      vessel_etd: payload.vessel_etd,
      agreed_rate: payload.agreed_rate,
      delivery_term: payload.delivery_term,
      contract_no: payload.contract_no,
      hs_code: payload.hs_code,
      bl_type: payload.bl_type === 'Seaway Bill' ? 'SEAWAY_BILL' : 'OBL',
      cargo_ready_date: payload.cargo_ready_date,
      ra_number: payload.ra_number,
      specific_routing: payload.specific_routing,
      booking_type: payload.booking_type,
      reefer_temp: payload.reefer_temp,
      delivery_agent: payload.delivery_agent,
    }
    if (!payload.inq_id || !payload.cli_id || !payload.lin_id) {
      throw new Error('Select a carrier and a saved inquiry before creating the booking')
    }
    const deliveryTypeMap: Record<string, string> = {
      'port-to-port': 'PORT_TO_PORT', 'door-to-door': 'DOOR_TO_DOOR',
      'port-to-door': 'PORT_TO_DOOR', 'door-to-port': 'DOOR_TO_PORT',
    }
    // Strip apostrophes from container types: "20'GP" → "20GP"
    const backendContainers = (payload.containers ?? [{ type: payload.container_type, qty: payload.quantity }])
      .map(c => ({ container_type: c.type.replace(/'/g, ''), qty: c.qty }))
    const result = await apiCreateBookingRequest({
      inq_id: payload.inq_id,
      cli_id: payload.cli_id,
      lin_id: payload.lin_id,
      origin: payload.origin,
      destination: payload.destination,
      vessel: payload.vessel || '',
      vessel_etd: payload.vessel_etd || new Date().toISOString(),
      voyage: payload.voyage || '',
      cargo_ready_date: payload.cargo_ready_date || new Date().toISOString().slice(0, 10),
      delivery_type: deliveryTypeMap[payload.delivery_type || 'port-to-port'] || 'PORT_TO_PORT',
      agreed_rate: payload.agreed_rate || '',
      delivery_term: payload.delivery_term || 'FOB',
      commodity: payload.commodity_id || 0,
      hs_code: payload.hs_code || '',
      bl_type: payload.bl_type === 'Seaway Bill' ? 'SEAWAY_BILL' : 'OBL',
      notes: payload.notes,
      containers: backendContainers,
      rate_remark: payload.rate_remark,
      contract_no: payload.contract_no,
      ra_number: payload.ra_number,
      specific_routing: payload.specific_routing,
      booking_type: payload.booking_type,
      reefer_temp: payload.reefer_temp,
      delivery_agent: payload.delivery_agent,
    })
    const newId = `BKG-${result.booking_id}`
    setBookings(prev => [{ ...newBooking, id: newId, booking_id: result.booking_id }, ...prev.filter(b => b.booking_id !== result.booking_id)])
    setAcceptedQuotations(prev => prev.filter(quote => quote.inq_id !== payload.inq_id))
    return newId
  }
  return {
    confirmBooking, markRaAssigned, revertBookingRequest, attachReleaseOrder, releaseBooking, acknowledgeProcurement,
    setBookingSiCutoff, markSiRequested, setBookingBlCutoff, setBookingVgmCutoff, setBookingFilingCutoff, markSiSubmitted,
    addVesselSchedule, markBlVesselConfirmed, markBlBookingCreated, markDraftBlSent, markLinerBlGenerated,
    markPreAdviceSent, markPreAlertSent, setBlStatus, recordMasterBl, createHouseBl, createBooking,
  }
}

export type BookingActions = ReturnType<typeof createBookingActions>
