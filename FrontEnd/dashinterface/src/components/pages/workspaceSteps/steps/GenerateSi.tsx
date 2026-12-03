import type { ReactNode } from "react"
import { Check, ClipboardPaste, FileText, Mail, ChevronRight } from "lucide-react"
import type { Booking } from "../../../../types"
import type { WorkspaceItem } from "../types"
import { openMailto } from "../utils"
import { Button, DatePicker, Field, Input, Select, Textarea } from "../../../ui"
import { cn } from "../../../../lib/cn"
import { StepHeader, SectionHead, ToggleGroup, FormSection } from "../shared/components"
import type { StepContext } from "./context"

export function renderGenerateSiStep(stepCtx: StepContext, actionModal: WorkspaceItem): ReactNode {
  const {
    siField, setSiField, siIsNvocc, siEmailShow, setSiEmailShow, siEmailDraft, setSiEmailDraft, siLinerEmail,
    setSiLinerEmail, formNote, setFormNote, activeEmployee, handleModalSubmit,
  } = stepCtx
  const gsBkg = actionModal.sourceData.booking as Booking
  const gsInput = (label: string, key: string, opts?: { placeholder?: string; readOnly?: boolean; span2?: boolean; type?: string }) => (
    <Field label={label} className={cn(opts?.span2 && 'col-span-full')}>
      {ids => opts?.type === 'date'
        ? <DatePicker {...ids} value={siField(key)} onChange={v => setSiField(key, v)} />
        : <Input {...ids} type={opts?.type || 'text'}
          value={siField(key)} onChange={e => setSiField(key, e.target.value)}
          placeholder={opts?.placeholder || ''} readOnly={opts?.readOnly} className={cn(opts?.readOnly && 'bg-canvas')} />}
    </Field>
  )
  const gsTextarea = (label: string, key: string, placeholder?: string) => (
    <Field label={label} className="col-span-full">
      {ids => <Textarea {...ids} rows={3} className="resize-y"
        value={siField(key)} onChange={e => setSiField(key, e.target.value)}
        placeholder={placeholder || ''} />}
    </Field>
  )
  const gsSelect = (label: string, key: string, options: string[]) => (
    <Field label={label}>
      {ids => <Select {...ids} value={siField(key)} onChange={v => setSiField(key, v)}
        options={options.map(o => ({ value: o, label: o }))} />}
    </Field>
  )
  // Generate pre-filled email draft for NVOCC
  const generateEmailDraft = (): string => {
    const liner = siField('to_liner') || gsBkg.shipping_line || 'Liner'
    const lines = [
      `Subject: Shipping Instructions / Liner BL Instruction - ${siField('booking_ref')} - ${siField('pol')} → ${siField('pod')}`,
      '',
      `Dear ${liner},`,
      '',
      `Attn: ${siField('attn') || 'B/L Department'}`,
      '',
      `Please find below our Shipping Instructions for the above-referenced booking.`,
      '',
      '── BOOKING DETAILS ──────────────────────────',
      `Booking Ref:       ${siField('booking_ref')}`,
      siField('job_ref') ? `Job Ref:           ${siField('job_ref')}` : '',
      `BL Type:           ${siField('bl_type')}`,
      `Vessel / Voyage:   ${siField('vessel')} / ${siField('voyage')}`,
      `Delivery Type:     ${siField('delivery_type')}`,
      '',
      '── PARTIES ──────────────────────────────────',
      `Shipper:           ${siField('shipper_name')}`,
      siField('shipper_address') ? `                   ${siField('shipper_address').replace(/\n/g, '\n                   ')}` : '',
      `Consignee:         ${siField('consignee_name')}`,
      siField('consignee_address') ? `                   ${siField('consignee_address').replace(/\n/g, '\n                   ')}` : '',
      siField('notify_name') ? `Notify Party:      ${siField('notify_name')}` : '',
      '',
      '── ROUTING ──────────────────────────────────',
      `Place of Receipt:  ${siField('place_of_receipt')}`,
      `Port of Loading:   ${siField('pol')}`,
      `Port of Discharge: ${siField('pod')}`,
      siField('sob_date') ? `SOB Date:          ${siField('sob_date')}` : '',
      '',
      '── CONTAINER & CARGO ────────────────────────',
      `Container:         ${siField('container_no') || 'TBA'} (${siField('container_size')})`,
      siField('seal_no') ? `Seal No:           ${siField('seal_no')}` : '',
      `Description:       ${siField('description_of_goods')}`,
      `Weight:            ${siField('weight_kgs') || '-'} KGS`,
      siField('volume_m3') ? `Volume:            ${siField('volume_m3')} M3` : '',
      `Freight:           ${siField('freight')}`,
      `Total:             ${siField('total_containers')}`,
      '',
      'Please process the above instructions and issue the B/L accordingly.',
      '',
      'Thank you.',
      '',
      'Best regards,',
      `${activeEmployee.name || 'CS Team'}`,
      'Synergy Shipping & Logistics',
    ].filter(l => l !== '').join('\n')
    setSiEmailDraft(lines)
    setSiEmailShow(true)
    return lines
  }
  return (
    <div className="flex flex-col gap-4">
      <StepHeader title="GENERATE SI" subtitle={gsBkg.customer_name} />

      {/* Booking summary */}
      <div className="rounded-card border border-line-soft bg-primary-subtle px-3.5 py-2.5 text-control text-fg">
        <strong>{gsBkg.customer_name}</strong> - {gsBkg.origin} → {gsBkg.destination}
        <div className="mt-0.5 text-fg-muted">
          {gsBkg.quantity}x {gsBkg.container_type} · {gsBkg.shipping_line || 'No liner'}
          {gsBkg.job_reference_number && <span className="ml-2">· Job Ref: <strong>{gsBkg.job_reference_number}</strong></span>}
        </div>
      </div>

      {/* ══════ NON-NVOCC: Simple confirmation ══════ */}
      {!siIsNvocc && (
        <div className="flex flex-col gap-4">
          <div className="rounded-card border border-success-line bg-success-bg px-4 py-3.5">
            <div className="mb-2 text-control font-bold text-success">Confirm SI Submitted to Liner</div>
            <div className="text-control leading-relaxed text-fg-label">
              For non-NVOCC shipments, the Shipping Instructions are submitted directly to the liner by the shipper or through the liner's portal.
              Please confirm that the SI has been submitted for this booking.
            </div>
          </div>
          <div className="grid grid-cols-2 gap-x-4 gap-y-3">
            <Field label="Shipping Line">
              {ids => <Input {...ids} value={gsBkg.shipping_line || ''} readOnly className="bg-canvas" />}
            </Field>
            <Field label="Booking Ref">
              {ids => <Input {...ids} value={gsBkg.id} readOnly className="bg-canvas" />}
            </Field>
          </div>
          <Field label="Notes (optional)">
            {ids => <Input {...ids} value={formNote}
              onChange={e => setFormNote(e.target.value)} placeholder="e.g. SI submitted via INTTRA portal on..." />}
          </Field>
        </div>
      )}

      {/* ══════ NVOCC: Full SI Generation Form ══════ */}
      {siIsNvocc && (
        <div className="flex flex-col gap-4">
          <FormSection title="Addressed To">
            {gsInput('To (Shipping Line)', 'to_liner', { placeholder: 'e.g. HAPAG LLOYD' })}
            {gsInput('Attn', 'attn', { placeholder: 'e.g. B/L DEPARTMENT' })}
            {gsSelect('BL Type', 'bl_type', ['ORIGINAL', 'SEAWAY BILL', 'TELEX RELEASE', 'EXPRESS RELEASE'])}
          </FormSection>

          <FormSection title="Reference">
            {gsInput('Booking Ref', 'booking_ref', { readOnly: true })}
            {gsInput('Job Ref', 'job_ref', { readOnly: true })}
          </FormSection>

          {/* One column */}
          <section className="flex flex-col gap-3">
            <SectionHead>Parties</SectionHead>
            {gsInput('Shipper Name', 'shipper_name', { placeholder: 'Shipper company name' })}
            {gsTextarea('Shipper Address', 'shipper_address', 'Full shipper address...')}
            {gsInput('Consignee Name', 'consignee_name', { placeholder: 'Consignee company name' })}
            {gsTextarea('Consignee Address', 'consignee_address', 'Full consignee address...')}
            {gsInput('Notify Party Name', 'notify_name', { placeholder: 'Notify party name' })}
            {gsTextarea('Notify Party Address', 'notify_address', 'Notify party address...')}
          </section>

          <FormSection title="Vessel & Route">
            {gsInput('Vessel', 'vessel')}
            {gsInput('Voyage', 'voyage')}
            {gsSelect('Delivery Type', 'delivery_type', ['CY/CY', 'CY/SD', 'SD/CY', 'SD/SD'])}
            {gsInput('Place of Receipt', 'place_of_receipt')}
            {gsInput('Port of Loading (POL)', 'pol')}
            {gsInput('Port of Discharge (POD)', 'pod')}
            {gsInput('SOB Date', 'sob_date', { type: 'date' })}
          </FormSection>

          <FormSection title="Container Details">
            {gsInput('Container No', 'container_no', { placeholder: 'e.g. HLBU1234567' })}
            {gsInput('Seal No', 'seal_no', { placeholder: 'e.g. SL123456' })}
            {gsInput('Container Size/Type', 'container_size', { readOnly: true })}
          </FormSection>

          <FormSection title="Cargo Details">
            {gsTextarea('Marks & Nos', 'marks_and_numbers', 'Marks and numbers...')}
            {gsTextarea('Description of Goods', 'description_of_goods', 'Commodity description...')}
            {gsInput('Weight (KGS)', 'weight_kgs', { placeholder: '0.00', type: 'number' })}
            {gsInput('Volume (M3)', 'volume_m3', { placeholder: '0.00', type: 'number' })}
          </FormSection>

          <FormSection title="Terms">
            <ToggleGroup label="Freight" options={['PREPAID', 'COLLECT'] as const} value={siField('freight')}
              onSelect={f => setSiField('freight', f)} />
            {gsInput('Total Containers', 'total_containers', { readOnly: true })}
            <ToggleGroup label="Shipped on Board" options={['YES', 'NO'] as const} value={siField('shipped_on_board')}
              onSelect={v => setSiField('shipped_on_board', v)} />
          </FormSection>

          <Field label="Notes (optional)">
            {ids => <Input {...ids} value={formNote}
              onChange={e => setFormNote(e.target.value)} placeholder="Internal notes..." />}
          </Field>

          {/* ── SEND TO LINER ── */}
          <div className="flex flex-col gap-3 border-t-2 border-line pt-4">
            <Field label="Liner Email Address" required>
              {ids => <Input {...ids} type="email"
                value={siLinerEmail} onChange={e => setSiLinerEmail(e.target.value)}
                placeholder="bl@hapag-lloyd.com" />}
            </Field>
            <Button variant="primary" className="w-full justify-start" icon={<Mail size={14} aria-hidden="true" />}
              disabled={!siLinerEmail.includes('@')}
              onClick={() => {
                const draft = siEmailDraft.trim() || generateEmailDraft()
                const lines = draft.split('\n')
                const subject = lines[0].replace(/^Subject:\s*/i, '').trim()
                const body = lines.slice(2).join('\n')
                openMailto(siLinerEmail, subject, body)
              }}>
              Open in Outlook
            </Button>

            {/* Draft - collapsible, optional */}
            {!siEmailShow ? (
              <Button className="w-full font-semibold text-primary" icon={<ChevronRight size={14} aria-hidden="true" />}
                onClick={generateEmailDraft}>
                View Email Draft
              </Button>
            ) : (
              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between">
                  <span id="ws-gs-draft-label" className="text-label font-bold tracking-label text-primary uppercase">Email Draft to Liner</span>
                  <div className="flex gap-2">
                    <Button variant="ghost" size="sm" icon={<ClipboardPaste size={12} aria-hidden="true" />}
                      onClick={() => { navigator.clipboard.writeText(siEmailDraft) }}>
                      Copy
                    </Button>
                    <Button variant="ghost" size="sm" onClick={() => setSiEmailShow(false)}>Collapse</Button>
                  </div>
                </div>
                <Textarea aria-labelledby="ws-gs-draft-label" rows={16} className="resize-y font-mono text-label leading-relaxed"
                  value={siEmailDraft} onChange={e => setSiEmailDraft(e.target.value)} />
              </div>
            )}
          </div>
        </div>
      )}

      {/* Submit (this step renders inline only, so it needs its own button) */}
      {(() => {
        const gsDisabled = siIsNvocc && (!siField('shipper_name').trim() || !siField('consignee_name').trim())
        return (
          <div className="flex justify-end">
            <Button variant="primary" onClick={handleModalSubmit} disabled={gsDisabled}
              icon={siIsNvocc ? <FileText size={14} aria-hidden="true" /> : <Check size={14} aria-hidden="true" />}>
              {siIsNvocc ? 'Generate SI Document' : 'Confirm SI Submitted'}
            </Button>
          </div>
        )
      })()}
    </div>
  )
}
