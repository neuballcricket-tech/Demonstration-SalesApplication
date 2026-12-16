import { resolveLinerName, type AdhocAggregateRate, type AggregateRate, type AggregateScheduleRatesResponse, type LinerRecord, type RouteRatesEntry } from '../../../types'

// ---- Pivot data model for enriched schedule+rate tables ----

const RATE_TYPE_ORDER_RC = ['Tariff', 'FAK', 'Special', 'VBV', 'NAC', 'Contracted', 'Adhoc']
const CNTR_SORT_RC: Record<string, number> = { '20GP': 0, '40GP': 1, '40HC': 2, '20RF': 3, '40RF': 4, '45HC': 5 }
export const RATE_COLORS_RC: Record<string, string> = {
  Tariff: '#2563eb', FAK: '#7c3aed', Special: '#d97706', VBV: '#16a34a',
  NAC: '#0891b2', Contracted: '#dc2626', Adhoc: '#f59e0b',
}

export interface SelectableRateCell {
  rateId: number
  rateTypeKey: string
  rate: number
  currency: string
  note: string | null
  validFrom: string
  validTo: string
  freeTime: string | null
  transit: string | null
}

/** Pivot row id for the route-level rates (not tied to a schedule). */
export const ROUTE_RATES_KEY = 'route_rates'

export interface SelectablePivotRow {
  scheduleId: number | string
  rowKey?: string
  linerName: string | null
  vesselName: string | null
  voyageNumber: string | null
  origin: string
  destination: string
  originCity: string | null
  destinationCity: string | null
  etd: string | null
  eta: string | null
  bkCutoff: string | null
  totalDuration: number | null
  scheduleType: string | null
  rates: Record<string, Record<string, SelectableRateCell[]>>
}

export interface SelectablePivotResult {
  rows: SelectablePivotRow[]
  rateTypes: string[]
  containerTypes: string[]
}

/** Convert adhoc aggregate rates (string rate, no currency/lin_id) to AggregateRate[] for the pivot add() helper. */
const adhocToAgg = (arr: AdhocAggregateRate[] | undefined): AggregateRate[] =>
  (arr ?? []).map(a => ({
    rate_id: a.rate_id,
    lin_id: 0,
    origin: '',
    destination: '',
    container_type: a.container_type,
    rate: parseFloat(a.rate),
    currency: 'USD',
    valid_from: a.valid_from,
    valid_to: a.valid_to,
    transit: null,
    free_time: null,
    max_weight: null,
    note: a.remark,
    special_remark: null,
  }))

export function pivotEnrichedData(
  data: AggregateScheduleRatesResponse,
  liners: readonly LinerRecord[] = [],
  /**
   * When set, a rate is only included when this predicate returns true.
   * Called with the rate's container_type and destination so the pivot
   * only shows rates that match an inquiry container's type+destination.
   */
  rateAllowed?: (containerType: string, destination: string) => boolean,
): SelectablePivotResult {
  const allCntr = new Set<string>()
  const allRT = new Set<string>()
  const rows: SelectablePivotRow[] = []

  for (const [key, entry] of Object.entries(data)) {
    if (key === ROUTE_RATES_KEY || !('schedule' in entry)) continue
    const s = entry.schedule
    const rates: Record<string, Record<string, SelectableRateCell[]>> = {}

    const add = (arr: AggregateRate[], rt: string, rtKey: string) => {
      const seen = new Set<number>()
      for (const r of arr) {
        if (seen.has(r.rate_id)) continue
        seen.add(r.rate_id)
        if (rateAllowed && !rateAllowed(r.container_type, r.destination || s.destination_unloc || '')) continue
        allCntr.add(r.container_type)
        allRT.add(rt)
        if (!rates[rt]) rates[rt] = {}
        if (!rates[rt][r.container_type]) rates[rt][r.container_type] = []
        rates[rt][r.container_type].push({
          rateId: r.rate_id, rateTypeKey: rtKey,
          rate: r.rate, currency: r.currency,
          note: r.note ?? r.special_remark ?? null,
          validFrom: r.valid_from, validTo: r.valid_to,
          freeTime: r.free_time, transit: r.transit,
        })
      }
    }

    add(entry.tariff_rates, 'Tariff', 'tariff_rates')
    add(entry.fak_rates, 'FAK', 'fak_rates')
    add(entry.special_rate, 'Special', 'special_rate')
    add(entry.vessel_by_vessel_rate, 'VBV', 'vessel_by_vessel_rate')
    if (entry.nac) add(entry.nac, 'NAC', 'nac')
    if (entry.contracted_rates) add(entry.contracted_rates, 'Contracted', 'contracted_rates')
    if (entry.adhoc_rates) add(adhocToAgg(entry.adhoc_rates), 'Adhoc', 'adhoc_rates')

    rows.push({
      scheduleId: s.schedule_id,
      linerName: s.liner_name ?? resolveLinerName(liners, s.lin_id) ?? null,
      vesselName: s.vessel_name ?? null,
      voyageNumber: s.voyage_number ?? null,
      origin: s.origin_unloc ?? '',
      destination: s.destination_unloc ?? '',
      originCity: s.origin_city_name ?? null,
      destinationCity: s.destination_city_name ?? null,
      etd: s.origin_departure_date,
      eta: s.destination_arrival_date,
      bkCutoff: s.bk_cutoff ?? null,
      totalDuration: s.total_duration,
      scheduleType: s.schedule_type,
      rates,
    })
  }

  // Process route_rates (route-level rates not tied to any schedule)
  const routeEntry = routeRatesOf(data)
  if (routeEntry) {
    const routeRows = new Map<string, SelectablePivotRow>()

    const addRoute = (entries: AggregateRate[], rateType: string, rateTypeKey: string) => {
      const seen = new Set<number>()
      for (const rate of entries) {
        if (seen.has(rate.rate_id)) continue
        seen.add(rate.rate_id)
        if (rateAllowed && !rateAllowed(rate.container_type, rate.destination)) continue

        const rowKey = JSON.stringify([ROUTE_RATES_KEY, rate.lin_id, rate.origin, rate.destination])
        let row = routeRows.get(rowKey)
        if (!row) {
          row = {
            scheduleId: ROUTE_RATES_KEY,
            rowKey,
            linerName: resolveLinerName(liners, rate.lin_id) ?? (rate.lin_id == null ? 'Unknown liner' : `Liner #${rate.lin_id}`),
            vesselName: null,
            voyageNumber: null,
            origin: rate.origin,
            destination: rate.destination,
            originCity: null,
            destinationCity: null,
            etd: null,
            eta: null,
            bkCutoff: null,
            totalDuration: null,
            scheduleType: null,
            rates: {},
          }
          routeRows.set(rowKey, row)
        }
        allCntr.add(rate.container_type)
        allRT.add(rateType)
        const byContainer = row.rates[rateType] ??= {}
        const cells = byContainer[rate.container_type] ??= []
        cells.push({
          rateId: rate.rate_id, rateTypeKey,
          rate: rate.rate, currency: rate.currency,
          note: rate.note ?? rate.special_remark ?? null,
          validFrom: rate.valid_from, validTo: rate.valid_to,
          freeTime: rate.free_time, transit: rate.transit,
        })
      }
    }

    addRoute(routeEntry.tariff_rates ?? [], 'Tariff', 'tariff_rates')
    addRoute(routeEntry.fak_rates ?? [], 'FAK', 'fak_rates')
    addRoute(routeEntry.special_rate ?? [], 'Special', 'special_rate')
    addRoute(routeEntry.vessel_by_vessel_rate ?? [], 'VBV', 'vessel_by_vessel_rate')
    addRoute(routeEntry.nac ?? [], 'NAC', 'nac')
    addRoute(routeEntry.contracted_rates ?? [], 'Contracted', 'contracted_rates')
    addRoute(adhocToAgg(routeEntry.adhoc_rates), 'Adhoc', 'adhoc_rates')
    rows.push(...routeRows.values())
  }

  const containerTypes = [...allCntr].sort((a, b) => {
    const oa = CNTR_SORT_RC[a] ?? 99, ob = CNTR_SORT_RC[b] ?? 99
    return oa !== ob ? oa - ob : a.localeCompare(b)
  })
  const rateTypes = RATE_TYPE_ORDER_RC.filter(rt => allRT.has(rt))

  return { rows, rateTypes, containerTypes }
}

/** The response's route_rates entry, when it has one. */
export function routeRatesOf(data: AggregateScheduleRatesResponse): RouteRatesEntry | null {
  const rr = (data as Record<string, unknown>)[ROUTE_RATES_KEY]
  return rr && typeof rr === 'object' && 'tariff_rates' in rr ? rr as RouteRatesEntry : null
}

/**
 * Reads a selection key ("schedule_id:rate_type:rate_id" or "route_rates:rate_type:rate_id").
 * A route-level rate has no schedule_id. Null when the key has no numeric rate id.
 */
export function parseAggKey(aggKey: string): { rateType: string; rateId: number; scheduleId?: number } | null {
  const parts = aggKey.split(':')
  if (parts.length < 3) return null
  const scheduleIdRaw = parts[0]
  const rateType = parts.slice(1, -1).join(':')
  const rateId = Number(parts[parts.length - 1])
  if (isNaN(rateId)) return null
  const scheduleId = Number(scheduleIdRaw)
  if (scheduleIdRaw === ROUTE_RATES_KEY || isNaN(scheduleId)) return { rateType, rateId }
  return { rateType, rateId, scheduleId }
}

// ---- Selection helpers for pivot table ----

export function getGroupAggKeys(row: SelectablePivotRow, rateType: string): string[] {
  const cells = row.rates[rateType]
  if (!cells) return []
  const keys: string[] = []
  for (const ctCells of Object.values(cells)) {
    for (const c of ctCells) keys.push(`${row.scheduleId}:${c.rateTypeKey}:${c.rateId}`)
  }
  return keys
}

export function isGroupSelected(row: SelectablePivotRow, rateType: string, selected: Set<string>): boolean {
  const keys = getGroupAggKeys(row, rateType)
  return keys.length > 0 && keys.every(k => selected.has(k))
}

export function isGroupPartial(row: SelectablePivotRow, rateType: string, selected: Set<string>): boolean {
  const keys = getGroupAggKeys(row, rateType)
  if (keys.length === 0) return false
  const count = keys.filter(k => selected.has(k)).length
  return count > 0 && count < keys.length
}

export function toggleGroup(row: SelectablePivotRow, rateType: string, selected: Set<string>): Set<string> {
  const keys = getGroupAggKeys(row, rateType)
  const next = new Set(selected)
  const allSelected = keys.every(k => next.has(k))
  if (allSelected) { for (const k of keys) next.delete(k) }
  else { for (const k of keys) next.add(k) }
  return next
}

// ---- Row-level selection: toggle all rate type groups for an entire schedule row ----

function getRowAllKeys(row: SelectablePivotRow, rateTypes: string[]): string[] {
  const keys: string[] = []
  for (const rt of rateTypes) keys.push(...getGroupAggKeys(row, rt))
  return keys
}


export function toggleRow(row: SelectablePivotRow, rateTypes: string[], selected: Set<string>): Set<string> {
  const keys = getRowAllKeys(row, rateTypes)
  const next = new Set(selected)
  const allSelected = keys.every(k => next.has(k))
  if (allSelected) { for (const k of keys) next.delete(k) }
  else { for (const k of keys) next.add(k) }
  return next
}

export function countPivotRates(pivot: SelectablePivotResult): number {
  let count = 0
  for (const row of pivot.rows) {
    for (const rt of Object.values(row.rates)) {
      for (const cells of Object.values(rt)) count += cells.length
    }
  }
  return count
}
