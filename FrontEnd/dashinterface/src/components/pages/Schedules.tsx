import { useState, useMemo, useEffect, useRef } from 'react'
import { Search, Loader2, Globe, Ship, Filter, X, Plus, ArrowRight } from 'lucide-react'
import { apiGetEnrichedScheduleRates, apiSearchSchedulesBulk } from '../../api'
import type { AggregateScheduleRatesResponse, AggregateRate, LinerRecord, OceanSchedule } from '../../types'
import { linerDisplay } from '../../types'
import PortCombobox from '../shared/PortCombobox'
import TagInput from '../shared/TagInput'
import { COLOR } from '../ui/tokens'
import { Button, Checkbox, DatePicker, EmptyState, Field, LoadingState, NumberInput, Select, Tooltip, todayISO } from '../ui'
import { labelClass } from '../ui/controlStyles'
import { cn } from '../../lib/cn'
import { formatMoney, lowestWithinCurrency } from '../../lib/money'
import { AdhocRateSummary } from './schedules/AdhocRateSummary'
import { useAdhocRates } from './schedules/useAdhocRates'
import ScheduleSearchTable from './schedules/ScheduleSearchTable'

// ---------------------------------------------------------------------------
// Pivot aggregate response: one row per schedule, rate types as columns
// ---------------------------------------------------------------------------

interface RateCell {
  rate: number
  currency: string
  note: string | null
  validFrom: string
  validTo: string
  freeTime: string | null
  maxWeight: number | null
  transit: string | null
}

interface ScheduleRow {
  schedule: OceanSchedule
  scheduleId: number
  existingRates: { container_type: string; rate: number }[]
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
  rates: Record<string, Record<string, RateCell>>
}

const RATE_TYPE_ORDER = ['Tariff', 'FAK', 'Special', 'VBV', 'NAC', 'Contracted']
const CNTR_SORT: Record<string, number> = { '20GP': 0, '40GP': 1, '40HC': 2, '20RF': 3, '40RF': 4, '45HC': 5 }

interface PivotResult {
  rows: ScheduleRow[]
  rateTypes: string[]
  containerTypes: string[]
}

function pivotScheduleData(data: AggregateScheduleRatesResponse): PivotResult {
  const allCntr = new Set<string>()
  const allRT = new Set<string>()
  const rows: ScheduleRow[] = []

  for (const [key, entry] of Object.entries(data)) {
    if (key === 'route_rates' || !('schedule' in entry)) continue
    const s = entry.schedule
    const rates: Record<string, Record<string, RateCell>> = {}

    const add = (arr: AggregateRate[], rt: string) => {
      const byContainer = new Map<string, AggregateRate[]>()
      for (const r of arr) {
        allCntr.add(r.container_type)
        allRT.add(rt)
        byContainer.set(r.container_type, [...(byContainer.get(r.container_type) ?? []), r])
      }
      for (const [containerType, list] of byContainer) {
        // Cheapest in the most common currency: rates in other currencies are not compared
        const r = lowestWithinCurrency(list, x => ({ amount: x.rate, currency: x.currency }))!
        if (!rates[rt]) rates[rt] = {}
        rates[rt][containerType] = {
          rate: r.rate,
          currency: r.currency,
          note: r.note ?? r.special_remark ?? null,
          validFrom: r.valid_from,
          validTo: r.valid_to,
          freeTime: r.free_time,
          maxWeight: r.max_weight,
          transit: r.transit,
        }
      }
    }

    add(entry.tariff_rates, 'Tariff')
    add(entry.fak_rates, 'FAK')
    add(entry.special_rate, 'Special')
    add(entry.vessel_by_vessel_rate, 'VBV')
    if (entry.nac) add(entry.nac, 'NAC')
    if (entry.contracted_rates) add(entry.contracted_rates, 'Contracted')

    rows.push({
      scheduleId: s.schedule_id,
      existingRates: (entry.adhoc_rates ?? []).map(r => ({ container_type: r.container_type, rate: Number(r.rate) })),
      schedule: {
        sch_id: s.schedule_id, linId: s.lin_id, scac: s.scac, carrierName: s.liner_name,
        vesselName: s.vessel_name, voyageNumber: s.voyage_number, serviceName: s.service_name ?? null,
        imoNumber: s.imo_number ?? null, totalDuration: s.total_duration, scheduleType: s.schedule_type,
        originUnloc: s.origin_unloc, destinationUnloc: s.destination_unloc,
        originCityName: s.origin_city_name ?? null, destinationCityName: s.destination_city_name ?? null,
        originCountry: s.origin_country ?? null, destinationCountry: s.destination_country ?? null,
        originSubdivision: null, destinationSubdivision: null, originTerminal: null, destinationTerminal: null,
        originDepartureDate: s.origin_departure_date, destinationArrivalDate: s.destination_arrival_date,
        terminalCutoff: s.terminal_cutoff ?? null, estimatedTerminalCutoff: s.estimated_terminal_cutoff ?? null,
        bkCutoff: s.bk_cutoff ?? null, siCutoff: s.si_cutoff ?? null, hazBkCutoff: s.haz_bk_cutoff ?? null,
        vgmCutoff: s.vgm_cutoff ?? null, reeferCutoff: s.reefer_cutoff ?? null,
        allowsRORO: s.allows_roro ?? null, allowsBreakbulk: s.allows_breakbulk ?? null,
        scheduleSource: s.schedule_source ?? null, createdDate: s.created_date ?? null, legs: s.legs ?? null,
      },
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
    const oa = CNTR_SORT[a] ?? 99, ob = CNTR_SORT[b] ?? 99
    return oa !== ob ? oa - ob : a.localeCompare(b)
  })
  const rateTypes = RATE_TYPE_ORDER.filter(rt => allRT.has(rt))

  return { rows, rateTypes, containerTypes }
}

// ---------------------------------------------------------------------------
// Pivot rate table - schedule cols + rate-type x container-type columns
// ---------------------------------------------------------------------------

const RATE_COLORS: Record<string, string> = {
  Tariff: '#2563eb', FAK: '#7c3aed', Special: '#d97706', VBV: '#16a34a',
  NAC: '#0891b2', Contracted: '#dc2626',
}

// Header and body cell classes for the dense 11px data grids
const GRID_TH = 'border-l border-white/20 px-1 py-1.5 text-center text-label font-bold tracking-label whitespace-nowrap text-white'
const GRID_TD = 'border-b border-l border-line-soft px-1 py-1.5 align-middle text-label text-fg'
const CARD = 'mb-5 flex flex-col gap-3.5 rounded-card border border-line-soft bg-surface p-4'

function PivotRateTable({ rows, rateTypes, containerTypes, emptyMessage, onFlash, canEditRates }: {
  onFlash: (msg: string) => void
  /** May add, change or delete ad hoc rates (rate.manage E): the row's rate buttons are left out otherwise */
  canEditRates: boolean
  rows: ScheduleRow[]
  rateTypes: string[]
  containerTypes: string[]
  emptyMessage?: string
}) {
  const schedules = useMemo(() => new Map(rows.map(row => [row.scheduleId, row.schedule])), [rows])
  const { tbodyRef, savedAdhocData, renderActions, dialogs } = useAdhocRates(schedules, onFlash)
  const [fCarrier, setFCarrier] = useState<Set<string>>(new Set())
  const [fCutoff, setFCutoff] = useState<Set<string>>(new Set())
  const [fOrigin, setFOrigin] = useState<Set<string>>(new Set())
  const [fDest, setFDest] = useState<Set<string>>(new Set())
  const [openFilter, setOpenFilter] = useState<string | null>(null)
  const filterBarRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    setFCarrier(new Set()); setFCutoff(new Set()); setFOrigin(new Set()); setFDest(new Set()); setOpenFilter(null)
  }, [rows])

  useEffect(() => {
    if (!openFilter) return
    const handler = (e: MouseEvent) => {
      if (filterBarRef.current && !filterBarRef.current.contains(e.target as Node)) setOpenFilter(null)
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [openFilter])

  const fmtDate = (d: string | null) => d ? new Date(d).toLocaleDateString('en-GB', { day: '2-digit', month: 'short' }) : '-'

  const distinct = useMemo(() => {
    const carriers = new Map<string, number>()
    const cutoffs = new Map<string, number>()
    const origins = new Map<string, number>()
    const destinations = new Map<string, number>()
    for (const r of rows) {
      const c = r.linerName || '-'; carriers.set(c, (carriers.get(c) ?? 0) + 1)
      const co = fmtDate(r.bkCutoff); cutoffs.set(co, (cutoffs.get(co) ?? 0) + 1)
      const o = r.originCity || r.origin || '-'; origins.set(o, (origins.get(o) ?? 0) + 1)
      const d = r.destinationCity || r.destination || '-'; destinations.set(d, (destinations.get(d) ?? 0) + 1)
    }
    return { carriers, cutoffs, origins, destinations }
  }, [rows])

  const filtered = useMemo(() => {
    if (!fCarrier.size && !fCutoff.size && !fOrigin.size && !fDest.size) return rows
    return rows.filter(r => {
      if (fCarrier.size && !fCarrier.has(r.linerName || '-')) return false
      if (fCutoff.size && !fCutoff.has(fmtDate(r.bkCutoff))) return false
      if (fOrigin.size && !fOrigin.has(r.originCity || r.origin || '-')) return false
      if (fDest.size && !fDest.has(r.destinationCity || r.destination || '-')) return false
      return true
    })
  }, [rows, fCarrier, fCutoff, fOrigin, fDest])

  const activeCount = [fCarrier, fCutoff, fOrigin, fDest].filter(s => s.size > 0).length
  const clearAll = () => { setFCarrier(new Set()); setFCutoff(new Set()); setFOrigin(new Set()); setFDest(new Set()); setOpenFilter(null) }

  if (rows.length === 0) {
    return <EmptyState title={emptyMessage || 'No schedule rates available.'} />
  }

  const SCHED_COL_COUNT = 10
  const rateCols = rateTypes.length * containerTypes.length
  const totalCols = SCHED_COL_COUNT + rateCols

  const FILTERS: { key: string; label: string; values: Map<string, number>; active: Set<string>; set: React.Dispatch<React.SetStateAction<Set<string>>> }[] = [
    { key: 'carrier', label: 'Carrier', values: distinct.carriers, active: fCarrier, set: setFCarrier },
    { key: 'cutoff', label: 'BK Cutoff', values: distinct.cutoffs, active: fCutoff, set: setFCutoff },
    { key: 'origin', label: 'Origin', values: distinct.origins, active: fOrigin, set: setFOrigin },
    { key: 'destination', label: 'Destination', values: distinct.destinations, active: fDest, set: setFDest },
  ]

  function cellTooltip(cell: RateCell): string {
    const lines: string[] = []
    lines.push(formatMoney(cell.rate, cell.currency))
    if (cell.validFrom && cell.validTo) lines.push(`Valid: ${fmtDate(cell.validFrom)} – ${fmtDate(cell.validTo)}`)
    if (cell.transit) lines.push(`Transit: ${cell.transit} days`)
    if (cell.freeTime) lines.push(`Free time: ${cell.freeTime} days`)
    if (cell.maxWeight) lines.push(`Max weight: ${cell.maxWeight.toLocaleString()} kg`)
    if (cell.note) lines.push(`Note: ${cell.note}`)
    return lines.join('\n')
  }

  return (
    <div className="flex flex-col gap-2">
      {/* Count + clear */}
      <div className="flex min-h-7 items-center justify-between px-0.5">
        <div className="text-label text-fg-muted">
          {filtered.length === rows.length
            ? `${rows.length} schedule${rows.length !== 1 ? 's' : ''}`
            : `${filtered.length} of ${rows.length} (filtered)`}
        </div>
        {activeCount > 0 && (
          <Button variant="ghost" size="sm" icon={<X size={14} aria-hidden="true" />} onClick={clearAll} className="text-danger">
            Clear filters
          </Button>
        )}
      </div>

      {/* Filter chips */}
      <div ref={filterBarRef} className="flex flex-wrap gap-2">
        {FILTERS.map(f => {
          const isOpen = openFilter === f.key
          const hasActive = f.active.size > 0
          const entries = [...f.values.entries()].sort((a, b) => b[1] - a[1])
          if (entries.length <= 1) return null
          return (
            <div key={f.key} className="relative">
              <Button
                size="sm"
                icon={<Filter size={14} aria-hidden="true" />}
                aria-expanded={isOpen}
                onClick={() => setOpenFilter(isOpen ? null : f.key)}
                className={cn(hasActive ? 'border-primary bg-primary-subtle text-primary' : 'font-normal text-fg-label')}
              >
                {f.label}
                {hasActive && <span className="rounded-control bg-primary px-1.5 text-label font-bold text-white">{f.active.size}</span>}
              </Button>
              {isOpen && (
                <div className="absolute top-full left-0 z-20 mt-1 max-h-60 min-w-[180px] overflow-y-auto rounded-card border border-line-popover bg-surface py-1 shadow-popover">
                  <div className="flex justify-between border-b border-line-soft px-1 pb-1">
                    <Button variant="ghost" size="sm" onClick={() => f.set(new Set(entries.map(e => e[0])))}>Select all</Button>
                    <Button variant="ghost" size="sm" onClick={() => f.set(new Set())} className="font-normal text-fg-muted">Clear</Button>
                  </div>
                  {entries.map(([val, count]) => (
                    <Checkbox
                      key={val}
                      checked={f.active.has(val)}
                      onChange={() => {
                        f.set(prev => { const n = new Set(prev); if (n.has(val)) n.delete(val); else n.add(val); return n })
                      }}
                      className={cn('flex w-full px-2.5 py-1.5 hover:bg-surface-hover', f.active.has(val) && 'bg-primary-subtle')}
                    >
                      <span className="min-w-0 flex-1 truncate">{val}</span>
                      <span className="shrink-0 text-label text-fg-muted">{count}</span>
                    </Checkbox>
                  ))}
                </div>
              )}
            </div>
          )
        })}
      </div>

      {/* Pivot table */}
      <div className="overflow-hidden rounded-card border border-line">
        <div className="relative max-h-[600px] overflow-x-auto">
          <table className="border-collapse" style={{ minWidth: SCHED_COL_COUNT * 80 + rateCols * 76 }}>
            <thead className="sticky top-0 z-10">
              <tr className="bg-primary">
                <th colSpan={SCHED_COL_COUNT} className={cn(GRID_TH, 'border-b border-l-0 px-2')}>
                  SCHEDULE
                </th>
                {rateTypes.map(rt => (
                  <th key={rt} colSpan={containerTypes.length}
                    className={cn(GRID_TH, 'border-b border-l-2 border-b-white/20 border-l-white/50')}
                    style={{ background: RATE_COLORS[rt] ?? COLOR.muted }}>
                    {rt.toUpperCase()}
                  </th>
                ))}
              </tr>
              <tr className="bg-primary">
                {['CARRIER', 'VESSEL / VOYAGE', 'ORIGIN', 'DEST', 'ETD', 'ETA', 'TT', 'CUTOFF', 'ADHOC RATES', 'ACTION'].map((h, i) => (
                  <th key={h} className={cn(GRID_TH, !['ETD', 'ETA', 'TT', 'CUTOFF'].includes(h) && 'text-left', i === 0 && 'border-l-0')}>{h}</th>
                ))}
                {rateTypes.map(rt =>
                  containerTypes.map((ct, ctIdx) => (
                    <th key={`${rt}-${ct}`} className={cn(GRID_TH, ctIdx === 0 && 'border-l-2 border-l-white/50')}
                      style={{ background: RATE_COLORS[rt] ?? COLOR.muted }}>
                      {ct}
                    </th>
                  ))
                )}
              </tr>
            </thead>
            <tbody ref={tbodyRef}>
              {filtered.length === 0 && (
                <tr><td colSpan={totalCols} className="p-0"><EmptyState title="No schedules match the active filters." /></td></tr>
              )}
              {filtered.map((row, rowIdx) => (
                <tr data-row={row.scheduleId} key={row.scheduleId} className={rowIdx % 2 ? 'bg-canvas' : undefined}>
                  <td className={cn(GRID_TD, 'border-l-0 font-semibold')}>{row.linerName || '-'}</td>
                  <td className={GRID_TD}>
                    <div className="flex items-center gap-1">
                      <Ship size={14} aria-hidden="true" className="shrink-0 text-fg-muted" />
                      <span>{row.vesselName || '-'}{row.voyageNumber ? ` / ${row.voyageNumber}` : ''}</span>
                    </div>
                  </td>
                  <td className={GRID_TD}>{row.originCity || row.origin || '-'}</td>
                  <td className={GRID_TD}>{row.destinationCity || row.destination || '-'}</td>
                  <td className={cn(GRID_TD, 'text-center')}>{fmtDate(row.etd)}</td>
                  <td className={cn(GRID_TD, 'text-center')}>{fmtDate(row.eta)}</td>
                  <td className={cn(GRID_TD, 'text-center font-semibold')}>
                    {row.totalDuration != null ? `${row.totalDuration}d` : '-'}
                  </td>
                  <td className={GRID_TD}>{fmtDate(row.bkCutoff)}</td>
                  <td className={cn(GRID_TD, 'text-center')}>
                    <AdhocRateSummary rates={[...row.existingRates, ...(savedAdhocData.get(row.scheduleId) ?? [])]} />
                  </td>
                  <td className={cn(GRID_TD, 'whitespace-nowrap')}>{canEditRates && renderActions(row.scheduleId)}</td>
                  {rateTypes.map(rt =>
                    containerTypes.map((ct, ctIdx) => {
                      const cell = row.rates[rt]?.[ct]
                      return (
                        <td
                          key={`${rt}-${ct}`}
                          title={cell ? cellTooltip(cell) : undefined}
                          className={cn(GRID_TD, 'text-center', ctIdx === 0 && 'border-l-2 border-l-line')}
                        >
                          {cell ? (
                            <>
                              <div className="font-bold whitespace-nowrap">
                                {formatMoney(cell.rate, cell.currency)}
                              </div>
                              {cell.note && (
                                <div className="mx-auto mt-px max-w-[72px] truncate leading-tight text-fg-muted">
                                  {cell.note}
                                </div>
                              )}
                            </>
                          ) : (
                            <span className="text-fg-muted">-</span>
                          )}
                        </td>
                      )
                    })
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      {dialogs}
    </div>
  )
}

// ---------------------------------------------------------------------------
// Port pair rows (shared by both tabs)
// ---------------------------------------------------------------------------

function PortPairRows({ pairs, onUpdate, onRemove, onAdd }: {
  pairs: { origin: string; destination: string }[]
  onUpdate: (idx: number, field: 'origin' | 'destination', value: string) => void
  onRemove: (idx: number) => void
  onAdd: () => void
}) {
  return (
    <div className="flex flex-col gap-2">
      <h3 className={cn('m-0', labelClass)}>Port Pairs</h3>
      {pairs.map((pair, idx) => (
        <div key={idx} className="flex items-start gap-2">
          <div className="flex-1">
            <PortCombobox aria-label={`Origin, row ${idx + 1}`} value={pair.origin} onChange={v => onUpdate(idx, 'origin', v)} placeholder="Origin port" />
          </div>
          <ArrowRight size={16} aria-hidden="true" className="mt-2 shrink-0 text-fg-muted" />
          <div className="flex-1">
            <PortCombobox aria-label={`Destination, row ${idx + 1}`} value={pair.destination} onChange={v => onUpdate(idx, 'destination', v)} placeholder="Destination port" />
          </div>
          {pairs.length > 1 && (
            <Tooltip content={`Remove port pair ${idx + 1}`}>
              <Button
                className="w-8 shrink-0 px-0 text-danger"
                icon={<X size={14} aria-hidden="true" />}
                aria-label={`Remove port pair ${idx + 1}`}
                onClick={() => onRemove(idx)}
              />
            </Tooltip>
          )}
        </div>
      ))}
      <div>
        <Button variant="ghost" size="sm" className="-ml-2.5" icon={<Plus size={14} aria-hidden="true" />} onClick={onAdd}>
          Add port pair
        </Button>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Main Schedules page - tabbed: Schedules | Search Schedules
// ---------------------------------------------------------------------------

interface SchedulesProps {
  onFlash: (msg: string) => void
  linerList: LinerRecord[]
  /** False until App has loaded the liners (and when that failed), so the no-SCAC warning waits for real data. */
  linersLoaded: boolean
  /** May save searched schedules (inquiry.capture E or rate.spot E) */
  canSaveSchedules: boolean
  /** May input, edit and delete adhoc rates (rate.manage E) */
  canEditAdhocRates: boolean
}

/** Liner filter fallback: SCACs for liners stored without one, and the whole list when no liner has a SCAC. */
const COMMON_SCHEDULE_LINERS = [
  { name: 'Maersk', scac: 'MAEU' },
  { name: 'MSC', scac: 'MSCU' },
  { name: 'CMA CGM', scac: 'CMDU' },
  { name: 'Hapag-Lloyd', scac: 'HLCU' },
  { name: 'ONE', scac: 'ONEY' },
  { name: 'Evergreen', scac: 'EGLV' },
]

export default function Schedules({ onFlash, linerList, linersLoaded, canSaveSchedules, canEditAdhocRates }: SchedulesProps) {
  const [activeTab, setActiveTab] = useState<'rates' | 'search'>('rates')

  // ====================================================================
  // TAB 1 - Schedules (enriched schedule rates)
  // ====================================================================
  const [portPairs, setPortPairs] = useState<{ origin: string; destination: string }[]>([
    { origin: '', destination: '' },
  ])
  const addPair = () => setPortPairs(prev => [...prev, { origin: '', destination: '' }])
  const removePair = (idx: number) => setPortPairs(prev => prev.length <= 1 ? prev : prev.filter((_, i) => i !== idx))
  const updatePair = (idx: number, field: 'origin' | 'destination', value: string) =>
    setPortPairs(prev => prev.map((p, i) => i === idx ? { ...p, [field]: value } : p))

  // Liner filter, sent to the backend as one SCAC ('' = all liners)
  const [dbScac, setDbScac] = useState('')
  // The SCAC of the last finished search (null = not searched yet)
  const [searchedScac, setSearchedScac] = useState<string | null>(null)
  const searched = searchedScac !== null
  const dbLiners = useMemo(() => {
    const byScac = new Map<string, string>()
    for (const liner of linerList) {
      const fallback = COMMON_SCHEDULE_LINERS.find(l => l.name.toUpperCase() === liner.name.trim().toUpperCase())
      const scac = liner.scac?.trim().toUpperCase() || fallback?.scac
      if (scac) byScac.set(scac, linerDisplay({ ...liner, scac }))
    }
    if (byScac.size === 0) {
      for (const { name, scac } of COMMON_SCHEDULE_LINERS) byScac.set(scac, `${name} – ${scac}`)
    }
    return byScac
  }, [linerList])
  const dbLinerOptions = useMemo(
    () => [{ value: '', label: 'All liners' }, ...Array.from(dbLiners, ([scac, label]) => ({ value: scac, label }))],
    [dbLiners],
  )

  // Cargo ready date + weeks out + direct only - mirrors the Search Schedules tab
  const today = useMemo(() => todayISO(), [])
  const [dbCargoReadyDate, setDbCargoReadyDate] = useState(today)
  const [dbWeeksOut, setDbWeeksOut] = useState(4)
  const [dbDirectOnly, setDbDirectOnly] = useState(false)

  const [aggRaw, setAggRaw] = useState<AggregateScheduleRatesResponse>({})
  const [loading, setLoading] = useState(false)

  const pivot = useMemo(() => pivotScheduleData(aggRaw), [aggRaw])

  const validPairs = portPairs.filter(p => p.origin.length === 5 && p.destination.length === 5)
  const canSearch = validPairs.length > 0 && !loading

  const handleSearch = () => {
    if (!canSearch) return
    const portPairStr = validPairs.map(p => `${p.origin}:${p.destination}`).join(',')
    setLoading(true)
    apiGetEnrichedScheduleRates({
      port_pair: portPairStr,
      cargo_ready_date: dbCargoReadyDate || undefined,
      weeks_out: dbWeeksOut || undefined,
      direct_only: dbDirectOnly || undefined,
      scac: dbScac || undefined,
    })
      .then(setAggRaw)
      .catch(() => { setAggRaw({}); onFlash('Failed to load schedule rates') })
      .finally(() => { setLoading(false); setSearchedScac(dbScac) })
  }

  // ====================================================================
  // TAB 2 - Search Schedules (INTTRA live search)
  // ====================================================================
  const [searchPairs, setSearchPairs] = useState<{ origin: string; destination: string }[]>([
    { origin: '', destination: '' },
  ])
  const addSearchPair = () => setSearchPairs(prev => [...prev, { origin: '', destination: '' }])
  const removeSearchPair = (idx: number) => setSearchPairs(prev => prev.length <= 1 ? prev : prev.filter((_, i) => i !== idx))
  const updateSearchPair = (idx: number, field: 'origin' | 'destination', value: string) =>
    setSearchPairs(prev => prev.map((p, i) => i === idx ? { ...p, [field]: value } : p))

  // Carrier selection - store SCACs directly, display "Name – SCAC" via formatScacLabel
  const [selectedScacs, setSelectedScacs] = useState<string[]>([])
  const scacLiners = useMemo(() => linerList.filter(l => l.scac), [linerList])
  const scacSuggestions = useMemo(() => [...new Set(scacLiners.map(l => l.scac!))], [scacLiners])
  const formatScacLabel = (scac: string) => {
    const l = scacLiners.find(x => x.scac === scac)
    return l ? `${l.name} – ${scac}` : scac
  }

  const [searchDate, setSearchDate] = useState(today)
  const [weeksOut, setWeeksOut] = useState(4)
  const [directOnly, setDirectOnly] = useState(false)

  const [searchResults, setSearchResults] = useState<OceanSchedule[]>([])
  const [searchLoading, setSearchLoading] = useState(false)
  const [searchSearched, setSearchSearched] = useState(false)

  const validSearchPairs = searchPairs.filter(p => p.origin.length === 5 && p.destination.length === 5)
  const canSearchSchedules = validSearchPairs.length > 0 && selectedScacs.length > 0 && searchDate && !searchLoading

  const handleSearchSchedules = async () => {
    if (!canSearchSchedules) return
    setSearchLoading(true)
    setSearchSearched(true)
    try {
      const results = await apiSearchSchedulesBulk({
        scacs: selectedScacs.join(','),
        portPairs: validSearchPairs.map(p => ({ originPort: p.origin, destinationPort: p.destination })),
        searchDate,
        weeksOut: weeksOut || 4,
        directOnly: directOnly || undefined,
      })
      setSearchResults(results)
    } catch {
      setSearchResults([])
      onFlash('Failed to search schedules')
    } finally {
      setSearchLoading(false)
    }
  }

  // ====================================================================
  // Render
  // ====================================================================

  const tabClass = (active: boolean) => cn(
    '-mb-0.5 border-0 border-b-2 bg-transparent px-5 py-2 text-control font-semibold transition-colors',
    active ? 'border-primary text-primary' : 'border-transparent text-fg-muted',
  )

  return (
    <div className="mx-auto max-w-[1400px] p-6">
      {/* Page title */}
      <div className="mb-4 flex items-center gap-2">
        <Globe size={18} aria-hidden="true" className="text-primary" />
        <h2 className="m-0 text-title font-bold text-fg">Ocean Schedules</h2>
      </div>

      {/* Tab bar */}
      <div className="mb-4 flex border-0 border-b-2 border-line-soft">
        <button type="button" aria-pressed={activeTab === 'rates'} onClick={() => setActiveTab('rates')} className={tabClass(activeTab === 'rates')}>
          Schedules
        </button>
        <button type="button" aria-pressed={activeTab === 'search'} onClick={() => setActiveTab('search')} className={tabClass(activeTab === 'search')}>
          Search Schedules
        </button>
      </div>

      {/* ================================================================
          TAB 1 - Schedules
          ================================================================ */}
      <div className={activeTab === 'rates' ? 'block' : 'hidden'}>
        {/* Search form */}
        <div className={CARD}>
          <PortPairRows pairs={portPairs} onUpdate={updatePair} onRemove={removePair} onAdd={addPair} />

          {/* Liner + date + options row - mirrors the Search Schedules tab */}
          <div className="flex flex-wrap items-end gap-4">
            <Field label="Filter by Liner">
              {ids => <Select {...ids} className="w-[240px]" value={dbScac} onChange={setDbScac} options={dbLinerOptions} />}
            </Field>
            <Field label="Cargo Ready Date">
              {ids => <DatePicker {...ids} className="w-[160px]" value={dbCargoReadyDate} onChange={setDbCargoReadyDate} />}
            </Field>
            <Field label="Weeks Out">
              {ids => <NumberInput {...ids} className="w-20" value={dbWeeksOut} onChange={e => setDbWeeksOut(Number(e.target.value))} min={1} max={12} />}
            </Field>
            <div className="flex h-8 items-center">
              <Checkbox checked={dbDirectOnly} onChange={setDbDirectOnly}>Direct only</Checkbox>
            </div>
          </div>

          <div className="flex justify-end">
            <Button variant="primary" icon={<Search size={14} aria-hidden="true" />} isPending={loading} onClick={handleSearch} disabled={!canSearch}>
              Search Rates
            </Button>
          </div>
        </div>

        {/* Results */}
        {loading && pivot.rows.length === 0 && <LoadingState label="Searching schedule rates..." />}
        {!loading && searched && pivot.rows.length === 0 && (
          <div className="rounded-card border border-line-soft bg-canvas">
            <EmptyState title={`No schedule rates found for the selected port pairs${searchedScac ? ` and ${dbLiners.get(searchedScac) ?? searchedScac}` : ''}.`} />
          </div>
        )}
        {pivot.rows.length > 0 && (
          <>
            {loading && (
              <div className="mb-2 flex items-center gap-1.5 text-label text-fg-muted">
                <Loader2 size={14} aria-hidden="true" className="animate-spin" /> Updating results...
              </div>
            )}
            <PivotRateTable onFlash={onFlash} canEditRates={canEditAdhocRates} rows={pivot.rows} rateTypes={pivot.rateTypes} containerTypes={pivot.containerTypes} />
          </>
        )}
        {!searched && !loading && (
          <EmptyState icon={<Globe size={28} />} title="Enter one or more port pairs and click Search to find schedule rates." />
        )}
      </div>

      {/* ================================================================
          TAB 2 - Search Schedules (INTTRA)
          ================================================================ */}
      <div className={activeTab === 'search' ? 'block' : 'hidden'}>
        {/* Search form */}
        <div className={CARD}>
          <PortPairRows pairs={searchPairs} onUpdate={updateSearchPair} onRemove={removeSearchPair} onAdd={addSearchPair} />

          {/* Carrier / SCAC selection */}
          <Field
            label="Carriers"
            required
            hint={scacSuggestions.length > 0
              ? `Select one or more carriers to search their schedules.${selectedScacs.length > 0 ? ` SCACs: ${selectedScacs.join(', ')}` : ''}`
              : linersLoaded ? 'No liners with SCAC codes found. Populate SCAC codes in the liners table.' : undefined}
          >
            {ids => (
              <TagInput
                {...ids}
                values={selectedScacs}
                onChange={setSelectedScacs}
                suggestions={scacSuggestions}
                placeholder="Type carrier name or SCAC..."
                formatLabel={formatScacLabel}
              />
            )}
          </Field>

          {/* Date + options row */}
          <div className="flex flex-wrap items-end gap-4">
            <Field label="Departure Date" required>
              {ids => <DatePicker {...ids} className="w-[160px]" value={searchDate} onChange={setSearchDate} />}
            </Field>
            <Field label="Weeks Out">
              {ids => <NumberInput {...ids} className="w-20" value={weeksOut} onChange={e => setWeeksOut(Number(e.target.value))} min={1} max={12} />}
            </Field>
            <div className="flex h-8 items-center">
              <Checkbox checked={directOnly} onChange={setDirectOnly}>Direct only</Checkbox>
            </div>
          </div>

          {/* Search button */}
          <div className="flex justify-end">
            <Button
              variant="primary"
              icon={<Search size={14} aria-hidden="true" />}
              isPending={searchLoading}
              onClick={handleSearchSchedules}
              disabled={!canSearchSchedules}
            >
              Search Schedules
            </Button>
          </div>
        </div>

        {/* Results */}
        {searchLoading && searchResults.length === 0 && <LoadingState label="Searching schedules..." />}
        {!searchLoading && searchSearched && searchResults.length === 0 && (
          <div className="rounded-card border border-line-soft bg-canvas">
            <EmptyState title="No schedules found for the selected port pairs and carriers." />
          </div>
        )}
        {searchResults.length > 0 && (
          <>
            {searchLoading && (
              <div className="mb-2 flex items-center gap-1.5 text-label text-fg-muted">
                <Loader2 size={14} aria-hidden="true" className="animate-spin" /> Updating results...
              </div>
            )}
            <ScheduleSearchTable data={searchResults} linerList={linerList} onFlash={onFlash} canSave={canSaveSchedules} canEditRates={canEditAdhocRates} />
          </>
        )}
        {!searchSearched && !searchLoading && (
          <EmptyState icon={<Ship size={28} />} title="Select port pairs, carriers, and a departure date, then click Search." />
        )}
      </div>
    </div>
  )
}
