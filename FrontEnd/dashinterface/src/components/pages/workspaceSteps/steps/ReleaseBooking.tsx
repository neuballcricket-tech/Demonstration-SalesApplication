import type { ReactNode } from "react"
import { FileText, Mail, MessageCircle, Copy, Send } from "lucide-react"
import type { Booking } from "../../../../types"
import type { WorkspaceItem } from "../types"
import { openMailto } from "../utils"
import { Button, Field, Input, Textarea, Tooltip } from "../../../ui"
import { cn } from "../../../../lib/cn"
import { StepHeader, SummaryRow, SendMethodToggle, ConfirmCheck, DraftPanel } from "../shared/components"
import type { StepContext } from "./context"

export function renderReleaseBookingStep(stepCtx: StepContext, actionModal: WorkspaceItem): ReactNode {
  const {
    sendMethod, setSendMethod, waConfirmed, setWaConfirmed, emailConfirmed, setEmailConfirmed, draftCollapsed,
    setDraftCollapsed, customerContactEmail, setCustomerContactEmail, customerContactPhone, setCustomerContactPhone,
    releasePhase, setReleasePhase, releaseDraft, setReleaseDraft, mkReleaseOrderDraft, formNote, setFormNote,
    handleModalSubmit,
  } = stepCtx
  const rbkg = actionModal.sourceData.booking as Booking
  const ro = rbkg.release_order_fields
  const roRow = (label: string, value: string | undefined) =>
    value ? <SummaryRow key={label} label={label} strong={false} className="grid-cols-[160px_1fr]">{value}</SummaryRow> : null
  const roGroup = (title: string) => (
    <div className="border-b border-line-soft px-3 py-1.5 text-label font-bold tracking-label text-fg-muted uppercase">{title}</div>
  )
  const switchMethod = (m: 'email' | 'whatsapp') => {
    setSendMethod(m)
    setReleaseDraft(mkReleaseOrderDraft(rbkg, m))
    setWaConfirmed(false)
    setEmailConfirmed(false)
  }
  const canSend = sendMethod === 'email'
    ? customerContactEmail.includes('@') && releaseDraft.trim() && emailConfirmed
    : waConfirmed && releaseDraft.trim()
  const draftTitle = sendMethod === 'email' ? 'Email Draft' : 'WhatsApp Message'

  return (
    <div className="flex flex-col gap-4">

      {/* ═══════ PHASE 1: REVIEW RELEASE ORDER ═══════ */}
      {releasePhase === 'review' && (
        <>
          <StepHeader icon={<FileText size={14} aria-hidden="true" />} title="RELEASE ORDER - REVIEW" subtitle="Step 1 of 2" />

          {/* Booking summary */}
          <div className="rounded-card border border-line-soft bg-primary-subtle px-3.5 py-2.5 text-control text-fg">
            <strong>{rbkg.customer_name}</strong> - {rbkg.origin} → {rbkg.destination}
            <div className="mt-0.5 text-fg-muted">
              {rbkg.container_summary ?? `${rbkg.quantity}x ${rbkg.container_type}`} · {rbkg.shipping_line || 'No liner'} · {rbkg.vessel_name || 'No vessel'} / {rbkg.voyage_number || '-'}
            </div>
          </div>

          {/* Release Order details */}
          {ro ? (
            <div className="overflow-hidden rounded-card border border-line-soft bg-surface">
              {/* RO header */}
              <div className="flex items-center justify-between border-b border-line-soft bg-primary-subtle px-3 py-2 text-label">
                <span className="font-bold tracking-label text-primary uppercase">Release Order Details</span>
                <span className="font-mono font-semibold text-primary">{ro.reference_nbr}</span>
              </div>

              {/* Liner Reference section */}
              {roGroup('Liner Reference')}
              {roRow('Reference No.',  ro.reference_nbr)}
              {roRow('Pick Up Date',   ro.pickup_empty_date)}
              {roRow('Valid Until',    ro.validity_expiration_date)}

              {/* Depot section */}
              {roGroup('Pick Up Depot')}
              {roRow('Depot Name',     ro.pickup_depot)}
              {roRow('Depot Address',  ro.pickup_depot_address)}

              {/* Routing section */}
              {roGroup('Routing & Schedule')}
              {roRow('Booking Client', rbkg.customer_name)}
              {roRow('Port of Loading', rbkg.origin)}
              {ro.next_port_of_discharge ? roRow('Next Port', ro.next_port_of_discharge) : null}
              {roRow('Port of Discharge', rbkg.destination)}
              {roRow('Vessel',         rbkg.vessel_name)}
              {roRow('Voyage',         rbkg.voyage_number)}
              {roRow('Cut-Off',        ro.cut_off_date)}
              {roRow('ETD',            ro.etd)}
              {roRow('ETA',            ro.eta)}

              {/* Cargo section */}
              {roGroup('Cargo & Container')}
              {roRow('Container',      rbkg.container_summary ?? `${rbkg.quantity}x ${rbkg.container_type}`)}
              {roRow('Cargo',          ro.cargo_description)}
              {roRow('Weight',         ro.cargo_weight ? `${ro.cargo_weight} kg` : undefined)}
              {ro.transport_mode ? roRow('Transport Mode', ro.transport_mode) : null}
              {ro.transport_carrier ? roRow('Transport Carrier', ro.transport_carrier) : null}
            </div>
          ) : (
            <div className="rounded-card border border-danger-line bg-danger-bg px-3.5 py-5 text-center">
              <div className="mb-1 text-control font-semibold text-danger">No Release Order Attached</div>
              <div className="text-label text-fg-muted">Procurement has not yet attached a release order to this booking.</div>
            </div>
          )}

          {/* Action buttons */}
          <div className="flex gap-2.5 pt-1">
            <Button variant="primary" className="flex-1" disabled={!ro} icon={<Send size={14} aria-hidden="true" />}
              onClick={() => setReleasePhase('send')}>
              Proceed to Release
            </Button>
          </div>
        </>
      )}

      {/* ═══════ PHASE 2: SEND TO CUSTOMER ═══════ */}
      {releasePhase === 'send' && (
        <>
          <StepHeader icon={<Send size={14} aria-hidden="true" />} title="RELEASE TO CUSTOMER" subtitle="Step 2 of 2" />

          {/* Back to review link */}
          <button type="button" onClick={() => setReleasePhase('review')}
            className="self-start border-none bg-transparent p-0 text-label font-semibold text-primary hover:underline">
            ← Back to Release Order Review
          </button>

          {/* Compact RO reference */}
          {ro && (
            <div className="flex items-center justify-between rounded-card border border-line-soft bg-primary-subtle px-3 py-2 text-label text-fg">
              <span><strong className="text-primary">R/O:</strong> {ro.reference_nbr} · {rbkg.customer_name}</span>
              <span className="text-fg-muted">{rbkg.origin} → {rbkg.destination}</span>
            </div>
          )}

          {/* Send method */}
          <SendMethodToggle id="ws-rb-method-label" label="Send via" value={sendMethod} onSelect={switchMethod} />

          {/* Contact input */}
          {sendMethod === 'email' && (
            <Field label="Customer Email" required>
              {ids => <Input {...ids} type="email"
                value={customerContactEmail} onChange={e => setCustomerContactEmail(e.target.value)}
                placeholder="customer@example.com" />}
            </Field>
          )}
          {sendMethod === 'whatsapp' && (
            <Field label="Customer WhatsApp Number">
              {ids => <Input {...ids}
                value={customerContactPhone} onChange={e => setCustomerContactPhone(e.target.value)}
                placeholder="+94 7X XXX XXXX" />}
            </Field>
          )}

          {/* Open in Outlook + confirmation (email) */}
          {sendMethod === 'email' && customerContactEmail.includes('@') && (
            <>
              <Button variant="primary" className="w-full justify-start" icon={<Mail size={14} aria-hidden="true" />}
                onClick={() => openMailto(customerContactEmail, `Release Order - ${rbkg.id} - ${rbkg.customer_name}`, releaseDraft)}>
                Open in Outlook
              </Button>
              <ConfirmCheck tone="info" checked={emailConfirmed} onChange={setEmailConfirmed}
                hint='Click "Open in Outlook" above, send the email, then check this box.'>
                I confirm that I have sent this release order to the customer via email.
              </ConfirmCheck>
            </>
          )}

          {/* Draft message - collapsible */}
          <DraftPanel title={draftTitle} collapsed={draftCollapsed} onToggle={() => setDraftCollapsed(c => !c)}
            action={
              <Tooltip content="Copy to clipboard">
                <Button variant="ghost" size="sm" icon={<Copy size={12} aria-hidden="true" />}
                  onClick={() => navigator.clipboard.writeText(releaseDraft)}>
                  Copy
                </Button>
              </Tooltip>
            }>
            <Textarea aria-label={draftTitle}
              rows={sendMethod === 'email' ? 14 : 12}
              className={cn('resize-y text-label leading-relaxed', sendMethod === 'email' && 'font-mono')}
              value={releaseDraft}
              onChange={e => setReleaseDraft(e.target.value)} />
          </DraftPanel>

          {/* WhatsApp manual confirm */}
          {sendMethod === 'whatsapp' && (
            <ConfirmCheck tone="success" checked={waConfirmed} onChange={setWaConfirmed}
              hint="Copy the message above and paste it into WhatsApp, then check this box.">
              I confirm I have sent the release order to the customer via WhatsApp.
            </ConfirmCheck>
          )}

          {/* Optional notes */}
          <Field label="Internal Note (optional)">
            {ids => <Input {...ids} value={formNote}
              onChange={e => setFormNote(e.target.value)}
              placeholder="Collection instructions, remarks, etc." />}
          </Field>

          {/* Submit */}
          <div className="flex justify-end">
            <Button variant="primary" disabled={!canSend}
              icon={sendMethod === 'email' ? <Mail size={14} aria-hidden="true" /> : <MessageCircle size={14} aria-hidden="true" />}
              onClick={handleModalSubmit}>
              {sendMethod === 'email' ? 'Send Release Order via Email' : 'Confirm WhatsApp Sent'}
            </Button>
          </div>
        </>
      )}
    </div>
  )
}
