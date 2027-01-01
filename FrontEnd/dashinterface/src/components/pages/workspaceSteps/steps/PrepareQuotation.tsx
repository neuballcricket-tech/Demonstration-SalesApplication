import type { ReactNode } from "react"
import { AlertTriangle, FileText, Copy, ClipboardCheck, Send, ChevronDown, Plus, X } from "lucide-react"
import type { CompletedRateRequest } from "../../../../types"
import type { WorkspaceItem } from "../types"
import { generateQuotationPdf, quotationContainerLabel } from "../utils"
import { Button, Checkbox, Input, NumberInput, Textarea, Tooltip } from "../../../ui"
import { labelClass } from "../../../ui/controlStyles"
import { cn } from "../../../../lib/cn"
import { formatMoney, roundMoney } from "../../../../lib/money"
import { StepHeader, SummaryRow } from "../shared/components"
import { PQ_GRID, PQ_ROW } from "../shared/styles"
import type { StepContext } from "./context"

/** Default override shape used when no override exists for an option. */
const DEFAULT_OVR = { margin: 0, isPercentage: true, remark: '', enabledSurchargeIds: [] as number[], additionalCharges: [] as import('../types').AdditionalCharge[] }

export function renderPrepareQuotationStep(stepCtx: StepContext, actionModal: WorkspaceItem): ReactNode {
  const {
    selectedRateOptionIds, setSelectedRateOptionIds, bestRateOptionId, setBestRateOptionId, optionOverrides,
    setOptionOverrides, quotationContent, setQuotationContent, quoteCopied, setQuoteCopied, formNote, setFormNote,
    linerList, activeEmployee, handleModalSubmit, finalAmountDraft, setFinalAmountDraft,
    expandedOptionIds, setExpandedOptionIds, globalAdditionalCharges, setGlobalAdditionalCharges,
  } = stepCtx
  const { inquiry: pqInq, container: pqCont, rateRequest: pqRr } = actionModal.sourceData as {
    inquiry: import('../../../../types').Inquiry; container: import('../../../../types').ContainerLine; rateRequest?: CompletedRateRequest
  }
  // Options without a rate cannot be priced (and Workspace drops options of other container types)
  const pqOptions = pqRr?.options.filter(o => o.rate) ?? []
  // Default currency from the first rate option (used for global additional charges)
  const defaultCurrency = pqOptions[0]?.rate?.currency ?? 'USD'
  const pqDest = pqCont?.destination || pqInq.destination
  const pqContainerLabel = quotationContainerLabel(pqInq, pqCont)
  const pqCommodity = pqCont?.commodityType || pqInq.commodity_type || ''

  // Global additional charges total (applied to every option's final)
  const globalAdditionalTotal = globalAdditionalCharges.reduce((sum, c) => sum + c.amount, 0)

  const computeFinal = (optId: number, baseRate: number) => {
    const ovr = optionOverrides[optId] ?? DEFAULT_OVR
    const opt = pqOptions.find(o => o.option_id === optId)
    const surcharges = opt?.rate?.surcharges ?? []
    const surchargeTotal = surcharges
      .filter(s => ovr.enabledSurchargeIds.includes(s.sur_id))
      .reduce((sum, s) => sum + parseFloat(s.amt), 0)
    const perOptionAdditional = ovr.additionalCharges.reduce((sum, c) => sum + c.amount, 0)
    // Everything goes into subtotal before margin
    const subtotal = baseRate + surchargeTotal + perOptionAdditional + globalAdditionalTotal
    return ovr.isPercentage ? subtotal * (1 + ovr.margin / 100) : subtotal + ovr.margin
  }

  // Check if any selected option has zero or negative margin
  const hasInvalidMargin = pqOptions.some(opt => {
    if (!selectedRateOptionIds.has(opt.option_id)) return false
    const ovr = optionOverrides[opt.option_id]
    if (!ovr) return true // no override means margin=0
    return ovr.margin <= 0
  })

  return (
    <div className="flex flex-col">
      <StepHeader className="mb-px rounded-b-none" title="PREPARE QUOTATION" subtitle="Select rates, set margins, and review before sending" />

      {/* Fields */}
      <div className="overflow-hidden rounded-b-card border border-line-soft bg-surface">
        <SummaryRow label="Customer">{pqInq.customer_name}</SummaryRow>
        <SummaryRow label="Route">{pqInq.origin} → {pqDest}</SummaryRow>
        <SummaryRow label="Cargo">{pqContainerLabel}{pqCommodity ? ` · ${pqCommodity}` : ''}</SummaryRow>

        {/* RATE OPTIONS section divider */}
        <div className="border-b border-line-soft bg-primary-subtle px-3 py-2">
          <span className="text-label font-bold tracking-label text-primary uppercase">RATE OPTIONS</span>
          <span className="ml-2 text-label text-fg-muted">{pqOptions.length} option{pqOptions.length !== 1 ? 's' : ''}</span>
        </div>

        <div className="overflow-x-auto">
          <div className={PQ_GRID}>
            {/* Rate options table header */}
            {pqOptions.length > 0 && (
              <div className={cn(PQ_ROW, 'border-b border-line-soft bg-canvas text-label font-bold text-fg-muted')}>
                <div className="px-1 py-1.5"></div>
                <div className="border-r border-line-soft px-2 py-1.5">LINER / VESSEL</div>
                <div className="border-r border-line-soft px-2 py-1.5 text-center">SCHEDULE</div>
                <div className="border-r border-line-soft px-2 py-1.5 text-center">CONTAINER TYPE</div>
                <div className="border-r border-line-soft px-2 py-1.5 text-right">RATE</div>
                <div className="border-r border-line-soft px-2 py-1.5 text-center">MARGIN</div>
                <div className="border-r border-line-soft px-2 py-1.5 text-right">FINAL</div>
                <div className="px-2 py-1.5">REMARK</div>
              </div>
            )}

            {/* Rate option rows */}
            {pqOptions.map((opt, idx) => {
              const r = opt.rate!
              const cargo = opt.cont_id == null ? undefined : pqInq.containers?.find(line => line.cont_id === opt.cont_id)
              const isSelected = selectedRateOptionIds.has(opt.option_id)
              const isBest = bestRateOptionId === opt.option_id
              const ovr = optionOverrides[opt.option_id] ?? DEFAULT_OVR
              const baseRate = r.rate ?? 0
              const currency = r.currency ?? 'USD'
              const surcharges = r.surcharges ?? []
              const surchargeTotal = surcharges
                .filter(s => ovr.enabledSurchargeIds.includes(s.sur_id))
                .reduce((sum, s) => sum + parseFloat(s.amt), 0)
              const perOptionAdditional = ovr.additionalCharges.reduce((sum, c) => sum + c.amount, 0)
              const subtotal = baseRate + surchargeTotal + perOptionAdditional + globalAdditionalTotal
              const finalAmt = computeFinal(opt.option_id, baseRate)
              const linerName = r.lin_id ? (linerList.find(l => l.lin_id === r.lin_id)?.name ?? `Liner #${r.lin_id}`) : opt.rate_type.replace(/_/g, ' ')
              const typeLabel = opt.rate_type.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase())
              const isLast = idx === pqOptions.length - 1
              const fmtShort = (d: string | null | undefined) => d ? new Date(d).toLocaleDateString('en-GB', { day: '2-digit', month: 'short' }) : null
              const vesselLabel = opt.vessel_name || r.vessel_name || null
              const voyageLabel = opt.voyage_number || null
              const optionName = `${linerName}${vesselLabel ? ` ${vesselLabel}` : ''}${voyageLabel ? ` / ${voyageLabel}` : ''}`
              const marginInvalid = isSelected && ovr.margin <= 0
              const markupLabel = ovr.isPercentage ? 'Percentage markup' : 'Flat amount markup'
              const isExpanded = expandedOptionIds.has(opt.option_id)
              const hasSurcharges = surcharges.length > 0
              const hasExpandableContent = hasSurcharges || isSelected
              // A disabled button can't be focused or hovered, so it gets no tooltip.
              const markupButton = (
                <Button className={cn('w-8 px-0', ovr.isPercentage ? 'text-primary' : 'text-fg-muted')}
                  onClick={() => setOptionOverrides(prev => ({ ...prev, [opt.option_id]: { ...ovr, isPercentage: !ovr.isPercentage } }))}
                  disabled={!isSelected}>
                  {ovr.isPercentage ? '%' : '$'}
                </Button>
              )

              const toggleExpand = () => setExpandedOptionIds(prev => {
                const next = new Set(prev)
                if (next.has(opt.option_id)) next.delete(opt.option_id)
                else next.add(opt.option_id)
                return next
              })

              return (
                <div key={opt.option_id} className="col-span-full contents">
                  <div className={cn(PQ_ROW, !isLast && !isExpanded && 'border-b border-line-soft', !isSelected && 'opacity-40', isBest && 'bg-success-bg')}>
                    {/* Checkbox + best star */}
                    <div className="flex items-center justify-center gap-1 px-1 py-1.5">
                      <Checkbox checked={isSelected} aria-label={`Include ${optionName}`}
                        onChange={() => {
                          setSelectedRateOptionIds(prev => {
                            const next = new Set(prev)
                            if (next.has(opt.option_id)) next.delete(opt.option_id)
                            else next.add(opt.option_id)
                            return next
                          })
                        }}
                      />
                      <Tooltip content={isBest ? 'Best rate' : 'Mark as best'}>
                        <button type="button" aria-label={`Best rate: ${optionName}`} aria-pressed={isBest}
                          onClick={() => setBestRateOptionId(isBest ? null : opt.option_id)}
                          className={cn('border-none bg-transparent p-0 text-body leading-none', isBest ? 'text-warning' : 'text-fg-muted')}>
                          {isBest ? '★' : '☆'}
                        </button>
                      </Tooltip>
                    </div>

                    {/* Liner / Vessel info */}
                    <div className="flex flex-col justify-center gap-px border-r border-line-soft px-2 py-1.5">
                      <span className="text-control font-semibold text-fg">{linerName}</span>
                      {vesselLabel && <span className="text-label text-fg-label">{vesselLabel}{voyageLabel ? ` / ${voyageLabel}` : ''}</span>}
                      <span className="text-label text-fg-muted">{typeLabel}{opt.service_name ? ` · ${opt.service_name}` : ''}</span>
                    </div>

                    {/* Schedule - ETD / ETA / Cutoff */}
                    <div className="flex flex-col justify-center gap-px border-r border-line-soft px-2 py-1.5 text-label">
                      {(opt.etd_pol || opt.eta_pod) ? (<>
                        {opt.etd_pol && <div className="text-fg-label">ETD {fmtShort(opt.etd_pol)}</div>}
                        {opt.eta_pod && <div className="text-fg-label">ETA {fmtShort(opt.eta_pod)}</div>}
                        {opt.bk_cutoff && <div className="text-warning">Cut {fmtShort(opt.bk_cutoff)}</div>}
                      </>) : (
                        <span className="text-fg-muted">{r.transit ? `${r.transit}d transit` : '-'}</span>
                      )}
                    </div>

                    {/* Container type */}
                    <div className="flex flex-col items-center justify-center border-r border-line-soft px-2 py-1.5 text-control text-fg">
                      {cargo?.containerType || r.container_type || '-'}
                      {cargo?.commodityType && <span className="block text-label text-fg-muted">{cargo.commodityType}</span>}
                    </div>

                    {/* Base rate + surcharge indicator */}
                    <div className="flex flex-col items-end justify-center border-r border-line-soft px-2 py-1.5">
                      <span className="text-control font-semibold whitespace-nowrap text-fg">{formatMoney(baseRate, currency)}</span>
                      {hasSurcharges && (
                        <button type="button" onClick={toggleExpand}
                          className="mt-0.5 flex items-center gap-0.5 border-none bg-transparent p-0 text-label text-primary hover:underline">
                          <ChevronDown size={10} className={cn('transition-transform', !isExpanded && '-rotate-90')} />
                          {surcharges.length} surcharge{surcharges.length !== 1 ? 's' : ''}
                        </button>
                      )}
                    </div>

                    {/* Margin input + toggle */}
                    <div className="flex items-center gap-1 border-r border-line-soft px-1 py-1">
                      <NumberInput step="any" aria-label={`Margin: ${optionName}`}
                        className={cn('w-12 text-right', marginInvalid && 'bg-danger-bg')}
                        aria-invalid={marginInvalid || undefined}
                        value={ovr.margin}
                        onChange={e => {
                          const val = parseFloat(e.target.value) || 0
                          setOptionOverrides(prev => ({ ...prev, [opt.option_id]: { ...ovr, margin: val } }))
                        }}
                        disabled={!isSelected}
                      />
                      {isSelected ? <Tooltip content={markupLabel}>{markupButton}</Tooltip> : markupButton}
                    </div>

                    {/* Final amount - typing it sets the margin that gives this amount */}
                    <div className="flex items-center border-r border-line-soft px-1 py-1">
                      <NumberInput step="0.01" aria-label={`Final amount: ${optionName}`}
                        className={cn('text-right font-bold', isBest ? 'text-success' : 'text-fg')}
                        value={finalAmountDraft?.optionId === opt.option_id ? finalAmountDraft.value : roundMoney(finalAmt, currency)}
                        onChange={e => {
                          const { value, valueAsNumber } = e.currentTarget
                          setFinalAmountDraft({ optionId: opt.option_id, value })
                          if (!Number.isFinite(valueAsNumber)) return

                          const typedFinal = roundMoney(valueAsNumber, currency)
                          // Reverse margin from subtotal (subtotal already includes all charges)
                          const isPercentage = ovr.isPercentage && subtotal !== 0
                          const margin = isPercentage
                            ? Number(((typedFinal / subtotal - 1) * 100).toPrecision(14))
                            : typedFinal - subtotal
                          setOptionOverrides(prev => ({ ...prev, [opt.option_id]: { ...ovr, margin, isPercentage } }))
                        }}
                        onBlur={() => setFinalAmountDraft(null)}
                        disabled={!isSelected}
                      />
                    </div>

                    {/* Remark input */}
                    <div className="flex items-center px-2 py-1">
                      <Input aria-label={`Remark: ${optionName}`}
                        value={ovr.remark}
                        onChange={e => setOptionOverrides(prev => ({ ...prev, [opt.option_id]: { ...ovr, remark: e.target.value } }))}
                        placeholder="Add remark…"
                        disabled={!isSelected}
                      />
                    </div>
                  </div>

                  {/* Expandable surcharge + additional charges panel */}
                  {isExpanded && isSelected && hasExpandableContent && (
                    <div className={cn('col-span-full border-b border-line-soft bg-canvas px-4 py-2.5', !isLast && 'border-b')}>
                      {/* Surcharges */}
                      {hasSurcharges && (
                        <div className="mb-2">
                          <div className="mb-1 text-label font-bold tracking-label text-fg-muted uppercase">Surcharges</div>
                          <div className="flex flex-col gap-1">
                            {surcharges.map(sur => {
                              const isEnabled = ovr.enabledSurchargeIds.includes(sur.sur_id)
                              return (
                                <div key={sur.sur_id} className="flex items-center gap-3 text-control">
                                  <Checkbox checked={isEnabled} aria-label={`Include ${sur.type} surcharge`}
                                    onChange={() => {
                                      setOptionOverrides(prev => {
                                        const current = prev[opt.option_id] ?? ovr
                                        const ids = isEnabled
                                          ? current.enabledSurchargeIds.filter(id => id !== sur.sur_id)
                                          : [...current.enabledSurchargeIds, sur.sur_id]
                                        return { ...prev, [opt.option_id]: { ...current, enabledSurchargeIds: ids } }
                                      })
                                    }} />
                                  <span className="w-12 font-semibold text-fg">{sur.type}</span>
                                  <span className="w-24 text-right font-mono text-fg whitespace-nowrap">{formatMoney(parseFloat(sur.amt), sur.currency)}</span>
                                  {sur.remark && <span className="text-label text-fg-muted">{sur.remark}</span>}
                                </div>
                              )
                            })}
                          </div>
                          {/* Subtotal line */}
                          <div className="mt-1.5 flex items-center gap-2 border-t border-line-soft pt-1.5 text-control">
                            <span className="text-fg-muted">Subtotal:</span>
                            <span className="font-semibold text-fg">{formatMoney(subtotal, currency)}</span>
                            {surchargeTotal > 0 && (
                              <span className="text-label text-fg-muted">(base {formatMoney(baseRate, currency)} + surcharges {formatMoney(surchargeTotal, currency)})</span>
                            )}
                          </div>
                        </div>
                      )}

                      {/* Per-option additional charges */}
                      <div className={cn(hasSurcharges && 'mt-2 border-t border-line-soft pt-2')}>
                        <div className="mb-1 text-label font-bold tracking-label text-fg-muted uppercase">Additional Charges (this option)</div>
                        {ovr.additionalCharges.map(charge => (
                          <div key={charge.id} className="mt-1 flex items-center gap-2">
                            <Input className="w-32" aria-label="Charge name" value={charge.name} placeholder="Name"
                              onChange={e => setOptionOverrides(prev => ({
                                ...prev,
                                [opt.option_id]: {
                                  ...prev[opt.option_id],
                                  additionalCharges: prev[opt.option_id].additionalCharges.map(
                                    c => c.id === charge.id ? { ...c, name: e.target.value } : c,
                                  ),
                                },
                              }))} />
                            <span className="text-label font-semibold text-fg-muted">{currency}</span>
                            <NumberInput step="0.01" className="w-24 text-right" aria-label="Charge amount" value={charge.amount}
                              onChange={e => setOptionOverrides(prev => ({
                                ...prev,
                                [opt.option_id]: {
                                  ...prev[opt.option_id],
                                  additionalCharges: prev[opt.option_id].additionalCharges.map(
                                    c => c.id === charge.id ? { ...c, amount: parseFloat(e.target.value) || 0 } : c,
                                  ),
                                },
                              }))} />
                            <Input className="flex-1" aria-label="Charge remark" value={charge.remark} placeholder="Remark"
                              onChange={e => setOptionOverrides(prev => ({
                                ...prev,
                                [opt.option_id]: {
                                  ...prev[opt.option_id],
                                  additionalCharges: prev[opt.option_id].additionalCharges.map(
                                    c => c.id === charge.id ? { ...c, remark: e.target.value } : c,
                                  ),
                                },
                              }))} />
                            <Button size="sm" variant="ghost" aria-label="Remove charge"
                              onClick={() => setOptionOverrides(prev => ({
                                ...prev,
                                [opt.option_id]: {
                                  ...prev[opt.option_id],
                                  additionalCharges: prev[opt.option_id].additionalCharges.filter(c => c.id !== charge.id),
                                },
                              }))}>
                              <X size={12} />
                            </Button>
                          </div>
                        ))}
                        <Button size="sm" className="mt-1.5" icon={<Plus size={12} />}
                          onClick={() => setOptionOverrides(prev => ({
                            ...prev,
                            [opt.option_id]: {
                              ...prev[opt.option_id],
                              additionalCharges: [
                                ...prev[opt.option_id].additionalCharges,
                                { id: crypto.randomUUID(), name: '', amount: 0, currency, remark: '' },
                              ],
                            },
                          }))}>
                          Add charge
                        </Button>
                      </div>
                    </div>
                  )}

                  {/* Expand trigger for options without surcharges (to access per-option additional charges) */}
                  {!hasSurcharges && isSelected && !isExpanded && (
                    <div className={cn('col-span-full border-b border-line-soft bg-canvas px-4 py-1', isLast && 'border-b-0')}>
                      <button type="button" onClick={toggleExpand}
                        className="flex items-center gap-1 border-none bg-transparent p-0 text-label text-primary hover:underline">
                        <Plus size={10} />
                        Additional charges
                      </button>
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        </div>

        {pqOptions.length === 0 && (
          <div className="px-3 py-4 text-center text-control text-fg-muted">
            No rate options match the container types in this inquiry.
          </div>
        )}

        {/* GLOBAL ADDITIONAL CHARGES section */}
        <div className="border-b border-line-soft bg-primary-subtle px-3 py-2 flex items-center justify-between">
          <span className="text-label font-bold tracking-label text-primary uppercase">ADDITIONAL CHARGES</span>
          <span className="text-label text-fg-muted">Applied to all options</span>
        </div>
        <div className="border-b border-line-soft px-3 py-2 flex flex-col gap-1.5">
          {globalAdditionalCharges.map(charge => (
            <div key={charge.id} className="flex items-center gap-2">
              <Input className="w-40" aria-label="Global charge name" value={charge.name} placeholder="Name"
                onChange={e => setGlobalAdditionalCharges(prev =>
                  prev.map(c => c.id === charge.id ? { ...c, name: e.target.value } : c),
                )} />
              <span className="text-label font-semibold text-fg-muted">{charge.currency}</span>
              <NumberInput step="0.01" className="w-28 text-right" aria-label="Global charge amount" value={charge.amount}
                onChange={e => setGlobalAdditionalCharges(prev =>
                  prev.map(c => c.id === charge.id ? { ...c, amount: parseFloat(e.target.value) || 0 } : c),
                )} />
              <Input className="flex-1" aria-label="Global charge remark" value={charge.remark} placeholder="Remark"
                onChange={e => setGlobalAdditionalCharges(prev =>
                  prev.map(c => c.id === charge.id ? { ...c, remark: e.target.value } : c),
                )} />
              <Button size="sm" variant="ghost" aria-label="Remove global charge"
                onClick={() => setGlobalAdditionalCharges(prev => prev.filter(c => c.id !== charge.id))}>
                <X size={12} />
              </Button>
            </div>
          ))}
          <Button size="sm" icon={<Plus size={12} />}
            onClick={() => setGlobalAdditionalCharges(prev => [
              ...prev,
              { id: crypto.randomUUID(), name: '', amount: 0, currency: defaultCurrency, remark: '' },
            ])}>
            Add global charge
          </Button>
        </div>

        {/* QUOTATION DOCUMENT section divider */}
        <div className="border-b border-line-soft bg-primary-subtle px-3 py-2">
          <span id="ws-pq-document-label" className="text-label font-bold tracking-label text-primary uppercase">QUOTATION DOCUMENT</span>
        </div>

        {/* Quotation textarea */}
        <div className="border-b border-line-soft px-2.5 py-2">
          <Textarea aria-labelledby="ws-pq-document-label"
            className="min-h-[140px] resize-y font-mono text-label"
            value={quotationContent}
            onChange={e => { setQuotationContent(e.target.value); setQuoteCopied(false) }}
          />
          <div className="mt-1 flex justify-end gap-2">
            <Button size="sm" icon={<FileText size={14} aria-hidden="true" />}
              onClick={() => generateQuotationPdf(
                pqInq,
                pqCont,
                pqOptions,
                selectedRateOptionIds,
                bestRateOptionId,
                optionOverrides,
                linerList,
                activeEmployee.name,
                computeFinal,
              )}>
              Download PDF
            </Button>
            <Button size="sm" className={cn(quoteCopied && 'text-success')}
              icon={quoteCopied ? <ClipboardCheck size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
              onClick={() => { navigator.clipboard.writeText(quotationContent); setQuoteCopied(true) }}>
              {quoteCopied ? 'Copied' : 'Copy to Clipboard'}
            </Button>
          </div>
        </div>

        {/* Notes row */}
        <div className="grid grid-cols-[140px_1fr]">
          <label htmlFor="ws-pq-notes" className={cn(labelClass, 'flex items-center border-r border-line-soft bg-canvas px-3 py-2')}>Notes</label>
          <div className="px-2 py-1">
            <Input id="ws-pq-notes" value={formNote} onChange={e => setFormNote(e.target.value)} placeholder="Internal notes (optional)" />
          </div>
        </div>
      </div>

      {/* Margin warning */}
      {hasInvalidMargin && selectedRateOptionIds.size > 0 && (
        <div className="mt-3 flex items-center gap-2 rounded-card border border-danger-line bg-danger-bg px-3.5 py-2 text-control text-danger">
          <AlertTriangle size={14} className="shrink-0" aria-hidden="true" />
          <span>One or more selected options have a <strong>zero or negative margin</strong>. Special permission is required to proceed with non-positive margins.</span>
        </div>
      )}

      {/* Submit */}
      <div className="mt-5 flex justify-end gap-2.5">
        <Button variant="primary" icon={<Send size={14} aria-hidden="true" />}
          disabled={!pqOptions.some(opt => selectedRateOptionIds.has(opt.option_id)) || hasInvalidMargin}
          onClick={handleModalSubmit}>
          Save Quotation
        </Button>
      </div>
    </div>
  )
}
