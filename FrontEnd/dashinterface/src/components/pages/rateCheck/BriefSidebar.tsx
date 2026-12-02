import { Fragment } from 'react'
import { FileDown, PanelRight, Ship, X } from 'lucide-react'
import { RATE_SOURCE_COLORS } from '../../../types'
import { COLOR } from '../../ui/tokens'
import { Button, Field, Input, Tooltip } from '../../ui'
import { SIDEBAR_HEAD, TYPE_PILL } from './constants'
import { MoneyParts, RemoveButton } from './components'
import { MR_TAB_LABELS, allInLabel, type ManualRateTab } from './manualRate'
import { formatMoney } from '../../../lib/money'
import type { RateCheckRenderContext } from './context'

// The rate brief sidebar of the manual entry screen, or its collapsed "BRIEF" tab.
export function renderBriefSidebar(ctx: RateCheckRenderContext) {
  const {
    setMode, sidebarOpen, setSidebarOpen, selectedIds, manualEntries, formNote, setFormNote, hasDbSelections,
    canReview, removeEntry, displayRates, surchargeTypeNames,
  } = ctx
  return sidebarOpen ? (
              <div className="w-[340px] shrink-0 border-l border-line-soft pl-5 max-[1360px]:mt-5 max-[1360px]:w-full max-[1360px]:border-t max-[1360px]:border-l-0 max-[1360px]:pt-4 max-[1360px]:pl-0">
                <div className="flex h-full flex-col gap-3.5">
                  {/* Sidebar header */}
                  <div className="flex items-center justify-between">
                    <span className="text-body font-bold text-fg">Rate Brief</span>
                    <Tooltip content="Collapse sidebar">
                      <Button variant="ghost" size="sm" className="w-7 px-0" icon={<X size={14} aria-hidden="true" />} aria-label="Collapse sidebar" onClick={() => setSidebarOpen(false)} />
                    </Tooltip>
                  </div>

                  {/* Selected DB Rates */}
                  {hasDbSelections && (
                    <div>
                      <div className={SIDEBAR_HEAD}>Selected DB Rates</div>
                      <div className="flex flex-col gap-1">
                        {displayRates.filter(r => selectedIds.has(r.id)).map(rate => {
                          const badgeColor = RATE_SOURCE_COLORS[rate.source_type] || COLOR.muted
                          return (
                            <div key={rate.id} className="rounded-control border border-line-soft bg-canvas px-2 py-1.5">
                              <div className="flex items-center gap-1.5 text-control font-semibold text-fg">
                                {rate.liner_name || 'N/A'}
                                <span className={TYPE_PILL} style={{ background: `${badgeColor}18`, color: badgeColor, borderColor: `${badgeColor}30` }}>
                                  {rate.source_type}
                                </span>
                              </div>
                              <div className="mt-px text-label text-fg-muted">
                                <span className="whitespace-nowrap">{formatMoney(rate.rate ?? 0, rate.currency)}</span> · {rate.container_type || 'N/A'}
                              </div>
                            </div>
                          )
                        })}
                      </div>
                    </div>
                  )}

                  {/* Added Manual Rates */}
                  {manualEntries.length > 0 && (
                    <div>
                      <div className={SIDEBAR_HEAD}>Added Manual Rates ({manualEntries.length})</div>
                      <div className="flex flex-col gap-1">
                        {manualEntries.map((entry, idx) => {
                          const accent = ({ 'vessel-spot': RATE_SOURCE_COLORS['Spot'], fak: RATE_SOURCE_COLORS['FAK'], special: RATE_SOURCE_COLORS['Special'] } as Record<ManualRateTab, string>)[entry.tab] || COLOR.warning
                          const entrySurNames = surchargeTypeNames(entry)
                          return (
                            <div key={entry.id} className="flex items-center gap-1.5 rounded-control border border-line-soft bg-surface px-2 py-1.5">
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-1.5 text-control font-semibold text-fg">
                                  <span className={TYPE_PILL} style={{ background: `${accent}18`, color: accent, borderColor: `${accent}30` }}>{MR_TAB_LABELS[entry.tab]}</span>
                                  {entry.liner}
                                </div>
                                <div className="mt-px text-label text-fg-muted">
                                  {entry.containers.map((c, ci) => <Fragment key={ci}>{ci > 0 && ', '}{c.containerType}: <MoneyParts label={allInLabel(c, entry.surcharges)} /></Fragment>)}
                                  {' · '}{entry.origin || '?'} → {entry.destination || '?'}
                                  {entry.isCancelled && <span className="ml-1 font-semibold text-danger">CANCELLED</span>}
                                </div>
                                {entrySurNames.length > 0 && (
                                  <div className="mt-px text-label text-fg-muted italic">
                                    Inclusive of {entrySurNames.join(', ')}
                                  </div>
                                )}
                                {entry.scheduleId != null && entry.scheduleSummary && (
                                  <div className="mt-px flex items-center gap-1 text-label text-primary">
                                    <Ship size={12} aria-hidden="true" /> Linked: {entry.scheduleSummary}
                                  </div>
                                )}
                              </div>
                              <RemoveButton size="sm" label={`Remove ${MR_TAB_LABELS[entry.tab]} ${entry.liner}`} onClick={() => removeEntry(idx)} />
                            </div>
                          )
                        })}
                      </div>
                    </div>
                  )}

                  {/* Notes */}
                  <Field label="Notes (optional)">
                    {ids => <Input {...ids} value={formNote} onChange={e => setFormNote(e.target.value)} placeholder="Any notes for Sales..." />}
                  </Field>

                  {/* Review & Send button */}
                  <div className="mt-auto">
                    <Button variant="primary" className="w-full" icon={<FileDown size={14} aria-hidden="true" />} disabled={!canReview} onClick={() => setMode('review')}>
                      Review &amp; Send
                    </Button>
                  </div>
                </div>
              </div>
            ) : (
              <Tooltip content="Show brief">
                <button
                  type="button"
                  aria-label="Show brief"
                  onClick={() => setSidebarOpen(true)}
                  className="ml-3 flex flex-col items-center gap-1 border-0 border-l border-line-soft bg-transparent px-1 py-2 text-label font-semibold text-fg-muted hover:text-primary"
                >
                  <PanelRight size={16} aria-hidden="true" />
                  <span className="[writing-mode:vertical-rl]">BRIEF</span>
                </button>
              </Tooltip>
  )
}
