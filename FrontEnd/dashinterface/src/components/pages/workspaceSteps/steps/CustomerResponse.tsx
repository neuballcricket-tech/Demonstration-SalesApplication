import type { ReactNode } from "react"
import { Check, X, Loader2, MessageSquare } from "lucide-react"
import type { WorkspaceItem } from "../types"
import { Button, Field, Input } from "../../../ui"
import { labelClass } from "../../../ui/controlStyles"
import { cn } from "../../../../lib/cn"
import { StepHeader, ContextCard } from "../shared/components"
import { SELECTED_SUCCESS, SELECTED_DANGER } from "../shared/styles"
import type { StepContext } from "./context"

export function renderCustomerResponseStep(stepCtx: StepContext, actionModal: WorkspaceItem): ReactNode {
  const {
    customerDecision, setCustomerDecision, quotationOptions, quotationOptionsLoading, selectedOptionRateId,
    setSelectedOptionRateId, formNote, setFormNote, handleModalSubmit,
  } = stepCtx
  const ctx = actionModal.previousContext
  const crDisabled = customerDecision === 'accepted' && quotationOptions.length > 0 && selectedOptionRateId == null
  return (
    <div className="flex flex-col gap-3">
      <StepHeader icon={<MessageSquare size={14} aria-hidden="true" />} title="RECORD CUSTOMER RESPONSE" />

      {/* Previous context */}
      {ctx && <ContextCard ctx={ctx} />}

      {/* Customer Decision */}
      <div className="flex flex-col gap-1">
        <span id="ws-cr-decision-label" className={labelClass}>Customer Decision</span>
        <div role="group" aria-labelledby="ws-cr-decision-label" className="flex gap-2">
          <Button aria-pressed={customerDecision === 'accepted'} className={cn(customerDecision === 'accepted' && SELECTED_SUCCESS)}
            icon={<Check size={14} aria-hidden="true" />}
            onClick={() => setCustomerDecision('accepted')}>
            Accepted
          </Button>
          <Button aria-pressed={customerDecision === 'rejected'} className={cn(customerDecision === 'rejected' && SELECTED_DANGER)}
            icon={<X size={14} aria-hidden="true" />}
            onClick={() => setCustomerDecision('rejected')}>
            Rejected
          </Button>
        </div>
      </div>

      {/* Quotation option selection - shown only when accepted */}
      {customerDecision === 'accepted' && (
        <div className="flex flex-col gap-1">
          <span id="ws-cr-option-label" className={labelClass}>Accepted Option</span>
          {quotationOptionsLoading ? (
            <div role="status" className="flex items-center gap-1.5 py-2 text-control text-fg-muted">
              <Loader2 size={14} className="animate-spin" aria-hidden="true" /> Loading options…
            </div>
          ) : quotationOptions.length === 0 ? (
            <div className="py-2 text-control text-fg-muted">
              No options found for this quotation.
            </div>
          ) : (
            <div role="group" aria-labelledby="ws-cr-option-label" className="flex flex-col gap-1.5">
              {quotationOptions.map(opt => {
                const isSelected = selectedOptionRateId === opt.rate_id
                return (
                  <button
                    key={opt.option_id}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => setSelectedOptionRateId(opt.rate_id)}
                    className={cn(
                      'flex w-full items-center gap-2.5 rounded-card border px-3 py-2.5 text-left text-control',
                      isSelected ? 'border-primary bg-primary-subtle' : 'border-line bg-surface hover:bg-surface-hover',
                    )}
                  >
                    <span aria-hidden="true" className={cn('size-4 shrink-0 rounded-full bg-surface', isSelected ? 'border-4 border-primary' : 'border-2 border-line')} />
                    <span className="min-w-0 flex-1">
                      <span className="block font-semibold text-fg">
                        {opt.vessel ? `${opt.vessel}${opt.voyage ? ` / ${opt.voyage}` : ''}` : `Option ${opt.option_id}`}
                      </span>
                      <span className="mt-0.5 block text-label text-fg-label">
                        {opt.option_currency ?? 'USD'} {opt.final_amt != null ? Number(opt.final_amt).toLocaleString(undefined, { minimumFractionDigits: 2 }) : opt.amt != null ? Number(opt.amt).toLocaleString(undefined, { minimumFractionDigits: 2 }) : '-'}
                        {opt.rate_id != null && <span className="ml-2 text-fg-muted">Rate #{opt.rate_id}</span>}
                      </span>
                    </span>
                    {isSelected && <Check size={14} className="shrink-0 text-primary" aria-hidden="true" />}
                  </button>
                )
              })}
            </div>
          )}
        </div>
      )}

      {/* Notes */}
      <Field label={`${customerDecision === 'rejected' ? 'Rejection Reason' : 'Notes'} (optional)`}>
        {ids => <Input {...ids} value={formNote}
          onChange={e => setFormNote(e.target.value)}
          placeholder={customerDecision === 'rejected' ? 'Reason for rejection...' : 'Any follow-up notes...'} />}
      </Field>

      {/* Submit button */}
      <div className="flex justify-end pt-1">
        <Button variant={customerDecision === 'accepted' ? 'primary' : 'danger'}
          disabled={crDisabled}
          icon={customerDecision === 'accepted' ? <Check size={14} aria-hidden="true" /> : <X size={14} aria-hidden="true" />}
          onClick={handleModalSubmit}>
          {customerDecision === 'accepted'
            ? 'Customer Accepted - Proceed to Booking'
            : 'Customer Rejected - Close Inquiry'}
        </Button>
      </div>
    </div>
  )
}
