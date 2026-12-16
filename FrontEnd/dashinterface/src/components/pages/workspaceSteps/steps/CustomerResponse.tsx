import type { ReactNode } from "react"
import { Check, X, Loader2, MessageSquare } from "lucide-react"
import type { WorkspaceItem } from "../types"
import { Button, Field, Input } from "../../../ui"
import { labelClass } from "../../../ui/controlStyles"
import { cn } from "../../../../lib/cn"
import { StepHeader, ContextCard } from "../shared/components"
import { SELECTED_SUCCESS, SELECTED_DANGER } from "../shared/styles"
import type { StepContext } from "./context"

import { QuotationResponseOptions } from '../QuotationResponseOptions'
import { buildAcceptedOptions } from '../quotationAcceptance'

export function renderCustomerResponseStep(stepCtx: StepContext, actionModal: WorkspaceItem): ReactNode {
  const {
    customerDecision, setCustomerDecision, quotationOptions, quotationOptionsLoading, acceptedOptionIds,
    setAcceptedOptionIds, linerList, formNote, setFormNote, handleModalSubmit,
  } = stepCtx
  const ctx = actionModal.previousContext
  const crDisabled = customerDecision === 'accepted' && (quotationOptionsLoading || !buildAcceptedOptions(quotationOptions, acceptedOptionIds))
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
          <span id="ws-cr-option-label" className={labelClass}>Accepted option for each container</span>
          {quotationOptions.some(option => !option.cont_id) && (
            <p role="alert">Some quotation options are missing container details.</p>
          )}
          {quotationOptionsLoading ? (
            <div role="status" className="flex items-center gap-1.5 py-2 text-control text-fg-muted">
              <Loader2 size={14} className="animate-spin" aria-hidden="true" /> Loading options…
            </div>
          ) : quotationOptions.length === 0 ? (
            <div className="py-2 text-control text-fg-muted">
              No options found for this quotation.
            </div>
          ) : (
            <QuotationResponseOptions options={quotationOptions} liners={linerList} selected={acceptedOptionIds}
              onSelect={(containerId, optionId) => setAcceptedOptionIds(prev => ({ ...prev, [containerId]: optionId }))} />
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
