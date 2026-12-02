import type { RateRecord, UnifiedRate, PortRecord, ServiceScope, RateSourceType, LinerRecord, TradeLaneRecord } from '../types'
import { get, post, patch, postFile } from './client'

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
//    /liners and /trade-lanes lookups fetched in the same call.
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

export async function apiFetchAllRates(): Promise<UnifiedRate[]> {
  const [liners, lanes, tariffs, nacs, contracted, vessels, faks, specials] = await Promise.all([
    get<LinerRecord[]>('/liners').catch((): LinerRecord[] => []),
    get<TradeLaneRecord[]>('/liners/trade-lanes').catch((): TradeLaneRecord[] => []),
    get<TariffRaw[]>('/rates/tariff-rates').catch((): TariffRaw[]    => []),
    get<NacRaw[]>('/rates/nac-rates').catch(():       NacRaw[]       => []),
    get<ContractedRaw[]>('/rates/contracted-rates').catch((): ContractedRaw[] => []),
    get<VesselRaw[]>('/rates/vessel-rates').catch(():  VesselRaw[]   => []),
    get<FakRaw[]>('/rates/fak-rates').catch(():        FakRaw[]      => []),
    get<SpecialRaw[]>('/rates/special-rates').catch((): SpecialRaw[] => []),
  ])

  const linerMap = new Map(liners.map(l => [l.lin_id,   l.name]))
  const laneMap  = new Map(lanes.map(l  => [l.trln_id,  l.trln_name]))

  return [
    ...tariffs.map(r    => buildUnified(`tariff:${r.tar_id}`,       'Tariff Rate',      r, linerMap, laneMap)),
    ...nacs.map(r        => buildUnified(`nac:${r.nac_id}`,          'NAC',              r, linerMap, laneMap)),
    ...contracted.map(r  => buildUnified(`contracted:${r.crate_id}`, 'Contracted',       r, linerMap, laneMap)),
    ...vessels.map(r     => buildUnified(`vessel:${r.srid}`,         'Spot',             r, linerMap, laneMap)),
    ...faks.map(r        => buildUnified(`fak:${r.fak_id}`,          'FAK',              r, linerMap, laneMap)),
    ...specials.map(r    => buildUnified(`special:${r.sprid}`,       'Special',          r, linerMap, laneMap)),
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

export interface BulkTariffPreviewRow {
  origin: string
  destination: string
  liner: string
  container_type: string
  rate: number
  currency: string
  valid_from: string
  valid_to: string
  free_time: string
  max_weight: string
  note: string
}
export interface BulkTariffPreviewResult {
  rows: BulkTariffPreviewRow[]
  skipped: string[]
  unknown_count: number
}
export function apiPreviewBulkTariffRates(file: File): Promise<BulkTariffPreviewResult> {
  return postFile<BulkTariffPreviewResult>('/rates/tariff-rates/preview', file)
}
export function apiBulkCreateTariffRates(data: {
  lin_id: number
  month: number
  year: number
  rows: BulkTariffPreviewRow[]
}): Promise<{ created: number }> {
  return post<{ created: number }>('/rates/tariff-rates/bulk', data)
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
  return get<PortRecord[]>('/ports')
}

export function apiGetLiners(): Promise<LinerRecord[]> {
  return get<LinerRecord[]>('/liners')
}

export function apiGetTradeLanes(): Promise<TradeLaneRecord[]> {
  return get<TradeLaneRecord[]>('/liners/trade-lanes')
}
