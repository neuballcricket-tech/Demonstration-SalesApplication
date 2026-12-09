import { useState, useEffect, useMemo, useRef, Fragment } from 'react'
import { Plus, Ship, X, Filter } from 'lucide-react'
import { COLOR } from '../../ui/tokens'
import { Button, Checkbox, EmptyState, Tooltip } from '../../ui'
import { cn } from '../../../lib/cn'
import { formatMoney, lowestWithinCurrency } from '../../../lib/money'
import {
  RATE_COLORS_RC, getGroupAggKeys, isGroupSelected, isGroupPartial,
  type SelectableRateCell, type SelectablePivotRow, type SelectablePivotResult,
} from './pivot'

// ---------------------------------------------------------------------------
// SelectablePivotRateTable - rate types as columns, container types as sub-cols
// ---------------------------------------------------------------------------

// Header and body cell classes for the pivot table (dense 11px data grid)
const PIVOT_TH = 'border-l border-white/20 px-1 py-1.5 text-center text-label font-bold tracking-label whitespace-nowrap text-white'
const PIVOT_TD = 'border-b border-l border-line-soft px-1 py-1.5 align-middle text-label text-fg'

export function SelectablePivotRateTable({ pivot, selectedIds, selectedScheduleIds, onToggleGroup, onToggleSchedule, onAttachManualRate, emptyMessage }: {
  pivot: SelectablePivotResult
  selectedIds: Set<string>
  selectedScheduleIds: Set<number | string>
  onToggleGroup: (row: SelectablePivotRow, rateType: string) => void
  onToggleRow: (row: SelectablePivotRow) => void
  onToggleSchedule: (scheduleId: number | string) => void
  onAttachManualRate?: (row: SelectablePivotRow) => void
  emptyMessage?: string
}) {
  const { rows, rateTypes, containerTypes } = pivot

  // Filters
  const [fCarrier, setFCarrier] = useState<Set<string>>(new Set())
  const [fOrigin, setFOrigin] = useState<Set<string>>(new Set())
  const [fDest, setFDest] = useState<Set<string>>(new Set())
  const [openFilter, setOpenFilter] = useState<string | null>(null)
  const filterBarRef = useRef<HTMLDivElement>(null)

  useEffect(() => { setFCarrier(new Set()); setFOrigin(new Set()); setFDest(new Set()); setOpenFilter(null) }, [rows])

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
    const origins = new Map<string, number>()
    const destinations = new Map<string, number>()
    for (const r of rows) {
      const c = r.linerName || '-'; carriers.set(c, (carriers.get(c) ?? 0) + 1)
      const o = r.originCity || r.origin || '-'; origins.set(o, (origins.get(o) ?? 0) + 1)
      const d = r.destinationCity || r.destination || '-'; destinations.set(d, (destinations.get(d) ?? 0) + 1)
    }
    return { carriers, origins, destinations }
  }, [rows]) // eslint-disable-line react-hooks/exhaustive-deps

  const filtered = useMemo(() => {
    if (!fCarrier.size && !fOrigin.size && !fDest.size) return rows
    return rows.filter(r => {
      if (fCarrier.size && !fCarrier.has(r.linerName || '-')) return false
      if (fOrigin.size && !fOrigin.has(r.originCity || r.origin || '-')) return false
      if (fDest.size && !fDest.has(r.destinationCity || r.destination || '-')) return false
      return true
    })
  }, [rows, fCarrier, fOrigin, fDest])

  const activeCount = [fCarrier, fOrigin, fDest].filter(s => s.size > 0).length
  const clearAll = () => { setFCarrier(new Set()); setFOrigin(new Set()); setFDest(new Set()); setOpenFilter(null) }

  if (rows.length === 0) {
    return <EmptyState title={emptyMessage || 'No schedule rates available.'} />
  }

  const SCHED_COL_COUNT = 9 + (onAttachManualRate ? 1 : 0) // 1 select checkbox + 8 schedule fields + optional attach col
  const rateCols = rateTypes.length * (1 + containerTypes.length) // +1 for checkbox per group
  const totalCols = SCHED_COL_COUNT + rateCols

  const FILTERS: { key: string; label: string; values: Map<string, number>; active: Set<string>; set: React.Dispatch<React.SetStateAction<Set<string>>> }[] = [
    { key: 'carrier', label: 'Carrier', values: distinct.carriers, active: fCarrier, set: setFCarrier },
    { key: 'origin', label: 'Origin', values: distinct.origins, active: fOrigin, set: setFOrigin },
    { key: 'destination', label: 'Destination', values: distinct.destinations, active: fDest, set: setFDest },
  ]

  function cellTooltip(cell: SelectableRateCell): string {
    const lines: string[] = []
    lines.push(formatMoney(cell.rate, cell.currency))
    if (cell.validFrom && cell.validTo) lines.push(`Valid: ${fmtDate(cell.validFrom)} \u2013 ${fmtDate(cell.validTo)}`)
    if (cell.transit) lines.push(`Transit: ${cell.transit} days`)
    if (cell.freeTime) lines.push(`Free time: ${cell.freeTime} days`)
    if (cell.note) lines.push(`Note: ${cell.note}`)
    return lines.join('\n')
  }

  const scheduleName = (row: SelectablePivotRow) =>
    `${row.linerName || '-'} ${row.vesselName || '-'}${row.voyageNumber ? ` / ${row.voyageNumber}` : ''}`

  return (
    <>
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
        <div className="relative max-h-[500px] overflow-x-auto">
          <table className="border-collapse" style={{ minWidth: SCHED_COL_COUNT * 80 + rateCols * 58 }}>
            <thead className="sticky top-0 z-10">
              {/* Row 1: group headers */}
              <tr className="bg-primary">
                <th rowSpan={2} className={cn(PIVOT_TH, 'w-8 min-w-8 border-r border-b border-l-0 border-white/20')}>
                  SELECT
                </th>
                <th colSpan={8} className={cn(PIVOT_TH, 'border-b border-l-0 px-2')}>
                  SCHEDULE
                </th>
                {onAttachManualRate && (
                  <th rowSpan={2} className={cn(PIVOT_TH, 'w-8 min-w-8 border-b')}>
                    <span className="sr-only">Attach rate</span>
                  </th>
                )}
                {rateTypes.map(rt => (
                  <th key={rt} colSpan={1 + containerTypes.length}
                    className={cn(PIVOT_TH, 'border-b border-l-2 border-b-white/20 border-l-white/50')}
                    style={{ background: RATE_COLORS_RC[rt] ?? COLOR.muted }}>
                    {rt.toUpperCase()}
                  </th>
                ))}
              </tr>
              {/* Row 2: sub-headers */}
              <tr className="bg-primary">
                {['CARRIER', 'VESSEL / VOYAGE', 'ORIGIN', 'DEST', 'ETD', 'ETA', 'TT', 'CUTOFF'].map((h) => (
                  <th key={h} className={cn(PIVOT_TH, !['ETD', 'ETA', 'TT', 'CUTOFF'].includes(h) && 'text-left')}>{h}</th>
                ))}
                {rateTypes.map(rt => (
                  <Fragment key={rt}>
                    <th className={cn(PIVOT_TH, 'w-7 max-w-7 min-w-7 border-l-2 border-l-white/50')}
                      style={{ background: RATE_COLORS_RC[rt] ?? COLOR.muted }}>
                      <span aria-hidden="true">{'\u2713'}</span>
                      <span className="sr-only">Select {rt}</span>
                    </th>
                    {containerTypes.map((ct, ctIdx) => (
                      <th key={`${rt}-${ct}`} className={cn(PIVOT_TH, ctIdx === 0 && 'border-l-white/30')}
                        style={{ background: RATE_COLORS_RC[rt] ?? COLOR.muted }}>{ct}</th>
                    ))}
                  </Fragment>
                ))}
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 && (
                <tr><td colSpan={totalCols} className="p-5 text-center text-label text-fg-muted">No schedules match the active filters.</td></tr>
              )}
              {filtered.map((row, rowIdx) => {
                const hasAnySelection = rateTypes.some(rt => isGroupSelected(row, rt, selectedIds) || isGroupPartial(row, rt, selectedIds))
                const schedSelected = selectedScheduleIds.has(row.scheduleId)
                return (
                  <tr key={row.rowKey ?? row.scheduleId} className={(hasAnySelection || schedSelected) ? 'bg-primary-subtle' : rowIdx % 2 ? 'bg-canvas' : undefined}>
                    <td className={cn(PIVOT_TD, 'w-8 border-l-0')}>
                      <Checkbox
                        checked={schedSelected}
                        isDisabled={row.rowKey != null}
                        onChange={() => onToggleSchedule(row.scheduleId)}
                        aria-label={`Select schedule ${scheduleName(row)}`}
                        className="flex justify-center"
                      />
                    </td>
                    <td className={cn(PIVOT_TD, 'font-semibold')}>{row.linerName || '-'}</td>
                    <td className={PIVOT_TD}>
                      <div className="flex items-center gap-1">
                        <Ship size={14} aria-hidden="true" className="shrink-0 text-fg-muted" />
                        <span>{row.vesselName || '-'}{row.voyageNumber ? ` / ${row.voyageNumber}` : ''}</span>
                      </div>
                    </td>
                    <td className={PIVOT_TD}>{row.originCity || row.origin || '-'}</td>
                    <td className={PIVOT_TD}>{row.destinationCity || row.destination || '-'}</td>
                    <td className={cn(PIVOT_TD, 'text-center')}>{fmtDate(row.etd)}</td>
                    <td className={cn(PIVOT_TD, 'text-center')}>{fmtDate(row.eta)}</td>
                    <td className={cn(PIVOT_TD, 'text-center font-semibold')}>
                      {row.totalDuration != null ? `${row.totalDuration}d` : '-'}
                    </td>
                    <td className={PIVOT_TD}>{fmtDate(row.bkCutoff)}</td>
                    {onAttachManualRate && (
                      <td className={cn(PIVOT_TD, 'w-8 text-center')}>
                        <Tooltip content="Attach manual rate to this schedule">
                          <Button
                            variant="ghost"
                            size="sm"
                            icon={<Plus size={14} aria-hidden="true" />}
                            aria-label="Attach manual rate to this schedule"
                            onClick={() => onAttachManualRate(row)}
                            className="w-7 px-0"
                          />
                        </Tooltip>
                      </td>
                    )}
                    {rateTypes.map(rt => {
                      const groupKeys = getGroupAggKeys(row, rt)
                      const hasRates = groupKeys.length > 0
                      const checked = isGroupSelected(row, rt, selectedIds)
                      const partial = isGroupPartial(row, rt, selectedIds)
                      return (
                        <Fragment key={rt}>
                          {/* Checkbox cell */}
                          <td className={cn(PIVOT_TD, 'w-7 border-l-2 border-l-line')}>
                            {hasRates && (
                              <Checkbox
                                checked={checked}
                                isIndeterminate={partial && !checked}
                                onChange={() => onToggleGroup(row, rt)}
                                aria-label={`Select ${rt} rates for ${scheduleName(row)}`}
                                className="flex justify-center"
                              />
                            )}
                          </td>
                          {/* Container type cells */}
                          {containerTypes.map(ct => {
                            const cells = row.rates[rt]?.[ct]
                            // Cheapest in the cell's most common currency: rates in other currencies are not compared
                            const display = cells?.length
                              ? lowestWithinCurrency(cells, c => ({ amount: c.rate, currency: c.currency }))!
                              : null
                            return (
                              <td
                                key={`${rt}-${ct}`}
                                title={display ? cellTooltip(display) : undefined}
                                className={cn(PIVOT_TD, 'text-center')}
                              >
                                {display ? (
                                  <>
                                    <div className="font-bold whitespace-nowrap">
                                      {formatMoney(display.rate, display.currency)}
                                    </div>
                                    {cells!.length > 1 && (
                                      <div className="text-label text-fg-muted">+{cells!.length - 1} more</div>
                                    )}
                                    {display.note && (
                                      <div className="mx-auto mt-px max-w-[72px] truncate leading-tight text-fg-muted">
                                        {display.note}
                                      </div>
                                    )}
                                  </>
                                ) : (
                                  <span className="text-fg-muted">-</span>
                                )}
                              </td>
                            )
                          })}
                        </Fragment>
                      )
                    })}
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </div>
    </>
  )
}
