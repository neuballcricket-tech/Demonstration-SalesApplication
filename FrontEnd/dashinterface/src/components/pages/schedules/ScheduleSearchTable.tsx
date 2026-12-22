import { Fragment, useEffect, useMemo, useRef, useState } from 'react'
import { Check, ChevronDown, ChevronRight, Save, Ship, X } from 'lucide-react'
import { apiCreateAdhocRate, apiDeleteAdhocRate, apiPatchAdhocRate, apiSaveSchedules } from '../../../api'
import type { AdhocRateFields } from '../../../api'
import type { LinerRecord, OceanSchedule } from '../../../types'
import { extractLegPorts } from '../../../types'
import { Badge, Button, Checkbox, EmptyState, Tooltip } from '../../ui'
import { cn } from '../../../lib/cn'
import { formatMoney } from '../../../lib/money'
import AdhocRateModal from './AdhocRateModal'

const SEARCH_TH = 'border-l border-white/20 px-1.5 py-1.5 text-left text-label font-bold tracking-label whitespace-nowrap text-white'
const SEARCH_TD = 'border-b border-l border-line-soft px-1.5 py-1.5 align-middle text-label text-fg'

const COLS = ['CARRIER', 'SERVICE', 'VESSEL / VOYAGE', 'ORIGIN', 'DESTINATION', 'ETD', 'ETA', 'TRANSIT', 'TYPE', 'BK CUTOFF', 'ADHOC RATES', 'ACTION']

const fmtDate = (d: string | null) => d ? new Date(d).toLocaleDateString('en-GB', { day: '2-digit', month: 'short' }) : '-'

const scheduleName = (s: OceanSchedule) =>
  `${s.carrierName || s.scac || '-'} ${s.vesselName || '-'}${s.voyageNumber ? ` / ${s.voyageNumber}` : ''}`

/** Compact summary of saved adhoc rates for a schedule row. */
function AdhocRateSummary({ rates }: { rates: AdhocRateFields[] }) {
  if (rates.length === 0) return <span className="text-fg-muted">-</span>
  if (rates.length <= 2) {
    return (
      <div className="flex flex-col items-center gap-0.5">
        {rates.map((r, i) => (
          <span key={i} className="font-semibold whitespace-nowrap text-success">
            {r.container_type ?? '?'}: {formatMoney(r.rate, 'USD')}
          </span>
        ))}
      </div>
    )
  }
  // 3+ rates: show count with tooltip-style title
  const title = rates.map(r => `${r.container_type ?? '?'}: ${formatMoney(r.rate, 'USD')}`).join('\n')
  return (
    <Tooltip content={<span className="whitespace-pre-line">{title}</span>}>
      <span className="cursor-default font-semibold text-success">{rates.length} rates</span>
    </Tooltip>
  )
}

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
  // Row whose adhoc rate dialog is open
  const [modalIdx, setModalIdx] = useState<number | null>(null)
  const [adhocSaving, setAdhocSaving] = useState(false)
  const adhocSavingRef = useRef(false)
  // Rows with saved adhoc rates: sorted index -> Map<container_type, adhoc_id>
  const [savedAdhocIds, setSavedAdhocIds] = useState<Map<number, Map<string, number>>>(new Map())
  // Rows with saved adhoc rate data: sorted index -> AdhocRateFields[]
  const [savedAdhocData, setSavedAdhocData] = useState<Map<number, AdhocRateFields[]>>(new Map())
  const [adhocDeleting, setAdhocDeleting] = useState(false)
  // Row whose Delete button is showing the "Delete?" confirmation
  const [confirmDeleteIdx, setConfirmDeleteIdx] = useState<number | null>(null)
  // Rows whose leg detail row is expanded
  const [expandedLegs, setExpandedLegs] = useState<Set<number>>(new Set())
  // Button to focus after the next render: a swapped or removed button leaves focus on the page body
  const tbodyRef = useRef<HTMLTableSectionElement>(null)
  const pendingFocus = useRef<{ idx: number; action: 'input' | 'delete' | 'cancel' } | null>(null)
  useEffect(() => {
    const target = pendingFocus.current
    if (!target) return
    pendingFocus.current = null
    tbodyRef.current?.querySelector<HTMLElement>(`tr[data-row="${target.idx}"] [data-action="${target.action}"]`)?.focus()
  })

  // Reset state when data changes (adjusted while rendering rather than in an effect)
  const [prevData, setPrevData] = useState(data)
  if (data !== prevData) {
    setPrevData(data); setSelected(new Set()); setModalIdx(null); setConfirmDeleteIdx(null); setExpandedLegs(new Set()); setSavedAdhocIds(new Map()); setSavedAdhocData(new Map())
  }

  const hasAdhocRates = (idx: number) => {
    const ids = savedAdhocIds.get(idx)
    return ids != null && ids.size > 0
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

  const withLinId = (s: OceanSchedule) => ({
    ...s,
    linId: s.linId ?? (s.scac ? scacToLinId.get(s.scac.toUpperCase()) ?? null : null),
  })

  const handleSaveSelected = async () => {
    if (selected.size === 0) return
    setSaving(true)
    try {
      const indices = [...selected].sort((a, b) => a - b)
      const ids = await apiSaveSchedules(indices.map(i => withLinId(sorted[i])))
      onFlash(`Saved ${ids.length} schedule${ids.length !== 1 ? 's' : ''} to database`)
      setSelected(new Set())
    } catch {
      onFlash('Failed to save schedules')
    } finally {
      setSaving(false)
    }
  }

  const handleSaveAdhocRates = async (rateDataArray: AdhocRateFields[]) => {
    if (modalIdx === null || adhocSavingRef.current) return
    // Validate dates
    for (const rd of rateDataArray) {
      if (rd.valid_to < rd.valid_from) { onFlash('Valid To must be on or after Valid From'); return }
    }
    adhocSavingRef.current = true
    setAdhocSaving(true)
    const idx = modalIdx
    try {
      const existingIds = savedAdhocIds.get(idx) ?? new Map<string, number>()
      const newIds = new Map<string, number>()
      const newContainerTypes = new Set(rateDataArray.map(r => r.container_type!))

      // Create or patch each rate
      for (const rateData of rateDataArray) {
        const ct = rateData.container_type!
        const existingAdhocId = existingIds.get(ct)
        if (existingAdhocId) {
          // Patch existing rate
          await apiPatchAdhocRate(existingAdhocId, rateData)
          newIds.set(ct, existingAdhocId)
        } else {
          // Create new rate (backend creates/reuses schedule atomically)
          const res = await apiCreateAdhocRate(withLinId(sorted[idx]), rateData)
          newIds.set(ct, res.adhoc_id)
        }
      }

      // Delete rates for container types that were removed
      for (const [ct, adhocId] of existingIds) {
        if (!newContainerTypes.has(ct)) {
          await apiDeleteAdhocRate(adhocId)
        }
      }

      setSavedAdhocIds(prev => new Map(prev).set(idx, newIds))
      setSavedAdhocData(prev => new Map(prev).set(idx, rateDataArray))
      onFlash(existingIds.size > 0 ? 'Adhoc rates updated' : 'Adhoc rates saved')
      setModalIdx(null)
    } catch {
      onFlash('Failed to save adhoc rates')
    } finally {
      adhocSavingRef.current = false
      setAdhocSaving(false)
    }
  }

  const handleDeleteAdhocRates = async (idx: number) => {
    const ids = savedAdhocIds.get(idx)
    if (!ids || ids.size === 0) return
    setAdhocDeleting(true)
    try {
      // Delete all adhoc rates for the row
      for (const adhocId of ids.values()) {
        await apiDeleteAdhocRate(adhocId)
      }
      setSavedAdhocIds(prev => { const n = new Map(prev); n.delete(idx); return n })
      setSavedAdhocData(prev => { const n = new Map(prev); n.delete(idx); return n })
      pendingFocus.current = { idx, action: 'input' }
      onFlash('Adhoc rates deleted')
    } catch {
      pendingFocus.current = { idx, action: 'delete' }
      onFlash('Failed to delete adhoc rates')
    } finally {
      setAdhocDeleting(false)
    }
  }

  const modalRow = modalIdx !== null ? sorted[modalIdx] : undefined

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
                    {canEditRates && (
                    <div className="flex justify-center gap-1">
                      <Button
                        size="sm"
                        data-action="input"
                        aria-label={`${hasAdhocRates(i) ? 'Edit Rates' : 'Input Rate'} for ${scheduleName(s)}`}
                        onClick={() => setModalIdx(i)}
                      >
                        {hasAdhocRates(i) ? 'Edit Rates' : 'Input Rate'}
                      </Button>
                      {hasAdhocRates(i) && (confirmDeleteIdx === i ? (
                        <div
                          className="flex items-center gap-1"
                          onKeyDown={e => {
                            if (e.key !== 'Escape') return
                            e.stopPropagation()
                            pendingFocus.current = { idx: i, action: 'delete' }
                            setConfirmDeleteIdx(null)
                          }}
                        >
                          <span className="text-label whitespace-nowrap text-danger">Delete?</span>
                          <Tooltip content="Confirm delete">
                            <Button
                              size="sm"
                              className="w-7 px-0 text-danger"
                              icon={<Check size={14} aria-hidden="true" />}
                              aria-label="Confirm delete"
                              onClick={() => { setConfirmDeleteIdx(null); handleDeleteAdhocRates(i) }}
                            />
                          </Tooltip>
                          <Tooltip content="Cancel">
                            <Button
                              size="sm"
                              className="w-7 px-0"
                              data-action="cancel"
                              icon={<X size={14} aria-hidden="true" />}
                              aria-label="Cancel"
                              onClick={() => { pendingFocus.current = { idx: i, action: 'delete' }; setConfirmDeleteIdx(null) }}
                            />
                          </Tooltip>
                        </div>
                      ) : (
                        <Button
                          size="sm"
                          variant="danger"
                          data-action="delete"
                          aria-label={`Delete rates for ${scheduleName(s)}`}
                          disabled={adhocDeleting}
                          onClick={() => { pendingFocus.current = { idx: i, action: 'cancel' }; setConfirmDeleteIdx(i) }}
                        >
                          Delete
                        </Button>
                      ))}
                    </div>
                    )}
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

      {modalRow && modalIdx !== null && (
        <AdhocRateModal
          key={modalIdx}
          schedule={modalRow}
          initial={savedAdhocData.get(modalIdx)}
          saving={adhocSaving}
          onClose={() => setModalIdx(null)}
          onSave={handleSaveAdhocRates}
        />
      )}
    </div>
  )
}
