import { useState, useMemo, type ReactNode } from 'react'
import { PackageCheck, Eye, X } from 'lucide-react'
import {
  EMPLOYEES, daysUntil,
  type Booking, type ActivityEntry,
} from '../../types'
import { useRole } from '../../RoleContext'
import { Badge, Button, DatePicker, EmptyState, Field, Input, Modal, Select, Tooltip, type Option } from '../ui'
import { labelClass } from '../ui/controlStyles'
import { cn } from '../../lib/cn'
import { STATUS_TONE } from './bookingList/bookingStatus'
import { InttraBookings } from './bookingList/InttraBookings'

interface BookingListProps {
  bookings: Booking[]
  activityLog: ActivityEntry[]
}

const STATUS_FILTER_OPTIONS: Option[] = [
  { value: '', label: 'All' },
  { value: 'Pending Liner', label: 'Pending Liner' },
  { value: 'RA Assigned', label: 'RA Assigned' },
  { value: 'Booking Request Successful', label: 'Booking Request Successful' },
  { value: 'Release Order Received', label: 'Release Order Received' },
  { value: 'Released', label: 'Release Order Sent to Customer' },
  { value: 'Cancelled', label: 'Cancelled' },
]

const CARD = 'rounded-card border border-line-soft bg-surface'
const TH = 'border-0 border-b border-line px-2 py-2.5 text-left align-bottom text-label font-semibold tracking-label text-fg-label uppercase'
const TD = 'px-2 py-3 align-middle'
const SECTION_HEAD = 'm-0 mb-2 text-label font-bold tracking-label text-fg-muted uppercase'
const CUTOFF_CHIP = 'rounded-card border px-3 py-1.5 text-control'

function Detail({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <span className={labelClass}>{label}</span>
      <div className="mt-0.5 text-fg">{children}</div>
    </div>
  )
}

const empName = (id: number | null) => {
  if (!id) return '-'
  return EMPLOYEES.find(e => e.id === id)?.name ?? `EMP-${id}`
}

export default function BookingList({ bookings, activityLog }: BookingListProps) {
  const { activeRole } = useRole()
  const [viewing, setViewing] = useState<Booking | null>(null)

  // Filters
  const [filterCustomer, setFilterCustomer] = useState('')
  const [filterStatus, setFilterStatus] = useState('')
  const [filterLiner, setFilterLiner] = useState('')
  const [filterOrigin, setFilterOrigin] = useState('')
  const [filterDestination, setFilterDestination] = useState('')
  const [filterDate, setFilterDate] = useState('')

  const filtered = useMemo(() => {
    let list = [...bookings]
    if (filterCustomer) list = list.filter(b => b.customer_name.toLowerCase().includes(filterCustomer.toLowerCase()))
    if (filterStatus) list = list.filter(b => b.status === filterStatus)
    if (filterLiner) list = list.filter(b => (b.shipping_line || '').toLowerCase().includes(filterLiner.toLowerCase()))
    if (filterOrigin) list = list.filter(b => b.origin.toLowerCase().includes(filterOrigin.toLowerCase()))
    if (filterDestination) list = list.filter(b => b.destination.toLowerCase().includes(filterDestination.toLowerCase()))
    if (filterDate) list = list.filter(b => b.created_at.startsWith(filterDate))
    // Sort: most recent first
    list.sort((a, b) => b.created_at.localeCompare(a.created_at))
    return list
  }, [bookings, filterCustomer, filterStatus, filterLiner, filterOrigin, filterDestination, filterDate])

  const hasFilters = filterCustomer || filterStatus || filterLiner || filterOrigin || filterDestination || filterDate

  return (
    <div className="mx-auto max-w-[1200px] p-6">
      {/* Page header */}
      <div className="mb-4 flex items-center gap-2">
        <PackageCheck size={18} aria-hidden="true" className="text-primary" />
        <h2 className="m-0 text-title font-bold text-fg">Booking List</h2>
        <span className="ml-2 text-label text-fg-muted">
          {filtered.length} booking{filtered.length !== 1 ? 's' : ''}{hasFilters ? ' (filtered)' : ''} · {activeRole} view
        </span>
      </div>

      {/* Filters */}
      <div className={cn(CARD, 'mb-4 px-5 py-4')}>
        {/* Six columns only where the date field also fits next to its clear button */}
        <div className="grid grid-cols-3 gap-3 min-[1440px]:grid-cols-6">
          <Field label="Customer">
            {ids => <Input {...ids} value={filterCustomer} onChange={e => setFilterCustomer(e.target.value)} placeholder="Search..." />}
          </Field>
          <Field label="Status">
            {ids => <Select {...ids} value={filterStatus} onChange={setFilterStatus} options={STATUS_FILTER_OPTIONS} />}
          </Field>
          <Field label="Shipping Line">
            {ids => <Input {...ids} value={filterLiner} onChange={e => setFilterLiner(e.target.value)} placeholder="Search..." />}
          </Field>
          <Field label="Origin">
            {ids => <Input {...ids} value={filterOrigin} onChange={e => setFilterOrigin(e.target.value)} placeholder="Search..." />}
          </Field>
          <Field label="Destination">
            {ids => <Input {...ids} value={filterDestination} onChange={e => setFilterDestination(e.target.value)} placeholder="Search..." />}
          </Field>
          <Field label="Created Date">
            {ids => (
              <div className="flex gap-1">
                <DatePicker {...ids} className="min-w-0 flex-1" value={filterDate} onChange={setFilterDate} />
                {filterDate && (
                  <Tooltip content="Clear created date">
                    <Button variant="ghost" className="w-8 shrink-0 px-0" icon={<X size={14} aria-hidden="true" />} aria-label="Clear created date" onClick={() => setFilterDate('')} />
                  </Tooltip>
                )}
              </div>
            )}
          </Field>
        </div>
        {hasFilters && (
          <Button variant="ghost" size="sm" className="mt-2.5 -ml-2.5"
            onClick={() => { setFilterCustomer(''); setFilterStatus(''); setFilterLiner(''); setFilterOrigin(''); setFilterDestination(''); setFilterDate('') }}>
            Clear all filters
          </Button>
        )}
      </div>

      {/* Table */}
      <div className={cn(CARD, 'overflow-x-auto pb-2')}>
        <table className="w-full border-collapse text-control">
          <thead>
            <tr>
              <th className={TH}>Booking ID</th>
              <th className={TH}>Customer</th>
              <th className={TH}>Route</th>
              <th className={TH}>Container</th>
              <th className={TH}>Shipping Line</th>
              <th className={TH}>Vessel / Voyage</th>
              <th className={TH}>Status</th>
              <th className={TH}>SI/BL Cutoff</th>
              <th className={TH}>Created</th>
              <th className={cn(TH, 'w-[50px]')}><span className="sr-only">Actions</span></th>
            </tr>
          </thead>
          <tbody>
            {filtered.length === 0 && (
              <tr>
                <td colSpan={10} className="p-0">
                  <EmptyState title={`No bookings found${hasFilters ? ' matching your filters' : ''}.`} />
                </td>
              </tr>
            )}
            {filtered.map(b => {
              const siblCutoff = b.si_cutoff_date || b.bl_cutoff_date
              const cutoffDays = siblCutoff ? daysUntil(siblCutoff) : null
              return (
                // Mouse shortcut for the row; keyboard users open the same view with the row's View details button.
                <tr key={b.id} className="is-clickable border-0 border-b border-line-soft hover:bg-surface-hover"
                  onClick={() => setViewing(b)}>
                  <td className={cn(TD, 'font-mono text-label text-fg-muted')}>{b.id}</td>
                  <td className={cn(TD, 'font-semibold text-fg')}>
                    {b.customer_name}
                    {b.is_urgent && <Badge tone="danger" className="ml-1.5">URGENT</Badge>}
                  </td>
                  <td className={cn(TD, 'whitespace-nowrap')}>
                    <span>{b.origin}</span>
                    <span className="mx-1 text-fg-muted">→</span>
                    <span>{b.destination}</span>
                  </td>
                  <td className={TD}>{b.quantity}x {b.container_type}</td>
                  <td className={TD}>{b.shipping_line || <span className="text-fg-muted">-</span>}</td>
                  <td className={cn(TD, 'text-label')}>
                    {b.vessel_name ? (
                      <>{b.vessel_name}{b.voyage_number ? ` / ${b.voyage_number}` : ''}</>
                    ) : (
                      <span className="text-fg-muted">TBD</span>
                    )}
                  </td>
                  <td className={TD}>
                    <Badge tone={STATUS_TONE[b.status] ?? 'neutral'}>{b.status === 'Released' ? 'Release Order Sent to Customer' : b.status}</Badge>
                  </td>
                  <td className={cn(TD, 'text-label')}>
                    {siblCutoff ? (
                      <span className={cutoffDays !== null && cutoffDays < 0 ? 'text-danger' : cutoffDays !== null && cutoffDays <= 2 ? 'text-warning' : 'text-fg'}>
                        {siblCutoff}
                        {cutoffDays !== null && (
                          <span className="ml-1 text-fg-muted">
                            ({cutoffDays < 0 ? `${Math.abs(cutoffDays)}d over` : `${cutoffDays}d`})
                          </span>
                        )}
                      </span>
                    ) : <span className="text-fg-muted">-</span>}
                  </td>
                  <td className={cn(TD, 'text-label text-fg-muted')}>{b.created_at.slice(0, 10)}</td>
                  <td className={TD}>
                    <Tooltip content="View details">
                      <Button size="sm" variant="ghost" className="w-7 px-0 text-fg-muted" icon={<Eye size={14} aria-hidden="true" />}
                        aria-label={`View details for ${b.id}`}
                        onClick={e => { e.stopPropagation(); setViewing(b) }} />
                    </Tooltip>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>

      <InttraBookings />

      {/* View modal */}
      {viewing && (
        <Modal isOpen onClose={() => setViewing(null)} title="Booking Details"
          footer={<Button onClick={() => setViewing(null)}>Close</Button>}>
          <div className="flex items-center gap-2">
            <span className="font-mono text-label text-fg-muted">{viewing.id}</span>
            <Badge tone={STATUS_TONE[viewing.status] ?? 'neutral'}>{viewing.status}</Badge>
          </div>

          {/* Details grid */}
          <div className="grid grid-cols-2 gap-x-6 gap-y-3.5 text-control">
            <Detail label="Customer"><span className="font-semibold">{viewing.customer_name}</span></Detail>
            <Detail label="Route">{viewing.origin} → {viewing.destination}</Detail>
            <Detail label="Shipping Line">{viewing.shipping_line || '-'}</Detail>
            <Detail label="Container">{viewing.quantity}x {viewing.container_type}</Detail>
            <Detail label="Vessel">{viewing.vessel_name || 'TBD'}</Detail>
            <Detail label="Voyage">{viewing.voyage_number || 'TBD'}</Detail>
            <Detail label="Delivery Type">{viewing.delivery_type || '-'}</Detail>
            <Detail label="Quote Ref"><span className="font-mono text-label">{viewing.quote_id || '-'}</span></Detail>
            <Detail label="Booked By">{empName(viewing.booked_by)}</Detail>
            <Detail label="Confirmed By">{empName(viewing.confirmed_by)}</Detail>
            <Detail label="Created">{viewing.created_at}</Detail>
            <Detail label="Confirmed At">{viewing.confirmed_at || '-'}</Detail>
          </div>

          {/* Cutoff dates */}
          {(viewing.si_cutoff_date || viewing.bl_cutoff_date || viewing.vgm_cutoff_date || viewing.filing_cutoff_date) && (
            <div>
              <h3 className={SECTION_HEAD}>Cutoff Dates</h3>
              <div className="flex flex-wrap gap-2.5">
                {(viewing.si_cutoff_date || viewing.bl_cutoff_date) && (
                  <div className={cn(CUTOFF_CHIP, 'border-info-line bg-info-bg')}>
                    <span className="text-label font-semibold text-fg-muted">SI/BL</span> <strong>{viewing.si_cutoff_date || viewing.bl_cutoff_date}</strong>
                  </div>
                )}
                {viewing.vgm_cutoff_date && (
                  <div className={cn(CUTOFF_CHIP, 'border-warning-line bg-warning-bg')}>
                    <span className="text-label font-semibold text-fg-muted">VGM</span> <strong>{viewing.vgm_cutoff_date}</strong>
                  </div>
                )}
                {viewing.filing_cutoff_date && (
                  <div className={cn(CUTOFF_CHIP, 'border-orange-line bg-orange-bg')}>
                    <span className="text-label font-semibold text-fg-muted">Filing</span> <strong>{viewing.filing_cutoff_date}</strong>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Progress flags */}
          <div>
            <h3 className={SECTION_HEAD}>Progress</h3>
            <div className="flex flex-wrap gap-2">
              {[
                { label: 'Release Order', done: viewing.release_order_attached },
                { label: 'SI Requested', done: viewing.si_requested },
                { label: 'SI Submitted', done: viewing.si_submitted },
                { label: 'Pre-Advice Sent', done: viewing.pre_advice_sent },
                { label: 'SI Generated', done: viewing.liner_bl_instruction_generated },
                { label: 'BL Approved', done: viewing.bl_status === 'approved' },
                { label: 'Master BL', done: viewing.master_bl_recorded },
                { label: 'House BL', done: viewing.house_bl_created },
              ].map(f => (
                <Badge key={f.label} tone={f.done ? 'success' : 'neutral'}>
                  {f.done ? '✓ ' : ''}{f.label}
                </Badge>
              ))}
            </div>
          </div>

          {/* Notes */}
          {viewing.notes && (
            <div>
              <h3 className={SECTION_HEAD}>Notes</h3>
              <div className="rounded-card bg-canvas px-3.5 py-2.5 text-control leading-normal text-fg-label">{viewing.notes}</div>
            </div>
          )}

          {/* Recent activity */}
          {(() => {
            const entries = activityLog.filter(a => a.ref_id === viewing.id).slice(0, 5)
            if (!entries.length) return null
            return (
              <div>
                <h3 className={SECTION_HEAD}>Recent Activity</h3>
                <div className="flex flex-col gap-1.5">
                  {entries.map(a => (
                    <div key={a.id} className="rounded-card bg-canvas px-3 py-2 text-control">
                      <div className="mb-0.5 flex justify-between">
                        <span className="text-label font-semibold text-fg-label">{empName(a.actor_id)}</span>
                        <span className="text-label text-fg-muted">{a.timestamp}</span>
                      </div>
                      <div className="leading-snug text-fg-label">{a.action}</div>
                    </div>
                  ))}
                </div>
              </div>
            )
          })()}
        </Modal>
      )}
    </div>
  )
}
