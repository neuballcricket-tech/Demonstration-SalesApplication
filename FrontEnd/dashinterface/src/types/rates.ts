import type { OceanSchedule, ScheduleLeg } from './schedules'

// ==================== RATE RECORD (from AMS) ====================
export interface RateRecord {
  id: number
  liner_name: string
  origin: string
  destination: string
  container_type: string
  rate_type: string       // 'monthly' | 'contracted' | 'spot'
  amount: number
  currency: string
  valid_from: string
  valid_to: string
  source_system: string
}

// ==================== COMPLETED RATE REQUESTS (for quotation prep) ====================
// Matches GET /rate-requests/completed-for-quoting response shape.
// Each request is a rate_request row with is_given=true at quotation_prep stage,
// and options contain the actual rate details fetched from the relevant rate table.

export type RateTableType = 'tariff_rates' | 'fak_rates' | 'special_rate' | 'vessel_by_vessel_rate' | 'contracted_rates' | 'nac' | 'adhoc_rates'

/** Surcharge attached to a rate (returned by completed-for-quoting endpoint). */
export interface RateSurcharge {
  sur_id: number
  rate_id: number
  type: string        // "BAF", "THC", "PSS", "GRI", "CAF", "EFS", etc.
  amt: string         // decimal string from backend e.g. "150.00"
  currency: string
  remark: string | null
}

/** Rate detail row - union of fields across all 6 rate tables. */
export interface RateOptionDetail {
  rate_id: number
  lin_id?: number | null
  origin?: string | null
  destination?: string | null
  container_type?: string | null
  rate?: number | null
  currency?: string | null
  valid_from?: string | null
  valid_to?: string | null
  transit?: number | null
  free_time?: number | null
  free_days?: number | null       // special_rate / vessel_by_vessel_rate use free_days
  max_weight?: number | null
  note?: string | null
  special_remark?: string | null
  // contracted_rates specific
  contract_ref_id?: string | null
  // nac specific
  nac_ref_id?: string | null
  // vessel_by_vessel_rate specific
  vessel_name?: string | null
  voyage?: string | null
  eta?: string | null
  etd?: string | null
  // surcharges (populated by completed-for-quoting endpoint)
  surcharges?: RateSurcharge[]
}

export interface CompletedRateOption {
  option_id: number
  cont_id?: number
  rate_type: RateTableType
  rate_id: number
  rate: RateOptionDetail | null
  // Schedule fields - populated when the option was sourced from an aggregate schedule
  service_name?: string | null
  vessel_name?: string | null
  voyage_number?: string | null
  etd_pol?: string | null
  eta_pod?: string | null
  bk_cutoff?: string | null
  schedule_id?: number | null
}

export interface CompletedRateRequest {
  request_id: number
  inq_id: number
  remark: string | null
  created_at: string
  options: CompletedRateOption[]
  schedules?: number[]
  schedule_details?: OceanSchedule[]
}

export interface CompletedRateRequestsResponse {
  requests: CompletedRateRequest[]
}

// ==================== INCOMING RATE REQUEST (Procurement view) ====================

/** Schedule detail as returned by GET /rate-requests/incoming (snake_case from DB). */
export interface IncomingScheduleDetail {
  schedule_id: number
  scac: string | null
  lin_id: number | null
  liner_name: string | null
  vessel_name: string | null
  voyage_number: string | null
  origin_unloc: string | null
  destination_unloc: string | null
  origin_departure_date: string | null
  destination_arrival_date: string | null
  total_duration: number | null
  schedule_type: string | null
}

export interface IncomingRateRequest {
  cont_id?: number | null
  container_type?: string | null
  destination?: string | null
  request_id: number
  inq_id: number
  emp_id_requested: number
  emp_id_requester: number
  is_given: boolean
  remark: string | null
  schedules: number[]
  created_at: string
  schedule_details: IncomingScheduleDetail[]
}

// ==================== AGGREGATE SCHEDULE + RATES (Procurement view) ====================

/** A single rate row from the aggregate endpoint (snake_case from DB). */
export interface AggregateRate {
  rate_id: number
  lin_id: number
  origin: string
  destination: string
  container_type: string
  rate: number
  currency: string
  valid_from: string
  valid_to: string
  transit: string | null
  free_time: string | null
  max_weight: number | null
  note: string | null
  special_remark: string | null
  remaining_volume?: number | null
}

/** Adhoc rate as returned by aggregate/enriched endpoints (different shape from AggregateRate). */
export interface AdhocAggregateRate {
  rate_id: number
  rate: string          // backend returns as string "700.00"
  valid_from: string
  valid_to: string
  teus: string
  remark: string | null
  container_type: string
}

/** Schedule + matched rates for a single schedule_id. */
export interface AggregateScheduleEntry {
  schedule: IncomingScheduleDetail & {
    service_name?: string | null
    origin_country?: string | null
    origin_city_name?: string | null
    destination_country?: string | null
    destination_city_name?: string | null
    terminal_cutoff?: string | null
    bk_cutoff?: string | null
    si_cutoff?: string | null
    haz_bk_cutoff?: string | null
    vgm_cutoff?: string | null
    reefer_cutoff?: string | null
    estimated_terminal_cutoff?: string | null
    imo_number?: string | null
    allows_roro?: boolean | null
    allows_breakbulk?: boolean | null
    schedule_source?: string | null
    created_date?: string | null
    legs?: ScheduleLeg[] | null
  }
  tariff_rates: AggregateRate[]
  fak_rates: AggregateRate[]
  special_rate: AggregateRate[]
  vessel_by_vessel_rate: AggregateRate[]
  nac: AggregateRate[]
  contracted_rates: AggregateRate[]
  adhoc_rates?: AdhocAggregateRate[]
}

/** Route-level rates (not tied to a specific schedule). Returned under the "route_rates" key. */
export interface RouteRatesEntry {
  tariff_rates: AggregateRate[]
  fak_rates: AggregateRate[]
  special_rate: AggregateRate[]
  vessel_by_vessel_rate: AggregateRate[]
  nac: AggregateRate[]
  contracted_rates: AggregateRate[]
  adhoc_rates?: AdhocAggregateRate[]
}

/** Response from GET /inquiries/schedules/aggregate-rates - keyed by schedule_id string. */
export type AggregateScheduleRatesResponse = Record<string, AggregateScheduleEntry>

// ==================== UNIFIED RATE (from all DB rate tables) ====================
export type RateSourceType = 'Contracted' | 'FAK' | 'Spot' | 'Tariff Rate' | 'NAC' | 'Special' | 'Adhoc'

export type ServiceScope = 'Import' | 'Export' | 'Within'

export interface UnifiedRate {
  id: string                          // e.g. "contracted_fak_rate:1"
  source_type: RateSourceType
  liner_name: string | null
  origin: string | null
  destination: string | null
  container_type: string | null
  rate: number | null
  currency: string
  valid_from: string | null
  valid_to: string | null
  trade_lane: string | null
  vessel_name: string | null
  departure_date: string | null
  is_sold: boolean | null
  service_scope: ServiceScope | null  // Service Lane: Import / Within / Export
  // NAC-specific
  client_name: string | null
  employee_name: string | null
  // Special-specific
  commodity_name: string | null
  commodity_type: string | null
  remark: string | null
}

// Badge colors per rate source type
export const RATE_SOURCE_COLORS: Record<RateSourceType, string> = {
  Contracted: '#2563eb',
  FAK: '#7c3aed',
  Spot: '#ea580c',
  'Tariff Rate': '#0891b2',
  NAC: '#059669',
  Special: '#64748b',
  Adhoc: '#d97706',
}
