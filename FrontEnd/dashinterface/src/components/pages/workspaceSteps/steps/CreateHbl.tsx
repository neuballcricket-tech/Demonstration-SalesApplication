import type { ReactNode } from "react"
import { X } from "lucide-react"
import type { Booking } from "../../../../types"
import type { WorkspaceItem, BlContainerRow } from "../types"
import { Button, Checkbox, DatePicker, Field, Input, Select, Textarea, Tooltip } from "../../../ui"
import PackageTypeCombobox from "../../../shared/PackageTypeCombobox"
import { cn } from "../../../../lib/cn"
import { StepHeader, CollapsibleHead } from "../shared/components"
import type { StepContext } from "./context"

export function renderCreateHblStep(stepCtx: StepContext, actionModal: WorkspaceItem): ReactNode {
  const {
    hblField, setHblField, hblContainers, setHblContainers, hblCollapsed, toggleHblSection, formNote, setFormNote,
    packageTypes,
  } = stepCtx
  const chblBkg = actionModal.sourceData.booking as Booking
  // Helper: input field
  const hInput = (label: string, key: string, opts?: { placeholder?: string; readOnly?: boolean; span2?: boolean; type?: string }) => (
    <Field label={label} className={cn(opts?.span2 && 'col-span-full')}>
      {ids => opts?.type === 'date'
        ? <DatePicker {...ids} value={hblField(key)} onChange={v => setHblField(key, v)} />
        : <Input {...ids} type={opts?.type || 'text'}
          value={hblField(key)}
          onChange={e => setHblField(key, e.target.value)}
          placeholder={opts?.placeholder || ''} readOnly={opts?.readOnly} className={cn(opts?.readOnly && 'bg-canvas')} />}
    </Field>
  )
  const hTextarea = (label: string, key: string, rows: number, placeholder?: string) => (
    <Field label={label} className="col-span-full">
      {ids => <Textarea {...ids} rows={rows} className="resize-y"
        value={hblField(key)}
        onChange={e => setHblField(key, e.target.value)}
        placeholder={placeholder || ''} />}
    </Field>
  )
  const hSelect = (label: string, key: string, options: string[]) => (
    <Field label={label}>
      {ids => <Select {...ids} value={hblField(key)} onChange={v => setHblField(key, v)}
        options={options.map(o => ({ value: o, label: o || '-' }))} />}
    </Field>
  )
  // Sits at the bottom of its grid cell, level with the inputs beside it.
  const hCheck = (label: string, key: string) => (
    <Checkbox className="h-8 self-end" checked={hblField(key) === '1'}
      onChange={checked => setHblField(key, checked ? '1' : '0')}>
      {label}
    </Checkbox>
  )
  // Collapsible section: heading plus a 3-column (or 2-column) grid of fields.
  const hSection = (sectionId: string, title: string, hint: string | undefined, cols: string, children: ReactNode) => (
    <section className="flex flex-col gap-3">
      <CollapsibleHead title={title} hint={hint} collapsed={!!hblCollapsed[sectionId]} onToggle={() => toggleHblSection(sectionId)} />
      {!hblCollapsed[sectionId] && <div className={cn('grid gap-x-4 gap-y-3', cols)}>{children}</div>}
    </section>
  )
  const updateRow = (idx: number, patch: Partial<BlContainerRow>) => {
    const u = [...hblContainers]; u[idx] = { ...u[idx], ...patch }; setHblContainers(u)
  }
  const hblColumns: { key: keyof BlContainerRow; label: string; width: string; type?: string }[] = [
    { key: 'containerNo', label: 'Container #', width: 'w-[15%]' },
    { key: 'size', label: 'Size', width: 'w-[8%]' },
    { key: 'type', label: 'Type', width: 'w-[8%]' },
    { key: 'shipmentType', label: 'SHP Type', width: 'w-[12%]' },
    { key: 'sealNo', label: 'Seal No', width: 'w-[11%]' },
    { key: 'packages', label: 'Pkgs', width: 'w-[9%]', type: 'number' },
    { key: 'packageType', label: 'Pkg Type', width: 'w-[11%]' },
    { key: 'grossWeight', label: 'G/W', width: 'w-[10%]', type: 'number' },
    { key: 'cbm', label: 'CBM', width: 'w-[9%]', type: 'number' },
  ]

  return (
    <div className="flex flex-col gap-4">
      <StepHeader title="HOUSE BILL OF LADING" subtitle={`${chblBkg.customer_name} · ${chblBkg.origin} → ${chblBkg.destination}`} />

      {/* Booking summary strip */}
      <div className="rounded-card border border-line-soft bg-primary-subtle px-3.5 py-2.5 text-control text-fg">
        <strong>{chblBkg.customer_name}</strong> - {chblBkg.origin} → {chblBkg.destination}
        <div className="mt-0.5 text-fg-muted">
          {chblBkg.quantity}x {chblBkg.container_type} · {chblBkg.shipping_line || 'No liner'} · Job Ref: {chblBkg.job_reference_number || 'N/A'}
        </div>
      </div>

      {/* Section 1: Job & Header Information */}
      {hSection('hbl-jobheader', 'Job & Header Information', 'Voyage & schedule details', 'grid-cols-3', <>
        {hInput('Job #', 'jobNumber')}
        {hInput('Vessel / Voyage', 'vesselVoyage', { readOnly: true })}
        {hInput('ETA Colombo, Sri Lanka', 'etaColombo', { type: 'date' })}
        {hInput('SOB Date Colombo, Sri Lanka', 'sobDate', { type: 'date' })}
        {hInput('Warehouse', 'warehouse')}
        {hInput('Yard / Depot', 'yardDepot')}
        {hInput('FCL Cut Off', 'fclCutOff', { type: 'date' })}
        {hInput('No. of CNTR & Type', 'noOfCntrType', { readOnly: true })}
        {hInput('Remarks', 'hdrRemarks')}
        {hInput('Destination', 'hdrDestination')}
        {hInput('ETA Destination', 'etaDestination', { type: 'date' })}
        {hInput('Destination Agent', 'destinationAgent')}
        {hInput('Carrier', 'carrier', { readOnly: true })}
        {hInput('Carrier Ref #', 'carrierRef')}
        {hInput('Exchange Rate', 'exchangeRate')}
        {hSelect('Container Type', 'containerTypeDropdown', ["20'GP", "40'GP", "40'HC", "20'RF", "40'RF", "20'OT", "40'OT", "45'HC"])}
      </>)}

      {/* Section 2: B/L Details */}
      {hSection('hbl-bl', 'B/L Details', 'Identifiers', 'grid-cols-3', <>
        {hSelect('Branch', 'branch', ['COLOMBO', 'GALLE', 'HAMBANTOTA'])}
        {hInput('Booking No.', 'bookingNo', { readOnly: true })}
        {hSelect('Shipment Category', 'shipmentCategory', ['LOCAL EXPORT', 'RE-EXPORT', 'TRANSHIPMENT', 'CROSS TRADE'])}
        {hSelect('B/L Type', 'blType', ['OWN', 'THROUGH', 'CARRIER BL', 'RMAT', 'SWITCH BL', 'AGENT BL'])}
        {hInput('Sub Job / House BL #', 'houseBlNo', { placeholder: 'System-generated' })}
        {hInput('Custom BL #', 'customBlNo')}
        {hInput('STT #', 'sttNo', { placeholder: 'Transhipment only' })}
        {hInput('HS Code', 'hsCode', { placeholder: 'e.g. 2009.89' })}
      </>)}

      {/* Section 3: Shipper / Consignee / Notify */}
      {hSection('hbl-parties', 'Shipper, Consignee & Notify', 'Shipper, consignee, notify party', 'grid-cols-2', <>
        {hInput('Shipper Name *', 'shipperName', { span2: true })}
        {hTextarea('Shipper Address', 'shipperAddress', 3)}
        {hInput('Shipper Reference (PO#)', 'shipperRef')}
        {hCheck('Display on Shipper Invoice', 'displayOnShipperInvoice')}
        {hInput('Email Reference', 'emailRef', { span2: true })}
        {hInput('Consignee Name *', 'consigneeName', { span2: true })}
        {hTextarea('Consignee Address', 'consigneeAddress', 3)}
        {hSelect('Notify Type', 'notifyType', ['', 'NONE', 'SAME AS CONSIGNEE'])}
        {hInput('Notify Name', 'notifyName')}
        {hTextarea('Notify Address', 'notifyAddress', 3)}
        {hInput('Also Notify', 'alsoNotify', { span2: true })}
      </>)}

      {/* Section 4: Operational & Customer Metadata */}
      {hSection('hbl-operational', 'Operational & Customer Metadata', undefined, 'grid-cols-3', <>
        {hSelect('Customer Category', 'customerCategory', ['CUSTOMER', 'FORWARDER'])}
        {hSelect('Business Type', 'businessType', ['SALES NOMINATION', 'AGENT NOMINATION', 'FREE HAND'])}
        {hInput('Customer / Shipper', 'customerShipper')}
        {hInput('Billing Party', 'billingParty')}
        {hInput('Sales Person', 'salesPerson')}
        {hInput('CS Executive', 'csExecutive')}
        {hInput('Documentation By', 'documentationBy')}
        {hInput('Introduce By', 'introducedBy')}
        {hSelect('Cargo Type', 'cargoType', ['GENERAL', 'DG'])}
        {hInput('Commodity', 'commodity')}
        {hCheck('Show Containers on Attachment', 'showContainersOnAttachment')}
        {hInput('No. of Containers on BL', 'noOfContainersOnBl', { type: 'number' })}
      </>)}

      {/* Section 5: Containers & Package Details */}
      <section className="flex flex-col gap-3">
        <CollapsibleHead title="Containers & Package Details" hint={`${hblContainers.length} row(s)`}
          collapsed={!!hblCollapsed['hbl-containers']} onToggle={() => toggleHblSection('hbl-containers')} />
        {!hblCollapsed['hbl-containers'] && (<>
          {/* Container rows table */}
          <div className="flex flex-col items-start gap-2 overflow-x-auto">
            <table className="w-full table-fixed border-collapse text-label">
              <thead>
                <tr className="bg-canvas">
                  {hblColumns.map(c => (
                    <th key={c.key} className={cn(c.width, 'border-b border-line-soft px-0.5 py-1.5 text-left font-semibold text-fg-label')}>{c.label}</th>
                  ))}
                  <th className="w-[7%] border-b border-line-soft"><span className="sr-only">Remove</span></th>
                </tr>
              </thead>
              <tbody>
                {hblContainers.map((row, idx) => (
                  <tr key={idx}>
                    {hblColumns.map(c => (
                      <td key={c.key} className="px-0.5 py-1">
                        {c.key === 'packageType' ? (
                          <PackageTypeCombobox aria-label={`${c.label} row ${idx + 1}`} items={packageTypes} controlSize="sm"
                            value={row.packageType} onChange={v => updateRow(idx, { packageType: v })} />
                        ) : (
                          <Input aria-label={`${c.label} row ${idx + 1}`} type={c.type} className="px-1.5"
                            value={row[c.key]} onChange={e => updateRow(idx, { [c.key]: e.target.value })} />
                        )}
                      </td>
                    ))}
                    <td className="px-0.5 py-1">
                      {hblContainers.length > 1 && (
                        <Tooltip content="Remove">
                          <Button variant="ghost" className="w-8 px-0" aria-label={`Remove container row ${idx + 1}`}
                            icon={<X size={14} aria-hidden="true" />}
                            onClick={() => setHblContainers(hblContainers.filter((_, i) => i !== idx))} />
                        </Tooltip>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <Button size="sm"
              onClick={() => setHblContainers([...hblContainers, { containerNo: '', size: '20', type: 'GP', shipmentType: 'FCL/FCL', sealNo: '', packages: '', packageType: '', grossWeight: '', cbm: '' }])}>
              + Add Container
            </Button>
          </div>

          {/* Package summary */}
          <div className="grid grid-cols-3 gap-x-4 gap-y-3">
            {hInput('No. of Packages in Figures', 'totalPackages', { type: 'number' })}
            <Field label="Package Type">
              {ids => <PackageTypeCombobox {...ids} items={packageTypes} value={hblField('packageType')} onChange={v => setHblField('packageType', v)} />}
            </Field>
            {hSelect('Print Details', 'printDetails', ['PACKAGE DETAILS', 'CONTAINER DETAILS', 'BOTH', 'NONE'])}
            {hInput('Gross Weight', 'grossWeight', { type: 'number' })}
            {hSelect('Print With (Decimals)', 'printGrossDecimals', ['0', '1', '2', '3'])}
            {hSelect('Print With (Unit)', 'printGrossUnit', ['KGS', 'LBS', 'MT'])}
            {hInput('Net Weight', 'netWeight', { type: 'number' })}
            {hSelect('Print With (Weight)', 'printNetWith', ['BOTH', 'GROSS ONLY', 'NET ONLY', 'NONE'])}
            {hInput('CBM (Volume)', 'cbm', { type: 'number' })}
            {hSelect('Print Decimals', 'printCbmDecimals', ['0', '1', '2', '3'])}
            {hInput('Weight / Measurement Ratio', 'wmRatio', { type: 'number' })}
          </div>
          {hTextarea('Marks & Numbers', 'marksNumbers', 4, 'CONTAINER AND SEAL DETAILS AS PER ATTACHED SHEET')}
        </>)}
      </section>

      {/* Section 6: Goods Description & Routing */}
      {hSection('hbl-goods', 'Goods Description & Routing', undefined, 'grid-cols-3', <>
        {hTextarea('Description Prefix (Top)', 'descriptionPrefixTop', 3)}
        {hTextarea('Description of Goods *', 'descriptionOfGoods', 5, 'e.g. 06X20GP CONTAINERS FCL/FCL...')}
        {hTextarea('Description Prefix (Bottom)', 'descriptionPrefixBottom', 3)}
        {hTextarea('Liner B/L Description', 'linerBlDescription', 4, 'What goes to the carrier for the master bill')}
        {hCheck("Print to B/L Shipper's Load Count & Seal", 'printToBlShipperSeal')}
        {hSelect('Attach Sheet', 'attachSheet', ['', 'NONE', 'PAGE 1', 'PAGE 2', 'ALL PAGES'])}
        {hSelect('Delivery Type', 'deliveryType', ['CFS/DOOR', 'DOOR/CFS', 'DOOR/DOOR', 'DOOR/CY', 'CY/DOOR', 'CY/CY', 'CY/CFS', 'CY/RR', 'CFS/CY', 'CFS/CFS', 'DOOR/PORT', 'PORT/DOOR', 'PORT/PORT'])}
        {hSelect('Incoterm', 'incoterm', ['', 'EXW', 'FCA', 'FAS', 'FOB', 'CFR', 'CIF', 'CPT', 'CIP', 'DAP', 'DPU', 'DDP'])}
        {hSelect('Country of Origin', 'countryOfOrigin', ['SRI LANKA', 'INDIA', 'CHINA', 'BANGLADESH', 'VIETNAM', 'THAILAND', 'PAKISTAN'])}
        {hInput('Port of Loading', 'portOfLoading')}
        {hInput('Port of Discharge', 'portOfDischarge')}
        {hInput('Port of Discharge ETA', 'podEta', { type: 'date' })}
        {hInput('Port of Discharge ATA', 'podAta', { type: 'date' })}
        {hInput('Final Destination', 'finalDestination')}
        {hInput('Final Destination ETA', 'fdEta', { type: 'date' })}
        {hInput('Final Destination ATA', 'fdAta', { type: 'date' })}
        {hInput('Place of Delivery', 'placeOfDelivery')}
        {hInput('Place of Delivery ETA', 'podelEta', { type: 'date' })}
        {hInput('Place of Delivery ATA', 'podelAta', { type: 'date' })}
        {hInput('Transit Time', 'transitTime', { type: 'number' })}
        {hTextarea('SAP Description', 'sapDescription', 3)}
      </>)}

      {/* Section 7: Freight & Financials */}
      {hSection('hbl-freight', 'Freight & Financials', undefined, 'grid-cols-3', <>
        {hInput('Delivery No', 'deliveryNo')}
        {hInput('Place of BL Issued', 'placeOfBlIssued')}
        {hInput('Date of BL Issued', 'dateOfBlIssued', { type: 'date' })}
        {hInput('Place of Receipt', 'placeOfReceipt')}
        {hInput('Shipped on Board Date', 'shippedOnBoardDate', { type: 'date' })}
        {hSelect('Freight Term', 'freightTerm', ['PREPAID', 'COLLECT'])}
        {hInput('Freight Amount', 'freightAmount', { type: 'number' })}
        {hTextarea('Freight Payable At', 'freightPayableAt', 2)}
        {hTextarea('Freight Term Details', 'freightTermDetails', 2)}
        {hSelect('Destination Charges', 'destinationCharges', ['COLLECT', 'PREPAID'])}
        {hSelect('Origin Charges', 'originCharges', ['PREPAID', 'COLLECT'])}
        {hSelect('Received for Shipment', 'receivedForShipment', ['NO', 'YES'])}
        {hTextarea('Remarks', 'remarks', 3)}
        {hInput('POD Agent', 'podAgent')}
      </>)}

      {/* Section 8: POD Agent, B/L Terms & Manifest */}
      {hSection('hbl-terms', 'POD Agent, B/L Terms & Manifest', undefined, 'grid-cols-3', <>
        {hTextarea('POD Agent Address', 'podAgentAddress', 3)}
        {hInput('Contact Person', 'contactPerson')}
        {hInput('B/L Term', 'blTerm')}
        {hSelect('No. of Original BLs', 'noOfOriginalBls', ['ZERO (0)', 'ONE (1)', 'TWO (2)', 'THREE (3)'])}
        {hSelect('BL Status', 'blStatus', ['', 'ORIGINAL', 'SURRENDERED', 'SEAWAY', 'EXPRESS'])}
        {hCheck('Hold Cargo', 'holdCargo')}
        {hCheck('Email Surrender Letter', 'emailSurrenderLetter')}
        {hInput('Permit No', 'permitNo')}
        {hInput('Agent for Carrier', 'agentForCarrier')}
        {hCheck('Print Agent for Carrier', 'printAgentForCarrier')}
        {hInput('Detention Days', 'detentionDays', { placeholder: 'e.g. 14 DAYS FREE DETENTION & DEMURRAGE AT DESTINATION' })}
        {hCheck('Display on Carrier Draft', 'displayOnCarrierDraft')}
        {hCheck('Display Tariff Charges', 'displayTariffCharges')}
        {hCheck('Display Additional Text', 'displayAdditionalText')}
        {hSelect('B/L Format', 'blFormat', ['SELECT HBL FORMAT', 'CLS', 'CLS BDT', 'CLS NONE-NEGO', 'CLS LIGENTIA', 'CLS LOGFRET', 'CLS_FMC', 'CLS_BDT(SW)', 'TRANSMODAL', 'TRANSMODAL(SW)'])}
        {hCheck('Draft Confirmed', 'draftConfirmed')}
      </>)}

      {/* Manifest Charges Table */}
      <section className="flex flex-col gap-3">
        <CollapsibleHead title="Manifest Charges" hint="Freight charges breakdown"
          collapsed={!!hblCollapsed['hbl-manifest']} onToggle={() => toggleHblSection('hbl-manifest')} />
        {!hblCollapsed['hbl-manifest'] && (
          <p className="m-0 text-label text-fg-muted italic">
            Manifest charges will be managed via the Gensoft integration. Enter charges in Gensoft after saving the HBL.
          </p>
        )}
      </section>

      {/* Notes */}
      <Field label="Notes (optional)">
        {ids => <Input {...ids} value={formNote}
          onChange={e => setFormNote(e.target.value)} placeholder="Internal notes..." />}
      </Field>
    </div>
  )
}
