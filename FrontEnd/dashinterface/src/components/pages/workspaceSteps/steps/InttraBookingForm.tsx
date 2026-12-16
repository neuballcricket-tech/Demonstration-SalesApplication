import type { ReactNode } from "react"
import { AlertTriangle, Globe, Loader2, Plus, X } from "lucide-react"
import { linerDisplay, type Booking, type LinerRecord, type ValidationIssue } from "../../../../types"
import { Button, Checkbox, DatePicker, Field, Input, NumberInput, Select, Textarea, Tooltip, type Option } from "../../../ui"
import PortCombobox from "../../../shared/PortCombobox"
import HsCodeCombobox from "../../../shared/HsCodeCombobox"
import PackageTypeCombobox from "../../../shared/PackageTypeCombobox"
import type { HsCodeRecord, PackageTypeRecord } from "../../../../api"
import { cn } from "../../../../lib/cn"
import { SectionHead, StepHeader } from "../shared/components"
import {
  EXPECTED_HAULAGE, INCOTERM_TERMS, UNLOC_RE, expectedPaymentUnloc, incotermPaymentTerm, routeFromForm,
  computeAdvisories, parseBackendErrors, backendFieldToFormKey, mergeValidationIssues,
} from "../inttraValidation"
import {
  INTTRA_EQUIPMENT, INTTRA_LEGS, INTTRA_PACKAGES, INTTRA_PARTIES, INTTRA_REFERENCES, addInttraRow, inttraCharges,
  inttraCount, inttraMissingFields, removeInttraRow, setInttraPartyCarrier, setInttraPartyRole, type InttraList,
} from "../inttraForm"
import type { StepContext } from "./context"

type FormGet = (key: string) => string
type FormSet = (key: string, value: string) => void

const opts = (values: string[]): Option[] => values.map(v => ({ value: v, label: v }))

const CONTACT_TYPES: Option[] = [
  { value: 'InformationContact', label: 'Information Contact' },
  { value: 'NotificationContact', label: 'Notification Contact' },
  { value: 'ConfirmedWith', label: 'Confirmed With' },
  { value: 'EquipmentContact', label: 'Equipment Contact' },
  { value: 'EmergencyDangerousGoodsContact', label: 'Emergency DG Contact' },
]
const MOVE_TYPES: Option[] = [
  { value: 'PortToPort', label: 'Port to Port' },
  { value: 'DoorToDoor', label: 'Door to Door' },
  { value: 'PortToDoor', label: 'Port to Door' },
  { value: 'DoorToPort', label: 'Door to Port' },
]
const SERVICE_TYPES = opts(['FCL', 'LCL'])
const INCOTERMS: Option[] = [{ value: '', label: '- None -' }, ...opts(Object.keys(INCOTERM_TERMS))]
const IDENTIFIER_TYPES: Option[] = [{ value: 'UNLOC', label: 'UNLOC' }, { value: 'PartnerAlias', label: 'Partner Alias' }]
const DATE_TYPES: Option[] = [
  { value: 'EarliestDepartureDate', label: 'Earliest Departure' },
  { value: 'LatestDeliveryDate', label: 'Latest Delivery' },
  { value: 'EstimatedDepartureDate', label: 'Estimated Departure' },
  { value: 'EstimatedArrivalDate', label: 'Estimated Arrival' },
  { value: 'BLReleaseDate', label: 'B/L Release' },
  { value: 'AMSFilingDueDate', label: 'AMS Filing Due' },
  { value: 'ClosingDate', label: 'Closing Date' },
]
const DATE_FORMATS = opts(['CCYYMMDDHHMM', 'CCYYMMDD', 'CCYYMMDDHHMMSS', 'YYMMDDHHMM'])
const CARGO_INDICATORS = [
  { key: 'cargoHazardous', label: 'Hazardous' },
  { key: 'cargoControlledEnvironment', label: 'Controlled Environment' },
  { key: 'cargoEnvironmentalPollutant', label: 'Environmental Pollutant' },
  { key: 'cargoOutOfGauge', label: 'Out of Gauge' },
] as const
const LEG_STAGES: Option[] = [
  { value: 'MainCarriage', label: 'Main Carriage' },
  { value: 'PreCarriage', label: 'Pre-Carriage' },
  { value: 'OnCarriage', label: 'On-Carriage' },
]
const MODES = opts(['MaritimeTransport', 'RailTransport', 'RoadTransport', 'InlandWaterTransport', 'Rail_WaterTransport', 'Rail_RoadTransport', 'Road_WaterTransport'])
const MEANS = opts(['OceanVessel', 'ContainerShip', 'BulkCarrier', 'FeederVessel', 'Ship', 'Rail', 'Road', 'RailOrRoad', 'Barge', 'Truck', 'Other', 'NotSpecified'])
const ROLES: Option[] = [{ value: '', label: '- Select -' }, ...opts(['Carrier', 'Booker', 'Shipper', 'Forwarder', 'Consignee', 'ContractParty', 'MainNotifyParty', 'FirstAdditionalNotifyParty', 'SecondAdditionalNotifyParty', 'MessageRecipient', 'BookingOffice', 'ShipFrom', 'ShipTo', 'CustomsBroker'])]
const CHARGE_TYPES = opts(['OceanFreight', 'Additional', 'DestinationHaulage', 'DestinationTerminalHandling', 'OriginTerminalHandling', 'OriginHaulage'])
const PAYMENT_TERMS = opts(['Prepaid', 'Collect', 'PayableElsewhere'])
const REF_TYPES = opts(['ContractNumber', 'FreightTariffNumber', 'BookingNumber', 'BillOfLadingNumber', 'ShipperReferenceNumber', 'ConsigneeReferenceNumber', 'FreightForwarderRefNumber', 'PurchaseOrderNumber', 'ExportLicenseNumber', 'ContractPartyReferenceNumber', 'OutboundBookingAgentRefNumber', 'ContractLineItemNumber', 'InvoiceNumber', 'ShipmentID', 'INTTRAReferenceNumber', 'VehicleIdentificationNumber', 'CanadianCargoControlNumber', 'UniqueConsignmentNumber', 'ConsigneeOrderNumber', 'ExportersReferenceNumber', 'GovtAssignedIdentifier', 'InternalTransactionNumber'])
const CLASS_TYPES: Option[] = [{ value: 'WCO', label: 'WCO (HS)' }, { value: 'SchedB', label: 'Schedule B' }]
const WEIGHT_UNITS = opts(['KGM', 'LBR'])
const VOLUME_UNITS = opts(['MTQ', 'FTQ', 'GAL', 'LTR'])
const ISO_SIZES: Option[] = [['22G1', "20' GP"], ['42G1', "40' GP"], ['45G1', "40' HC"], ['22R1', "20' Reefer"], ['42R1', "40' Reefer"], ['22U1', "20' OT"], ['42U1', "40' OT"], ['22P1', "20' FR"], ['42P1', "40' FR"]]
  .map(([v, l]) => ({ value: v, label: `${v} (${l})` }))
const HAULAGES: Option[] = [
  { value: 'CarrierCarrier', label: 'Carrier/Carrier' },
  { value: 'MerchantCarrier', label: 'Merchant/Carrier' },
  { value: 'CarrierMerchant', label: 'Carrier/Merchant' },
  { value: 'MerchantMerchant', label: 'Merchant/Merchant' },
]
const SUPPLIERS: Option[] = [{ value: 'CarrierSupplied', label: 'Carrier Supplied' }, { value: 'ShipperSupplied', label: 'Shipper Supplied' }]
const EQ_SERVICE_TYPES: Option[] = [{ value: '', label: '- Auto -' }, { value: 'FCLFCL', label: 'FCL/FCL' }, { value: 'FCLLCL', label: 'FCL/LCL' }]
const TEMP_UNITS = opts(['CEL', 'FAH'])

const GRID = 'grid grid-cols-2 gap-x-4 gap-y-3'
const ROW_CARD = 'flex flex-col gap-3 rounded-card border border-line-soft p-3'
const ERROR_BOX = 'rounded-card border border-danger-line bg-danger-bg px-3 py-2 text-control text-danger'
const WARNING_BOX = 'rounded-card border border-warning-line bg-warning-bg px-3 py-2 text-control text-warning-fg'

/** Heading of a repeating list with its count and an Add button. */
function listHead(title: string, count: number, addLabel: string, onAdd: () => void): ReactNode {
  return (
    <div className="flex items-center justify-between border-b border-line-soft pb-2">
      <h3 className="m-0 text-label font-bold tracking-label text-fg-muted uppercase">{title} ({count})</h3>
      <Button size="sm" variant="ghost" icon={<Plus size={12} aria-hidden="true" />} onClick={onAdd}>{addLabel}</Button>
    </div>
  )
}

/** Title line of one row card with its Remove button. */
function rowHead(title: string, removeLabel: string, onRemove: () => void): ReactNode {
  return (
    <div className="flex items-center justify-between">
      <span className="text-label font-bold text-fg-label">{title}</span>
      <Button size="sm" variant="ghost" className="text-danger" aria-label={removeLabel} onClick={onRemove}>Remove</Button>
    </div>
  )
}

/** Icon-only remove button of a dense row (charges, references). */
function removeIcon(label: string, onRemove: () => void): ReactNode {
  return (
    <Tooltip content={label}>
      <Button variant="ghost" className="w-8 shrink-0 px-0 text-danger" aria-label={label}
        icon={<X size={12} aria-hidden="true" />} onClick={onRemove} />
    </Tooltip>
  )
}

/** One validation issue: the form field it points at (when known), the message and where it came from. */
function issueLine(issue: ValidationIssue, key: number, showSource?: boolean): ReactNode {
  return (
    <li key={key}>
      {issue.field && <code className="mr-1 rounded-control bg-surface px-1 font-mono text-label">{backendFieldToFormKey(issue.field) ?? issue.field}</code>}
      {issue.message}
      {showSource && issue.source !== 'LOCAL' && <span className="ml-1 text-label opacity-70">[{issue.source === 'PYDANTIC' ? 'Schema' : 'Backend'}]</span>}
    </li>
  )
}

const ISSUE_LIST = 'm-0 flex list-disc flex-col gap-0.5 pl-5 text-label'

/** Errors from the last submit or validation call. A JSON body is listed issue by issue; anything else is shown as text. */
function renderErrorBanner(inttraError: string): ReactNode {
  const parsed = parseBackendErrors(inttraError)
  if (parsed && parsed.length > 0) {
    const errs = parsed.filter(i => i.severity === 'error')
    const warns = parsed.filter(i => i.severity === 'warning')
    return (
      <>
        {errs.length > 0 && (
          <div role="alert" className={ERROR_BOX}>
            <div className="mb-1.5 flex items-center gap-1.5 font-bold">
              <AlertTriangle size={14} aria-hidden="true" /> Booking validation failed ({errs.length} error{errs.length > 1 ? 's' : ''})
            </div>
            <ul className={ISSUE_LIST}>{errs.map((e, i) => issueLine(e, i))}</ul>
          </div>
        )}
        {warns.length > 0 && (
          <div className={WARNING_BOX}>
            <div className="mb-1.5 flex items-center gap-1.5 font-bold">
              <AlertTriangle size={14} aria-hidden="true" /> {warns.length} warning{warns.length > 1 ? 's' : ''}
            </div>
            <ul className={ISSUE_LIST}>{warns.map((w, i) => issueLine(w, i))}</ul>
          </div>
        )}
      </>
    )
  }
  // Fallback: plain string display
  const multiline = inttraError.includes('\n')
  return (
    <div role="alert" className={ERROR_BOX}>
      <div className={cn('flex items-center gap-1.5 font-bold', multiline && 'mb-1.5')}>
        <AlertTriangle size={14} aria-hidden="true" /> {multiline ? 'Booking validation failed' : inttraError}
      </div>
      {multiline && <ul className={ISSUE_LIST}>{inttraError.split('\n').map((line, i) => <li key={i}>{line}</li>)}</ul>}
    </div>
  )
}

function renderContact(f: FormGet, set: FormSet): ReactNode {
  return (
    <section className="flex flex-col gap-3">
      <SectionHead>Transaction Contact</SectionHead>
      <div className={GRID}>
        <Field label="Name" required>
          {ids => <Input {...ids} value={f('contactName')} onChange={e => set('contactName', e.target.value)} />}
        </Field>
        <Field label="Contact Type" required>
          {ids => <Select {...ids} value={f('contactType')} onChange={v => set('contactType', v)} options={CONTACT_TYPES} />}
        </Field>
        <Field label="Email" required>
          {ids => <Input {...ids} type="email" value={f('contactEmail')} onChange={e => set('contactEmail', e.target.value)} placeholder="email@example.com" />}
        </Field>
        <Field label="Phone">
          {ids => <Input {...ids} value={f('contactPhone')} onChange={e => set('contactPhone', e.target.value)} placeholder="+94 11 234 5678" />}
        </Field>
      </div>
      <p className="m-0 text-label text-fg-muted">At least one of email or phone is required</p>
    </section>
  )
}

function renderShipment(f: FormGet, set: FormSet): ReactNode {
  const changeMoveType = (mt: string) => {
    set('moveType', mt)
    // Equipment haulage follows the move type
    const h = EXPECTED_HAULAGE[mt]
    if (h) { const ec = parseInt(f('eqCount')) || 0; for (let i = 0; i < ec; i++) set(`eq_${i}_haulage`, h) }
  }
  const changeIncoterm = (inc: string) => {
    set('incoterm', inc)
    // Each charge's payment term follows the incoterm
    if (inc && INCOTERM_TERMS[inc]) {
      const pCount = parseInt(f('partyCount')) || 0
      for (let p = 0; p < pCount; p++) {
        const cCount = parseInt(f(`party_${p}_chargeCount`)) || 0
        for (let c = 0; c < cCount; c++) {
          const suggested = incotermPaymentTerm(inc, f(`party_${p}_charge_${c}_type`))
          if (suggested) set(`party_${p}_charge_${c}_term`, suggested)
        }
      }
    }
  }
  return (
    <section className="flex flex-col gap-3">
      <SectionHead>Shipment</SectionHead>
      <div className={GRID}>
        <Field label="Move Type" required>
          {ids => <Select {...ids} value={f('moveType')} onChange={changeMoveType} options={MOVE_TYPES} />}
        </Field>
        <Field label="Service Type">
          {ids => <Select {...ids} value={f('serviceType')} onChange={v => set('serviceType', v)} options={SERVICE_TYPES} />}
        </Field>
        <Field label="Shipment ID">
          {ids => <Input {...ids} value={f('shipmentId')} onChange={e => set('shipmentId', e.target.value)} placeholder="Optional (max 35)" />}
        </Field>
        <Field label="Incoterm">
          {ids => <Select {...ids} value={f('incoterm')} onChange={changeIncoterm} options={INCOTERMS} />}
        </Field>
      </div>
      <div role="group" aria-label="Cargo indicators" className="flex flex-wrap gap-x-4 gap-y-2">
        {CARGO_INDICATORS.map(({ key, label }) => (
          <Checkbox key={key} checked={f(key) === 'true'} onChange={v => set(key, v ? 'true' : 'false')}>{label}</Checkbox>
        ))}
      </div>
    </section>
  )
}

function renderLocations(f: FormGet, set: FormSet): ReactNode {
  const unlocError = (key: 'placeOfReceipt' | 'placeOfDelivery', typeKey: string, example: string) =>
    f(typeKey) === 'UNLOC' && f(key) && !UNLOC_RE.test(f(key)) ? `Must be 5-char UN/LOCODE (e.g. ${example})` : undefined
  return (
    <section className="flex flex-col gap-3">
      <SectionHead>Locations</SectionHead>
      <div className={GRID}>
        <Field label="Place of Receipt" required error={unlocError('placeOfReceipt', 'receiptIdentifierType', 'LKCMB')}>
          {ids => <Input {...ids} value={f('placeOfReceipt')} onChange={e => set('placeOfReceipt', e.target.value.toUpperCase())} placeholder="e.g. LKCMB" />}
        </Field>
        <Field label="Receipt Identifier Type" required>
          {ids => <Select {...ids} value={f('receiptIdentifierType')} onChange={v => set('receiptIdentifierType', v)} options={IDENTIFIER_TYPES} />}
        </Field>
        <Field label="Place of Delivery" required error={unlocError('placeOfDelivery', 'deliveryIdentifierType', 'NLRTM')}>
          {ids => <Input {...ids} value={f('placeOfDelivery')} onChange={e => set('placeOfDelivery', e.target.value.toUpperCase())} placeholder="e.g. NLRTM" />}
        </Field>
        <Field label="Delivery Identifier Type" required>
          {ids => <Select {...ids} value={f('deliveryIdentifierType')} onChange={v => set('deliveryIdentifierType', v)} options={IDENTIFIER_TYPES} />}
        </Field>
      </div>
      <div className="grid grid-cols-3 gap-x-4 gap-y-3">
        <Field label="Location Date Type">
          {ids => <Select {...ids} value={f('locationDateType')} onChange={v => set('locationDateType', v)} options={DATE_TYPES} />}
        </Field>
        <Field label="Date Value">
          {ids => <DatePicker {...ids} value={f('earliestDepartureDate')} onChange={v => set('earliestDepartureDate', v)} />}
        </Field>
        <Field label="Date Format">
          {ids => <Select {...ids} value={f('locationDateFormat')} onChange={v => set('locationDateFormat', v)} options={DATE_FORMATS} />}
        </Field>
      </div>
      <p className="m-0 text-label text-fg-muted">Either a location date (e.g. EarliestDepartureDate) or vessel + voyage is required</p>
    </section>
  )
}

function renderLegs(f: FormGet, set: FormSet): ReactNode {
  const lc = inttraCount(f, INTTRA_LEGS)
  return (
    <section className="flex flex-col gap-3">
      {listHead("Transport Legs", lc, "Add Leg", () => addInttraRow(f, set, INTTRA_LEGS))}
      {Array.from({ length: lc }, (_, i) => (
        <section key={i} aria-label={`Leg ${i + 1}`} className={ROW_CARD}>
          {rowHead(`Leg ${i + 1} - ${f(`leg_${i}_stage`)}`, `Remove leg ${i + 1}`, () => removeInttraRow(f, set, INTTRA_LEGS, i))}
          <div className={GRID}>
            <Field label="Stage" required>
              {ids => <Select {...ids} value={f(`leg_${i}_stage`)} onChange={v => set(`leg_${i}_stage`, v)} options={LEG_STAGES} />}
            </Field>
            <Field label="Carrier SCAC">
              {ids => <Input {...ids} maxLength={4} value={f(`leg_${i}_scac`)} onChange={e => set(`leg_${i}_scac`, e.target.value)} />}
            </Field>
            <Field label="Vessel Name">
              {ids => <Input {...ids} maxLength={35} value={f(`leg_${i}_vessel`)} onChange={e => set(`leg_${i}_vessel`, e.target.value)} />}
            </Field>
            <Field label="Voyage Number">
              {ids => <Input {...ids} maxLength={17} value={f(`leg_${i}_voyage`)} onChange={e => set(`leg_${i}_voyage`, e.target.value)} />}
            </Field>
            <Field label="Mode">
              {ids => <Select {...ids} value={f(`leg_${i}_mode`)} onChange={v => set(`leg_${i}_mode`, v)} options={MODES} />}
            </Field>
            <Field label="Means">
              {ids => <Select {...ids} value={f(`leg_${i}_means`)} onChange={v => set(`leg_${i}_means`, v)} options={MEANS} />}
            </Field>
            <Field label="Load Port">
              {ids => <PortCombobox {...ids} value={f(`leg_${i}_startLoc`) || f('placeOfReceipt')} onChange={v => set(`leg_${i}_startLoc`, v)} placeholder="POL (default: Place of Receipt)" />}
            </Field>
            <Field label="Discharge Port">
              {ids => <PortCombobox {...ids} value={f(`leg_${i}_endLoc`) || f('placeOfDelivery')} onChange={v => set(`leg_${i}_endLoc`, v)} placeholder="POD (default: Place of Delivery)" />}
            </Field>
          </div>
        </section>
      ))}
    </section>
  )
}

function renderCharges(f: FormGet, set: FormSet, pi: number): ReactNode {
  const list: InttraList = inttraCharges(pi)
  const cc = inttraCount(f, list)
  const route = routeFromForm(f)
  return (
    <div className="flex flex-col gap-2 border-t border-line-soft pt-2">
      <div className="flex items-center justify-between">
        <span className="text-label font-semibold text-fg-muted">Charges ({cc})</span>
        <Button size="sm" variant="ghost" icon={<Plus size={12} aria-hidden="true" />} onClick={() => addInttraRow(f, set, list)}>Add Charge</Button>
      </div>
      {Array.from({ length: cc }, (_, c) => {
        const cType = f(`party_${pi}_charge_${c}_type`)
        const cTerm = f(`party_${pi}_charge_${c}_term`)
        const payLoc = expectedPaymentUnloc(cType, cTerm, route)
        return (
          <div key={c} className="flex items-start gap-2">
            <Select aria-label={`Charge ${c + 1} type`} className="flex-1"
              value={cType} onChange={v => set(`party_${pi}_charge_${c}_type`, v)} options={CHARGE_TYPES} />
            <Select aria-label={`Charge ${c + 1} payment term`} className="flex-1"
              value={cTerm} onChange={v => set(`party_${pi}_charge_${c}_term`, v)} options={PAYMENT_TERMS} />
            <div className="w-[130px] shrink-0">
              <PortCombobox aria-label={`Charge ${c + 1} payment location`}
                value={f(`party_${pi}_charge_${c}_locOverride`) || payLoc || ''}
                onChange={v => set(`party_${pi}_charge_${c}_locOverride`, v)}
                placeholder={payLoc ? `Auto: ${payLoc}` : 'Location'} />
            </div>
            {removeIcon(`Remove charge ${c + 1}`, () => removeInttraRow(f, set, list, c))}
          </div>
        )
      })}
    </div>
  )
}

function renderParties(f: FormGet, set: FormSet, linerList: LinerRecord[]): ReactNode {
  const pc = inttraCount(f, INTTRA_PARTIES)
  const carrierOptions: Option[] = linerList.map(liner => ({ value: liner.name, label: linerDisplay(liner) }))
  return (
    <section className="flex flex-col gap-3">
      {listHead("Parties", pc, "Add Party", () => addInttraRow(f, set, INTTRA_PARTIES))}
      <p className="m-0 text-label text-fg-muted">Requires Carrier + Booker. At least one Shipper or Forwarder must have an INTTRA Company ID or Alias.</p>
      {Array.from({ length: pc }, (_, i) => {
        const title = f(`party_${i}_role`) || `Party ${i + 1}`
        return (
          <section key={i} aria-label={`Party ${i + 1}`} className={ROW_CARD}>
            {rowHead(title, `Remove party ${i + 1}`, () => removeInttraRow(f, set, INTTRA_PARTIES, i))}
            <div className={GRID}>
              <Field label="Role" required>
                {ids => <Select {...ids} value={f(`party_${i}_role`)} onChange={v => setInttraPartyRole(set, i, v)} options={ROLES} />}
              </Field>
              {f(`party_${i}_role`) === 'Carrier' ? (
                <Field label="Carrier" required>
                  {ids => <Select {...ids} value={f(`party_${i}_name`)} placeholder="Select carrier" options={carrierOptions}
                    onChange={v => setInttraPartyCarrier(f, set, i, linerList.find(liner => liner.name === v))} />}
                </Field>
              ) : (
                <Field label="Name" required>
                  {ids => <Input {...ids} value={f(`party_${i}_name`)} onChange={e => set(`party_${i}_name`, e.target.value)} />}
                </Field>
              )}
              <Field label="INTTRA Company ID">
                {ids => <Input {...ids} value={f(`party_${i}_inttraId`)} onChange={e => set(`party_${i}_inttraId`, e.target.value)} placeholder="ID" />}
              </Field>
              <Field label="Alias">
                {ids => <Input {...ids} value={f(`party_${i}_alias`)} onChange={e => set(`party_${i}_alias`, e.target.value)} />}
              </Field>
              <Field label="Address">
                {ids => <Input {...ids} value={f(`party_${i}_address`)} onChange={e => set(`party_${i}_address`, e.target.value)} />}
              </Field>
              <div className="grid grid-cols-[minmax(0,1fr)_88px] gap-x-2">
                <Field label="City">
                  {ids => <Input {...ids} value={f(`party_${i}_city`)} onChange={e => set(`party_${i}_city`, e.target.value)} />}
                </Field>
                <Field label="Country">
                  {ids => <Input {...ids} maxLength={2} value={f(`party_${i}_country`)} onChange={e => set(`party_${i}_country`, e.target.value)} />}
                </Field>
              </div>
            </div>
            {renderCharges(f, set, i)}
          </section>
        )
      })}
    </section>
  )
}

function renderReferences(f: FormGet, set: FormSet): ReactNode {
  const rc = inttraCount(f, INTTRA_REFERENCES)
  return (
    <section className="flex flex-col gap-3">
      {listHead("References", rc, "Add Reference", () => addInttraRow(f, set, INTTRA_REFERENCES))}
      <p className="m-0 text-label text-fg-muted">At least one ContractNumber or FreightTariffNumber is required.</p>
      {Array.from({ length: rc }, (_, i) => (
        <div key={i} className="flex items-center gap-2">
          <Select aria-label={`Reference ${i + 1} type`} className="flex-1"
            value={f(`ref_${i}_type`)} onChange={v => set(`ref_${i}_type`, v)} options={REF_TYPES} />
          <Input aria-label={`Reference ${i + 1} value`} aria-required className="flex-1"
            value={f(`ref_${i}_value`)} onChange={e => set(`ref_${i}_value`, e.target.value)} placeholder="Value" />
          {removeIcon(`Remove reference ${i + 1}`, () => removeInttraRow(f, set, INTTRA_REFERENCES, i))}
        </div>
      ))}
    </section>
  )
}

function renderPackages(f: FormGet, set: FormSet, hsCodes: HsCodeRecord[], packageTypes: PackageTypeRecord[]): ReactNode {
  const pkc = inttraCount(f, INTTRA_PACKAGES)
  return (
    <section className="flex flex-col gap-3">
      {listHead("Package Details", pkc, "Add Cargo Line", () => addInttraRow(f, set, INTTRA_PACKAGES))}
      {Array.from({ length: pkc }, (_, i) => (
        <section key={i} aria-label={`Cargo line ${i + 1}`} className={ROW_CARD}>
          {rowHead(`Line ${i + 1}`, `Remove cargo line ${i + 1}`, () => removeInttraRow(f, set, INTTRA_PACKAGES, i))}
          <div className={GRID}>
            <Field label="Goods Description" required className="col-span-2">
              {ids => <Input {...ids} value={f(`pkg_${i}_goodsDesc`)} onChange={e => set(`pkg_${i}_goodsDesc`, e.target.value)} />}
            </Field>
            <Field label="HS Code" required>
              {ids => <HsCodeCombobox {...ids} items={hsCodes} value={f(`pkg_${i}_hsCode`)} onChange={v => set(`pkg_${i}_hsCode`, v)} />}
            </Field>
            <Field label="Classification Type" required>
              {ids => <Select {...ids} value={f(`pkg_${i}_classType`)} onChange={v => set(`pkg_${i}_classType`, v)} options={CLASS_TYPES} />}
            </Field>
            <div className="grid grid-cols-[minmax(0,1fr)_88px] gap-x-2">
              <Field label="Gross Weight" required>
                {ids => <Input {...ids} value={f(`pkg_${i}_weight`)} onChange={e => set(`pkg_${i}_weight`, e.target.value)} placeholder="e.g. 15000" />}
              </Field>
              <Field label="Weight Unit" required>
                {ids => <Select {...ids} value={f(`pkg_${i}_weightUnit`)} onChange={v => set(`pkg_${i}_weightUnit`, v)} options={WEIGHT_UNITS} />}
              </Field>
            </div>
            <div className="grid grid-cols-[minmax(0,1fr)_88px] gap-x-2">
              <Field label="Volume">
                {ids => <Input {...ids} value={f(`pkg_${i}_volume`)} onChange={e => set(`pkg_${i}_volume`, e.target.value)} />}
              </Field>
              <Field label="Volume Unit">
                {ids => <Select {...ids} value={f(`pkg_${i}_volumeUnit`)} onChange={v => set(`pkg_${i}_volumeUnit`, v)} options={VOLUME_UNITS} />}
              </Field>
            </div>
            <Field label="Package Count">
              {ids => <NumberInput {...ids} min={1} value={f(`pkg_${i}_pkgCount`)} onChange={e => set(`pkg_${i}_pkgCount`, e.target.value)} />}
            </Field>
            <Field label="Package Type" className="col-span-2">
              {ids => <PackageTypeCombobox {...ids} items={packageTypes} value={f(`pkg_${i}_pkgCode`)}
                onChange={v => set(`pkg_${i}_pkgCode`, v)}
                onPick={v => {
                  const pt = packageTypes.find(p => p.Code === v)
                  if (pt) set(`pkg_${i}_pkgDesc`, pt.standardName)
                }} />}
            </Field>
          </div>
        </section>
      ))}
    </section>
  )
}

function renderEquipment(f: FormGet, set: FormSet): ReactNode {
  const eqc = inttraCount(f, INTTRA_EQUIPMENT)
  return (
    <section className="flex flex-col gap-3">
      {listHead("Equipment", eqc, "Add Equipment", () => addInttraRow(f, set, INTTRA_EQUIPMENT))}
      {Array.from({ length: eqc }, (_, i) => (
        <section key={i} aria-label={`Equipment ${i + 1}`} className={ROW_CARD}>
          {rowHead(`Equipment ${i + 1} - ${f(`eq_${i}_count`)}× ${f(`eq_${i}_sizeCode`)}`, `Remove equipment ${i + 1}`, () => removeInttraRow(f, set, INTTRA_EQUIPMENT, i))}
          <div className={GRID}>
            <Field label="Count" required>
              {ids => <NumberInput {...ids} min={1} value={f(`eq_${i}_count`)} onChange={e => set(`eq_${i}_count`, e.target.value)} />}
            </Field>
            <Field label="ISO Size Code" required>
              {ids => <Select {...ids} value={f(`eq_${i}_sizeCode`)} onChange={v => set(`eq_${i}_sizeCode`, v)} options={ISO_SIZES} />}
            </Field>
            <Field label="Haulage" required>
              {ids => <Select {...ids} value={f(`eq_${i}_haulage`)} onChange={v => set(`eq_${i}_haulage`, v)} options={HAULAGES} />}
            </Field>
            <Field label="Supplier">
              {ids => <Select {...ids} value={f(`eq_${i}_supplier`)} onChange={v => set(`eq_${i}_supplier`, v)} options={SUPPLIERS} />}
            </Field>
            <Field label="Service Type">
              {ids => <Select {...ids} value={f(`eq_${i}_svcType`)} onChange={v => set(`eq_${i}_svcType`, v)} options={EQ_SERVICE_TYPES} />}
            </Field>
            {/22R1|42R1/.test(f(`eq_${i}_sizeCode`)) && (<>
              <Field label="Reefer Temp">
                {ids => <Input {...ids} maxLength={5} value={f(`eq_${i}_reeferTemp`)} onChange={e => set(`eq_${i}_reeferTemp`, e.target.value)} placeholder="-18" />}
              </Field>
              <Field label="Temp Unit">
                {ids => <Select {...ids} value={f(`eq_${i}_reeferUnit`)} onChange={v => set(`eq_${i}_reeferUnit`, v)} options={TEMP_UNITS} />}
              </Field>
            </>)}
            <Field label="Comments" className="col-span-2">
              {ids => <Input {...ids} value={f(`eq_${i}_comments`)} onChange={e => set(`eq_${i}_comments`, e.target.value)} />}
            </Field>
          </div>
        </section>
      ))}
    </section>
  )
}

/** Validation summary and the Submit button. Local rule errors, backend errors and missing fields block the submit. */
function renderSubmit(stepCtx: StepContext): ReactNode {
  const { inttraField: f, backendValidation, validationLoading, inttraLoading, handleModalSubmit } = stepCtx
  const missing = inttraMissingFields(f)
  const localIssues = computeAdvisories(f)
  const backendIssues = backendValidation ? [...backendValidation.errors, ...backendValidation.warnings] : undefined
  const merged = mergeValidationIssues(localIssues, backendIssues)
  const errors = merged.filter(i => i.severity === 'error')
  const warnings = merged.filter(i => i.severity === 'warning')
  const hasBlockingErrors = errors.length > 0 || backendValidation?.can_submit === false
  // Not disabled while submitting: the button keeps focus and handleModalSubmit ignores repeat presses
  const disabled = missing.length > 0 || hasBlockingErrors
  return (
    <div className="flex flex-col gap-2">
      {errors.length > 0 && (
        <div className={ERROR_BOX}>
          <strong className="mb-1 block">Validation Errors</strong>
          <ul className={ISSUE_LIST}>{errors.map((e, idx) => issueLine(e, idx, true))}</ul>
        </div>
      )}
      {warnings.length > 0 && (
        <div className={WARNING_BOX}>
          <strong className="mb-1 block">Warnings</strong>
          <ul className={ISSUE_LIST}>{warnings.map((w, idx) => issueLine(w, idx, true))}</ul>
        </div>
      )}
      {missing.length > 0 && (
        <div className={WARNING_BOX}>
          <strong>Missing required fields:</strong> {missing.join(' · ')}
        </div>
      )}
      {validationLoading && (
        <div role="status" className="flex items-center gap-1.5 text-label text-fg-muted">
          <Loader2 size={12} className="animate-spin" aria-hidden="true" /> Validating with backend...
        </div>
      )}
      <div className="flex justify-end">
        <Button variant="primary" disabled={disabled} aria-busy={inttraLoading || undefined}
          icon={inttraLoading ? <Loader2 size={14} className="animate-spin" aria-hidden="true" /> : <Globe size={14} aria-hidden="true" />}
          onClick={handleModalSubmit}>
          {inttraLoading ? 'Submitting...' : 'Submit INTTRA Booking'}
        </Button>
      </div>
    </div>
  )
}

/** "INTTRA Booking" tab of the Booking step: the full INTTRA booking request, checked locally and by the backend. */
export function renderInttraBookingForm(stepCtx: StepContext, cbBkg: Booking): ReactNode {
  const { inttraField: f, setInttraField: set, inttraError, linerList, hsCodes, packageTypes } = stepCtx
  return (
    <div className="flex flex-col gap-4">
      <StepHeader title="INTTRA BOOKING REQUEST" subtitle={cbBkg.customer_name} />
      {inttraError && renderErrorBanner(inttraError)}
      {renderContact(f, set)}
      {renderShipment(f, set)}
      {renderLocations(f, set)}
      {renderLegs(f, set)}
      {renderParties(f, set, linerList)}
      {renderReferences(f, set)}
      {renderPackages(f, set, hsCodes, packageTypes)}
      {renderEquipment(f, set)}
      <section className="flex flex-col gap-3">
        <SectionHead>Other</SectionHead>
        <Checkbox checked={f('perContainerReleaseFlag') === 'true'} onChange={v => set('perContainerReleaseFlag', v ? 'true' : 'false')}>
          Per-container release flag
        </Checkbox>
        <Field label="General Comments">
          {ids => <Textarea {...ids} rows={2} className="resize-y" value={f('generalComments')} onChange={e => set('generalComments', e.target.value)} placeholder="Optional remarks..." />}
        </Field>
        <Checkbox checked={f('notifyMe') === 'true'} onChange={v => set('notifyMe', v ? 'true' : 'false')}>
          Notify me of booking updates
        </Checkbox>
      </section>
      {renderSubmit(stepCtx)}
    </div>
  )
}
