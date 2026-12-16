import type { ReactNode } from "react"
import { Send } from "lucide-react"
import type { Booking } from "../../../../types"
import { Button, DatePicker, Field, Input, Textarea } from "../../../ui"
import { cn } from "../../../../lib/cn"
import { StepHeader, SectionHead, SummaryRow } from "../shared/components"
import type { StepContext } from "./context"

export function renderAttachReleaseOrderStep(stepCtx: StepContext): ReactNode {
  const { selectedItem, roFields, setRoFields, formNote, setFormNote, handleModalSubmit } = stepCtx
  const roBkg = selectedItem.sourceData.booking as Booking
  const roGroup = (title: string, grid: string, children: ReactNode) => (
    <div className="flex flex-col gap-1.5">
      <h4 className="m-0 text-label font-bold tracking-label text-primary uppercase">{title}</h4>
      <div className={cn('grid gap-x-4 gap-y-3', grid)}>{children}</div>
    </div>
  )
  return (
    <div className="flex flex-col gap-4">
      <div>
        <StepHeader className="mb-px rounded-b-none" title="RELEASE ORDER" subtitle="Attach & send to CS" />
        {/* Booking summary - read-only */}
        <div className="overflow-hidden rounded-b-card border border-line-soft bg-surface">
          {[
            { label: 'Customer',   value: roBkg.customer_name },
            { label: 'Carrier',    value: roBkg.shipping_line || '-' },
            { label: 'Container',  value: roBkg.container_summary ?? `${roBkg.quantity}x ${roBkg.container_type}` },
            { label: 'Vessel',     value: roBkg.vessel_name || '-' },
            { label: 'Voyage',     value: roBkg.voyage_number || '-' },
            { label: 'Route',      value: `${roBkg.origin} → ${roBkg.destination}` },
          ].map(({ label, value }) => (
            <SummaryRow key={label} label={label} strong={false} className="last:border-b-0">{value}</SummaryRow>
          ))}
        </div>
      </div>

      {/* Release Order Fields - structured form matching liner release order format */}
      <section className="flex flex-col gap-4">
        <SectionHead>Release Order Details</SectionHead>

        {roGroup('Liner Reference', 'grid-cols-3', <>
          <Field label="Reference Nbr">
            {ids => <Input {...ids} value={roFields.reference_nbr}
              onChange={e => setRoFields(f => ({ ...f, reference_nbr: e.target.value }))}
              placeholder="e.g. EBKG16474591" />}
          </Field>
          <Field label="Pick Up Empty Date">
            {ids => <DatePicker {...ids} value={roFields.pickup_empty_date}
              onChange={v => setRoFields(f => ({ ...f, pickup_empty_date: v }))} />}
          </Field>
          <Field label="Validity Expiration">
            {ids => <DatePicker {...ids} value={roFields.validity_expiration_date}
              onChange={v => setRoFields(f => ({ ...f, validity_expiration_date: v }))} />}
          </Field>
        </>)}

        {roGroup('Pick Up Depot', 'grid-cols-[1fr_2fr]', <>
          <Field label="Depot Name">
            {ids => <Input {...ids} value={roFields.pickup_depot}
              onChange={e => setRoFields(f => ({ ...f, pickup_depot: e.target.value }))}
              placeholder="e.g. Spectra Integrated Logistics" />}
          </Field>
          <Field label="Depot Address">
            {ids => <Input {...ids} value={roFields.pickup_depot_address}
              onChange={e => setRoFields(f => ({ ...f, pickup_depot_address: e.target.value }))}
              placeholder="Full address" />}
          </Field>
        </>)}

        {roGroup('Cargo', 'grid-cols-[2fr_1fr]', <>
          <Field label="Cargo Description">
            {ids => <Input {...ids} value={roFields.cargo_description}
              onChange={e => setRoFields(f => ({ ...f, cargo_description: e.target.value }))}
              placeholder="e.g. Coconut Milk" />}
          </Field>
          <Field label="Cargo Weight (kg)">
            {ids => <Input {...ids} value={roFields.cargo_weight}
              onChange={e => setRoFields(f => ({ ...f, cargo_weight: e.target.value }))}
              placeholder="e.g. 16,000" />}
          </Field>
        </>)}

        {roGroup('Vessel Schedule', 'grid-cols-3', <>
          <Field label="Cut-Off Date">
            {ids => <DatePicker {...ids} value={roFields.cut_off_date}
              onChange={v => setRoFields(f => ({ ...f, cut_off_date: v }))} />}
          </Field>
          <Field label="ETD">
            {ids => <DatePicker {...ids} value={roFields.etd}
              onChange={v => setRoFields(f => ({ ...f, etd: v }))} />}
          </Field>
          <Field label="ETA (Destination)">
            {ids => <DatePicker {...ids} value={roFields.eta}
              onChange={v => setRoFields(f => ({ ...f, eta: v }))} />}
          </Field>
        </>)}

        {/* Optional */}
        <Field label="Next Port of Discharge (if transshipment)">
          {ids => <Input {...ids} value={roFields.next_port_of_discharge ?? ''}
            onChange={e => setRoFields(f => ({ ...f, next_port_of_discharge: e.target.value }))}
            placeholder="Optional - leave blank for direct service" />}
        </Field>
      </section>

      {/* Notes */}
      <Field label="Notes for CS (optional)">
        {ids => <Textarea {...ids} rows={2} className="resize-y"
          value={formNote} onChange={e => setFormNote(e.target.value)}
          placeholder="Any instructions or remarks for the CS team…" />}
      </Field>
      {/* Submit */}
      <div className="flex justify-end">
        <Button variant="primary" disabled={!roFields.reference_nbr.trim()} icon={<Send size={14} aria-hidden="true" />}
          onClick={handleModalSubmit}>
          Send Release Order to CS
        </Button>
      </div>
    </div>
  )
}
