import { Fragment, useMemo, useState } from 'react'
import { ChevronDown, ChevronRight, Save, Ship } from 'lucide-react'
import { apiSaveSchedules } from '../../../api'
import { AdhocRateSummary } from './AdhocRateSummary'
import { scheduleName, useAdhocRates } from './useAdhocRates'
import type { LinerRecord, OceanSchedule } from '../../../types'
import { extractLegPorts } from '../../../types'
import { Badge, Button, Checkbox, EmptyState } from '../../ui'
import { cn } from '../../../lib/cn'

const SEARCH_TH = 'border-l border-white/20 px-1.5 py-1.5 text-left text-label font-bold tracking-label whitespace-nowrap text-white'
const SEARCH_TD = 'border-b border-l border-line-soft px-1.5 py-1.5 align-middle text-label text-fg'

const COLS = ['CARRIER', 'SERVICE', 'VESSEL / VOYAGE', 'ORIGIN', 'DESTINATION', 'ETD', 'ETA', 'TRANSIT', 'TYPE', 'BK CUTOFF', 'ADHOC RATES', 'ACTION']

const fmtDate = (d: string | null) => d ? new Date(d).toLocaleDateString('en-GB', { day: '2-digit', month: 'short' }) : '-'

/** Schedule search results (INTTRA live search): save selected schedules, and input, edit or delete adhoc rates per row. */
export default function ScheduleSearchTable({ data, linerList, onFlash, canSave, canEditRates }: {
  data: OceanSchedule[]
  linerList: LinerRecord[]
  onFlash: (msg: string) => void
  /** May save schedules: without it there is nothing to select for */
  canSave: boolean
  /** May input, edit and delete adhoc rates */
  canEditRates: boolean
}) {
  const sorted = useMemo(() => [...data].sort((a, b) => {
    const da = a.originDepartureDate ?? '', db = b.originDepartureDate ?? ''
    return da.localeCompare(db)
  }), [data])

  // Rows selected for saving to the DB, by sorted index
  const [selected, setSelected] = useState<Set<number>>(new Set())
  const [saving, setSaving] = useState(false)
  // Rows whose leg detail row is expanded
  const [expandedLegs, setExpandedLegs] = useState<Set<number>>(new Set())
  // Reset state when data changes (adjusted while rendering rather than in an effect)
  const [prevData, setPrevData] = useState(data)
  if (data !== prevData) {
    setPrevData(data); setSelected(new Set()); setExpandedLegs(new Set())
  }

  const toggleSelected = (idx: number) =>
    setSelected(prev => { const n = new Set(prev); if (n.has(idx)) n.delete(idx); else n.add(idx); return n })

  const toggleSelectAll = () =>
    setSelected(prev => prev.size === sorted.length ? new Set() : new Set(sorted.map((_, i) => i)))

  const toggleLegs = (idx: number) =>
    setExpandedLegs(prev => { const n = new Set(prev); if (n.has(idx)) n.delete(idx); else n.add(idx); return n })

  // SCAC -> lin_id lookup from the liner list
  const scacToLinId = useMemo(() => {
    const m = new Map<string, number>()
    for (const l of linerList) {
      if (l.scac) m.set(l.scac.toUpperCase(), l.lin_id)
    }
    return m
  }, [linerList])

  const schedules = useMemo(() => new Map(sorted.map((s, i) => [i, {
    ...s,
    linId: s.linId ?? (s.scac ? scacToLinId.get(s.scac.toUpperCase()) ?? null : null),
  }])), [sorted, scacToLinId])
  const { tbodyRef, savedAdhocData, renderActions, dialogs } = useAdhocRates(schedules, onFlash)

  const handleSaveSelected = async () => {
    if (selected.size === 0) return
    setSaving(true)
    try {
      const indices = [...selected].sort((a, b) => a - b)
      const ids = await apiSaveSchedules(indices.map(i => schedules.get(i)!))
      onFlash(`Saved ${ids.length} schedule${ids.length !== 1 ? 's' : ''} to database`)
      setSelected(new Set())
    } catch {
      onFlash('Failed to save schedules')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="flex flex-col gap-1.5">
      {/* Count + Save button */}
      <div className="flex items-center justify-between gap-2 px-0.5">
        <div className="text-label text-fg-muted">
          {sorted.length} schedule{sorted.length !== 1 ? 's' : ''} found
          {selected.size > 0 && <span className="font-semibold text-primary"> · {selected.size} selected</span>}
        </div>
        {canSave && (
          <Button
            variant="primary"
            size="sm"
            icon={<Save size={14} aria-hidden="true" />}
            isPending={saving}
            disabled={selected.size === 0}
            onClick={handleSaveSelected}
          >
            Save {selected.size > 0 ? `${selected.size} ` : ''}Selected
          </Button>
        )}
      </div>
      <div className="overflow-hidden rounded-card border border-line">
        <div className="relative max-h-[540px] overflow-x-auto">
          <table className="w-full border-collapse">
            <thead className="sticky top-0 z-10">
              <tr className="bg-primary">
                {canSave && (
                  <th className={cn(SEARCH_TH, 'w-8 border-l-0 text-center')}>
                    <Checkbox
                      checked={sorted.length > 0 && selected.size === sorted.length}
                      isIndeterminate={selected.size > 0 && selected.size < sorted.length}
                      onChange={toggleSelectAll}
                      aria-label="Select all schedules"
                      className="flex justify-center"
                    />
                  </th>
                )}
                {COLS.map(h => (
                  <th key={h} className={cn(SEARCH_TH, (h === 'ADHOC RATES' || h === 'ACTION') && 'text-center')}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody ref={tbodyRef}>
              {sorted.length === 0 && (
                <tr><td colSpan={COLS.length + (canSave ? 1 : 0)} className="p-0"><EmptyState title="No schedules found." /></td></tr>
              )}
              {sorted.map((s, i) => {
                const legPorts = extractLegPorts(s.legs)
                const hasLegs = (s.legs?.length ?? 0) > 0
                return (
                <Fragment key={`${s.scac}-${s.vesselName}-${s.voyageNumber}-${i}`}>
                <tr data-row={i} className={selected.has(i) ? 'bg-primary-subtle' : i % 2 ? 'bg-canvas' : undefined}>
                  {canSave && (
                    <td className={cn(SEARCH_TD, 'w-8 border-l-0 text-center')}>
                      <Checkbox
                        checked={selected.has(i)}
                        onChange={() => toggleSelected(i)}
                        aria-label={`Select ${scheduleName(s)}`}
                        className="flex justify-center"
                      />
                    </td>
                  )}
                  <td className={cn(SEARCH_TD, 'font-semibold')}>
                    <div>{s.carrierName || s.scac || '-'}</div>
                    {s.scac && s.carrierName && <div className="font-normal text-fg-muted">{s.scac}</div>}
                  </td>
                  <td className={SEARCH_TD}>{s.serviceName || '-'}</td>
                  <td className={SEARCH_TD}>
                    <div className="flex items-center gap-1">
                      <Ship size={14} aria-hidden="true" className="shrink-0 text-fg-muted" />
                      <span>{s.vesselName || '-'}{s.voyageNumber ? ` / ${s.voyageNumber}` : ''}</span>
                    </div>
                  </td>
                  <td className={SEARCH_TD}>
                    {s.originCityName || s.originUnloc || '-'}
                    {s.originUnloc && s.originCityName && <div className="text-fg-muted">{s.originUnloc}</div>}
                  </td>
                  <td className={SEARCH_TD}>
                    {s.destinationCityName || s.destinationUnloc || '-'}
                    {s.destinationUnloc && s.destinationCityName && <div className="text-fg-muted">{s.destinationUnloc}</div>}
                  </td>
                  <td className={cn(SEARCH_TD, 'whitespace-nowrap')}>{fmtDate(s.originDepartureDate)}</td>
                  <td className={cn(SEARCH_TD, 'whitespace-nowrap')}>{fmtDate(s.destinationArrivalDate)}</td>
                  <td className={cn(SEARCH_TD, 'text-center font-semibold')}>
                    {s.totalDuration != null ? `${s.totalDuration}d` : '-'}
                  </td>
                  <td className={SEARCH_TD}>
                    <div className="flex items-center gap-1">
                      {s.scheduleType ? (
                        <Badge tone={s.scheduleType === 'direct' ? 'success' : 'warning'}>{s.scheduleType === 'direct' ? 'Direct' : 'T/S'}</Badge>
                      ) : '-'}
                      {hasLegs && (
                        <button
                          type="button"
                          className="inline-flex items-center border-0 bg-transparent p-0 text-fg-muted hover:text-fg"
                          aria-expanded={expandedLegs.has(i)}
                          aria-label={expandedLegs.has(i) ? 'Hide route' : 'Show route'}
                          onClick={() => toggleLegs(i)}
                        >
                          {expandedLegs.has(i) ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                        </button>
                      )}
                    </div>
                  </td>
                  <td className={cn(SEARCH_TD, 'whitespace-nowrap')}>{fmtDate(s.bkCutoff)}</td>
                  {/* Adhoc rates status */}
                  <td className={cn(SEARCH_TD, 'text-center')}>
                    <AdhocRateSummary rates={savedAdhocData.get(i) ?? []} />
                  </td>
                  {/* Actions */}
                  <td className={cn(SEARCH_TD, 'text-center whitespace-nowrap')}>
                    {canEditRates && renderActions(i)}
                  </td>
                </tr>
                {expandedLegs.has(i) && hasLegs && (
                  <tr className="bg-canvas">
                    <td colSpan={COLS.length + (canSave ? 1 : 0)} className="border-b border-line-soft px-4 py-2.5">
                      <div className="flex flex-col gap-1.5">
                        {/* Port chain summary */}
                        {legPorts.length >= 2 && (
                          <div className="flex items-center gap-0.5 text-label">
                            {legPorts.map((port, pi) => (
                              <Fragment key={pi}>
                                {pi > 0 && <ChevronRight size={12} aria-hidden="true" className="shrink-0 text-fg-muted opacity-50" />}
                                <span className={cn(
                                  'rounded-card border px-2 py-0.5',
                                  pi === 0 ? 'border-success/30 bg-success/10 font-semibold text-success'
                                    : pi === legPorts.length - 1 ? 'border-primary/30 bg-primary/10 font-semibold text-primary'
                                    : 'border-warning/30 bg-warning/10 text-warning'
                                )}>
                                  {port}
                                </span>
                              </Fragment>
                            ))}
                          </div>
                        )}
                        {/* Per-leg detail rows */}
                        <div className="flex flex-col gap-0.5 text-label text-fg-muted">
                          {[...s.legs!].sort((a, b) => (a.sequence ?? 0) - (b.sequence ?? 0)).map((leg, li) => (
                            <div key={li} className="flex items-center gap-2">
                              <span className="w-4 text-center text-fg-muted">{leg.sequence ?? li + 1}.</span>
                              <span className="font-semibold text-fg">
                                {leg.departureCityName || leg.departureUnloc || '?'}
                              </span>
                              <ChevronRight size={10} aria-hidden="true" className="shrink-0 opacity-40" />
                              <span className="font-semibold text-fg">
                                {leg.arrivalCityName || leg.arrivalUnloc || '?'}
                              </span>
                              {leg.transportName && (
                                <span className="text-fg-muted">
                                  {'\u00B7'} {leg.transportName}{leg.conveyanceNumber ? ` / ${leg.conveyanceNumber}` : ''}
                                </span>
                              )}
                              {leg.transitDuration != null && (
                                <span className="text-fg-muted">{'\u00B7'} {leg.transitDuration}d</span>
                              )}
                              {leg.transshipmentIndicator && (
                                <Badge tone="warning" className="ml-1">T/S</Badge>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    </td>
                  </tr>
                )}
                </Fragment>
                )
              })}
            </tbody>
          </table>
        </div>
      </div>

      {dialogs}
    </div>
  )
}
