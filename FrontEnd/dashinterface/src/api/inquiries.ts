import type { SBU, DeliveryType, ContainerLine } from '../types'
import { get, post, patch, del, postFile, getSessionBearerToken } from './client'

// ---------------------------------------------------------------------------
// Inquiries
// ---------------------------------------------------------------------------

// Shape returned by all three create endpoints
export interface InquiryCreateResult {
  inq_id: number
  cli_id: number
  cpid: number
  com_ids: number[]
  cont_ids: number[]
}

interface InquiryValidationResult {
  can_submit: boolean
  issues: { field: string; message: string }[]
}

async function validateAndCreateInquiry(path: string, payload: object): Promise<InquiryCreateResult> {
  const token = getSessionBearerToken()
  const validation = await post<InquiryValidationResult>(`${path}/validate`, payload, undefined, token)
  if (validation.can_submit !== true) {
    const messages = (validation.issues ?? []).map(({ field, message }) => {
      const label = field.replace(/^(containers|commodities)\[(\d+)\]/, (_, group: string, index: string) =>
        `Container ${Number(index) + 1}${group === 'commodities' ? ' commodity' : ''}`,
      )
      return label ? `${label}: ${message}` : message
    })
    throw new Error(messages.join('\n') || 'The inquiry did not pass validation.')
  }
  return post<InquiryCreateResult>(path, payload, undefined, token)
}

// Legacy flat shape (one row per commodity-container join). Kept for reference.
export interface InquiryRow {
  inq_id: number
  cli_id: number        // backend client PK - used for KYC status lookup
  rfq_ref: number | null
  workflow_stage: string | null  // from LEFT JOIN workflow_stats; null for brand-new rows
  kyc_completed: boolean | null  // joined from kyc_request; true when kyc_stage = 'kyc_completed'
  name: string          // client company name (cl.name)
  sbu: string | null
  origin: string
  incoterm: string | null
  priority: string | null
  service_mode: 'DOOR_TO_DOOR' | 'PORT_TO_PORT' | 'PORT_TO_DOOR' | 'DOOR_TO_PORT' | null
  cargo_ready_date: string | null
  preferred_liners: string | null
  preferred_rate: number | null
  com_id: number
  commodity_name: string | null
  commodity_type: string | null
  hs_code: string | null
  commodity_weight: number | null
  cont_id: number
  container_type: string | null
  temperature: number | null
  qty: number | null
  destination: string
  zip_code: string | null
  address: string | null
  is_fully_loaded: boolean
  free_time: string | null
  internal_reference: string | null
}

// Nested shape returned by GET /inquiries/inquiries (since 2026-12-16).
// One object per inquiry; commodity and container data grouped under commodities[].

export interface InquiryContainerDetail {
  cont_id: number
  container_type: string | null
  temperature: number | null
  qty: number | null
  destination: string | null
  zip_code: string | null
  address: string | null
  is_fully_loaded: boolean | null
  free_time: string | null
  internal_reference: string | null
}

export interface InquiryCommodityDetail {
  com_id: number
  commodity_name: string | null
  commodity_type: string | null
  hs_code: string | null
  commodity_weight: number | null
  containers: InquiryContainerDetail[]
}

export interface InquiryDetailResponse {
  cli_id: number | null
  inq_id: number
  rfq_ref: number | null
  workflow_stage: string | null
  name: string | null
  kyc_completed: boolean | null
  kyc_stage: string | null
  sbu: string | null
  origin: string
  incoterm: string | null
  priority: string | null
  service_mode: string | null
  cargo_ready_date: string | null
  preferred_liners: string | null
  preferred_rate: number | null
  commodities: InquiryCommodityDetail[]
}

/**
 * Create a new inquiry with a brand-new client and contact person.
 *
 * Transforms the flat frontend payload into the backend's nested structure:
 *   { client, contact, inquiry, commodities[], containers[] }
 *
 * Each frontend ContainerLine maps to one CommodityNew + one ContainerNew entry.
 * commodity_index links each container back to its commodity by array position.
 * ContainerLine.isFcl is mapped to ContainerNew.is_fully_loaded (per backend convention).
 *
 * TODO: Fields dropped at this boundary (no backend column / endpoint yet):
 *   • request / inquiry_text  - free-text description; no inquiry-table column
 *   • destination (inquiry-level) - stored per container only, not at inquiry level
 *   • channel label - value routed to contact.email/whatsapp/phone/wechat;
 *     the label itself ('Email'|'WhatsApp'|'Phone'|'WeChat') has no column
 *   • employee_id in payload - derived from auth session on the backend
 *   • ContainerLine.doorAgents[] - no backend equivalent
 *   • preferred_liners[] (array) - joined to comma string; splitting on read required
 *
 * ENDPOINTS NOT YET IN BACKEND:
 *   • apiAdvanceWorkflow  - no /workflow-stage route
 *   • Delete inquiry      - no DELETE endpoint
 *   • Fetch all inquiries - no list/paginate endpoint (single-record GET only)
 */
export function apiCreateInquiry(data: {
  customer_name: string
  inquiry_text?: string
  request?: string
  origin?: string
  destination?: string
  delivery_type?: DeliveryType
  channel?: string
  sbu?: SBU
  employee_id?: number
  priority?: string
  incoterm?: string
  cargo_ready_date?: string
  preferred_rate?: number
  commodity_type?: string
  container_type?: string
  container_qty?: number
  cargo_weight?: number
  is_fcl?: boolean
  remark?: string
  contact_person?: string
  contact_designation?: string
  contact_channel_id?: string
  containers?: ContainerLine[]
  preferred_liners?: string[]
}): Promise<InquiryCreateResult> {
  // Log fields that are silently dropped (no backend storage yet)
  // TODO: remove these warnings once the backend adds the missing columns/endpoints
  const dropped: Record<string, unknown> = {}
  if (data.request)       dropped['request']                    = data.request
  if (data.destination)   dropped['destination (inquiry-level)']= data.destination
  if (data.channel)       dropped['channel label']              = data.channel
  if (data.employee_id)   dropped['employee_id']                = data.employee_id
  if (Object.keys(dropped).length > 0)
    console.warn('[apiCreateInquiry] Fields dropped - no backend column:', dropped)

  const channel = data.channel ?? 'Email'
  const contactEmail    = channel === 'Email'    ? (data.contact_channel_id ?? undefined) : undefined
  const contactWhatsapp = channel === 'WhatsApp' ? (data.contact_channel_id ?? undefined) : undefined
  const contactPhone    = channel === 'Phone'    ? (data.contact_channel_id ?? undefined) : undefined
  const contactWechat   = channel === 'WeChat'   ? (data.contact_channel_id ?? undefined) : undefined

  const serviceMode = data.delivery_type === 'door-to-door' ? 'DOOR_TO_DOOR'
    : data.delivery_type === 'port-to-door' ? 'PORT_TO_DOOR'
    : data.delivery_type === 'door-to-port' ? 'DOOR_TO_PORT'
    : 'PORT_TO_PORT'

  const frontendContainers = data.containers ?? []

  // Build parallel commodity + container arrays.
  // If the form used the multi-container panel, each ContainerLine yields one of each.
  // If it used the single-container shorthand fields, synthesise one pair.
  let commodities: object[]
  let beContainers: object[]

  if (frontendContainers.length > 0) {
    commodities = frontendContainers.map(c => ({
      com_type:    c.commodityType ?? undefined,
      name:        c.commodityName || undefined,
      weight:      c.weight !== '' ? c.weight : undefined,
      hs_code:     c.hs_code      ?? undefined,
      description: c.description  ?? undefined,
    }))
    beContainers = frontendContainers.map((c, idx) => ({
      commodity_index: idx,
      container_type:  c.containerType ?? undefined,
      qty:             c.quantity,
      destination:     c.destination || data.destination || undefined,
      zip_code:        c.zipCode     || undefined,
      address:         c.address     ?? undefined,
      temperature:     c.temperature ?? undefined,
      free_time:       c.freeTime !== '' ? String(c.freeTime) : undefined,
      is_fully_loaded: c.isFcl,  // TODO: doorAgents (c.doorAgents) has no backend field
      internal_reference: c.internal_reference || undefined,
    }))
  } else {
    // Single-container shorthand path
    commodities = [{
      com_type: data.commodity_type ?? undefined,
      weight:   data.cargo_weight   ?? undefined,
    }]
    beContainers = [{
      commodity_index: 0,
      container_type:  data.container_type  ?? undefined,
      qty:             data.container_qty   ?? undefined,
      destination:     data.destination     ?? '',
      is_fully_loaded: data.is_fcl          ?? false,
    }]
  }

  const payload = {
    client: {
      name:          data.customer_name,
      kyc_completed: false,
    },
    contact: {
      name:        data.contact_person      ?? data.customer_name,
      designation: data.contact_designation ?? undefined,
      email:       contactEmail,
      whatsapp:    contactWhatsapp,
      phone:       contactPhone,
      wechat:      contactWechat,
    },
    inquiry: {
      sbu:              data.sbu              ?? undefined,
      origin:           data.origin           || undefined,
      service_mode:     serviceMode,
      priority:         data.priority         ?? undefined,
      incoterm:         data.incoterm         ?? undefined,
      cargo_ready_date: data.cargo_ready_date ?? undefined,
      preferred_rate:   data.preferred_rate   ?? undefined,
      remark:           data.remark           ?? undefined,
      preferred_liners: data.preferred_liners?.join(', ') ?? undefined,
    },
    commodities,
    containers: beContainers,
  }

  return validateAndCreateInquiry('/inquiries/inquiries-new-new', payload)
}

// ---------------------------------------------------------------------------
// Private helper - shared by cases 2 and 3.
// Builds the inquiry + commodity/container arrays from the flat ContainerLine[] form data.
// ---------------------------------------------------------------------------
function buildInquiryAndContainers(data: {
  delivery_type?: DeliveryType
  origin?: string
  destination?: string
  sbu?: SBU
  priority?: string
  incoterm?: string
  cargo_ready_date?: string
  preferred_rate?: number
  remark?: string
  preferred_liners?: string[]
  containers?: ContainerLine[]
}): { inquiry: object; commodities: object[]; beContainers: object[] } {
  const serviceMode = data.delivery_type === 'door-to-door' ? 'DOOR_TO_DOOR'
    : data.delivery_type === 'port-to-door' ? 'PORT_TO_DOOR'
    : data.delivery_type === 'door-to-port' ? 'DOOR_TO_PORT'
    : 'PORT_TO_PORT'
  const lines = data.containers ?? []
  return {
    inquiry: {
      sbu:              data.sbu              ?? undefined,
      origin:           data.origin           || undefined,
      service_mode:     serviceMode,
      priority:         data.priority         ?? undefined,
      incoterm:         data.incoterm         ?? undefined,
      cargo_ready_date: data.cargo_ready_date ?? undefined,
      preferred_rate:   data.preferred_rate   ?? undefined,
      remark:           data.remark           ?? undefined,
      preferred_liners: data.preferred_liners?.join(', ') ?? undefined,
    },
    commodities: lines.map(c => ({
      com_type:    c.commodityType ?? undefined,
      name:        c.commodityName || undefined,
      weight:      c.weight !== '' ? c.weight : undefined,
      hs_code:     c.hs_code      ?? undefined,
      description: c.description  ?? undefined,
    })),
    beContainers: lines.map((c, idx) => ({
      commodity_index: idx,
      container_type:  c.containerType ?? undefined,
      qty:             c.quantity,
      destination:     c.destination || data.destination || undefined,
      zip_code:        c.zipCode     || undefined,
      address:         c.address     ?? undefined,
      temperature:     c.temperature ?? undefined,
      free_time:       c.freeTime !== '' ? String(c.freeTime) : undefined,
      is_fully_loaded: c.isFcl,
      internal_reference: c.internal_reference || undefined,
    })),
  }
}

/**
 * Create a new inquiry for an EXISTING client with a BRAND-NEW contact person.
 * Maps to POST /inquiries/inquiries-old-new (InquiryOldNew backend schema).
 */
export function apiCreateInquiryOldNew(data: {
  cli_id: number
  channel?: string
  contact_person?: string
  contact_designation?: string
  contact_channel_id?: string
  delivery_type?: DeliveryType
  origin?: string
  destination?: string
  sbu?: SBU
  priority?: string
  incoterm?: string
  cargo_ready_date?: string
  preferred_rate?: number
  remark?: string
  preferred_liners?: string[]
  containers?: ContainerLine[]
}): Promise<InquiryCreateResult> {
  const channel         = data.channel ?? 'Email'
  const contactEmail    = channel === 'Email'    ? (data.contact_channel_id ?? undefined) : undefined
  const contactWhatsapp = channel === 'WhatsApp' ? (data.contact_channel_id ?? undefined) : undefined
  const contactPhone    = channel === 'Phone'    ? (data.contact_channel_id ?? undefined) : undefined
  const contactWechat   = channel === 'WeChat'   ? (data.contact_channel_id ?? undefined) : undefined

  const { inquiry, commodities, beContainers } = buildInquiryAndContainers(data)

  return validateAndCreateInquiry('/inquiries/inquiries-old-new', {
    cli_id: data.cli_id,
    contact: {
      name:        data.contact_person      ?? '',
      designation: data.contact_designation ?? undefined,
      email:       contactEmail,
      whatsapp:    contactWhatsapp,
      phone:       contactPhone,
      wechat:      contactWechat,
    },
    inquiry,
    commodities,
    containers: beContainers,
  })
}

/**
 * Create a new inquiry for an EXISTING client with an EXISTING contact person.
 * Maps to POST /inquiries/inquiries-old-old (InquiryOldOld backend schema).
 * No contact block is sent - the backend resolves the contact from cp_id.
 */
export function apiCreateInquiryOldOld(data: {
  cli_id: number
  cp_id: number
  delivery_type?: DeliveryType
  origin?: string
  destination?: string
  sbu?: SBU
  priority?: string
  incoterm?: string
  cargo_ready_date?: string
  preferred_rate?: number
  remark?: string
  preferred_liners?: string[]
  containers?: ContainerLine[]
}): Promise<InquiryCreateResult> {
  const { inquiry, commodities, beContainers } = buildInquiryAndContainers(data)

  return validateAndCreateInquiry('/inquiries/inquiries-old-old', {
    cli_id: data.cli_id,
    cp_id:  data.cp_id,
    inquiry,
    commodities,
    containers: beContainers,
  })
}

/**
 * Fetch all inquiries belonging to the current employee.
 * Returns nested InquiryDetailResponse[] (one object per inquiry).
 */
export function apiFetchAllInquiries(): Promise<InquiryDetailResponse[]> {
  return get<InquiryDetailResponse[]>('/inquiries/inquiries')
}

/**
 * Fetch full detail for a single inquiry by its backend integer ID.
 * Returns nested InquiryDetailResponse[].
 */
export function apiFetchInquiry(inq_id: number): Promise<InquiryDetailResponse[]> {
  return get<InquiryDetailResponse[]>(`/inquiries/inquiries/${inq_id}`)
}

/** Delete an inquiry and all its associated commodities and containers. */
export function apiDeleteInquiry(inq_id: number): Promise<Record<string, unknown>> {
  return del<Record<string, unknown>>(`/inquiries/inquiries/${inq_id}`)
}

/**
 * Patch editable fields on an existing inquiry.
 * Only the fields present in the payload are updated (exclude_unset on the backend).
 *
 * DISCREPANCIES - frontend-only fields not patchable via this endpoint:
 *   • workflow_stage, status, channel, destination (inquiry-level)
 *   • commodity / container fields - use apiPatchCommodity / apiPatchContainer
 */
export function apiPatchInquiry(inq_id: number, data: {
  sbu?: string
  remark?: string
  origin?: string
  incoterm?: string
  cargo_ready_date?: string
  priority?: string
  preferred_liners?: string
  preferred_rate?: number
  service_mode?: 'DOOR_TO_DOOR' | 'PORT_TO_PORT' | 'PORT_TO_DOOR' | 'DOOR_TO_PORT'
}): Promise<Record<string, unknown>> {
  return patch<Record<string, unknown>>(`/inquiries/inquiries/${inq_id}`, data)
}

/** Patch fields on a commodity row belonging to an inquiry. */
export function apiPatchCommodity(inq_id: number, com_id: number, data: {
  com_type?: string
  hs_code?: string
  description?: string
  weight?: number
  remark?: string
}): Promise<Record<string, unknown>> {
  return patch<Record<string, unknown>>(`/inquiries/inquiries/${inq_id}/commodities/${com_id}`, data)
}

/** Patch fields on a container row belonging to an inquiry. */
export function apiPatchContainer(inq_id: number, cont_id: number, data: {
  container_type?: string
  temperature?: number
  qty?: number
  destination?: string
  address?: string
  zip_code?: string
  is_fully_loaded?: boolean
  free_time?: string
  internal_reference?: string
}): Promise<Record<string, unknown>> {
  return patch<Record<string, unknown>>(`/inquiries/inquiries/${inq_id}/containers/${cont_id}`, data)
}

// Allowed backend workflow stages (must match the WorkflowStage enum in activity_types.py).
// Note: 'inquiry_received' and 'customer_check_pending' are NOT in the backend enum -
// the backend creates workflows starting at 'kyc_pending' (new client) or
// 'rate_check_in_progress' (existing client). These two stages are frontend-only UI states.
type BackendWorkflowStage =
  | 'kyc_pending'
  | 'kyc_rejected'
  | 'rate_check_in_progress'
  | 'escalated_to_procurement'
  | 'quotation_prep'
  | 'quotation_sent'
  | 'customer_response'
  | 'booking_request'
  | 'completed'

// Maps frontend kebab-case WorkflowStage → backend snake_case enum value.
// 'inquiry-received' and 'customer-check' are intentionally omitted - they are
// frontend-only UI stages with no backend equivalent. apiAdvanceWorkflow will
// return { success: false } for them, which is the desired behaviour.
const STAGE_MAP: Partial<Record<string, BackendWorkflowStage>> = {
  'kyc-pending':         'kyc_pending',
  // No 'kyc-verification': its old value kyc_approved is not a backend stage, and setting it would hide the inquiry
  'rate-check':          'rate_check_in_progress',
  'procurement-request': 'escalated_to_procurement',
  'quotation-prep':      'quotation_prep',
  'quotation-sent':      'quotation_sent',
  'customer-response':   'customer_response',
  'booking-request':     'booking_request',
  'completed':           'completed',
}

// Reverse map - used when reading stage back from the DB (InquiryRow.workflow_stage).
// Only contains stages present in the backend WorkflowStage enum.
export const BE_STAGE_TO_FE: Record<string, string> = {
  // KYC is tracked on the KYC request, not as a workflow step: an inquiry still waiting on KYC
  // (old rows, or POST /inquiries/workflow's default) is at Rate Check, with its KYC-pending flag
  kyc_pending:              'rate-check',
  rate_check_in_progress:   'rate-check',
  escalated_to_procurement: 'procurement-request',
  quotation_prep:           'quotation-prep',
  quotation_sent:           'quotation-sent',
  customer_response:        'customer-response',
  booking_request:          'booking-request',
  booking_confirmed: 'booking-confirmed',
  release_order_received: 'release-order-received',
  shipping_instructions_generated: 'shipping-instructions-generated',
  hbl_drafted: 'hbl-drafted',
  mbl_drafted: 'mbl-drafted',
  pre_advice_sent: 'pre-advice-sent',
  pre_alert_sent: 'pre-alert-sent',
  completed:                'completed',
}

// Called once when a new inquiry is persisted - creates the initial workflow row.
// Default stage is kyc_pending (backend does not have 'inquiry_received' in its enum).
export function apiCreateWorkflowEntry(inqId: number, initialStage: BackendWorkflowStage = 'kyc_pending'): Promise<Record<string, unknown>> {
  return post<Record<string, unknown>>('/inquiries/workflow', {
    inq_id: inqId,
    flow_id: 1,
    stage: initialStage,
  })
}

// Fetch a single inquiry from the backend. Returns nested InquiryDetailResponse[].
// Used to re-read workflow_stage after backend auto-transitions (rate requests, quotation send, etc.)
export function apiGetInquiry(inqId: number): Promise<InquiryDetailResponse[]> {
  return get<InquiryDetailResponse[]>(`/inquiries/inquiries/${inqId}`)
}

// Manual override - PATCHes the workflow row directly.
// Only needed for stages without an automatic backend trigger:
// booking_request and completed (not yet auto-triggered by any backend call).
// For all other stages the backend advances the workflow automatically as a
// side effect of the business API call (rate-request, add-option, send-quotation, etc.)
export async function apiAdvanceWorkflow(_feId: string, stage: string, inqId?: number): Promise<{ success: boolean }> {
  const backendStage = STAGE_MAP[stage]
  if (!backendStage || !inqId) return { success: false }
  try {
    return await patch<{ success: boolean }>(`/inquiries/workflow/${inqId}`, { stage: backendStage })
  } catch (err: unknown) {
    if ((err as { status?: number } | null)?.status === 404) {
      await post<Record<string, unknown>>('/inquiries/workflow', { inq_id: inqId, flow_id: 1, stage: 'rate_check_in_progress' })
      return patch<{ success: boolean }>(`/inquiries/workflow/${inqId}`, { stage: backendStage })
    }
    throw err
  }
}

// ---------------------------------------------------------------------------
// RFQ - bulk inquiry creation
// ---------------------------------------------------------------------------

export interface RfqLinePayload {
  inquiry: { origin: string; service_mode: string; remark?: string; sbu?: string }
  commodities: { name?: string; com_type?: string }[]
  containers: { commodity_index: number; container_type: string; qty: number; destination: string }[]
}

export interface RfqCreateResult {
  rfq_ref: number
  cli_id: number
  cpid: number
  line_count: number
  inquiries: { inq_id: number; com_ids: number[]; cont_ids: number[] }[]
}

export function apiCreateRfq(data: {
  cli_id: number
  contact?: { name: string; email?: string }
  cp_id?: number
  lines: RfqLinePayload[]
}): Promise<RfqCreateResult> {
  return post<RfqCreateResult>('/inquiries/rfq', data)
}

export interface RfqPreviewRow {
  row: number
  origin: string
  origin_code: string
  destination: string
  destination_code: string
  country: string
  known_port: boolean
}

export interface RfqPreviewResult {
  destination: string | null
  rows: RfqPreviewRow[]
  skipped: { row: number; reason: string }[]
  unknown_count: number
}

export function apiPreviewRfq(file: File): Promise<RfqPreviewResult> {
  return postFile<RfqPreviewResult>('/inquiries/rfq/preview', file)
}

// ---------------------------------------------------------------------------
// Container Documents (S3)
// ---------------------------------------------------------------------------

export interface ContainerDocument {
  doc_id: number
  cont_id: number
  file_name: string
  s3_key: string
  file_type: string | null
  file_size: number | null
  uploaded_by: number | null
  uploaded_at: string
  download_url: string | null
}

export function apiUploadContainerDocument(inqId: number, contId: number, file: File): Promise<ContainerDocument> {
  return postFile<ContainerDocument>(`/inquiries/inquiries/${inqId}/containers/${contId}/documents`, file)
}

export function apiListContainerDocuments(inqId: number, contId: number): Promise<ContainerDocument[]> {
  return get<ContainerDocument[]>(`/inquiries/inquiries/${inqId}/containers/${contId}/documents`)
}

export function apiDeleteContainerDocument(inqId: number, contId: number, docId: number): Promise<void> {
  return del<void>(`/inquiries/inquiries/${inqId}/containers/${contId}/documents/${docId}`)
}
