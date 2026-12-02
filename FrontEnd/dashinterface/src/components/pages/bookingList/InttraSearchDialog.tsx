import type { ReactNode } from 'react'
import { Building2, Calendar, FileText, Hash, MapPin, Ship, User } from 'lucide-react'
import { Badge, Button, Modal } from '../../ui'
import { fmtInttraDate as date, fmtInttraLocation as loc, inttraStateTone, joinList, text, type InttraSearchRecord } from './inttraSearch'

const SECTION_HEAD = 'm-0 mt-4 mb-2 flex items-center gap-1.5 text-label font-bold tracking-label text-fg-muted uppercase'
const FIELD_BOX = 'm-0 overflow-hidden rounded-card border border-line-soft'
const FIELD_ROW = 'grid grid-cols-[160px_minmax(0,1fr)] border-0 border-b border-line-soft last:border-b-0'

/** A titled list of label / value rows. Rows without a value are left out, and so is a section with none. */
function FieldSection({ icon, title, rows }: { icon: ReactNode; title: string; rows: [string, string][] }) {
  const shown = rows.filter(([, value]) => value)
  if (!shown.length) return null
  return (
    <section>
      <h4 className={SECTION_HEAD}><span aria-hidden="true" className="flex">{icon}</span>{title}</h4>
      <dl className={FIELD_BOX}>
        {shown.map(([label, value]) => (
          <div key={label} className={FIELD_ROW}>
            <dt className="flex items-center bg-canvas px-2.5 py-1.5 text-label font-semibold text-fg-muted">{label}</dt>
            <dd className="m-0 px-2.5 py-1.5 text-control break-words text-fg">{value}</dd>
          </div>
        ))}
      </dl>
    </section>
  )
}

function ResultCard({ r, searchedRef }: { r: InttraSearchRecord; searchedRef: string }) {
  const state = text(r.state)
  const carrierRef = text(r.carrierReferenceNumber)
  return (
    <div className="overflow-hidden rounded-card border border-line-soft">
      <div className="flex flex-wrap items-center justify-between gap-2 border-0 border-b border-line-soft bg-canvas px-3.5 py-2.5">
        <div className="flex items-center gap-2.5">
          <Hash size={14} aria-hidden="true" className="text-accent" />
          <h3 className="m-0 font-mono text-control font-bold text-fg">{text(r.inttraReferenceNumber) || searchedRef}</h3>
          {state && <Badge tone={inttraStateTone(state)}>{state}</Badge>}
        </div>
        {carrierRef && <span className="text-label text-fg-label">Carrier Ref: <strong>{carrierRef}</strong></span>}
      </div>

      <div className="px-3.5 pb-3.5">
        <FieldSection icon={<Building2 size={12} />} title="Parties" rows={[
          ['Carrier', text(r.carrierName)],
          ['Carrier ID', text(r.carrierId)],
          ['Booker', text(r.bookerName)],
          ['Shipper', text(r.shipperName)],
          ['Created By', text(r.createdBy)],
          ['Channel', text(r.channel)],
        ]} />
        <FieldSection icon={<MapPin size={12} />} title="Route" rows={[
          ['Place of Receipt', loc(r.placeOfCarrierReceipt)],
          ['Port of Load', loc(r.portOfLoad)],
          ['Port of Discharge', loc(r.portOfDischarge)],
          ['Place of Delivery', loc(r.placeOfCarrierDelivery)],
          ['Shipment ID', text(r.shipmentId)],
        ]} />
        <FieldSection icon={<Ship size={12} />} title="Vessel & Transport" rows={[
          ['Vessel', text(r.mainCarriageVesselName) || text(r.firstLegVesselName)],
          ['Voyage', text(r.mainCarriageConveyanceNumber) || text(r.firstLegConveyanceNumber)],
          ['Container Types', joinList(r.containerTypes)],
          ['Container Count', r.numContainers ? text(r.numContainers) : ''],
          ['Contract No.', text(r.contractNumber)],
        ]} />
        <FieldSection icon={<Calendar size={12} />} title="Dates" rows={[
          ['ETD (Receipt)', date(r.placeOfCarrierReceiptEstimatedDepartureDate)],
          ['ETD (Port of Load)', date(r.portOfLoadEstimatedDepartureDate)],
          ['ETA (Discharge)', date(r.portOfDischargeEstimatedArrivalDate)],
          ['ETA (Delivery)', date(r.placeOfCarrierDeliveryEstimatedArrivalDate)],
          ['VGM Cut-off', date(r.vgmCutoffDate)],
          ['Documentation Cut-off', date(r.documentationCutoffDate)],
          ['Full Container Drop-off Cut-off', date(r.fullContainerDropoffLocationCutoffDate)],
          ['Drop-off Location', text(r.fullContainerDropoffLocation)],
        ]} />
        <FieldSection icon={<FileText size={12} />} title="References" rows={[
          ['Shipper Refs', joinList(r.shipperReferenceNumbers)],
          ['Forwarder Refs', joinList(r.forwarderReferenceNumbers)],
          ['B/L Numbers', joinList(r.billOfLadingNumbers)],
          ['P/O Numbers', joinList(r.purchaseOrderNumbers)],
          ['Consignee Refs', joinList(r.consigneeReferenceNumbers)],
        ]} />
        <FieldSection icon={<User size={12} />} title="Meta" rows={[
          ['Created', date(r.createdDateUtc)],
          ['Last Modified', date(r.lastModifiedDateUtc)],
          ['Last Modified By', text(r.lastModifiedBy)],
          ['Expires On', date(r.expiresOn)],
        ]} />
      </div>
    </div>
  )
}

interface InttraSearchDialogProps {
  results: InttraSearchRecord[]
  total: number
  /** The reference that was searched for (not the live input, which may have changed since). */
  searchedRef: string
  onClose: () => void
}

/** Every booking the INTTRA search returned, grouped into parties, route, vessel, dates, references and meta. */
export function InttraSearchDialog({ results, total, searchedRef, onClose }: InttraSearchDialogProps) {
  return (
    <Modal isOpen onClose={onClose} title="INTTRA Search Results" size="lg"
      footer={<Button onClick={onClose}>Close</Button>}>
      <p className="m-0 text-control text-fg-muted">
        {total} result{total !== 1 ? 's' : ''} for <span className="font-mono font-semibold text-fg">{searchedRef}</span>
      </p>
      {results.map((r, idx) => <ResultCard key={idx} r={r} searchedRef={searchedRef} />)}
    </Modal>
  )
}
