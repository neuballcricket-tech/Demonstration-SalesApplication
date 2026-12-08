import type { ReactNode } from "react"
import { AlertTriangle, FileText, Copy, ClipboardCheck, Send } from "lucide-react"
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

export function renderPrepareQuotationStep(stepCtx: StepContext, actionModal: WorkspaceItem): ReactNode {
  const {
    selectedRateOptionIds, setSelectedRateOptionIds, bestRateOptionId, setBestRateOptionId, optionOverrides,
    setOptionOverrides, quotationContent, setQuotationContent, quoteCopied, setQuoteCopied, formNote, setFormNote,
    linerList, activeEmployee, handleModalSubmit, finalAmountDraft, setFinalAmountDraft,
  } = stepCtx
  const { inquiry: pqInq, container: pqCont, rateRequest: pqRr } = actionModal.sourceData as {
    inquiry: import('../../../../types').Inquiry; container: import('../../../../types').ContainerLine; rateRequest?: CompletedRateRequest
  }
  // Options without a rate cannot be priced (and Workspace drops options of other container types)
  const pqOptions = pqRr?.options.filter(o => o.rate) ?? []
  const pqDest = pqCont?.destination || pqInq.destination
  const pqContainerLabel = quotationContainerLabel(pqInq, pqCont)
  const pqCommodity = pqCont?.commodityType || pqInq.commodity_type || ''

  const computeFinal = (optId: number, baseRate: number) => {
    const ovr = optionOverrides[optId]
    if (!ovr) return baseRate
    return ovr.isPercentage ? baseRate * (1 + ovr.margin / 100) : baseRate + ovr.margin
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
              const ovr = optionOverrides[opt.option_id] ?? { margin: 0, isPercentage: true, remark: '' }
              const baseRate = r.rate ?? 0
              const currency = r.currency ?? 'USD'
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
              // A disabled button can't be focused or hovered, so it gets no tooltip.
              const markupButton = (
                <Button className={cn('w-8 px-0', ovr.isPercentage ? 'text-primary' : 'text-fg-muted')}
                  onClick={() => setOptionOverrides(prev => ({ ...prev, [opt.option_id]: { ...ovr, isPercentage: !ovr.isPercentage } }))}
                  disabled={!isSelected}>
                  {ovr.isPercentage ? '%' : '$'}
                </Button>
              )

              return (
                <div key={opt.option_id} className={cn(PQ_ROW, !isLast && 'border-b border-line-soft', !isSelected && 'opacity-40', isBest && 'bg-success-bg')}>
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

                  {/* Base rate */}
                  <div className="flex items-center justify-end border-r border-line-soft px-2 py-1.5 text-control font-semibold whitespace-nowrap text-fg">
                    {formatMoney(baseRate, currency)}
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

                        const final = roundMoney(valueAsNumber, currency)
                        const isPercentage = ovr.isPercentage && baseRate !== 0
                        const difference = final - baseRate
                        const margin = isPercentage ? Number((difference / baseRate * 100).toPrecision(14)) : difference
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
              )
            })}
          </div>
        </div>

        {pqOptions.length === 0 && (
          <div className="px-3 py-4 text-center text-control text-fg-muted">
            No rate options match the container types in this inquiry.
          </div>
        )}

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
