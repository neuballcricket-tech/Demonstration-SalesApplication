import { ChevronRight, FileDown, FileText, KeyRound, Plus } from 'lucide-react'
import { Badge, Button, EmptyState, Field, Input, LoadingState } from '../../ui'
import { cn } from '../../../lib/cn'
import { NOTICE_BOX, FALLBACK_GRID } from './constants'
import { RateSectionDivider } from './components'
import { countPivotRates } from './pivot'
import { SelectablePivotRateTable } from './SelectablePivotRateTable'
import type { RateCheckRenderContext } from './context'

// The rate options screen: inquiry details on the left, schedule rates, notes and the footer on the right.
export function renderDbSelect(ctx: RateCheckRenderContext) {
  const {
    inquiry, onGoBack, isProcurement, setMode, dbSearched, submitting, enrichedData, enrichedLoading, noRateTypes,
    incomingSchedules, incomingRemark, aggregateData, aggregateLoading, selectedAggregateRateIds,
    selectedScheduleIds, formNote, setFormNote, dest, hasScheduleSelections, containerLabel, enrichedPivot,
    aggregatePivot, handleToggleGroup, handleToggleRow, handleToggleSchedule, handleAttachManualRate, canReview,
    handleEscalate, inquiryPanel,
  } = ctx
  // Shown in both views when the person holds no rate types, or the server refused them
  const noRateTypesBox = (
    <div className="rounded-card border border-line-soft bg-surface">
      <EmptyState icon={<KeyRound size={24} aria-hidden="true" />} title="No rate types yet"
        description="Ask your manager to give you access on the Rate Access page." />
    </div>
  )
  // The Route Rates row is not a schedule
  const aggregateScheduleCount = aggregatePivot.rows.filter(r => typeof r.scheduleId === 'number').length
  return (
          <div className="flex items-start">

            {/* ── LEFT: Inquiry details ── */}
            {inquiryPanel}

            {/* ── RIGHT: Rate options ── */}
            <div className="flex min-w-0 flex-1 flex-col gap-3">
              {/* ---- Banner ---- */}
              <div className={cn(
                'flex items-center gap-2 rounded-card border px-3.5 py-2.5 text-control',
                isProcurement ? 'border-info-line bg-primary-subtle text-primary' : 'border-line-soft bg-canvas text-accent',
              )}>
                <FileText size={14} aria-hidden="true" />
                {isProcurement
                  ? <>Schedule rates for: <strong className="ml-1">{inquiry.origin} → {dest}</strong>{containerLabel && <span className="text-fg-muted"> · {containerLabel}</span>}</>
                  : <>Multi-source rate check (AMS + Spot + INTTRA): <strong className="ml-1">{inquiry.origin} → {dest}</strong>{containerLabel && <span className="ml-2 text-fg-muted">· {containerLabel}</span>}</>
                }
              </div>

              {/* ---- Enriched Schedule + Rates (CS/Sales only) ---- */}
              {!isProcurement && (
                <>
                  <RateSectionDivider title="SCHEDULES & RATES" selectedCount={selectedAggregateRateIds.size} />

                  {/* Loading */}
                  {enrichedLoading && <LoadingState label="Loading schedule rates..." />}

                  {/* No rate types: nothing to show until someone gives them some */}
                  {!enrichedLoading && noRateTypes && noRateTypesBox}

                  {/* No results */}
                  {!enrichedLoading && !noRateTypes && enrichedData && enrichedPivot.rows.length === 0 && (
                    <div className="rounded-card border border-danger-line bg-danger-bg p-4 text-center">
                      <div className="mb-1 text-body font-bold text-danger">No rates found</div>
                      <div className="text-control text-fg-label">
                        No matching schedule rates found for this route. This inquiry will be escalated to Procurement for rate sourcing.
                      </div>
                    </div>
                  )}

                  {/* Enriched pivot table */}
                  {!enrichedLoading && enrichedPivot.rows.length > 0 && (
                    <>
                      <div className="text-control font-semibold text-fg-label">
                        {countPivotRates(enrichedPivot)} rate(s) across {enrichedPivot.rows.length} schedule(s) - select one or more to proceed to quotation
                      </div>
                      <SelectablePivotRateTable
                        pivot={enrichedPivot}
                        selectedIds={selectedAggregateRateIds}
                        selectedScheduleIds={selectedScheduleIds}
                        onToggleGroup={handleToggleGroup}
                        onToggleRow={handleToggleRow}
                        onToggleSchedule={handleToggleSchedule}
                      />
                    </>
                  )}
                </>
              )}

              {/* ---- Aggregate Schedule + Rates table (procurement only) ---- */}
              {isProcurement && (
                <>
                  <RateSectionDivider title="SCHEDULES & RATES FROM CS" selectedCount={selectedAggregateRateIds.size} />

                  {incomingRemark && (
                    <div className="rounded-card border border-info-line bg-primary-subtle px-2.5 py-1.5 text-label text-fg-label">
                      <span className="font-semibold">CS Note:</span> {incomingRemark}
                    </div>
                  )}

                  {/* Loading state */}
                  {aggregateLoading && <LoadingState label="Loading schedule rates..." />}

                  {!aggregateLoading && noRateTypes && noRateTypesBox}

                  {/* No schedules */}
                  {!aggregateLoading && !noRateTypes && !aggregateData && incomingSchedules.length === 0 && (
                    <div className={NOTICE_BOX}>No vessel schedules attached by CS.</div>
                  )}

                  {/* Aggregate pivot table */}
                  {!aggregateLoading && aggregatePivot.rows.length > 0 && (
                    <>
                      <div className="text-control font-semibold text-fg-label">
                        {countPivotRates(aggregatePivot)} rate(s){aggregateScheduleCount > 0 ? ` across ${aggregateScheduleCount} schedule(s)` : ''} - select rates to include in brief
                      </div>
                      <SelectablePivotRateTable
                        pivot={aggregatePivot}
                        selectedIds={selectedAggregateRateIds}
                        selectedScheduleIds={selectedScheduleIds}
                        onToggleGroup={handleToggleGroup}
                        onToggleRow={handleToggleRow}
                        onToggleSchedule={handleToggleSchedule}
                        onAttachManualRate={handleAttachManualRate}
                      />
                    </>
                  )}

                  {/* No rates found for loaded schedules */}
                  {!aggregateLoading && aggregateData && aggregatePivot.rows.length === 0 && (
                    <div className={NOTICE_BOX}>No matching rates found for this route.</div>
                  )}

                  {/* Fallback: show flat schedule table if aggregate fetch failed but we have incoming schedules */}
                  {!aggregateLoading && !aggregateData && incomingSchedules.length > 0 && (
                    <div className="overflow-x-auto rounded-card border border-line-soft">
                      <div className={cn(FALLBACK_GRID, 'border-b border-line-soft bg-canvas text-label font-bold tracking-label text-fg-muted uppercase')}>
                        <div className="px-2.5 py-1.5">Carrier / Vessel</div>
                        <div className="px-2 py-1.5">Route</div>
                        <div className="px-2 py-1.5">ETD</div>
                        <div className="px-2 py-1.5">ETA</div>
                        <div className="px-2 py-1.5">Transit</div>
                        <div className="px-2 py-1.5">Type</div>
                      </div>
                      {incomingSchedules.map(sch => {
                        const fmtDate = (d: string | null) => d ? new Date(d).toLocaleDateString('en-GB', { day: '2-digit', month: 'short' }) : '-'
                        const transitDays = sch.total_duration != null ? `${Math.round(sch.total_duration / 24)}d` : '-'
                        const isDirect = sch.schedule_type?.toUpperCase() === 'DIRECT'
                        return (
                          <div key={sch.schedule_id} className={cn(FALLBACK_GRID, 'items-center border-b border-line-soft text-label text-fg-label last:border-b-0')}>
                            <div className="px-2.5 py-1.5">
                              <div className="font-semibold text-fg">{sch.liner_name || sch.scac || '-'}</div>
                              <div className="text-fg-muted">{sch.vessel_name}{sch.voyage_number ? ` / ${sch.voyage_number}` : ''}</div>
                            </div>
                            <div className="px-2 py-1.5">{sch.origin_unloc} → {sch.destination_unloc}</div>
                            <div className="px-2 py-1.5">{fmtDate(sch.origin_departure_date)}</div>
                            <div className="px-2 py-1.5">{fmtDate(sch.destination_arrival_date)}</div>
                            <div className="px-2 py-1.5">{transitDays}</div>
                            <div className="px-2 py-1.5">
                              <Badge tone={isDirect ? 'success' : 'warning'} className="font-bold">{isDirect ? 'DIRECT' : 'T/S'}</Badge>
                            </div>
                          </div>
                        )
                      })}
                    </div>
                  )}
                </>
              )}

              {/* ---- Notes ---- */}
              {(isProcurement || dbSearched) && (
                <Field label="Notes (optional)">
                  {ids => (
                    <Input {...ids} value={formNote}
                      onChange={e => setFormNote(e.target.value)}
                      placeholder={isProcurement ? 'Any notes for Sales...' : 'Any notes for the next team...'} />
                  )}
                </Field>
              )}

              {/* ---- Footer ---- */}
              <div className="mt-2 flex justify-end gap-2 border-t border-line-soft pt-4">
                {!isProcurement && (
                  <Button
                    className="mr-auto border-primary text-primary"
                    icon={<ChevronRight size={14} aria-hidden="true" />}
                    isPending={submitting}
                    onClick={handleEscalate}
                  >
                    {hasScheduleSelections
                      ? `Request Rates (${selectedScheduleIds.size} schedule${selectedScheduleIds.size !== 1 ? 's' : ''})`
                      : 'Escalate to Procurement'}
                  </Button>
                )}
                <Button onClick={onGoBack}>Back to Workspace</Button>
                {isProcurement && (
                  <Button icon={<Plus size={14} aria-hidden="true" />} onClick={() => setMode('manual-entry')}>
                    Enter Rates Manually
                  </Button>
                )}
                <Button
                  variant="primary"
                  icon={<FileDown size={14} aria-hidden="true" />}
                  disabled={!canReview}
                  onClick={() => setMode('review')}
                >
                  Review &amp; Send
                </Button>
              </div>
            </div>
          </div>
  )
}
