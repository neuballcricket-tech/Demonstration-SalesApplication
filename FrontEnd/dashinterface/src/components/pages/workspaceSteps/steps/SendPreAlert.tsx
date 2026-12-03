import type { ReactNode } from "react"
import { Mail, Copy, ClipboardCheck, Send } from "lucide-react"
import type { Booking } from "../../../../types"
import type { WorkspaceItem } from "../types"
import { Button, Field, Input, Select, Textarea } from "../../../ui"
import { cn } from "../../../../lib/cn"
import { StepHeader, FormSection, DraftPanel } from "../shared/components"
import type { StepContext } from "./context"

export function renderSendPreAlertStep(stepCtx: StepContext, actionModal: WorkspaceItem): ReactNode {
  const {
    draftCollapsed, setDraftCollapsed, paField, setPaField, paCopied, setPaCopied, formNote, setFormNote,
    activeEmployee, handleModalSubmit,
  } = stepCtx
  const paBkg = actionModal.sourceData.booking as Booking

  const praInput = (label: string, key: string, opts?: { readOnly?: boolean; span?: boolean }) => (
    <Field label={label} className={cn(opts?.span && 'col-span-full')}>
      {ids => <Input {...ids} value={paField(key)} onChange={e => setPaField(key, e.target.value)} readOnly={opts?.readOnly}
        className={cn(opts?.readOnly && 'bg-canvas')} />}
    </Field>
  )
  const praSelect = (label: string, key: string, options: string[]) => (
    <Field label={label}>
      {ids => <Select {...ids} value={paField(key)} onChange={v => setPaField(key, v)}
        options={options.map(o => ({ value: o, label: o || '-' }))} />}
    </Field>
  )

  const praEmailBody = [
    `Subject: Pre-Alert - ${paField('hbl_number') || paField('mbl_number') || 'N/A'} - ${paField('vessel')} ${paField('voyage')}`,
    '',
    'Dear Sir / Madam,',
    '',
    'Greetings!',
    '',
    'Please find the below pre-alert for your reference.',
    '',
    '──────────────────────────────────────',
    `HBL Issue Term      : ${paField('hbl_issue_term')}`,
    `MBL Issue Term      : ${paField('mbl_issue_term')}`,
    `HBL Freight Term    : ${paField('hbl_freight_term')}`,
    `MBL Freight Term    : ${paField('mbl_freight_term')}`,
    `HBL Delivery Type   : ${paField('hbl_delivery_type')}`,
    `MBL Delivery Type   : ${paField('mbl_delivery_type')}`,
    `Vessel / Voyage     : ${paField('vessel')} / ${paField('voyage')}`,
    `ATD ${paField('origin') || 'Origin'}        : ${paField('atd_origin') || 'TBC'}`,
    `Container No        : ${paField('container_no') || 'TBC'}`,
    `ETA ${paField('destination') || 'Destination'}    : ${paField('eta_destination') || 'TBC'}`,
    `H B/L No            : ${paField('hbl_number') || 'N/A'}`,
    `M B/L No            : ${paField('mbl_number') || 'N/A'}`,
    '──────────────────────────────────────',
    '',
    'Please do the needful.',
    '',
    'Thank you.',
    `${activeEmployee.name}`,
    'Synergy Shipping & Logistics',
  ].join('\n')

  const ISSUE_TERMS = ['', 'COPY', 'DRAFT', 'NON-NEGO', 'ORIGINAL', 'SEAWAY', 'SURRENDER', 'AS PER B/L INSTRUCTIONS']
  const FREIGHT_TERMS = ['', 'PREPAID', 'COLLECT']
  const DELIVERY_TYPES = ['', 'CY/CY', 'CY/DOOR', 'DOOR/DOOR']

  const praDisabled = !paField('dest_agent').trim() || !paField('dest_agent_email').includes('@')

  return (
    <div className="flex flex-col gap-4">
      {/* Header */}
      <div className="flex flex-col gap-1.5">
        <StepHeader icon={<Send size={14} aria-hidden="true" />} title="Pre-Alert to Destination Agent" />
        <div className="text-label text-fg-muted">
          {paBkg.id} &middot; {paBkg.customer_name} &middot; {paBkg.origin} &rarr; {paBkg.destination}
        </div>
      </div>

      <FormSection title="Destination Agent">
        {praInput('Agent Name', 'dest_agent')}
        {praInput('Agent Email', 'dest_agent_email')}
      </FormSection>

      <FormSection title="Shipment Details">
        {praSelect('HBL Issue Term', 'hbl_issue_term', ISSUE_TERMS)}
        {praSelect('MBL Issue Term', 'mbl_issue_term', ISSUE_TERMS)}
        {praSelect('HBL Freight Term', 'hbl_freight_term', FREIGHT_TERMS)}
        {praSelect('MBL Freight Term', 'mbl_freight_term', FREIGHT_TERMS)}
        {praSelect('HBL Delivery Type', 'hbl_delivery_type', DELIVERY_TYPES)}
        {praSelect('MBL Delivery Type', 'mbl_delivery_type', DELIVERY_TYPES)}
      </FormSection>

      <FormSection title="Vessel & Route">
        {praInput('Vessel', 'vessel', { readOnly: true })}
        {praInput('Voyage', 'voyage', { readOnly: true })}
        {praInput('ATD ' + (paField('origin') || 'Origin'), 'atd_origin')}
        {praInput('Container No.', 'container_no')}
        {praInput('ETA ' + (paField('destination') || 'Destination'), 'eta_destination')}
        {praInput('Carrier', 'carrier', { readOnly: true })}
      </FormSection>

      <FormSection title="BL References">
        {praInput('H B/L No.', 'hbl_number')}
        {praInput('M B/L No.', 'mbl_number')}
        {praInput('Shipper', 'shipper', { readOnly: true })}
        {praInput('Consignee', 'consignee', { readOnly: true })}
      </FormSection>

      {/* Generated Email - collapsible */}
      <DraftPanel title="Generated Email" collapsed={draftCollapsed} onToggle={() => setDraftCollapsed(c => !c)}
        action={
          <Button variant="ghost" size="sm" className={cn(paCopied && 'border-success-line bg-success-bg text-success')}
            icon={paCopied ? <ClipboardCheck size={12} aria-hidden="true" /> : <Copy size={12} aria-hidden="true" />}
            onClick={() => { navigator.clipboard.writeText(praEmailBody); setPaCopied(true); setTimeout(() => setPaCopied(false), 2000) }}>
            {paCopied ? 'Copied!' : 'Copy'}
          </Button>
        }>
        <Textarea readOnly rows={18} aria-label="Generated Email" value={praEmailBody}
          className="resize-y bg-canvas font-mono text-label leading-relaxed" />
      </DraftPanel>

      {/* Notes */}
      <Field label="Internal Notes">
        {ids => <Textarea {...ids} value={formNote} onChange={e => setFormNote(e.target.value)} rows={2}
          placeholder="Optional notes..." className="resize-y" />}
      </Field>

      {/* Submit - auto-opens Outlook Web with pre-alert email */}
      <div className="flex justify-end">
        <Button variant="primary" disabled={praDisabled} icon={<Mail size={14} aria-hidden="true" />}
          onClick={() => handleModalSubmit()}>
          Send Pre-Alert
        </Button>
      </div>
    </div>
  )
}
