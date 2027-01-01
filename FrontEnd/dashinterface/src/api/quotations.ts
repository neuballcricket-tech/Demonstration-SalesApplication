import { get, post, patch, del, BASE } from './client'

// ---------------------------------------------------------------------------
// Quotations (backend /quotations/ resource)
// ---------------------------------------------------------------------------

export interface QuotationRecord {
  quote_id: number
  inq_id: number
  quote_date: string
  sent_via: string
  acceptence_deadline: string | null   // backend typo - must match exactly
  status: string
  is_follow_up: boolean
}

export interface QuotationAdditionalChargePayload {
  item_name: string
  amount: number
  currency: string | null
  remark: string | null
}

export interface QuotationOptionPayload {
  inq_id: number
  rate_id: number
  option_id: number
  cont_id: number
  is_accepted?: boolean
  amt: number
  currency: string
  vessel?: string
  voyage?: string
  remark?: string
  margin: number
  is_percentage?: boolean
  final_amt: number
  surcharge_ids?: number[]
  additional_charges?: QuotationAdditionalChargePayload[]
}

/** Row returned by GET /quotations/{quote_id} - one row per option (LEFT JOIN). */
export interface QuotationOptionRow {
  cont_id?: number | null
  lin_id?: number | null
  liner_name?: string | null
  com_type?: string | null
  description?: string | null
  rate_type?: string | null
  vessel_etd?: string | null
  quote_id: number
  inq_id: number
  quote_date: string
  sent_via: string
  acceptence_deadline: string | null
  status: string
  is_follow_up: boolean
  option_id: number | null
  rate_id: number | null
  amt: number | null
  option_currency: string | null
  option_inq_id: number | null
  vessel: string | null
  voyage: string | null
  remark: string | null
  margin: number | null
  is_percentage: boolean | null
  final_amt: number | null
  // Joined inquiry/client fields
  client_name: string | null
  origin: string | null
  destination: string | null
  qty: number | null
  container_type: string | null
  contact_name: string | null
  email: string | null
  whatsapp: string | null
}

/** Create a structured quotation record in the backend. */
export function apiCreateQuotation(data: {
  inq_id: number
  quote_date: string
  sent_via: string
  options?: QuotationOptionPayload[]
  acceptance_deadline?: string
  is_follow_up?: boolean
  additional_charges?: QuotationAdditionalChargePayload[]
}): Promise<QuotationRecord> {
  return post<QuotationRecord>('/quotations/', data)
}

/** Fetch a single quotation with all its options (one row per option via LEFT JOIN). */
export function apiFetchQuotation(quoteId: number): Promise<QuotationOptionRow[]> {
  return get<QuotationOptionRow[]>(`/quotations/${quoteId}`)
}

/** Mark a quotation as sent. Backend auto-advances workflow to quotation_sent. */
export function apiMarkQuotationSent(quoteId: number): Promise<Record<string, unknown>> {
  return patch<Record<string, unknown>>(`/quotations/${quoteId}/send?status=sent`)
}

export interface QuotationAcceptedOption {
  rate_id: number
  option_id: number
  cont_id: number
  is_accepted: boolean
}

export function apiRecordQuotationResponse(
  quoteId: number,
  data: { quote_id: number; status: 'accepted'; accepted_options: QuotationAcceptedOption[] },
): Promise<Record<string, unknown>> {
  return patch<Record<string, unknown>>(`/quotations/${quoteId}/response`, data)
}

/** Update quotation details and/or replace its options. No workflow side effect. */
export function apiPatchQuotation(quoteId: number, data: {
  status?: string
  quote_date?: string
  is_follow_up?: boolean
  acceptence_deadline?: string
  sent_via?: string
  options?: QuotationOptionPayload[]
}): Promise<Record<string, unknown>> {
  return patch<Record<string, unknown>>(`/quotations/${quoteId}`, data)
}

/** Delete a quotation. */
export function apiDeleteQuotation(quoteId: number): Promise<Record<string, unknown>> {
  return del<Record<string, unknown>>(`/quotations/${quoteId}`)
}

/** Unsent quotation record from GET /quotations/unsent. */
export interface UnsentQuotation {
  quote_id: number
  inq_id: number
  status: string
  quote_date: string
  acceptence_deadline: string | null
  body_json: Record<string, unknown> | null
  body_html: string | null
}

/** Fetch all quotations that have not yet been sent (status = 'saved'). */
export function apiGetUnsentQuotations(): Promise<UnsentQuotation[]> {
  return get<UnsentQuotation[]>('/quotations/unsent')
}

/** Flat row from GET /quotations/sent - one row per quotation+option combination. */
export interface SentQuotationRow {
  // -- quotation (q.*) --
  quote_id: number
  inq_id: number
  emp_id: number | null
  status: string
  quote_date: string
  is_follow_up: boolean
  acceptance_deadline: string | null
  sent_via: string | null
  cont_id?: number | null
  liner_name?: string | null
  com_type?: string | null
  description?: string | null
  hs_code?: string | null
  body_json: Record<string, unknown> | null
  body_html: string | null
  s3_url: string | null
  // -- quotation_option (LEFT JOIN, all nullable) --
  option_id: number | null
  rate_id: number | null
  vessel: string | null
  voyage: string | null
  amt: number | null
  remark: string | null
  margin: number | null
  is_percentage: boolean | null
  final_amt: number | null
  option_currency: string | null
  option_inq_id: number | null
  // -- rate_request_option (LEFT JOIN, all nullable) --
  rate_type: string | null
  schedule_id: number | null
  // -- ocean_schedule (LEFT JOIN, all nullable) --
  vessel_name: string | null
  voyage_number: string | null
  vessel_etd: string | null
  lin_id: number | null
  // -- client / inquiry / container (INNER JOIN) --
  client_name: string
  origin: string
  destination: string
  qty: number | null
  container_type: string | null
}

/** Fetch all quotations in approval_pending status (sent, awaiting customer response). */
export function apiGetSentQuotations(): Promise<SentQuotationRow[]> {
  return get<SentQuotationRow[]>('/quotations/sent')
}

/** Accepted quotation row - one row per accepted quotation+option from GET /quotations/accepted. */
export interface AcceptedQuotationRow {
  cont_id?: number | null
  inq_id: number
  cli_id: number
  client_name: string
  origin: string
  destination: string
  qty: number
  container_type: string
  cargo_ready_date: string | null
  delivery_type: string | null
  delivery_term: string | null
  commodity: number | null
  hs_code: string | null
  agreed_rate: string | null
  rate_remark: string | null
  currency: string | null
  rate_id: number | null
  option_id: number | null
  rate_type: string | null
  schedule_id: number | null
  vessel: string | null
  voyage: string | null
  vessel_etd: string | null
  lin_id: number | null
}

/** Fetch all accepted quotations (customer accepted - ready for booking). */
export function apiGetAcceptedQuotations(): Promise<AcceptedQuotationRow[]> {
  return get<AcceptedQuotationRow[]>('/quotations/accepted')
}

/** Fetch presigned S3 download URL for a saved quotation file. */
/** download_url is a presigned link valid for one hour, or null when signing fails. */
export function apiGetQuotationFile(quoteId: number): Promise<{ quote_id: number; download_url: string | null }> {
  return get<{ quote_id: number; download_url: string | null }>(`/quotations/${quoteId}/file`)
}

/** Upload quotation document (PDF file + optional body_json / body_html) via multipart form-data. */
export interface QuotationDocumentResponse {
  quote_id: number
  s3_url: string
  body_json: Record<string, unknown> | null
  body_html: string | null
}

export async function apiUploadQuotationDocument(
  quoteId: number,
  file: Blob,
  fileName: string,
  bodyHtml?: string,
  bodyJson?: Record<string, unknown>,
): Promise<QuotationDocumentResponse> {
  const form = new FormData()
  form.append('file', file, fileName)
  if (bodyHtml) form.append('body_html', bodyHtml)
  if (bodyJson) form.append('body_json', JSON.stringify(bodyJson))

  const res = await fetch(`${BASE}/quotations/${quoteId}/document`, {
    method: 'POST',
    body: form,
  })
  if (!res.ok) {
    const detail = await res.json().catch(() => null)
    console.error(`POST /quotations/${quoteId}/document failed ${res.status}:`, detail)
    throw new Error(`POST /quotations/${quoteId}/document failed: ${res.status}`)
  }
  return res.json()
}
