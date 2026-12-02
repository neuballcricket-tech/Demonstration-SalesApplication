import type { ReactNode } from "react"
import { Check, X } from "lucide-react"
import type { WorkspaceItem } from "../types"
import { Button, Field, Textarea } from "../../../ui"
import { labelClass } from "../../../ui/controlStyles"
import { cn } from "../../../../lib/cn"
import { StepHeader, SummaryRow } from "../shared/components"
import { SELECTED_SUCCESS, SELECTED_DANGER, SELECTED_TOGGLE } from "../shared/styles"
import type { StepContext } from "./context"
import { renderInttraBookingForm } from "./InttraBookingForm"

const BOOKING_METHODS = [['manual', 'Manual Booking'], ['inttra', 'INTTRA Booking']] as const

export function renderConfirmLinerBookingStep(stepCtx: StepContext, actionModal: WorkspaceItem): ReactNode {
  const { procBookingTab, setProcBookingTab } = stepCtx
  const { booking: cbBkg } = actionModal.sourceData
  return (
    <div className="flex flex-col gap-4">
      {/* Manual confirmation or an INTTRA booking request */}
      <div role="group" aria-label="Booking method" className="flex gap-2">
        {BOOKING_METHODS.map(([key, label]) => (
          <Button key={key} aria-pressed={procBookingTab === key} className={cn(procBookingTab === key && SELECTED_TOGGLE)}
            onClick={() => setProcBookingTab(key)}>
            {label}
          </Button>
        ))}
      </div>
      {procBookingTab === 'inttra' ? renderInttraBookingForm(stepCtx, cbBkg) : renderManualConfirmation(stepCtx, actionModal)}
    </div>
  )
}

function renderManualConfirmation(stepCtx: StepContext, actionModal: WorkspaceItem): ReactNode {
  const { linerBooked, setLinerBooked, formNote, setFormNote, handleModalSubmit } = stepCtx
  const { booking: cbBkg } = actionModal.sourceData
  return (
    <>
      <div>
        <StepHeader className="mb-px rounded-b-none" title="LINER BOOKING CONFIRMATION" subtitle={`RA# ${cbBkg.voyage_number || '-'}`} />
        {/* Booking summary - read-only */}
        <div className="overflow-hidden rounded-b-card border border-line-soft bg-surface">
          {[
            { label: 'Customer', value: cbBkg.customer_name },
            { label: 'Carrier', value: cbBkg.shipping_line || '-' },
            { label: 'Container', value: `${cbBkg.quantity}x ${cbBkg.container_type}` },
            { label: 'RA Number', value: cbBkg.voyage_number || 'Not assigned' },
            { label: 'Vessel', value: cbBkg.vessel_name || '-' },
            { label: 'Route', value: `${cbBkg.origin} → ${cbBkg.destination}` },
          ].map(({ label, value }) => (
            <SummaryRow key={label} label={label} strong={label === 'RA Number'} className="last:border-b-0">{value}</SummaryRow>
          ))}
        </div>
      </div>
      {/* Booked? toggle */}
      <div className="flex flex-col gap-1">
        <span id="ws-clb-booked-label" className={labelClass}>Was the liner booking confirmed?</span>
        <div role="group" aria-labelledby="ws-clb-booked-label" className="flex gap-2.5">
          {(['yes', 'no'] as const).map(v => (
            <Button key={v} aria-pressed={linerBooked === v}
              className={cn('flex-1', linerBooked === v && (v === 'yes' ? SELECTED_SUCCESS : SELECTED_DANGER))}
              icon={v === 'yes' ? <Check size={14} aria-hidden="true" /> : <X size={14} aria-hidden="true" />}
              onClick={() => setLinerBooked(v)}>
              {v === 'yes' ? 'Yes, booked' : 'No, couldn\'t book'}
            </Button>
          ))}
        </div>
      </div>
      {/* Reason - shown only when No */}
      {linerBooked === 'no' && (
        <Field label="Reason (required)">
          {ids => <Textarea {...ids} rows={3} className="resize-y"
            value={formNote} onChange={e => setFormNote(e.target.value)}
            placeholder="Explain why the booking couldn't be made…" />}
        </Field>
      )}
      {/* Submit */}
      <div className="flex justify-end gap-2.5">
        <Button variant={linerBooked === 'no' ? 'danger' : 'primary'}
          disabled={!linerBooked || (linerBooked === 'no' && !formNote.trim())}
          onClick={handleModalSubmit}>
          {linerBooked === 'no' ? 'Revert to Pending Liner' : 'Confirm Liner Booking'}
        </Button>
      </div>
    </>
  )
}
