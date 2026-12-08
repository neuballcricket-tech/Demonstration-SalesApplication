import type { AcceptedQuotationRow } from '../../../../api'
import { formatMoney } from '../../../../lib/money'
import { canBookAcceptedOptionsTogether } from '../quotationAcceptance'
import type { ReactNode } from "react"
import { Ship, X } from "lucide-react"
import { linerDisplay } from "../../../../types"
import type { WorkspaceItem } from "../types"
import { Button, DatePicker, Field, Input, NumberInput, Radio, RadioGroup, Select, Tooltip, type Option } from "../../../ui"
import { labelClass } from "../../../ui/controlStyles"
import { StepHeader, SectionHead } from "../shared/components"
import type { StepContext } from "./context"

export function renderBookingRequestStep(stepCtx: StepContext, actionModal: WorkspaceItem): ReactNode {
  const {
    selectedItem, bkShippingLine, setBkShippingLine, bkContainers, setBkContainers, bkCommodity, setBkCommodity,
    bkCargoReadyDate, setBkCargoReadyDate, bkVessel, setBkVessel, bkVesselEtd, setBkVesselEtd, bkVoyage, setBkVoyage,
    bkPod, setBkPod, bkContractNo, setBkContractNo, bkAgreedRate, setBkAgreedRate, bkRateRemark, setBkRateRemark,
    bkDeliveryTerm, setBkDeliveryTerm, bkHsCode, setBkHsCode, bkBlType, setBkBlType, bkBookingType, setBkBookingType,
    bkReeferTemp, setBkReeferTemp, bkDeliveryAgent, setBkDeliveryAgent, bkSpecificRouting, setBkSpecificRouting,
    bkRaNumber, setBkRaNumber, linerList, handleModalSubmit,
  } = stepCtx
  const isCS = selectedItem.actionKind === 'booking-request'
  const acceptedOptions: AcceptedQuotationRow[] = actionModal.sourceData.acceptedOptions ?? []
  const canCombine = canBookAcceptedOptionsTogether(acceptedOptions)
  const isReefer = bkContainers.some(c => c.type.includes('RF'))
  // Same entries as the old <select>; Select options are keyed by value, so repeated liner names are dropped.
  const brCarrierOptions: Option[] = [
    { value: '', label: '- Select carrier -' },
    ...linerList
      .filter((l, i, all) => all.findIndex(x => x.name === l.name) === i)
      .map(l => ({ value: l.name, label: linerDisplay(l) })),
  ]
  const brContainerOptions: Option[] = [
    { value: "20'GP", label: "20' GP" }, { value: "40'GP", label: "40' GP" },
    { value: "40'HC", label: "40' HC" }, { value: "20'RF", label: "20' RF (Reefer)" },
    { value: "40'RF", label: "40' RF (Reefer)" }, { value: "20'OT", label: "20' OT (Open Top)" },
    { value: "40'OT", label: "40' OT (Open Top)" }, { value: "20'FR", label: "20' FR (Flat Rack)" },
    { value: "40'FR", label: "40' FR (Flat Rack)" },
  ]
  const brText = (label: string, value: string, onChange: (v: string) => void, placeholder: string, required?: boolean) => (
    <Field label={label} required={required}>
      {ids => <Input {...ids} value={value} onChange={e => onChange(e.target.value)} placeholder={placeholder} />}
    </Field>
  )
  return (
    <div className="flex flex-col gap-4">
      <StepHeader title="BOOKING FORMAT REQUEST" subtitle={!isCS ? 'Submitted by CS - review and add RA number' : undefined} />

      <div className="grid grid-cols-2 gap-x-4 gap-y-3">
        <Field label="Carrier" required className="col-span-full">
          {ids => actionModal?.sourceData?.acceptedQuotation?.lin_id && bkShippingLine
            ? <Input {...ids} value={bkShippingLine} readOnly className="bg-canvas font-semibold" />
            : <Select {...ids} value={bkShippingLine} onChange={setBkShippingLine} options={brCarrierOptions} />}
        </Field>

        {acceptedOptions.length > 0 && (
          <div className="border-b border-line px-3 py-2 text-control">
            <strong>Accepted container rates</strong>
            <ul>
              {acceptedOptions.map(option => (
                <li key={option.cont_id ?? option.option_id}>
                  {option.qty} ? {option.container_type} ? {option.destination}
                  {option.agreed_rate != null && ` ? ${formatMoney(option.agreed_rate, option.currency ?? 'USD')}`}
                  {option.vessel && ` ? ${option.vessel}`}
                  {option.voyage && ` / ${option.voyage}`}
                </li>
              ))}
            </ul>
            {!canCombine && <p role="alert">These containers have different booking details and require separate bookings.</p>}
          </div>
        )}
        {/* Containers (dynamic list) */}
        <div className="col-span-full flex flex-col gap-1">
          <span id="ws-br-containers-label" className={labelClass}>
            Containers<span aria-hidden="true" className="ml-0.5 text-danger">*</span>
            <span className="ml-1 font-normal text-fg-muted normal-case">({bkContainers.reduce((s, c) => s + c.qty, 0)})</span>
          </span>
          <div role="group" aria-labelledby="ws-br-containers-label" className="flex flex-col gap-2">
            {bkContainers.map((ctn, ci) => (
              <div key={ci} className="flex items-center gap-2">
                <NumberInput aria-label={`Quantity, container ${ci + 1}`} aria-required className="w-18 text-center"
                  min={1} value={ctn.qty}
                  onChange={e => setBkContainers((prev: {type: string; qty: number}[]) => prev.map((c: {type: string; qty: number}, i: number) => i === ci ? { ...c, qty: Math.max(1, parseInt(e.target.value) || 1) } : c))} />
                <span aria-hidden="true" className="text-control text-fg-muted">×</span>
                <Select aria-label={`Type, container ${ci + 1}`} aria-required className="flex-1" options={brContainerOptions}
                  value={ctn.type} onChange={v => setBkContainers((prev: {type: string; qty: number}[]) => prev.map((c: {type: string; qty: number}, i: number) => i === ci ? { ...c, type: v } : c))} />
                {bkContainers.length > 1 && (
                  <Tooltip content="Remove">
                    <Button variant="ghost" className="w-8 px-0 text-danger" aria-label={`Remove container ${ci + 1}`}
                      icon={<X size={14} aria-hidden="true" />}
                      onClick={() => setBkContainers((prev: {type: string; qty: number}[]) => prev.filter((_: {type: string; qty: number}, i: number) => i !== ci))} />
                  </Tooltip>
                )}
              </div>
            ))}
          </div>
          <Button size="sm" className="mt-1 self-start"
            onClick={() => setBkContainers((prev: {type: string; qty: number}[]) => [...prev, { type: "20'GP", qty: 1 }])}>
            + Add Container
          </Button>
        </div>

        {brText('Commodity', bkCommodity, setBkCommodity, 'e.g. Coconut Milk, Garments')}
        <Field label="Cargo Ready Date" required>
          {ids => <DatePicker {...ids} value={bkCargoReadyDate} onChange={setBkCargoReadyDate} />}
        </Field>
        {brText('Vessel', bkVessel, setBkVessel, 'e.g. MSC Asya', true)}
        <Field label="ETD" required>
          {ids => <DatePicker {...ids} value={bkVesselEtd} onChange={setBkVesselEtd} />}
        </Field>
        {brText('Voyage', bkVoyage, setBkVoyage, 'e.g. MA622R', true)}
        {brText('POD', bkPod, setBkPod, 'Port of Discharge')}
        <Field label="Customer" className="col-span-full">
          {ids => <Input {...ids} value={selectedItem.customerName} readOnly className="bg-canvas font-semibold" />}
        </Field>
        <Field label="Agreed Rate" required>
          {ids => (
            <div className="relative">
              <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 left-2.5 flex items-center text-control text-fg-muted">$</span>
              <Input {...ids} type="number" min={0} step="any" className="pl-6"
                value={bkAgreedRate} onChange={e => { const v = e.target.value; if (v === '' || /^\d*\.?\d*$/.test(v)) setBkAgreedRate(v) }} placeholder="e.g. 1200" />
            </div>
          )}
        </Field>
        {brText('Rate Remark', bkRateRemark, setBkRateRemark, 'e.g. As per contract, TBD')}
        {brText('Delivery Term', bkDeliveryTerm, setBkDeliveryTerm, 'CY/CY', true)}
        {brText('HS Code', bkHsCode, setBkHsCode, 'Harmonized System code', true)}
      </div>

      <section className="flex flex-col gap-3">
        <SectionHead>Special Instructions</SectionHead>
        <div className="grid grid-cols-2 gap-x-4 gap-y-3">
          {/* Contract No + RA No (mutually exclusive) */}
          <Field label="Contract No">
            {ids => <Input {...ids}
              value={bkContractNo} onChange={e => { setBkContractNo(e.target.value); if (e.target.value) setBkRaNumber('') }}
              disabled={!!bkRaNumber} placeholder={bkRaNumber ? 'N/A (RA No is set)' : 'e.g. 26-751GAC'} />}
          </Field>
          <Field label="RA No">
            {ids => <Input {...ids} className="font-semibold"
              value={bkRaNumber} onChange={e => { setBkRaNumber(e.target.value); if (e.target.value) setBkContractNo('') }}
              disabled={!!bkContractNo} placeholder={bkContractNo ? 'N/A (Contract is set)' : 'Liner booking ref'} />}
          </Field>
          {bkContractNo && bkRaNumber && (
            <div className="col-span-full rounded-card border border-danger-line bg-danger-bg px-3 py-1.5 text-label font-semibold text-danger">
              A customer cannot have both Contract No and RA No. Please clear one.
            </div>
          )}
          <div className="col-span-full">
            {brText('Specific Routing', bkSpecificRouting, setBkSpecificRouting, 'e.g. via Singapore, avoid Suez')}
          </div>
          <div className="flex flex-col gap-1">
            <span id="ws-br-bltype-label" className={labelClass}>BL Type<span aria-hidden="true" className="ml-0.5 text-danger">*</span></span>
            <RadioGroup aria-labelledby="ws-br-bltype-label" aria-required orientation="horizontal" className="min-h-8 justify-center"
              value={bkBlType} onChange={v => setBkBlType(v as 'OBL' | 'Seaway Bill')}>
              {(['OBL', 'Seaway Bill'] as const).map(t => <Radio key={t} value={t}>{t}</Radio>)}
            </RadioGroup>
          </div>
          <div className="flex flex-col gap-1">
            <span id="ws-br-booking-type-label" className={labelClass}>If MKL/SAF (Spot/FAK)</span>
            <RadioGroup aria-labelledby="ws-br-booking-type-label" orientation="horizontal" className="min-h-8 justify-center"
              value={bkBookingType} onChange={v => setBkBookingType(v as 'Spot' | 'FAK')}>
              {(['Spot', 'FAK'] as const).map(t => <Radio key={t} value={t}>{t} Booking</Radio>)}
            </RadioGroup>
          </div>
          {brText('Reefer/PTI', bkReeferTemp, setBkReeferTemp, isReefer ? 'e.g. -18°C, PTI required' : 'N/A')}
          {brText('Delivery Agent', bkDeliveryAgent, setBkDeliveryAgent, 'Will advise / agent name')}
        </div>
      </section>

      {/* Submit */}
      {(() => {
        const missingFields: string[] = []
        if (!bkShippingLine) missingFields.push('Carrier')
        if (!bkContainers.length) missingFields.push('Containers')
        if (!canCombine) missingFields.push('Compatible container booking details')
        if (!bkVessel) missingFields.push('Vessel')
        if (!bkVesselEtd) missingFields.push('ETD')
        if (!bkVoyage) missingFields.push('Voyage')
        if (!bkCargoReadyDate) missingFields.push('Cargo Ready Date')
        if (!bkAgreedRate) missingFields.push('Agreed Rate')
        if (!bkDeliveryTerm) missingFields.push('Delivery Term')
        if (!bkHsCode) missingFields.push('HS Code')
        if (!bkBlType) missingFields.push('BL Type')
        const bookingDisabled = missingFields.length > 0
        return (
          <div className="flex flex-col gap-2">
            {bookingDisabled && (
              <div className="text-label text-danger">
                Missing required fields: {missingFields.join(', ')}
              </div>
            )}
            <div className="flex justify-end">
              <Button variant="primary" onClick={handleModalSubmit} disabled={bookingDisabled}
                icon={<Ship size={14} aria-hidden="true" />}>
                {isCS ? 'Create Booking & Send to Procurement' : 'Assign RA Number & Move to Booking'}
              </Button>
            </div>
          </div>
        )
      })()}
    </div>
  )
}
