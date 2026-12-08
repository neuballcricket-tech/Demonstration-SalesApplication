import type { ReactNode } from "react"
import { AlertTriangle, Mail, MessageCircle } from "lucide-react"
import { daysUntil, type Booking } from "../../../../types"
import type { WorkspaceItem } from "../types"
import { openMailto } from "../utils"
import { Badge, Button, Field, Input } from "../../../ui"
import { labelClass } from "../../../ui/controlStyles"
import { cn } from "../../../../lib/cn"
import { ReleaseOrderReference, SendMethodToggle, ConfirmCheck, FileAttach, ContextCard } from "../shared/components"
import type { StepContext } from "./context"

export function renderRequestSiStep(stepCtx: StepContext, actionModal: WorkspaceItem): ReactNode {
  const {
    roRefCollapsed, setRoRefCollapsed, sendMethod, setSendMethod, waConfirmed, setWaConfirmed, emailConfirmed,
    setEmailConfirmed, customerContactEmail, setCustomerContactEmail, customerContactPhone, setCustomerContactPhone,
    vgmCertFileName, setVgmCertFileName, setVgmCertContent, formNote, setFormNote, activeEmployee, handleModalSubmit,
  } = stepCtx
  const siBkg = actionModal.sourceData.booking as Booking
  const ctx = actionModal.previousContext
  const siblCutoff = siBkg.si_cutoff_date || siBkg.bl_cutoff_date
  const dLeft = siblCutoff ? daysUntil(siblCutoff) : 999
  const isOvd = dLeft < 0
  const urgencyTone = isOvd ? 'danger' : dLeft === 0 ? 'warning' : 'info'
  const urgencyCard = { danger: 'border-danger-line bg-danger-bg', warning: 'border-warning-line bg-warning-bg', info: 'border-info-line bg-info-bg' }[urgencyTone]
  const urgencyClass = { danger: 'text-danger', warning: 'text-warning', info: 'text-info-fg' }[urgencyTone]
  const urgencyLabel = isOvd
    ? `OVERDUE by ${Math.abs(dLeft)} day(s)`
    : dLeft === 0 ? 'Due TODAY' : `${dLeft} day(s) remaining`
  const canSend = sendMethod === 'email'
    ? customerContactEmail.trim() !== '' && customerContactEmail.includes('@') && emailConfirmed
    : waConfirmed
  const cutoffRow = (label: string, date: string) => {
    const d = daysUntil(date)
    return (
      <div className="flex items-center gap-2">
        <span className="w-25 text-label font-semibold text-fg-muted">{label}</span>
        <span className="font-bold">{date}</span>
        <span className="text-label text-fg-muted">({d < 0 ? `${Math.abs(d)}d overdue` : `${d}d left`})</span>
      </div>
    )
  }
  return (
    <div className="flex flex-col gap-4">
      {/* Context card */}
      {ctx && <ContextCard ctx={ctx} />}

      {/* Collapsible Release Order reference */}
      {siBkg.release_order_fields && (
        <ReleaseOrderReference ro={siBkg.release_order_fields} bkg={siBkg} collapsed={roRefCollapsed} onToggle={() => setRoRefCollapsed(!roRefCollapsed)} />
      )}

      {/* Cutoff dates card */}
      <div className={cn('rounded-card border px-4 py-3.5', urgencyCard)}>
        <div className="mb-2 flex items-center gap-1.5">
          <AlertTriangle size={14} className={urgencyClass} aria-hidden="true" />
          <span className={cn('text-control font-bold', urgencyClass)}>Cutoff Dates</span>
          <Badge tone={urgencyTone} className="ml-auto">{urgencyLabel}</Badge>
        </div>
        <div className="mb-2 flex flex-col gap-1 text-control text-fg">
          {siblCutoff && cutoffRow('SI/BL Cutoff', siblCutoff)}
          {siBkg.vgm_cutoff_date && cutoffRow('VGM Cutoff', siBkg.vgm_cutoff_date)}
          {siBkg.filing_cutoff_date && cutoffRow('Filing Cutoff', siBkg.filing_cutoff_date)}
        </div>
        <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-control text-fg">
          <div><span className="text-fg-muted">Customer:</span> <strong>{siBkg.customer_name}</strong></div>
          <div><span className="text-fg-muted">Route:</span> {siBkg.origin} → {siBkg.destination}</div>
          <div><span className="text-fg-muted">Vessel:</span> {siBkg.vessel_name || 'TBD'}</div>
          <div><span className="text-fg-muted">Voyage:</span> {siBkg.voyage_number || 'TBD'}</div>
          <div><span className="text-fg-muted">Container:</span> {siBkg.quantity}x {siBkg.container_type}</div>
          <div><span className="text-fg-muted">Liner:</span> {siBkg.shipping_line || 'N/A'}</div>
        </div>
      </div>

      {/* Send method toggle */}
      <SendMethodToggle id="ws-si-method-label" label="Contact Customer via" value={sendMethod}
        onSelect={m => { setSendMethod(m); setEmailConfirmed(false) }} />

      {sendMethod === 'email' && (
        <>
          <Field label="Customer Email" required>
            {ids => <Input {...ids} type="email"
              value={customerContactEmail} onChange={e => setCustomerContactEmail(e.target.value)}
              placeholder="customer@example.com" />}
          </Field>
          {customerContactEmail.includes('@') && (
            <>
              <Button variant="primary" className="w-full justify-start" icon={<Mail size={14} aria-hidden="true" />}
                onClick={() => openMailto(customerContactEmail, `SI/BL Cutoff Reminder - ${siBkg.id} - ${siBkg.customer_name}`, `Dear ${siBkg.customer_name},\n\nThis is a reminder that the SI/BL cutoff date is approaching${siblCutoff ? ` (${siblCutoff})` : ''}. Please submit your shipping instructions at your earliest convenience.\n\nBest regards,\n${activeEmployee.name}\nSynergy Shipping & Logistics`)}>
                Open in Outlook
              </Button>
              <ConfirmCheck tone="info" checked={emailConfirmed} onChange={setEmailConfirmed}
                hint='Click "Open in Outlook" above, send the email, then check this box.'>
                I confirm that I have sent the cutoff reminder to the customer via email.
              </ConfirmCheck>
            </>
          )}
        </>
      )}

      {sendMethod === 'whatsapp' && (
        <>
          <Field label="Customer WhatsApp Number">
            {ids => <Input {...ids}
              value={customerContactPhone} onChange={e => setCustomerContactPhone(e.target.value)}
              placeholder="+94 7X XXX XXXX" />}
          </Field>
          <ConfirmCheck tone="success" checked={waConfirmed} onChange={setWaConfirmed}
            hint="No WhatsApp integration - manual confirmation.">
            I confirm that I have sent the cutoff reminder to the customer via WhatsApp.
          </ConfirmCheck>
        </>
      )}

      {/* VGM Certificate upload */}
      {siBkg.vgm_cutoff_date && (
        <div className="flex flex-col gap-1">
          <span id="ws-si-vgm-label" className={labelClass}>VGM Certificate (optional)</span>
          <FileAttach accept=".pdf,.xlsx,.xls,.csv,.png,.jpg,.jpeg,.doc,.docx" label="Attach VGM certificate" fileName={vgmCertFileName}
            describedBy="ws-si-vgm-label"
            onFile={f => {
              setVgmCertFileName(f.name)
              const r = new FileReader()
              r.onload = () => setVgmCertContent(r.result as string)
              r.readAsDataURL(f)
            }}
            onRemove={() => { setVgmCertFileName(''); setVgmCertContent('') }} />
        </div>
      )}

      <Field label="Notes (optional)">
        {ids => <Input {...ids} value={formNote}
          onChange={e => setFormNote(e.target.value)}
          placeholder="Any instructions or reminders for the customer..." />}
      </Field>

      {/* Submit button */}
      <div className="flex justify-end">
        <Button variant="primary" disabled={!canSend}
          icon={sendMethod === 'email' ? <Mail size={14} aria-hidden="true" /> : <MessageCircle size={14} aria-hidden="true" />}
          onClick={handleModalSubmit}>
          {sendMethod === 'email' ? 'Send Reminder via Email' : 'Confirm Reminder Sent'}
        </Button>
      </div>
    </div>
  )
}
