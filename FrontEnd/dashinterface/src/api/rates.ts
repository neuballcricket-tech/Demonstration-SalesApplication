import type { RateRecord, UnifiedRate, PortRecord, ServiceScope, RateSourceType, LinerRecord, TradeLaneRecord, OceanSchedule, AggregateRate, AggregateScheduleEntry, AggregateScheduleRatesResponse, AdhocAggregateRate, RouteRatesEntry } from '../types'
import { get, post, patch, del, postFile, throwApiError, fetchWithSession } from './client'

// ---------------------------------------------------------------------------
// Rate Search (AMS)
// ---------------------------------------------------------------------------

export function apiSearchRates(params: {
  origin?: string
  destination?: string
  container_type?: string
  liner_name?: string
  rate_type?: string
}): Promise<RateRecord[]> {
  const qs = new URLSearchParams()
  if (params.origin) qs.set('origin', params.origin)
  if (params.destination) qs.set('destination', params.destination)
  if (params.container_type) qs.set('container_type', params.container_type)
  if (params.liner_name) qs.set('liner_name', params.liner_name)
  if (params.rate_type) qs.set('rate_type', params.rate_type)
  return get<RateRecord[]>(`/rates/search?${qs.toString()}`)
}

// ---------------------------------------------------------------------------
// Unified Rate Fetch - fans out to all 6 rate-table endpoints in parallel,
// resolves liner/trade-lane names client-side, normalises to UnifiedRate[].
//
// DISCREPANCIES vs backend noted here:
//  • vessel_by_vessel_rate maps to 'Spot' (users' preferred term); the DB
//    table is named vessel_by_vessel_rate but both concepts are the same.
//  • Backend returns FK integers (lin_id, tr_ln_id, cli_id, emp_id_sales)
//    not joined names. liner_name and trade_lane are resolved from the
//    /liners and /liners/trade-lanes lookups fetched in the same call.
//    client_name (NAC), employee_name, commodity_name/type (Special) remain
//    null - would require extra joins or lookup calls.
//  • DB field 'iwe'           → frontend field 'service_scope'
//  • DB field 'issold'        → frontend field 'is_sold' (vessel / FAK)
//  • DB field 'isSold'        → frontend field 'is_sold' (special - Pydantic inconsistency)
//  • DB field 'note'          → frontend field 'remark'
//  • DB field 'etd'           → frontend field 'departure_date' (vessel rates)
//  • VbV has no valid_from/valid_to; mapped from fcl_opening / fcl_cutoff.
//  • FAK PATCH router path param is named '{srid}' but forwards to fak_id - backend naming bug.
//  • tariff_rates table has no is_sold column; stripped from PATCH payload.
// ---------------------------------------------------------------------------

// Raw shapes returned by each endpoint (SELECT *)
interface TariffRaw   { tar_id: number;  lin_id: number|null; tr_ln_id: number|null; origin: string; destination: string; valid_from: string|null; valid_to: string|null; iwe: string|null; container_type: string|null; rate: number; currency: string; note: string|null }
interface NacRaw      { nac_id: number;  lin_id: number|null; tr_ln_id: number|null; cli_id: number|null; origin: string; destination: string; valid_from: string|null; valid_to: string|null; iwe: string|null; container_type: string|null; rate: number; currency: string; note: string|null }
interface ContractedRaw { crate_id: number; lin_id: number|null; tr_ln_id: number|null; origin: string; destination: string; valid_from: string|null; valid_to: string|null; iwe: string|null; container_type: string|null; rate: number; currency: string; note: string|null }
interface VesselRaw   { srid: number;    tr_ln_id: number|null; vessel_name: string|null; etd: string|null; fcl_opening: string|null; fcl_cutoff: string|null; origin: string; destination: string; iwe: string|null; container_type: string|null; rate: number; currency: string; issold: boolean|null; note: string|null }
interface FakRaw      { fak_id: number;  lin_id: number|null; tr_ln_id: number|null; origin: string; destination: string; valid_from: string|null; valid_to: string|null; iwe: string|null; container_type: string|null; rate: number; currency: string; issold: boolean|null; note: string|null }
interface SpecialRaw  { sprid: number;   lin_id: number|null; tr_ln_id: number|null; origin: string; destination: string; valid_from: string|null; valid_to: string|null; iwe: string|null; container_type: string|null; rate: number; currency: string; issold: boolean|null; note: string|null }

function buildUnified(
  id: string,
  source_type: RateSourceType,
  r: { lin_id?: number|null; tr_ln_id?: number|null; origin?: string|null; destination?: string|null; container_type?: string|null; rate?: number|null; currency?: string|null; valid_from?: string|null; valid_to?: string|null; fcl_opening?: string|null; fcl_cutoff?: string|null; iwe?: string|null; vessel_name?: string|null; etd?: string|null; issold?: boolean|null; note?: string|null },
  linerMap: Map<number, string>,
  laneMap:  Map<number, string>,
): UnifiedRate {
  return {
    id,
    source_type,
    liner_name:          r.lin_id    != null ? (linerMap.get(r.lin_id)   ?? null) : null,
    trade_lane:          r.tr_ln_id  != null ? (laneMap.get(r.tr_ln_id)  ?? null) : null,
    origin:              r.origin              ?? null,
    destination:         r.destination         ?? null,
    container_type:      r.container_type      ?? null,
    rate:                r.rate                ?? null,
    currency:            r.currency            ?? 'USD',
    valid_from:          r.valid_from          ?? r.fcl_opening ?? null,
    valid_to:            r.valid_to            ?? r.fcl_cutoff  ?? null,
    vessel_name:         r.vessel_name         ?? null,
    departure_date:      r.etd                 ?? null,
    is_sold:             r.issold              ?? null,
    service_scope:       (r.iwe as ServiceScope) ?? null,
    client_name:         null,   // cli_id not joined - no /clients lookup here
    employee_name:       null,   // emp_id_sales not joined
    commodity_name:      null,   // com_id not joined (Special)
    commodity_type:      null,
    remark:              r.note ?? null,
  }
}

/**
 * Every rate of the given types, each list fetched in parallel. Only the types the person holds are asked for (RBAC
 * Phase 5): any other list would be refused, and each refusal is logged on the server as a denial. Rejects with
 * status 403 when every list asked for is refused (the person's rate types were taken away since they signed in).
 */
export async function apiFetchAllRates(sources: readonly RateSourceType[]): Promise<UnifiedRate[]> {
  const want = new Set(sources)
  let refused = 0
  const list = <T>(source: RateSourceType, path: string): Promise<T[]> =>
    want.has(source)
      ? get<T[]>(path).catch((err: { status?: number }): T[] => { if (err?.status === 403) refused++; return [] })
      : Promise.resolve([])
  const [liners, lanes, tariffs, nacs, contracted, vessels, faks, specials, adhocSchedules] = await Promise.all([
    get<LinerRecord[]>('/liners').catch((): LinerRecord[] => []),
    apiGetTradeLanes().catch((): TradeLaneRecord[] => []),
    list<TariffRaw>('Tariff Rate', '/rates/tariff-rates'),
    list<NacRaw>('NAC', '/rates/nac-rates'),
    list<ContractedRaw>('Contracted', '/rates/contracted-rates'),
    list<VesselRaw>('Spot', '/rates/vessel-rates'),
    list<FakRaw>('FAK', '/rates/fak-rates'),
    list<SpecialRaw>('Special', '/rates/special-rates'),
    list<ScheduleWithAdhocRatesResponse>('Adhoc', '/rates/adhoc-rates'),
  ])

  if (want.size > 0 && refused === want.size) throw Object.assign(new Error('No access to these rate types'), { status: 403 })

  const linerMap = new Map(liners.map(l => [l.lin_id,   l.name]))
  const laneMap  = new Map(lanes.map(l  => [l.trln_id,  l.trln_name]))

  // Flatten adhoc rates: each schedule contains nested adhoc_rates[]
  const adhocRates: UnifiedRate[] = adhocSchedules.flatMap(sched =>
    sched.adhoc_rates.map(r => ({
      id: `adhoc:${r.adhoc_id}`,
      source_type: 'Adhoc' as const,
      liner_name: sched.lin_id != null ? (linerMap.get(sched.lin_id) ?? null) : null,
      trade_lane: null,
      origin: sched.origin_unloc ?? null,
      destination: sched.destination_unloc ?? null,
      container_type: r.container_type ?? null,
      rate: r.rate != null ? parseFloat(r.rate) : null,
      currency: 'USD',
      valid_from: r.valid_from ?? null,
      valid_to: r.valid_to ?? null,
      vessel_name: sched.vessel_name ?? null,
      departure_date: sched.origin_departure_date ?? null,
      is_sold: null,
      service_scope: null,
      client_name: null,
      employee_name: null,
      commodity_name: null,
      commodity_type: null,
      remark: r.remark ?? null,
    })),
  )

  return [
    ...tariffs.map(r    => buildUnified(`tariff:${r.tar_id}`,       'Tariff Rate',      r, linerMap, laneMap)),
    ...nacs.map(r        => buildUnified(`nac:${r.nac_id}`,          'NAC',              r, linerMap, laneMap)),
    ...contracted.map(r  => buildUnified(`contracted:${r.crate_id}`, 'Contracted',       r, linerMap, laneMap)),
    ...vessels.map(r     => buildUnified(`vessel:${r.srid}`,         'Spot',             r, linerMap, laneMap)),
    ...faks.map(r        => buildUnified(`fak:${r.fak_id}`,          'FAK',              r, linerMap, laneMap)),
    ...specials.map(r    => buildUnified(`special:${r.sprid}`,       'Special',          r, linerMap, laneMap)),
    ...adhocRates,
  ]
}

// Routes a PATCH to the correct type-specific endpoint, mapping frontend
// field names back to backend column names.
export async function apiUpdateRate(rateId: string, data: Record<string, unknown>): Promise<{ success: boolean }> {
  const colonIdx = rateId.indexOf(':')
  const type     = rateId.slice(0, colonIdx)
  const id       = Number(rateId.slice(colonIdx + 1))

  const payload: Record<string, unknown> = { ...data }

  // remark (frontend) → note (DB column on every rate table)
  if ('remark' in payload) { payload.note = payload.remark; delete payload.remark }

  switch (type) {
    case 'tariff':
      // tariff_rates has no is_sold column - strip it to avoid 422
      delete payload.is_sold
      return patch(`/rates/tariff-rates/${id}`, payload)

    case 'nac':
      return patch(`/rates/nac-rates/${id}`, payload)

    case 'contracted':
      return patch(`/rates/contracted-rates/${id}`, payload)

    case 'vessel':
      // is_sold  → issold  (vessel_by_vessel_rate column name)
      // departure_date → etd
      if ('is_sold'        in payload) { payload.issold = payload.is_sold;       delete payload.is_sold        }
      if ('departure_date' in payload) { payload.etd    = payload.departure_date; delete payload.departure_date }
      return patch(`/rates/vessel-rates/${id}`, payload)

    case 'fak':
      if ('is_sold' in payload) { payload.issold = payload.is_sold; delete payload.is_sold }
      return patch(`/rates/fak-rates/${id}`, payload)

    case 'special':
      // SpecialRatePatch uses isSold (camelCase) - backend Pydantic inconsistency
      if ('is_sold' in payload) { payload.isSold = payload.is_sold; delete payload.is_sold }
      return patch(`/rates/special-rates/${id}`, payload)

    case 'adhoc':
      // Adhoc rates use remark directly (not note), and have no is_sold
      if ('note' in payload) { payload.remark = payload.note; delete payload.note }
      delete payload.is_sold
      return patch(`/rates/adhoc-rates/${id}`, payload)

    default:
      throw new Error(`apiUpdateRate: unknown rate type "${type}"`)
  }
}

// ---------------------------------------------------------------------------
// Rate Creation
// ---------------------------------------------------------------------------

export function apiCreateTariffRate(payload: Record<string, unknown>): Promise<Record<string, unknown>> {
  return post<Record<string, unknown>>('/rates/tariff-rates', payload)
}

export type TariffSheetType = 'standardized' | 'one_lanka' | 'pil' | 'laec'

export interface BulkTariffRow {
  lin_id?: number | null
  tr_ln_id?: number | null
  updated_by?: number
  emp_id_sales?: number
  liner: string
  trade_lane: string
  origin: string
  destination: string
  container_type: string
  rate: number
  currency: string
  valid_from: string
  valid_to: string
  max_weight: number
  free_time?: string | null
  iwe?: string | null
  transit?: string | null
  note?: string | null
  special_remark?: string | null
  origin_code?: string | null
  destination_code?: string | null
}

export interface BulkTariffUploadResult {
  inserted_count: number
  tar_ids: number[]
  failed_count: number
  failed_rows: { row: number; errors: { msg: string; loc?: (string | number)[] }[] }[]
}

export function apiUploadBulkTariffRates(file: File, sheetType: TariffSheetType): Promise<BulkTariffUploadResult> {
  const query = new URLSearchParams({ sheet_type: sheetType })
  return postFile<BulkTariffUploadResult>(`/rates/tariff-rates/bulk-upload?${query}`, file)
}

// A large sheet can take longer than the default 15s request timeout
const TARIFF_INGEST_TIMEOUT_MS = 120_000

export function apiIngestTariffRates(rows: BulkTariffRow[]): Promise<BulkTariffUploadResult> {
  return post<BulkTariffUploadResult>('/rates/tariff-rates/ingest', rows, TARIFF_INGEST_TIMEOUT_MS)
}

// ---------------------------------------------------------------------------
// Bulk Tariff Validation (read-only pre-insert check)
// ---------------------------------------------------------------------------

export interface BulkTariffValidationRow {
  row_number: number
  valid: boolean
  errors: string[]
  data: BulkTariffRow
}

export interface BulkTariffValidationResult {
  total_rows: number
  valid_count: number
  invalid_count: number
  rows: BulkTariffValidationRow[]
}

export function apiValidateTariffRates(file: File): Promise<BulkTariffValidationResult> {
  return postFile<BulkTariffValidationResult>('/rates/tariff-rates/validate', file)
}

// ── AI rate uploads (carrier workbooks): upload -> background reading -> review -> approve ──

export type FlagSeverity = 'block' | 'confirm' | 'info'

export interface UploadFlag {
  code: string
  severity: FlagSeverity
  message: string
  refs: string[]
  confirmed_by: number | null
  confirmed_at: string | null
  /** validity_conflict: the date ranges the sources gave, the one in use first. */
  choices?: ValidityChoice[]
  /** port_unresolved: the ports the place name could be (when it matched several). */
  candidates?: { code: string; name: string }[]
  /** port_unresolved / port_from_alias: which end of the route. */
  end?: 'origin' | 'destination'
}

/** Where a date range came from: the rate's own date cell, a note on the sheet, or the sheet name. */
export type ValiditySource = 'row' | 'table' | 'sheet_name'

export interface ValidityChoice {
  sources: ValiditySource[]
  ref: string | null
  valid_from: string
  valid_to: string
  in_use: boolean
}

/** approved and rejected are the reviewer's; left_out is the AI's choice nobody changed; to_check is still open. */
export type ReviewState = 'approved' | 'rejected' | 'left_out' | 'to_check'

/** A question the server says is still open: one per sheet, check and message. */
export interface UploadQuestion {
  sheet_id: number
  code: string
  message: string
  row_ids: number[]
}

export type RateUploadState = 'queued' | 'processing' | 'review' | 'approved' | 'discarded' | 'failed'

export interface RateUploadStatus {
  upload_id: number
  lin_id: number
  filename: string
  /** How the rates arrived: an uploaded workbook or text pasted into the chat. */
  source_kind?: 'xlsx' | 'text'
  status: RateUploadState
  progress: { stage?: string; sheets_done?: number; sheets_total?: number }
  error: { error?: string; message?: string } | null
  stale: boolean
  created_at: string
  approved_at: string | null
  /** While in review: rates approved or rejected out of those to decide. */
  review_progress?: { checked: number; total: number } | null
  /** Who uploaded it: someone else must approve it (RBAC Phase 6). */
  uploaded_by?: number | null
}

export interface UploadReviewRow {
  row_id: number
  sheet_id: number
  table_ref: string | null
  extracted: Record<string, { value?: unknown; ref?: string | null; verified?: boolean; cell_value?: unknown }>
  origin_text: string | null
  origin: string | null
  destination_text: string | null
  destination: string | null
  dest_place: string | null
  routing: string | null
  container_raw: string | null
  container_type: string | null
  cargo_type: string | null
  rate: number | null
  rate_raw: string | null
  currency: string | null
  valid_from: string | null
  valid_to: string | null
  free_time: string | null
  transit: string | null
  tr_ln_id: number | null
  vessel: string | null
  note: string | null
  special_remark: string | null
  change_kind: 'new' | 'changed' | 'unchanged' | 'no_baseline' | null
  prev_rate: number | null
  delta: number | null
  change_group: string | null
  flags: UploadFlag[]
  decision: 'include' | 'exclude'
  edits: { field: string; old: string; new: string; by: number; at: string }[]
  blocked: boolean
  review_state: ReviewState
  /** Still to check because of a problem or a check that is not routine. */
  has_issue: boolean
  reviewed_by: number | null
  reviewed_at: string | null
  /** Dates of the rate the price is compared with. */
  prev_valid_from: string | null
  prev_valid_to: string | null
}

export interface UploadSheet {
  sheet_id: number
  sheet_index: number
  sheet_name: string
  status: 'pending' | 'read' | 'no_rates' | 'failed' | 'skipped'
  tr_ln_id: number | null
  suggested_tr_ln_id: number | null
  signals: Record<string, unknown>
  flags: UploadFlag[]
  row_count: number
}

export interface UploadChangeGroup {
  change_group: string
  sheet_name: string
  kind: 'change' | 'new' | 'currency'
  container_type: string | null
  delta: number | null
  rows: number
  open: number
}

export interface RateUploadReview {
  upload: RateUploadStatus
  summary: { file_validity?: [string, string] | null; rows?: number; included?: number; dropped_lanes?: unknown[]; ai_seconds?: number }
  flags: UploadFlag[]
  sheets: UploadSheet[]
  groups: UploadChangeGroup[]
  rows: UploadReviewRow[]
  can_approve: boolean
  /** Rates still to check plus unanswered questions. */
  blockers: number
  /** On the approved rates only. */
  approval_preview: { insert: number; update: number; unchanged: number; trim: number; excluded: number }
  questions: UploadQuestion[]
  progress: { to_check: number; questions: number; failed_sheets: string[]; approved: number; checked: number; total: number }
}

export interface RateUploadApproval {
  upload_id: number
  inserted: number
  updated: number
  unchanged: number
  trimmed: number
  excluded: number
  tar_ids: number[]
}

export type UploadRowPatch = Partial<Pick<UploadReviewRow,
  'origin' | 'destination' | 'container_type' | 'rate' | 'currency' | 'valid_from' | 'valid_to' | 'free_time' | 'transit' | 'tr_ln_id' | 'note' | 'special_remark' | 'decision'>>

/** flag_message: only the one question with that message (a rate can carry two of one check, e.g. both ports). */
export type UploadConfirm = { change_group: string } | { row_ids: number[]; flag_code?: string; flag_message?: string }
  | { sheet_id: number; flag_code: string; flag_message?: string }

export type ReviewVerdict = 'approve' | 'reject' | 'reset'
/** Changes for several rates at once: both dates, or the origin. */
export type UploadRowsChanges = { valid_from: string; valid_to: string } | { origin: string }

const UPLOADS = '/rates/tariff-uploads'
// Review and approve touch every row of a large workbook (~850 rows): allow longer than the 15s default
const UPLOAD_SLOW_MS = 120_000

export function apiCreateRateUpload(file: File, linId: number): Promise<RateUploadStatus> {
  return postFile<RateUploadStatus>(`${UPLOADS}?lin_id=${linId}`, file)
}
export function apiListOpenRateUploads(): Promise<RateUploadStatus[]> {
  return get<RateUploadStatus[]>(UPLOADS)
}
export function apiGetRateUpload(uploadId: number): Promise<RateUploadStatus> {
  return get<RateUploadStatus>(`${UPLOADS}/${uploadId}`)
}
export function apiGetRateUploadReview(uploadId: number): Promise<RateUploadReview> {
  return get<RateUploadReview>(`${UPLOADS}/${uploadId}/review`, UPLOAD_SLOW_MS)
}
/** Edits one rate; a port chosen for a place not found also fixes the other rates with that place. Returns every rate changed. */
export function apiPatchUploadRow(uploadId: number, rowId: number, body: UploadRowPatch): Promise<{ rows: UploadReviewRow[] }> {
  return patch<{ rows: UploadReviewRow[] }>(`${UPLOADS}/${uploadId}/rows/${rowId}`, body, UPLOAD_SLOW_MS)
}
/** ✓ / ✗ / undo on rates. Returns every rate changed (a duplicate left out by a ✓ included). */
export function apiReviewUploadRows(uploadId: number, rowIds: number[], verdict: ReviewVerdict): Promise<{ rows: UploadReviewRow[] }> {
  return post(`${UPLOADS}/${uploadId}/rows/review`, { row_ids: rowIds, verdict }, UPLOAD_SLOW_MS)
}
export function apiEditUploadRows(uploadId: number, rowIds: number[], changes: UploadRowsChanges): Promise<{ rows: UploadReviewRow[] }> {
  return post(`${UPLOADS}/${uploadId}/rows/edit`, { row_ids: rowIds, changes }, UPLOAD_SLOW_MS)
}
export function apiSetUploadRowsDecision(uploadId: number, rowIds: number[], decision: 'include' | 'exclude'): Promise<{ message: string }> {
  return post(`${UPLOADS}/${uploadId}/rows/decision`, { row_ids: rowIds, decision }, UPLOAD_SLOW_MS)
}
export function apiPatchUploadSheet(uploadId: number, sheetId: number,
  body: { tr_ln_id?: number; valid_from?: string; valid_to?: string; decision?: 'include' | 'exclude'; skip?: boolean }): Promise<UploadSheet> {
  return patch<UploadSheet>(`${UPLOADS}/${uploadId}/sheets/${sheetId}`, body, UPLOAD_SLOW_MS)
}
export function apiConfirmUploadFlags(uploadId: number, body: UploadConfirm): Promise<{ message: string }> {
  return post(`${UPLOADS}/${uploadId}/confirm`, body, UPLOAD_SLOW_MS)
}
export function apiApproveRateUpload(uploadId: number): Promise<RateUploadApproval> {
  return post<RateUploadApproval>(`${UPLOADS}/${uploadId}/approve`, {}, UPLOAD_SLOW_MS)
}
export function apiDiscardRateUpload(uploadId: number): Promise<{ message: string }> {
  return post(`${UPLOADS}/${uploadId}/discard`, {})
}
export function apiRetryRateUpload(uploadId: number): Promise<RateUploadStatus> {
  return post<RateUploadStatus>(`${UPLOADS}/${uploadId}/retry`, {})
}
/** Downloads the original workbook. Goes through the session (a plain link cannot send the Bearer token). */
export async function apiDownloadRateUploadFile(uploadId: number, filename: string): Promise<void> {
  const path = `${UPLOADS}/${uploadId}/file`
  const res = await fetchWithSession('GET', path, undefined, { timeoutMs: 60_000 })
  if (!res.ok) await throwApiError('GET', path, res)
  const url = URL.createObjectURL(await res.blob())
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.click()
  URL.revokeObjectURL(url)
}

export function apiCreateContractedRate(payload: Record<string, unknown>): Promise<Record<string, unknown>> {
  return post<Record<string, unknown>>('/rates/contracted-rates', payload)
}

export function apiCreateNacRate(payload: Record<string, unknown>): Promise<Record<string, unknown>> {
  return post<Record<string, unknown>>('/rates/nac-rates', payload)
}

export function apiCreateVesselRate(payload: Record<string, unknown>): Promise<Record<string, unknown>> {
  return post<Record<string, unknown>>('/rates/vessel-rates', payload)
}

export function apiCreateFakRate(payload: Record<string, unknown>): Promise<Record<string, unknown>> {
  return post<Record<string, unknown>>('/rates/fak-rates', payload)
}

export function apiCreateSpecialRate(payload: Record<string, unknown>): Promise<Record<string, unknown>> {
  return post<Record<string, unknown>>('/rates/special-rates', payload)
}

export function apiGetPorts(): Promise<PortRecord[]> {
  return requestPort<PortRecord[]>('/liners/ports')
}

export function apiGetLiners(): Promise<LinerRecord[]> {
  return get<LinerRecord[]>('/liners')
}

export async function apiGetTradeLanes(): Promise<TradeLaneRecord[]> {
  const rows = await get<Array<Partial<TradeLaneRecord> & {
    tr_ln_id?: number
    tr_ln_name?: string
  }>>('/liners/trade-lanes')

  return rows.flatMap(row => {
    const trln_id = row.trln_id ?? row.tr_ln_id
    const trln_name = (row.trln_name ?? row.tr_ln_name)?.trim()
    return trln_id != null && trln_name ? [{ trln_id, trln_name }] : []
  })
}

// ---------------------------------------------------------------------------
// Ports (validate / create) - send the session bearer token when one is set
// ---------------------------------------------------------------------------

export interface PortNew {
  unlocode: string
  name: string
  country: string
}

export interface ValidatedPort {
  port_code: string
  port_name: string
  country: string
  country_code: string
}

export type PortValidationResult =
  | { status: 'valid'; port: ValidatedPort }
  | { status: 'ambiguous'; candidates: ValidatedPort[] }
  | { status: 'not_found' }

async function requestPort<T>(path: string, data?: PortNew, timeoutMs = 15_000): Promise<T> {
  const method = data ? 'POST' : 'GET'
  const response = await fetchWithSession(method, path, data, { timeoutMs })
  if (response.status === 503) throw new Error('The port service is unavailable. Please retry.')
  if (!response.ok) await throwApiError(method, path, response)
  return response.json()
}

export function apiValidatePort(input: string): Promise<PortValidationResult> {
  const query = new URLSearchParams({ q: input.trim() })
  return requestPort(`/liners/ports/validate?${query}`, undefined, 60_000)
}

export function apiCreatePort(port: PortNew): Promise<PortNew> {
  return requestPort('/liners/ports', port)
}

// ---------------------------------------------------------------------------
// Adhoc Rates
// ---------------------------------------------------------------------------

export interface AdhocRateFields {
  rate: number
  valid_from: string
  valid_to: string
  teus?: number
  remark?: string
  container_type?: string
}

export interface AdhocRateRow extends AdhocRateFields {
  adhoc_id: number
  schedule_id: number
}

/**
 * Create a new adhoc rate together with its ocean schedule in a single transaction.
 * The backend inserts both atomically - if the adhoc rate insert fails the schedule
 * is rolled back as well.
 */
export function apiCreateAdhocRate(
  schedule: OceanSchedule & { linId?: number | null },
  adhocRate: AdhocRateFields,
): Promise<{ adhoc_id: number; schedule_id: number }> {
  const schedulePayload: Record<string, unknown> = {
    scac: schedule.scac,
    lin_id: schedule.linId ?? null,
    origin_unloc: schedule.originUnloc,
    destination_unloc: schedule.destinationUnloc,
    vessel_name: schedule.vesselName ?? null,
    voyage_number: schedule.voyageNumber ?? null,
    origin_departure_date: schedule.originDepartureDate ?? null,
    destination_arrival_date: schedule.destinationArrivalDate ?? null,
    total_duration: schedule.totalDuration ?? null,
    schedule_type: schedule.scheduleType ?? null,
    service_name: schedule.serviceName ?? null,
    imo_number: schedule.imoNumber ?? null,
    origin_country: schedule.originCountry ?? null,
    origin_city_name: schedule.originCityName ?? null,
    origin_subdivision: schedule.originSubdivision ?? null,
    origin_terminal: schedule.originTerminal ?? null,
    destination_country: schedule.destinationCountry ?? null,
    destination_city_name: schedule.destinationCityName ?? null,
    destination_subdivision: schedule.destinationSubdivision ?? null,
    destination_terminal: schedule.destinationTerminal ?? null,
    estimated_terminal_cutoff: schedule.estimatedTerminalCutoff ?? null,
    terminal_cutoff: schedule.terminalCutoff ?? null,
    bk_cutoff: schedule.bkCutoff ?? null,
    si_cutoff: schedule.siCutoff ?? null,
    haz_bk_cutoff: schedule.hazBkCutoff ?? null,
    vgm_cutoff: schedule.vgmCutoff ?? null,
    reefer_cutoff: schedule.reeferCutoff ?? null,
    allows_roro: schedule.allowsRORO ?? null,
    allows_breakbulk: schedule.allowsBreakbulk ?? null,
    schedule_source: schedule.scheduleSource ?? null,
    legs: schedule.legs ?? null,
  }
  // Strip null values to keep payload lean (backend treats missing = null)
  for (const key of Object.keys(schedulePayload)) {
    if (schedulePayload[key] == null) delete schedulePayload[key]
  }
  // Always include required fields even if null-ish (scac, origin_unloc, destination_unloc are required)
  schedulePayload.scac = schedule.scac
  schedulePayload.origin_unloc = schedule.originUnloc
  schedulePayload.destination_unloc = schedule.destinationUnloc
  if (schedule.linId != null) schedulePayload.lin_id = schedule.linId

  const body = { schedule: schedulePayload, adhoc_rate: adhocRate }
  return post<{ adhoc_id: number; schedule_id: number }>('/rates/adhoc-rates', body)
}

/** Response shape from POST /rates/adhoc-rates/check. */
export interface AdhocRateCheckRow {
  adhoc_id: number
  schedule_id: number
  rate: string
  valid_from: string
  valid_to: string
  teus: number | null
  remark: string | null
  container_type: string | null
  emp_id: number | null
  updated_by: number | null
  updated_at: string | null
}

/**
 * Check whether any adhoc rates already exist for a schedule.
 * Sends the schedule details the frontend already has; the backend matches
 * by scac + vessel + voyage + origin + destination + ETD.
 * Returns [] when no matching schedule or no rates exist.
 */
export function apiCheckAdhocRates(schedule: OceanSchedule & { linId?: number | null }): Promise<AdhocRateCheckRow[]> {
  return post<AdhocRateCheckRow[]>('/rates/adhoc-rates/check', {
    scac: schedule.scac,
    lin_id: schedule.linId ?? null,
    origin_unloc: schedule.originUnloc,
    destination_unloc: schedule.destinationUnloc,
    vessel_name: schedule.vesselName ?? null,
    voyage_number: schedule.voyageNumber ?? null,
    origin_departure_date: schedule.originDepartureDate ?? null,
  })
}

/** Update an existing adhoc rate. Accepts any subset of rate, valid_from, valid_to, teus, remark. */
export function apiPatchAdhocRate(adhocId: number, data: Partial<AdhocRateFields>): Promise<AdhocRateRow> {
  return patch<AdhocRateRow>(`/rates/adhoc-rates/${adhocId}`, data)
}

/** Delete an adhoc rate. */
export function apiDeleteAdhocRate(adhocId: number): Promise<void> {
  return del<void>(`/rates/adhoc-rates/${adhocId}`)
}

/** Response from GET /rates/adhoc-rates (all adhoc rates grouped by schedule). */
export interface AdhocRateListItem {
  adhoc_id: number
  schedule_id: number
  rate: string
  valid_from: string
  valid_to: string
  teus: number | null
  remark: string | null
  container_type: string | null
  emp_id: number | null
  updated_by: number | null
  updated_at: string | null
}

export interface ScheduleWithAdhocRatesResponse {
  schedule_id: number
  scac: string | null
  lin_id: number | null
  vessel_name: string | null
  voyage_number: string | null
  origin_unloc: string | null
  destination_unloc: string | null
  origin_departure_date: string | null
  destination_arrival_date: string | null
  adhoc_rates: AdhocRateListItem[]
}

/** Fetch all adhoc rates in the system, grouped by schedule. */
export function apiFetchAllAdhocRates(): Promise<ScheduleWithAdhocRatesResponse[]> {
  return get<ScheduleWithAdhocRatesResponse[]>('/rates/adhoc-rates')
}

/** Response from GET /rates/adhoc-rates/schedule/{schedule_id}. */
export interface AdhocRateScheduleResponse {
  schedule_id: number
  scac: string | null
  lin_id: number | null
  vessel_name: string | null
  voyage_number: string | null
  origin_unloc: string | null
  destination_unloc: string | null
  origin_departure_date: string | null
  destination_arrival_date: string | null
  adhoc_rates: AdhocRateRow[]
}

/** Fetch all adhoc rates attached to a saved schedule. */
export function apiGetAdhocRatesForSchedule(
  scheduleId: number,
): Promise<AdhocRateScheduleResponse> {
  return get<AdhocRateScheduleResponse>(`/rates/adhoc-rates/schedule/${scheduleId}`)
}

// ---------------------------------------------------------------------------
// Combined Rates (unified schedule + rates lookup)
// ---------------------------------------------------------------------------

/** Adhoc rate from combined-rates endpoint (rate/teus as number, not string). */
interface CombinedAdhocRate {
  rate_id: number
  rate: number
  valid_from: string
  valid_to: string
  teus: number
  remark: string | null
  container_type: string
}

/** Per-schedule entry from GET /rates/combined-rates/ */
interface CombinedScheduleEntry {
  schedule: AggregateScheduleEntry['schedule']
  tariff_rates: AggregateRate[]
  fak_rates: AggregateRate[]
  special_rate: AggregateRate[]
  vessel_by_vessel_rate: AggregateRate[]
  nac: AggregateRate[]
  contracted_rates: AggregateRate[]
  adhoc_rates: CombinedAdhocRate[]
}

interface CombinedRouteRates {
  tariff_rates: AggregateRate[]
  fak_rates: AggregateRate[]
  special_rate: AggregateRate[]
  vessel_by_vessel_rate: AggregateRate[]
  nac: AggregateRate[]
  contracted_rates: AggregateRate[]
  adhoc_rates: CombinedAdhocRate[]
}

export interface CombinedRatesResponse {
  schedules: CombinedScheduleEntry[]
  route_rates: CombinedRouteRates
}

/** Fetch schedules + rates in a single call via the combined-rates endpoint. */
export function apiGetCombinedRates(params: {
  origin: string
  destination: string
  container_type?: string
  cargo_ready_date?: string
  weeks_out?: number
  scac?: string
  direct_only?: boolean
  cli_id?: number
}): Promise<CombinedRatesResponse> {
  const qs = new URLSearchParams()
  qs.set('origin', params.origin)
  qs.set('destination', params.destination)
  if (params.container_type) qs.set('container_type', params.container_type)
  if (params.cargo_ready_date) qs.set('cargo_ready_date', params.cargo_ready_date)
  if (params.weeks_out != null) qs.set('weeks_out', String(params.weeks_out))
  if (params.scac) qs.set('scac', params.scac)
  if (params.direct_only) qs.set('direct_only', 'true')
  if (params.cli_id != null) qs.set('cli_id', String(params.cli_id))
  return get<CombinedRatesResponse>(`/rates/combined-rates/?${qs}`)
}

/** Stringify adhoc rate/teus to match AdhocAggregateRate type used by pivotEnrichedData. */
function normalizeAdhoc(r: CombinedAdhocRate): AdhocAggregateRate {
  return { ...r, rate: String(r.rate), teus: String(r.teus) }
}

/**
 * Convert a CombinedRatesResponse (array-based) into the Record-based
 * AggregateScheduleRatesResponse expected by pivotEnrichedData() and
 * getEnrichedSchedulePayloads().
 */
export function combinedToAggregateResponse(
  resp: CombinedRatesResponse,
): AggregateScheduleRatesResponse {
  const result: Record<string, AggregateScheduleEntry | RouteRatesEntry> = {}

  resp.schedules.forEach((entry, idx) => {
    result[String(idx)] = {
      schedule: entry.schedule,
      tariff_rates: entry.tariff_rates,
      fak_rates: entry.fak_rates,
      special_rate: entry.special_rate,
      vessel_by_vessel_rate: entry.vessel_by_vessel_rate,
      nac: entry.nac,
      contracted_rates: entry.contracted_rates,
      adhoc_rates: entry.adhoc_rates.map(normalizeAdhoc),
    } satisfies AggregateScheduleEntry
  })

  const rr = resp.route_rates
  result['route_rates'] = {
    tariff_rates: rr.tariff_rates,
    fak_rates: rr.fak_rates,
    special_rate: rr.special_rate,
    vessel_by_vessel_rate: rr.vessel_by_vessel_rate,
    nac: rr.nac,
    contracted_rates: rr.contracted_rates,
    adhoc_rates: rr.adhoc_rates.map(normalizeAdhoc),
  } satisfies RouteRatesEntry

  return result as AggregateScheduleRatesResponse
}

/**
 * Merge multiple CombinedRatesResponse objects (one per destination) into
 * a single response.  Schedules are concatenated; route_rates arrays are
 * concatenated per rate-type key.
 */
export function mergeCombinedResponses(
  responses: CombinedRatesResponse[],
): CombinedRatesResponse {
  if (responses.length <= 1) {
    return responses[0] ?? {
      schedules: [],
      route_rates: { tariff_rates: [], fak_rates: [], special_rate: [], vessel_by_vessel_rate: [], nac: [], contracted_rates: [], adhoc_rates: [] },
    }
  }
  const schedules = responses.flatMap(r => r.schedules)
  const rr = responses.map(r => r.route_rates)
  return {
    schedules,
    route_rates: {
      tariff_rates: rr.flatMap(r => r.tariff_rates),
      fak_rates: rr.flatMap(r => r.fak_rates),
      special_rate: rr.flatMap(r => r.special_rate),
      vessel_by_vessel_rate: rr.flatMap(r => r.vessel_by_vessel_rate),
      nac: rr.flatMap(r => r.nac),
      contracted_rates: rr.flatMap(r => r.contracted_rates),
      adhoc_rates: rr.flatMap(r => r.adhoc_rates),
    },
  }
}
