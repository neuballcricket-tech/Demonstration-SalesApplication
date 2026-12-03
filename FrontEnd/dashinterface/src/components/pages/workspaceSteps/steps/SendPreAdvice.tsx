import type { ReactNode } from "react"
import { FileText, Mail, Copy, ClipboardCheck, Clock } from "lucide-react"
import type { Booking } from "../../../../types"
import type { WorkspaceItem } from "../types"
import { openMailto } from "../utils"
import { Badge, Button, Checkbox, Field, Input, Textarea } from "../../../ui"
import { cn } from "../../../../lib/cn"
import { StepHeader, SendMethodToggle, ConfirmCheck, FormSection, DraftPanel } from "../shared/components"
import type { StepContext } from "./context"

export function renderSendPreAdviceStep(stepCtx: StepContext, actionModal: WorkspaceItem): ReactNode {
  const {
    sendMethod, setSendMethod, waConfirmed, setWaConfirmed, emailConfirmed, setEmailConfirmed, draftCollapsed,
    setDraftCollapsed, paField, setPaField, paCopied, setPaCopied, formNote, setFormNote, activeEmployee,
    handleModalSubmit,
  } = stepCtx
  const paBkg = actionModal.sourceData.booking as Booking
  const blCutoff = paBkg.bl_cutoff_date || paBkg.si_cutoff_date

  const paInput = (label: string, key: string, opts?: { readOnly?: boolean; span?: boolean }) => (
    <Field label={label} className={cn(opts?.span && 'col-span-full')}>
      {ids => <Input {...ids} value={paField(key)} onChange={e => setPaField(key, e.target.value)} readOnly={opts?.readOnly}
        className={cn(opts?.readOnly && 'bg-canvas')} />}
    </Field>
  )
  const paTextarea = (label: string, key: string) => (
    <Field label={label} className="col-span-full">
      {ids => <Textarea {...ids} value={paField(key)} onChange={e => setPaField(key, e.target.value)} rows={3} className="resize-y" />}
    </Field>
  )

  return (
    <div className="flex flex-col gap-4">
      {/* Header */}
      <div className="flex flex-col gap-1.5">
        <StepHeader icon={<FileText size={14} aria-hidden="true" />} title="Pre-Advice Notice" />
        <div className="text-label text-fg-muted">
          {paBkg.id} &middot; {paBkg.customer_name} &middot; {paBkg.origin} &rarr; {paBkg.destination}
        </div>
        {blCutoff && (
          <Badge tone="warning" className="gap-1 self-start">
            <Clock size={12} aria-hidden="true" /> BL Cutoff: {blCutoff}
          </Badge>
        )}
      </div>

      <FormSection title="Door Agent">
        {paInput('Agent Name', 'door_agent')}
        {paInput('Contact Person', 'door_agent_contact')}
        {paInput('Address', 'door_agent_address', { span: true })}
        {paInput('Email', 'door_agent_email')}
      </FormSection>

      <FormSection title="Shipment Reference">
        {paInput('B/L Number', 'bl_number')}
        {paInput('Booking Ref', 'booking_ref', { readOnly: true })}
      </FormSection>

      <FormSection title="Parties">
        {paInput('Shipper', 'shipper')}
        {paInput('Shipper Address', 'shipper_address')}
        {paInput('Consignee', 'consignee')}
        {paInput('Consignee Address', 'consignee_address')}
        {paInput('Notify Party', 'notify_party')}
        {paInput('Notify Address', 'notify_address')}
      </FormSection>

      <FormSection title="Vessel & Route">
        {paInput('Vessel', 'vessel', { readOnly: true })}
        {paInput('Voyage', 'voyage', { readOnly: true })}
        {paInput('Carrier', 'carrier', { readOnly: true })}
        {paInput('Port of Loading', 'pol', { readOnly: true })}
        {paInput('Port of Discharge', 'pod', { readOnly: true })}
        {paInput('Final Destination', 'final_destination')}
        {paInput('ETA Destination', 'eta_destination')}
      </FormSection>

      <FormSection title="Container Details">
        {paInput('Container No.', 'container_no')}
        {paInput('Size / Type', 'container_size', { readOnly: true })}
        {paInput('Qty', 'container_count', { readOnly: true })}
        {paInput('Seal No.', 'seal_no')}
      </FormSection>

      <FormSection title="Cargo Details">
        {paTextarea('Description of Goods', 'cargo_description')}
        {paInput('HS Code', 'hs_code')}
        {paInput('No. of Packages', 'no_of_packages')}
        {paInput('Package Type', 'package_type')}
        {paInput('Gross Weight (kg)', 'gross_weight')}
        {paInput('Net Weight (kg)', 'net_weight')}
        {paInput('Volume (CBM)', 'volume_cbm')}
        {paInput('Freight Terms', 'freight_terms')}
      </FormSection>

      <FormSection title="Door Delivery">
        {paTextarea('Delivery Address', 'delivery_address')}
        {paInput('Contact at Delivery', 'delivery_contact')}
        {paInput('Phone', 'delivery_phone')}
        {paTextarea('Special Instructions', 'special_instructions')}
        {paTextarea('Remarks', 'remarks')}
      </FormSection>

      {/* Generated Email Body */}
      {(() => {
        const emailBody = [
          `Subject: PRE-ADVICE - ${paField('bl_number') || paBkg.id} - ${paField('vessel')} ${paField('voyage')} - ${paField('pol')} → ${paField('final_destination')}`,
          ``,
          `Dear ${paField('door_agent') || '[Door Agent]'},`,
          ``,
          `Please find below the pre-advice details for the following shipment. Kindly arrange door delivery accordingly.`,
          ``,
          `════════════════════════════════════════`,
          `  SHIPMENT REFERENCE`,
          `════════════════════════════════════════`,
          `B/L Number       : ${paField('bl_number') || 'N/A'}`,
          `Booking Ref      : ${paField('booking_ref')}`,
          `Carrier          : ${paField('carrier')}`,
          ``,
          `════════════════════════════════════════`,
          `  PARTIES`,
          `════════════════════════════════════════`,
          `Shipper          : ${paField('shipper')}`,
          ...(paField('shipper_address') ? [`                   ${paField('shipper_address')}`] : []),
          `Consignee        : ${paField('consignee') || 'N/A'}`,
          ...(paField('consignee_address') ? [`                   ${paField('consignee_address')}`] : []),
          `Notify Party     : ${paField('notify_party') || 'SAME AS CONSIGNEE'}`,
          ...(paField('notify_address') ? [`                   ${paField('notify_address')}`] : []),
          ``,
          `════════════════════════════════════════`,
          `  VESSEL & ROUTE`,
          `════════════════════════════════════════`,
          `Vessel / Voyage  : ${paField('vessel')} / ${paField('voyage')}`,
          `Port of Loading  : ${paField('pol')}`,
          `Port of Discharge: ${paField('pod')}`,
          `Final Destination: ${paField('final_destination')}`,
          `ETA Destination  : ${paField('eta_destination') || 'TBC'}`,
          ``,
          `════════════════════════════════════════`,
          `  CONTAINER DETAILS`,
          `════════════════════════════════════════`,
          `Container No.    : ${paField('container_no') || 'TBC'}`,
          `Size / Type      : ${paField('container_size')} × ${paField('container_count')}`,
          `Seal No.         : ${paField('seal_no') || 'TBC'}`,
          ``,
          `════════════════════════════════════════`,
          `  CARGO DETAILS`,
          `════════════════════════════════════════`,
          `Description      : ${paField('cargo_description') || 'N/A'}`,
          ...(paField('hs_code') ? [`HS Code          : ${paField('hs_code')}`] : []),
          `No. of Packages  : ${paField('no_of_packages') || 'N/A'} ${paField('package_type') || ''}`.trimEnd(),
          `Gross Weight     : ${paField('gross_weight') ? paField('gross_weight') + ' kg' : 'N/A'}`,
          ...(paField('net_weight') ? [`Net Weight       : ${paField('net_weight')} kg`] : []),
          `Volume           : ${paField('volume_cbm') ? paField('volume_cbm') + ' CBM' : 'N/A'}`,
          `Freight Terms    : ${paField('freight_terms')}`,
          ``,
          `════════════════════════════════════════`,
          `  DOOR DELIVERY`,
          `════════════════════════════════════════`,
          `Delivery Address : ${paField('delivery_address') || 'N/A'}`,
          ...(paField('delivery_contact') ? [`Contact Person   : ${paField('delivery_contact')}`] : []),
          ...(paField('delivery_phone') ? [`Phone            : ${paField('delivery_phone')}`] : []),
          ...(paField('special_instructions') ? [`\nSpecial Instructions:\n${paField('special_instructions')}`] : []),
          ...(paField('remarks') ? [`\nRemarks:\n${paField('remarks')}`] : []),
          ``,
          `════════════════════════════════════════`,
          ``,
          `Please confirm receipt of this pre-advice and arrange delivery as per the above details.`,
          ``,
          `Best regards,`,
          `${activeEmployee.name}`,
          `Synergy Shipping & Logistics`,
        ].join('\n')

        const paEmailSubject = `PRE-ADVICE - ${paField('bl_number') || paBkg.id} - ${paField('vessel')} ${paField('voyage')} - ${paField('pol')} → ${paField('final_destination')}`
        const paEmailBodyOnly = emailBody.split('\n').slice(2).join('\n')
        const paDisabled =
          !paField('door_agent').trim() ||
          (sendMethod === 'email' && (!paField('door_agent_email').includes('@') || !emailConfirmed)) ||
          (sendMethod === 'whatsapp' && !waConfirmed)
        return (
          <>
            {/* Generated Email - collapsible */}
            <DraftPanel title="Generated Email" collapsed={draftCollapsed} onToggle={() => setDraftCollapsed(c => !c)}
              action={
                <Button variant="ghost" size="sm" className={cn(paCopied && 'border-success-line bg-success-bg text-success')}
                  icon={paCopied ? <ClipboardCheck size={12} aria-hidden="true" /> : <Copy size={12} aria-hidden="true" />}
                  onClick={() => { navigator.clipboard.writeText(emailBody); setPaCopied(true); setTimeout(() => setPaCopied(false), 2000) }}>
                  {paCopied ? 'Copied!' : 'Copy'}
                </Button>
              }>
              <Textarea readOnly rows={18} aria-label="Generated Email" value={emailBody}
                className="resize-y bg-canvas font-mono text-label leading-relaxed" />
            </DraftPanel>

            {/* Send Method */}
            <div className="flex flex-col gap-2.5 rounded-card border border-line-soft bg-canvas px-4 py-3.5">
              <SendMethodToggle id="ws-pa-method-label" label="Send to Door Agent" value={sendMethod}
                onSelect={m => { setSendMethod(m); if (m === 'whatsapp') setWaConfirmed(false); setEmailConfirmed(false) }} />
              {sendMethod === 'email' ? (
                <>
                  <Input aria-label="Door agent email" placeholder="Door agent email" value={paField('door_agent_email')}
                    onChange={e => setPaField('door_agent_email', e.target.value)} />
                  {paField('door_agent_email').includes('@') && (
                    <>
                      <Button variant="primary" className="w-full justify-start" icon={<Mail size={14} aria-hidden="true" />}
                        onClick={() => openMailto(paField('door_agent_email'), paEmailSubject, paEmailBodyOnly)}>
                        Open in Outlook
                      </Button>
                      <ConfirmCheck tone="info" checked={emailConfirmed} onChange={setEmailConfirmed}
                        hint='Click "Open in Outlook" above, send the email, then check this box.'>
                        I confirm that I have sent this pre-advice to the door agent via email.
                      </ConfirmCheck>
                    </>
                  )}
                </>
              ) : (
                <Checkbox checked={waConfirmed} onChange={setWaConfirmed}>
                  <span className={cn(waConfirmed ? 'text-success' : 'text-fg-label')}>
                    I have sent the pre-advice via WhatsApp (copy message above first)
                  </span>
                </Checkbox>
              )}
            </div>

            {/* Notes */}
            <Field label="Internal Notes">
              {ids => <Textarea {...ids} value={formNote} onChange={e => setFormNote(e.target.value)} rows={2}
                placeholder="Optional notes..." className="resize-y" />}
            </Field>

            {/* Submit */}
            <div className="flex justify-end">
              <Button variant="primary" disabled={paDisabled} icon={<FileText size={14} aria-hidden="true" />}
                onClick={() => handleModalSubmit()}>
                Send Pre-Advice
              </Button>
            </div>
          </>
        )
      })()}
    </div>
  )
}
