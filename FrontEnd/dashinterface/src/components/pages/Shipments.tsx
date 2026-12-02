import { useState } from 'react'
import { Ship, MapPin, Anchor, CheckCircle2, ChevronRight, Plane, Package, Clock, AlertTriangle } from 'lucide-react'
import {
  EMPLOYEES,
  type Shipment, type ShipmentStatus, type ShipmentLeg, type Booking, type BookingStatus,
} from '../../types'
import { useRole } from '../../RoleContext'
import { Badge, Button, EmptyState, Field, Input, Select, Tooltip, type BadgeProps, type Option } from '../ui'
import { cn } from '../../lib/cn'

interface ShipmentsProps {
  shipments: Shipment[]
  bookings: Booking[]
  onAdvanceLeg: (shipmentId: string, legId: string) => void
  onRecordPOD: (shipmentId: string) => void
}

type Tone = BadgeProps['tone']

const STATUS_TONE: Record<ShipmentStatus, Tone> = {
  'Booked':           'neutral',
  'In Transit':       'info',
  'At Transshipment': 'warning',
  'Out for Delivery': 'orange',
  'Delivered':        'success',
  'Delayed':          'danger',
}

const STATUS_FILTER_OPTIONS: Option[] = [
  { value: 'all', label: 'All' },
  ...(['Booked', 'In Transit', 'At Transshipment', 'Out for Delivery', 'Delivered', 'Delayed'] as ShipmentStatus[]).map(s => ({ value: s, label: s })),
]

const CARD = 'rounded-card border border-line-soft bg-surface p-4'
const SECTION_TITLE = 'm-0 mb-1 text-label font-bold tracking-label text-fg-label uppercase'
const SECTION_HINT = 'text-label text-fg-muted'

const LEG_ICON = ({ type }: { type: ShipmentLeg['type'] }) => {
  if (type === 'Origin') return <Anchor size={14} />
  if (type === 'Transshipment') return <Plane size={14} />
  return <MapPin size={14} />
}

const LEG_STATUS_CLASS: Record<ShipmentLeg['status'], string> = {
  Pending: 'text-fg-muted',
  Arrived: 'text-warning',
  Departed: 'text-success',
  Delayed: 'text-danger',
}

const BOOKING_STATUS_TONE: Record<BookingStatus, Tone> = {
  'Pending Liner':  'warning',
  'RA Assigned':    'orange',
  'Booking Request Successful':'info',
  'Release Order Received': 'info',
  'Released':       'success',
  'Cancelled':      'danger',
}

/** Leg advance button. A disabled button cannot be hovered or focused, so it keeps a native title instead of the Tooltip. */
function AdvanceLegButton({ allowed, label, port, onClick }: { allowed: boolean; label: string; port: string; onClick: () => void }) {
  const button = (
    <Button size="sm" className="w-7 px-0" icon={<ChevronRight size={14} aria-hidden="true" />}
      aria-label={allowed ? `${label} at ${port}` : label} title={allowed ? undefined : label} disabled={!allowed} onClick={onClick} />
  )
  return allowed ? <Tooltip content={label}>{button}</Tooltip> : button
}

export default function Shipments({ shipments, bookings, onAdvanceLeg, onRecordPOD }: ShipmentsProps) {
  const { hasPermission } = useRole()
  const canAdvanceLeg = hasPermission('shipment:advance-leg')
  const canRecordPOD = hasPermission('shipment:record-pod')
  const [statusFilter, setStatusFilter] = useState<ShipmentStatus | 'all'>('all')
  const [customerFilter, setCustomerFilter] = useState('')

  const filtered = shipments.filter(s => {
    if (statusFilter !== 'all' && s.status !== statusFilter) return false
    if (customerFilter && !s.customer_name.toLowerCase().includes(customerFilter.toLowerCase())) return false
    return true
  })

  // Count shipments by status for header
  const counts: Partial<Record<ShipmentStatus, number>> = {}
  for (const s of shipments) counts[s.status] = (counts[s.status] ?? 0) + 1

  // Highlight the "stuck at transshipment" cases - meeting flagged this as the
  // critical post-confirmation tracking gap.
  const stuckAtTransshipment = shipments.filter(s => s.status === 'At Transshipment')

  return (
    <div className="mx-auto max-w-[1200px] p-6">
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Ship size={18} aria-hidden="true" className="text-primary" />
        <h2 className="m-0 text-title font-bold text-fg">Shipments</h2>
        <span className="ml-2 text-label text-fg-muted">
          {shipments.length} active · {counts['Delivered'] ?? 0} delivered · {counts['At Transshipment'] ?? 0} at transshipment
        </span>
      </div>

      {/* Critical-watch banner - meeting flagged transshipment monitoring as a key gap */}
      {stuckAtTransshipment.length > 0 && (
        <div className={cn(CARD, 'mb-4 border-warning-line')}>
          <div className="mb-3.5 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Clock size={15} aria-hidden="true" className="text-warning" />
              <div>
                <h3 className={SECTION_TITLE}>Critical Watch - At Transshipment</h3>
                <div className={SECTION_HINT}>Verify connection to onward leg · we're liable until POD</div>
              </div>
            </div>
            <Badge tone="info">{stuckAtTransshipment.length} shipment{stuckAtTransshipment.length === 1 ? '' : 's'}</Badge>
          </div>
          <div className="flex flex-col gap-1.5">
            {stuckAtTransshipment.map(s => {
              const transshipLeg = s.legs.find(l => l.type === 'Transshipment' && l.status === 'Arrived')
              return (
                <div key={s.id} className="py-1.5 text-control text-fg-label">
                  <span className="font-bold text-fg">{s.id}</span>
                  {' · '}{s.customer_name}
                  {' · '}{s.origin} → {s.destination}
                  {' · via '}<strong className="text-warning">{transshipLeg?.port ?? '-'}</strong>
                  {transshipLeg?.actual_at && <> · arrived {transshipLeg.actual_at}</>}
                </div>
              )
            })}
          </div>
        </div>
      )}

      {/* Bookings Pipeline */}
      {bookings.length > 0 && (
        <div className={cn(CARD, 'mb-4')}>
          <div className="mb-3.5">
            <h3 className={SECTION_TITLE}>Bookings Pipeline</h3>
            <div className={SECTION_HINT}>
                {bookings.filter(b => b.status === 'Pending Liner').length} pending liner
                {' · '}{bookings.filter(b => b.status === 'Booking Request Successful').length} booking requests successful
                {' · '}{bookings.filter(b => b.status === 'Release Order Received').length} release orders received
                {' · '}{bookings.filter(b => b.status === 'Released').length} sent to customer
                {bookings.some(b => b.is_urgent && !b.procurement_notified) && (
                  <span className="font-bold text-danger">
                    {' · '}{bookings.filter(b => b.is_urgent && !b.procurement_notified).length} urgent - procurement not notified
                  </span>
                )}
              </div>
          </div>
          <div className="flex flex-col gap-2">
            {bookings.map(b => {
              const bookedByName = EMPLOYEES.find(e => e.id === b.booked_by)?.name ?? '-'
              const confirmedByName = b.confirmed_by ? (EMPLOYEES.find(e => e.id === b.confirmed_by)?.name ?? '-') : null
              return (
                <div key={b.id} className="rounded-card border border-line-soft bg-surface px-3.5 py-3">
                  <div className="mb-1.5 flex flex-wrap items-center gap-2">
                    <Anchor size={14} aria-hidden="true" className="text-primary-hover" />
                    <span className="font-mono text-label text-fg-muted">{b.id}</span>
                    <span className="text-control font-bold text-fg">{b.customer_name}</span>
                    <Badge tone={BOOKING_STATUS_TONE[b.status]}>{b.status}</Badge>
                    {b.is_urgent && (
                      <span className="inline-flex items-center gap-1 text-label font-bold text-danger">
                        <AlertTriangle size={12} aria-hidden="true" /> URGENT
                      </span>
                    )}
                    {b.is_urgent && !b.procurement_notified && (
                      <Badge tone="danger">Procurement not notified</Badge>
                    )}
                  </div>
                  <div className="text-control text-fg-label">
                    {b.origin} → {b.destination} · {b.shipping_line} · {b.container_type} × {b.quantity}
                    {' · quote '}<span className="font-mono">{b.quote_id}</span>
                  </div>
                  <div className="mt-1 text-label text-fg-muted">
                    Booked by {bookedByName} on {b.created_at}
                    {confirmedByName && <> · confirmed by {confirmedByName} on {b.confirmed_at}</>}
                    {b.released_at && <> · released {b.released_at}</>}
                    {b.vessel_name && <> · vessel {b.vessel_name}</>}
                    {b.voyage_number && <> ({b.voyage_number})</>}
                  </div>
                  {/* Workflow progress indicator */}
                  <div className="mt-2.5 flex items-center">
                    {(['Pending Liner', 'RA Assigned', 'Booking Request Successful', 'Release Order Received', 'Released'] as BookingStatus[]).map((step, idx, statuses) => {
                      const currentIdx = statuses.indexOf(b.status)
                      const stepIdx = idx
                      const done = b.status !== 'Cancelled' && stepIdx <= currentIdx
                      const active = stepIdx === currentIdx && b.status !== 'Cancelled'
                      const labels = ['CS Created', 'Reviewed', 'Booking Request Successful', 'Release Order Received', 'Sent to Customer']
                      return (
                        <div key={step} className="flex min-w-0 flex-1 items-center">
                          <div className={cn(
                            'flex-1 truncate rounded-card px-2.5 py-1.5 text-center text-label',
                            active ? 'font-bold' : 'font-medium',
                            done ? (active ? 'bg-primary text-white' : 'bg-primary/50 text-white') : 'bg-canvas text-fg-muted',
                          )}>
                            {labels[idx]}
                          </div>
                          {idx < statuses.length - 1 && (
                            <ChevronRight size={12} aria-hidden="true" className="shrink-0 text-fg-muted opacity-40" />
                          )}
                        </div>
                      )
                    })}
                  </div>
                  {b.notes && (
                    <div className="mt-1.5 text-label text-fg-muted italic">
                      {b.notes}
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        </div>
      )}

      {/* Filters */}
      <div className={cn(CARD, 'mb-4')}>
        <div className="grid grid-cols-2 gap-3">
          <Field label="By Customer">
            {ids => <Input {...ids} value={customerFilter} onChange={e => setCustomerFilter(e.target.value)} placeholder="Search customer name..." />}
          </Field>
          <Field label="By Status">
            {ids => <Select {...ids} value={statusFilter} onChange={v => setStatusFilter(v as ShipmentStatus | 'all')} options={STATUS_FILTER_OPTIONS} />}
          </Field>
        </div>
      </div>

      {/* Shipment cards with timeline */}
      <div className="flex flex-col gap-3.5">
        {filtered.map(s => (
          <div key={s.id} className={CARD}>
            <div className="mb-4 flex items-start justify-between gap-3">
              <div className="min-w-0 flex-1">
                <div className="mb-1 flex flex-wrap items-center gap-2">
                  <Ship size={16} aria-hidden="true" className="text-primary-hover" />
                  <span className="font-mono text-label text-fg-muted">{s.id}</span>
                  <span className="text-body font-bold text-fg">{s.customer_name}</span>
                  <Badge tone={STATUS_TONE[s.status]}>{s.status}</Badge>
                </div>
                <div className="text-control text-fg-label">
                  {s.origin} → {s.destination} · via {s.shipping_line} · linked to <span className="font-mono">{s.quote_id}</span>
                </div>
                <div className="mt-1 text-label text-fg-muted">
                  Booked {s.booked_at} · ETA {s.expected_delivery}
                  {s.pod_received && <> · POD {s.pod_received}</>}
                </div>
              </div>
              {s.status !== 'Delivered' && (
                <Button
                  size="sm"
                  variant="primary"
                  onClick={() => canRecordPOD && onRecordPOD(s.id)}
                  disabled={!canRecordPOD}
                  title={canRecordPOD ? 'Record proof of delivery' : 'Restricted - requires Admin role'}
                  icon={<Package size={14} aria-hidden="true" />}
                >
                  Record POD
                </Button>
              )}
            </div>

            {/* Timeline */}
            <div className="flex items-stretch">
              {s.legs.map((leg, idx) => {
                const last = idx === s.legs.length - 1
                const color = LEG_STATUS_CLASS[leg.status]
                const actionLabel = canAdvanceLeg ? (leg.status === 'Pending' ? 'Mark Arrived' : 'Mark Departed') : 'Restricted - requires Admin role'
                return (
                  <div key={leg.id} className="flex min-w-0 flex-1 items-stretch">
                    <div className="min-w-0 flex-1 rounded-card border border-line-soft bg-surface px-3 py-2.5">
                      <div className="mb-1 flex items-center gap-1.5">
                        <span className={cn('inline-flex items-center', color)}>
                          <LEG_ICON type={leg.type} />
                        </span>
                        <span className="text-control font-bold text-fg">{leg.port}</span>
                        <span className="text-label tracking-label text-fg-muted uppercase">{leg.type}</span>
                      </div>
                      <div className="text-label text-fg-muted">
                        ETA {leg.expected_at}
                        {leg.actual_at && <> · actual {leg.actual_at}</>}
                      </div>
                      <div className="mt-1.5 flex min-h-7 items-center justify-between gap-1">
                        <span className={cn('inline-flex items-center gap-1 text-label font-bold uppercase', color)}>
                          {leg.status === 'Arrived' && <CheckCircle2 size={12} aria-hidden="true" />}
                          {leg.status}
                        </span>
                        {leg.status !== 'Departed' && (leg.type !== 'Destination' || leg.status !== 'Arrived') && (
                          <AdvanceLegButton allowed={canAdvanceLeg} label={actionLabel} port={leg.port} onClick={() => canAdvanceLeg && onAdvanceLeg(s.id, leg.id)} />
                        )}
                      </div>
                    </div>
                    {!last && (
                      <div className="flex w-4 items-center justify-center">
                        <ChevronRight size={14} aria-hidden="true" className="text-fg-muted opacity-50" />
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          </div>
        ))}
        {filtered.length === 0 && (
          <div className={cn(CARD, 'p-0')}>
            <EmptyState title="No shipments match these filters." />
          </div>
        )}
      </div>
    </div>
  )
}
