import type { AggregateRate, AggregateScheduleRatesResponse } from '../../../types'

// ---- Pivot data model for enriched schedule+rate tables ----

const RATE_TYPE_ORDER_RC = ['Tariff', 'FAK', 'Special', 'VBV', 'NAC', 'Contracted']
const CNTR_SORT_RC: Record<string, number> = { '20GP': 0, '40GP': 1, '40HC': 2, '20RF': 3, '40RF': 4, '45HC': 5 }
export const RATE_COLORS_RC: Record<string, string> = {
  Tariff: '#2563eb', FAK: '#7c3aed', Special: '#d97706', VBV: '#16a34a',
  NAC: '#0891b2', Contracted: '#dc2626',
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

export interface SelectablePivotRow {
  scheduleId: number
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

export function pivotEnrichedData(data: AggregateScheduleRatesResponse): SelectablePivotResult {
  const allCntr = new Set<string>()
  const allRT = new Set<string>()
  const rows: SelectablePivotRow[] = []

  for (const entry of Object.values(data)) {
    const s = entry.schedule
    const rates: Record<string, Record<string, SelectableRateCell[]>> = {}

    const add = (arr: AggregateRate[], rt: string, rtKey: string) => {
      const seen = new Set<number>()
      for (const r of arr) {
        // Deduplicate by rate_id - backend JOINs can produce repeated rows
        if (seen.has(r.rate_id)) continue
        seen.add(r.rate_id)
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

    rows.push({
      scheduleId: s.schedule_id,
      linerName: s.liner_name ?? null,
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

  const containerTypes = [...allCntr].sort((a, b) => {
    const oa = CNTR_SORT_RC[a] ?? 99, ob = CNTR_SORT_RC[b] ?? 99
    return oa !== ob ? oa - ob : a.localeCompare(b)
  })
  const rateTypes = RATE_TYPE_ORDER_RC.filter(rt => allRT.has(rt))

  return { rows, rateTypes, containerTypes }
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
