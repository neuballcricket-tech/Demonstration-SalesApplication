import {
  COMMODITY_TYPES, BE_TO_FE_BOOKING_STATUS,
  type BackendBookingStatus, type Inquiry, type Booking, type WorkflowStage, type ContainerLine,
  type ClientRecord, type ReleaseOrderFields, type LinerRecord,
} from '../types'
import {
  BE_STAGE_TO_FE,
  type InquiryRow, type InquiryDetailResponse, type BackendBookingRecord, type BackendReleaseOrderRecord,
} from '../api'
// crypto.randomUUID() requires HTTPS (secure context). Fall back for plain HTTP deployments.
export const uuid = (): string =>
  typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => {
        const r = (Math.random() * 16) | 0
        return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16)
      })

// Container type codes - frontend now uses the same codes as the backend, so this is identity.
const BE_CONTAINER_TYPE: Record<string, string> = {
  '20GP': '20GP', '40GP': '40GP', '40HC': '40HC',
  '20RF': '20RF', '40RF': '40RF',
  '20OT': '20OT', '40OT': '40OT',
  '20FR': '20FR', '40FR': '40FR',
  'TANKER': 'TANKER',
}
// Priority codes from backend → frontend InquiryPriority labels
const BE_PRIORITY: Record<string, Inquiry['priority']> = {
  LOW: 'Low', MEDIUM: 'Medium', HIGH: 'High', URGENT: 'Urgent',
}
// Commodity type name normalisation (backend may use singular form)
const BE_COM_TYPE: Record<string, string> = {
  Textile: 'Textiles', Textiles: 'Textiles',
  General: 'General', Food: 'Food', Hazardous: 'Hazardous',
  Pharmaceuticals: 'Pharmaceuticals', Electronics: 'Electronics',
  Chemicals: 'Chemicals', Other: 'Other',
}

// Old records hold an earlier spelling of a commodity type. Only a value that becomes one of
// COMMODITY_TYPES changes; any other text stays as stored.
const currentCommodityType = (stored: string): string => {
  const current = stored.replace(/\u2014/g, '-')
  return COMMODITY_TYPES.some(t => t === current) ? current : stored
}

/**
 * Converts the flat InquiryRow[] from GET /inquiries/inquiries into Inquiry[]
 * by grouping rows on inq_id (one row per container in the backend join).
 */
export function mapInquiryRows(rows: InquiryRow[]): Inquiry[] {
  const grouped = new Map<number, InquiryRow[]>()
  for (const r of rows) {
    if (!grouped.has(r.inq_id)) grouped.set(r.inq_id, [])
    grouped.get(r.inq_id)!.push(r)
  }

  const result: Inquiry[] = []
  for (const [inq_id, group] of grouped) {
    const h = group[0]
    // The backend join currently returns some inquiries' container rows more than once
    // (identical rows); keep one row per container so work items aren't duplicated.
    const uniqueRows = group.filter((r, i) => r.cont_id == null || group.findIndex(x => x.cont_id === r.cont_id) === i)
    const containers: ContainerLine[] = uniqueRows.map(r => ({
      containerType: (BE_CONTAINER_TYPE[r.container_type ?? ''] ?? r.container_type ?? '20GP') as ContainerLine['containerType'],
      quantity: r.qty ?? 1,
      weight: r.commodity_weight ?? '',
      commodityType: BE_COM_TYPE[r.commodity_type ?? ''] ?? currentCommodityType(r.commodity_type ?? ''),
      commodityName: r.commodity_name ?? '',
      destination: r.destination,
      isFcl: r.is_fully_loaded,
      zipCode: r.zip_code ?? '',
      doorAgents: [],
      freeTime: r.free_time ? (parseInt(r.free_time, 10) || '') : '',
      temperature: r.temperature ?? undefined,
      address: r.address ?? undefined,
      hs_code: r.hs_code ?? undefined,
      internal_reference: r.internal_reference ?? undefined,
      com_id: r.com_id,
      cont_id: r.cont_id,
    }))

    result.push({
      id: String(inq_id),
      inq_id,
      cli_id: h.cli_id,
      rfq_ref: h.rfq_ref ?? undefined,
      customer_name: h.name,
      employee_id: 0, // not returned by list endpoint; overwritten when activeEmployeeId is known
      origin: h.origin,
      destination: group[0]?.destination ?? '',
      status: 'pending',
      created_at: h.cargo_ready_date ?? '',
      sbu: (h.sbu as Inquiry['sbu']) ?? 'Ocean Exports',
      priority: h.priority ? (BE_PRIORITY[h.priority] ?? undefined) : undefined,
      delivery_type: h.service_mode === 'DOOR_TO_DOOR' ? 'door-to-door'
        : h.service_mode === 'PORT_TO_DOOR' ? 'port-to-door'
        : h.service_mode === 'DOOR_TO_PORT' ? 'door-to-port'
        : 'port-to-port',
      preferred_liners: h.preferred_liners
        ? h.preferred_liners.split(',').map(s => s.trim()).filter(Boolean)
        : undefined,
      incoterm: h.incoterm ?? undefined,
      cargo_ready_date: h.cargo_ready_date ?? undefined,
      preferred_rate: h.preferred_rate ?? undefined,
      containers,
      workflow_stage: (h.workflow_stage ? BE_STAGE_TO_FE[h.workflow_stage] : 'rate-check') as WorkflowStage | undefined,
      kyc_completed: h.kyc_completed ?? undefined,
    })
  }
  return result
}

/**
 * Converts the nested InquiryDetailResponse[] from GET /inquiries/inquiries into Inquiry[].
 * Flattens commodities[].containers[] into a flat ContainerLine[], carrying each
 * commodity's fields (name, type, weight, hs_code) into every container underneath it.
 */
export function mapInquiryResponses(responses: InquiryDetailResponse[]): Inquiry[] {
  return responses.map(r => {
    const containers: ContainerLine[] = r.commodities.flatMap(com =>
      com.containers.map(ct => ({
        containerType: (BE_CONTAINER_TYPE[ct.container_type ?? ''] ?? ct.container_type ?? '20GP') as ContainerLine['containerType'],
        quantity: ct.qty ?? 1,
        weight: com.commodity_weight ?? '',
        commodityType: BE_COM_TYPE[com.commodity_type ?? ''] ?? currentCommodityType(com.commodity_type ?? ''),
        commodityName: com.commodity_name ?? '',
        destination: ct.destination ?? '',
        isFcl: ct.is_fully_loaded ?? false,
        zipCode: ct.zip_code ?? '',
        doorAgents: [] as string[],
        freeTime: ct.free_time ? (parseInt(ct.free_time, 10) || '') : '' as number | '',
        temperature: ct.temperature ?? undefined,
        address: ct.address ?? undefined,
        hs_code: com.hs_code ?? undefined,
        internal_reference: ct.internal_reference ?? undefined,
        com_id: com.com_id,
        cont_id: ct.cont_id,
      })),
    )

    return {
      id: String(r.inq_id),
      inq_id: r.inq_id,
      cli_id: r.cli_id ?? undefined,
      rfq_ref: r.rfq_ref ?? undefined,
      customer_name: r.name ?? '',
      employee_id: 0,
      origin: r.origin,
      destination: containers[0]?.destination ?? '',
      status: 'pending' as const,
      created_at: r.cargo_ready_date ?? '',
      sbu: (r.sbu as Inquiry['sbu']) ?? 'Ocean Exports',
      priority: r.priority ? (BE_PRIORITY[r.priority] ?? undefined) : undefined,
      delivery_type: r.service_mode === 'DOOR_TO_DOOR' ? 'door-to-door'
        : r.service_mode === 'PORT_TO_DOOR' ? 'port-to-door'
        : r.service_mode === 'DOOR_TO_PORT' ? 'door-to-port'
        : 'port-to-port' as Inquiry['delivery_type'],
      preferred_liners: r.preferred_liners
        ? r.preferred_liners.split(',').map(s => s.trim()).filter(Boolean)
        : undefined,
      incoterm: r.incoterm ?? undefined,
      cargo_ready_date: r.cargo_ready_date ?? undefined,
      preferred_rate: r.preferred_rate ?? undefined,
      containers,
      workflow_stage: (r.workflow_stage ? BE_STAGE_TO_FE[r.workflow_stage] : 'rate-check') as WorkflowStage | undefined,
      kyc_completed: r.kyc_completed ?? undefined,
    }
  })
}

// Delivery type: backend uppercase → frontend hyphenated
const BE_DELIVERY_TYPE: Record<string, Booking['delivery_type']> = {
  DOOR_TO_DOOR: 'door-to-door',
  PORT_TO_DOOR: 'port-to-door',
  DOOR_TO_PORT: 'door-to-port',
  PORT_TO_PORT: 'port-to-port',
}

// The booking form and the INTTRA size codes use 20'GP; the backend sends 20GP
export const normaliseContainer = (type: string | null | undefined): string =>
  (type ?? '').replace(/^(\d{2})([A-Z]{2})$/, "$1'$2")

/**
 * Maps a single GET /booking-requests record to the frontend Booking shape.
 * Client and liner lists are passed in so names can be resolved without
 * waiting for component state to settle.
 */
export function mapBackendBooking(
  r: BackendBookingRecord,
  clients: ClientRecord[],
  liners: LinerRecord[],
): Booking {
  const feStatus = BE_TO_FE_BOOKING_STATUS[r.status as BackendBookingStatus] ?? 'Pending Liner'
  const client = clients.find(c => c.cli_id === r.cli_id)
  const liner  = liners.find(l => l.lin_id === r.lin_id)
  return {
    id:                   `BKG-${r.booking_id}`,
    quote_id:             '',
    customer_name:        r.client_name ?? client?.name ?? `Client #${r.cli_id}`,
    origin:               r.origin,
    destination:          r.destination,
    shipping_line:        liner?.name ?? (r.lin_id != null ? `Liner #${r.lin_id}` : ''),
    vessel_name:          r.vessel ?? '',
    voyage_number:        r.voyage ?? '',
    container_type:       normaliseContainer(r.container_type),
    quantity:             r.qty ?? 1,
    status:               feStatus,
    is_urgent:            false,
    booked_by:            r.emp_id_cs,
    confirmed_by:         feStatus !== 'Pending Liner' ? (r.emp_id_proc ?? 0) : null,
    released_by:          feStatus === 'Released' ? 0 : null,
    created_at:           r.created_at,
    confirmed_at:         feStatus === 'Booking Request Successful' ? (r.updated_at ?? r.created_at) : null,
    released_at:          feStatus === 'Released' ? (r.updated_at ?? r.created_at) : null,
    procurement_notified: feStatus !== 'Pending Liner',
    notes:                r.notes ?? '',
    delivery_type:        r.delivery_type ? BE_DELIVERY_TYPE[r.delivery_type] : undefined,
    // backend IDs - stored for subsequent API calls, never displayed
    booking_id:           r.booking_id,
    inq_id:               r.inq_id,
    cli_id:               r.cli_id,
    lin_id:               r.lin_id ?? undefined,
    // structured booking fields
    vessel_etd:           r.vessel_etd ?? undefined,
    agreed_rate:          r.agreed_rate ?? undefined,
    rate_remark:          r.rate_remark ?? undefined,
    delivery_term:        r.delivery_term ?? undefined,
    commodity:            r.commodity != null ? String(r.commodity) : undefined,
    hs_code:              r.hs_code != null ? String(r.hs_code) : undefined,
    bl_type:              r.bl_type ?? undefined,
    booking_type:         r.booking_type ?? undefined,
    ra_number:            r.ra_number ?? undefined,
    specific_routing:     r.specific_routing ?? undefined,
    reefer_temp:          r.reefer_temp ?? undefined,
    delivery_agent:       r.delivery_agent ?? undefined,
    cargo_ready_date:     r.cargo_ready_date ?? undefined,
    contract_no:          r.contract_no ?? undefined,
  }
}

/**
 * Maps a release order record from the backend into frontend ReleaseOrderFields
 * and merges it onto the matching Booking.
 */
export function applyReleaseOrder(
  booking: Booking,
  ro: BackendReleaseOrderRecord,
): Booking {
  const fields: ReleaseOrderFields = {
    reference_nbr:          ro.liner_ref         ?? '',
    pickup_empty_date:      ro.empty_pickup       ?? '',
    validity_expiration_date: ro.validity_exp     ?? '',
    pickup_depot:           ro.depot_name         ?? '',
    pickup_depot_address:   ro.depot_addr         ?? '',
    cargo_description:      ro.cargo_desc         ?? '',
    cargo_weight:           ro.cargo_weight != null ? String(ro.cargo_weight) : '',
    cut_off_date:           ro.vessel_cutoff      ?? '',
    etd:                    ro.etd               ?? '',
    eta:                    ro.eta_destination   ?? '',
    next_port_of_discharge: ro.next_port,
  }
  return { ...booking, status: booking.status === 'Released' ? 'Released' : 'Release Order Received', release_order_attached: true, release_order_fields: fields, ro_id: ro.ro_id }
}
