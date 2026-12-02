import type { ReactNode } from "react"
import { AlertTriangle } from "lucide-react"
import { MOCK_OPEN_VOYAGES } from "../../../../mockData"
import type { UserRole, Booking } from "../../../../types"
import type { WorkspaceItem } from "../types"
import { Button, ComboBox, DatePicker, Field, Input, Modal, Select, Textarea, TimeField, type ComboBoxItem } from "../../../ui"
import { cn } from "../../../../lib/cn"
import { StepHeader, SectionHead, FormSection } from "../shared/components"
import type { StepContext } from "./context"

export function renderCreateVesselBookingStep(stepCtx: StepContext, actionModal: WorkspaceItem): ReactNode {
  const {
    formVessel, setFormVessel, formVoyage, setFormVoyage, vesselPol, setVesselPol, vesselEtdPol, setVesselEtdPol,
    vesselRoutingType, vesselFinalPod, setVesselFinalPod, vesselEtaFpod, setVesselEtaFpod, voyageDropOpen,
    setVoyageDropOpen, unknownVoyageWarning, setUnknownVoyageWarning, vesselPickedRef, voyagePickedRef, bkgField,
    setBkgField, activeEmployee, activeRole, onMarkBlBookingCreated, onLogActivity, onFlash, setActionModal,
    setActiveStep,
  } = stepCtx
  const blBkg = actionModal.sourceData.booking as Booking
  const formInput = (label: string, key: string, opts?: { type?: string; placeholder?: string; span2?: boolean; readOnly?: boolean }) => (
    <Field label={label} className={cn(opts?.span2 && 'col-span-full')}>
      {ids => opts?.type === 'date'
        ? <DatePicker {...ids} value={bkgField(key)} onChange={v => setBkgField(key, v)} />
        : opts?.type === 'time'
          ? <TimeField {...ids} value={bkgField(key)} onChange={v => setBkgField(key, v)} />
          : <Input {...ids} type={opts?.type || 'text'} value={bkgField(key)} onChange={e => setBkgField(key, e.target.value)}
            placeholder={opts?.placeholder || ''} readOnly={opts?.readOnly} className={cn(opts?.readOnly && 'bg-canvas')} />}
    </Field>
  )
  const formSelect = (label: string, key: string, options: string[], placeholder?: string) => (
    <Field label={label}>
      {ids => <Select {...ids} value={bkgField(key)} onChange={v => setBkgField(key, v)} placeholder={placeholder}
        options={options.map(o => ({ value: o, label: o || '-' }))} />}
    </Field>
  )
  const formTextarea = (label: string, key: string, placeholder?: string) => (
    <Field label={label} className="col-span-full">
      {ids => <Textarea {...ids} rows={2} className="resize-y"
        value={bkgField(key)} onChange={e => setBkgField(key, e.target.value)} placeholder={placeholder || ''} />}
    </Field>
  )
  const readOnlyInput = (label: string, value: string) => (
    <Field label={label}>
      {ids => <Input {...ids} value={value} readOnly className="bg-canvas" />}
    </Field>
  )
  // Same lists as the old hand-made dropdowns: unique vessel names, and voyages narrowed by the typed vessel.
  const cvbVesselQ = formVessel.toLowerCase()
  const cvbVesselItems: ComboBoxItem[] = MOCK_OPEN_VOYAGES
    .filter(v => v.vesselName.toLowerCase().includes(cvbVesselQ))
    .filter((v, i, arr) => arr.findIndex(x => x.vesselName === v.vesselName) === i)
    .map(v => ({ value: v.vesselName, description: v.shippingLine }))
  const cvbVoyageQ = formVoyage.toLowerCase()
  const cvbVesselFilter = formVessel.trim().toLowerCase()
  // Keyed by id so repeated voyage numbers stay separate. A pick sets the text to the voyage number, which would reopen the
  // list, so right after a pick (vessel and voyage match an open voyage, voyageDropOpen false) the list is empty.
  const cvbVoyageJustPicked = !voyageDropOpen && MOCK_OPEN_VOYAGES.some(v => v.vesselName === formVessel && v.voyageNumber === formVoyage)
  const cvbVoyageItems: ComboBoxItem[] = cvbVoyageJustPicked ? [] : MOCK_OPEN_VOYAGES
    .filter(v =>
      (v.voyageNumber.toLowerCase().includes(cvbVoyageQ) || v.vesselName.toLowerCase().includes(cvbVoyageQ)) &&
      (!cvbVesselFilter || v.vesselName.toLowerCase().includes(cvbVesselFilter))
    )
    .map(v => ({ value: v.id, label: `${v.voyageNumber} · ${v.vesselName} · ${v.shippingLine}`, description: `${v.pol} → ${v.fpod} · ETD ${v.etdPol} · ETA ${v.etaFpod}` }))
  return (
    <div className="flex flex-col gap-4">

      {/* ── Unknown vessel / voyage warning ── */}
      <Modal isOpen={!!unknownVoyageWarning} onClose={() => setUnknownVoyageWarning(null)} size="sm"
        title={unknownVoyageWarning?.field === 'vessel' ? 'Vessel Not Found' : 'Voyage Not Found'}
        footer={<>
          <Button onClick={() => setUnknownVoyageWarning(null)}>
            Keep Editing
          </Button>
          <Button variant="primary"
            onClick={() => { setUnknownVoyageWarning(null); setActionModal(null); setActiveStep('cs-bl-vessel') }}>
            Go to Vessel Step
          </Button>
        </>}>
        {unknownVoyageWarning && (
          <div className="flex items-start gap-3">
            <div className="flex size-9 shrink-0 items-center justify-center rounded-card bg-warning-bg">
              <AlertTriangle size={18} className="text-warning" aria-hidden="true" />
            </div>
            <div className="text-control leading-relaxed text-fg-label">
              <strong className="text-fg">"{unknownVoyageWarning.value}"</strong> does not match any open {unknownVoyageWarning.field} record.
              <br /><br />
              Please verify that you typed it correctly, or go to the <strong>Vessel step (Step 11)</strong> to add this {unknownVoyageWarning.field} as a new open voyage first.
            </div>
          </div>
        )}
      </Modal>

      <StepHeader title="BOOKING" subtitle={`${blBkg.customer_name} · ${blBkg.origin} → ${blBkg.destination}`} />

      {(formVessel || formVoyage) && (
        <div className="flex flex-wrap gap-x-4 gap-y-1 rounded-card border border-line-soft bg-primary-subtle px-3 py-2 text-control text-fg">
          {formVessel && <span><span className="text-fg-muted">Vessel:</span> <strong>{formVessel}</strong></span>}
          {formVoyage && <span><span className="text-fg-muted">Voyage:</span> <strong>{formVoyage}</strong></span>}
          {vesselPol && <span><span className="text-fg-muted">POL:</span> {vesselPol}</span>}
          {vesselFinalPod && <span><span className="text-fg-muted">FPOD:</span> {vesselFinalPod}</span>}
          {vesselEtdPol && <span><span className="text-fg-muted">ETD:</span> {vesselEtdPol}</span>}
          {vesselEtaFpod && <span><span className="text-fg-muted">ETA:</span> {vesselEtaFpod}</span>}
        </div>
      )}

      <FormSection title="Vessel Details">
        {/* Vessel combobox; a typed name that matches no open voyage raises the warning on blur */}
        <Field label="Vessel">
          {ids => <ComboBox {...ids} value={formVessel} items={cvbVesselItems} filter={() => true} menuTrigger="focus"
            onChange={v => { vesselPickedRef.current = false; setFormVessel(v) }}
            onPick={() => { vesselPickedRef.current = true }}
            onBlur={() => setTimeout(() => {
              if (vesselPickedRef.current) { vesselPickedRef.current = false; return }
              const v = formVessel.trim()
              if (v && !MOCK_OPEN_VOYAGES.some(o => o.vesselName.toLowerCase() === v.toLowerCase()))
                setUnknownVoyageWarning({ field: 'vessel', value: v })
            }, 150)}
            placeholder="Search vessel name…" />}
        </Field>

        {/* Voyage combobox - selecting a voyage auto-fills all vessel fields */}
        <Field label="Voyage">
          {ids => <ComboBox {...ids} value={formVoyage} items={cvbVoyageItems} filter={() => true} menuTrigger="focus"
            onChange={v => { voyagePickedRef.current = false; setFormVoyage(v); setVoyageDropOpen(true) }}
            onPick={id => {
              const v = MOCK_OPEN_VOYAGES.find(o => o.id === id)
              if (!v) return
              voyagePickedRef.current = true
              setVoyageDropOpen(false)
              setFormVessel(v.vesselName)
              setFormVoyage(v.voyageNumber)
              setVesselPol(v.pol)
              setVesselFinalPod(v.fpod)
              setVesselEtdPol(v.etdPol)
              setVesselEtaFpod(v.etaFpod)
            }}
            onBlur={() => { setVoyageDropOpen(true); setTimeout(() => {
              if (voyagePickedRef.current) { voyagePickedRef.current = false; return }
              const v = formVoyage.trim()
              if (v && !MOCK_OPEN_VOYAGES.some(o => o.voyageNumber.toLowerCase() === v.toLowerCase()))
                setUnknownVoyageWarning({ field: 'voyage', value: v })
            }, 150) }}
            placeholder="Search voyage number…" />}
        </Field>
        {readOnlyInput('Port of Loading', vesselPol)}
        {readOnlyInput('Port of Discharge', vesselFinalPod)}
        {readOnlyInput('ETD POL', vesselEtdPol)}
        {readOnlyInput('ETA FPOD', vesselEtaFpod)}
        {formInput('SOB Date', 'sob_date', { type: 'date' })}
        {readOnlyInput('Routing Type', vesselRoutingType)}
      </FormSection>

      <FormSection title="Business Details">
        {formInput('Inquiry Ref No', 'inquiry_ref')}
        {formInput('Quotation Ref No', 'quotation_ref')}
        {formSelect('Customer Category', 'customer_category', ['CUSTOMER', 'FORWARDER'])}
        {formSelect('Business Type', 'business_type', ['SALES NOMINATION', 'AGENT NOMINATION', 'FREE HAND'])}
        {formSelect('Revenue Type', 'revenue_type', ['FREIGHT FORWARDING', 'FREIGHT BROKERING'])}
        {formInput('Customer', 'customer')}
        {formInput('Billing Party', 'billing_party')}
        {formInput('Sales Person', 'sales_person')}
        {formInput('CS Executive', 'cs_executive')}
        {formInput('Documentation By', 'documentation_by')}
        {formInput('FCL Cutoff Date', 'fcl_cutoff_date', { type: 'date' })}
        {formInput('LCL Cutoff Date', 'lcl_cutoff_date', { type: 'date' })}
      </FormSection>

      <FormSection title="Shipping Details">
        {formInput('Shipper Name (Booking Party)', 'shipper_name', { span2: true })}
        {formTextarea('Shipper Address', 'shipper_address')}
        {formInput('Actual Shipper', 'actual_shipper', { span2: true })}
        {formInput('Contact Person', 'contact_person')}
        {formInput('Telephone', 'telephone')}
        {formInput('Email Address', 'email_address', { type: 'email', span2: true })}
        {formInput('Consignee', 'consignee', { span2: true })}
        {formTextarea('Consignee Address', 'consignee_address')}
        {formInput('Notify', 'notify', { span2: true })}
        {formTextarea('Notify Address', 'notify_address')}
      </FormSection>

      <FormSection title="Cargo & Container">
        {formInput('Commodity', 'commodity', { span2: true })}
        {formInput('Receiving Terminal', 'receiving_terminal')}
        {formInput('Final Destination', 'final_destination')}
        {formInput('Transit Days', 'transit_days', { type: 'number' })}
        {formInput('ETA Final Destination', 'eta_final_destination', { type: 'date' })}
        {formInput('Place of Delivery', 'place_of_delivery')}
        {formInput('ETA Place of Delivery', 'eta_place_of_delivery', { type: 'date' })}
        {formInput('Carrier', 'carrier')}
        {formInput('Booking Carrier Ref', 'booking_carrier_ref')}
        {formInput('INTRA Booking No', 'intra_booking_no')}
        {formInput('PO No', 'po_no')}
        {formInput('Email Ref', 'email_ref')}
        {formSelect('Cargo Type', 'cargo_type', ['GENERAL', 'DG'])}
        {formSelect('Freight Term', 'freight_term', ['PREPAID', 'COLLECT'])}
        {formSelect('MB/L Term', 'mbl_term', ['PREPAID', 'COLLECT'])}
        {formInput('No of Packages', 'no_of_packages', { type: 'number' })}
        {formInput('Package Type', 'package_type', { placeholder: 'e.g. Pallets, Cartons' })}
        {formInput('Gross Weight (KG)', 'gross_weight', { type: 'number' })}
        {formInput('Net Weight (KG)', 'net_weight', { type: 'number' })}
        {formInput('Volume (CBM)', 'volume_cbm', { type: 'number' })}
        {formInput('Weight/Measurement Ratio', 'weight_measurement_ratio')}
      </FormSection>

      <div className="rounded-card border border-warning-line bg-warning-bg px-3 py-2 text-control text-fg">
        <strong>Container:</strong> {bkgField('container_count')}x {bkgField('container_size')}
      </div>

      <div className="grid grid-cols-2 gap-x-4 gap-y-3">
        {formSelect('Delivery Type', 'delivery_type_bkg', ['CFS/DOOR', 'DOOR/CFS', 'DOOR/DOOR', 'DOOR/CY', 'CY/DOOR', 'CY/CY', 'CY/CFS', 'CY/RR', 'CFS/CY', 'CFS/CFS', 'DOOR/PORT', 'PORT/DOOR', 'PORT/PORT', 'TILLING TITE', 'CHECK'])}
        {formInput('Incoterm', 'incoterm', { placeholder: 'e.g. FOB, CIF, EXW, DDP' })}
        {formInput('Pickup Type', 'pickup_type')}
        {formInput('Inland Haulage Type', 'inland_haulage_type')}
      </div>

      <FormSection title="B/L Details">
        {formSelect('B/L Issue Type', 'bl_issue_type', ['OWN', 'THROUGH', 'CARRIER BL', 'RMAT', 'SWITCH BL', 'AGENT BL'])}
        {formSelect('HB/L Issue Term', 'hbl_issue_term', ['', 'COPY', 'DRAFT', 'NON-NEGO', 'ORIGINAL', 'SEAWAY', 'SURRENDER', 'AS PER B/L INSTRUCTIONS'])}
        {formSelect('MB/L Issue Term', 'mbl_issue_term', ['', 'COPY', 'DRAFT', 'NON-NEGO', 'ORIGINAL', 'SEAWAY', 'SURRENDER', 'AS PER B/L INSTRUCTIONS'])}
        {formSelect('B/L Format', 'bl_format', ['SELECT HBL FORMAT', 'CLS', 'CLS BDT', 'CLS NONE-NEGO', 'CLS LIGENTIA', 'CLS LOGFRET', 'CLS_FMC', 'CLS_BDT(SW)', 'TRANSMODAL', 'TRANSMODAL(SW)'], 'SELECT HBL FORMAT')}
        {formInput('B/L Number', 'bl_number')}
        {formInput('Shipping Bill No', 'shipping_bill_no')}
        {formInput('B/L Cutoff Date', 'bl_cutoff_date', { type: 'date' })}
        {formInput('B/L Cutoff Time', 'bl_cutoff_time', { type: 'time' })}
        {formInput('VGM Cutoff Date', 'vgm_cutoff_date', { type: 'date' })}
        {formInput('VGM Cutoff Time', 'vgm_cutoff_time', { type: 'time' })}
        {formSelect('Destination Charges', 'destination_charges', ['COLLECT', 'PREPAID'])}
        {formInput('Permit No', 'permit_no')}
      </FormSection>

      {/* One column */}
      <section className="flex flex-col gap-3">
        <SectionHead>Remarks</SectionHead>
        {formTextarea('Marks and Numbers', 'marks_and_numbers', 'Marks, numbers, container numbers...')}
        {formTextarea('Description of Goods', 'description_of_goods', 'Goods description for B/L...')}
        {formTextarea('B/L Instructions', 'bl_instructions', 'Special B/L instructions...')}
        {formTextarea('Remarks (Customer)', 'remarks_customer', 'Customer-facing remarks...')}
        {formTextarea('Remarks (Internal)', 'remarks_internal', 'Internal notes...')}
      </section>

      <div className="flex justify-end">
        <Button variant="primary"
          onClick={() => {
            onMarkBlBookingCreated(blBkg.id)
            onLogActivity({
              actor_role: activeRole as UserRole, actor_id: activeEmployee.id,
              action: `Vessel booking created in Gensoft for ${blBkg.customer_name}.`,
              ref_type: 'booking', ref_id: blBkg.id, customer_name: blBkg.customer_name, pushed_to: 'CS',
              notes: `Customer: ${bkgField('customer')} | Carrier: ${bkgField('carrier')} | Incoterm: ${bkgField('incoterm')}`,
            })
            onFlash(`Vessel booking saved for ${blBkg.customer_name}`)
            setActionModal(null)
          }}>
          Save Booking →
        </Button>
      </div>
    </div>
  )
}
