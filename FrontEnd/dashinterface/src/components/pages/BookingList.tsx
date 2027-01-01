import { usePagination } from '../../hooks/usePagination'
import Pagination from '../shared/Pagination'
import { useState, useEffect, useMemo, type ReactNode } from 'react'
import { PackageCheck, Eye, X, RefreshCw } from 'lucide-react'
import type { ActivityEntry } from '../../types'
import { useRole } from '../../RoleContext'
import { Badge, Button, DatePicker, EmptyState, Field, Input, LoadingState, Modal, Select, Tooltip, type Option } from '../ui'
import { labelClass } from '../ui/controlStyles'
import { cn } from '../../lib/cn'
import { STATUS_TONE, bookingStatusLabel } from './bookingList/bookingStatus'
import { InttraBookings } from './bookingList/InttraBookings'
import { apiGetAllBookings, type BookingAllResponse } from '../../api'

interface BookingListProps {
  activityLog: ActivityEntry[]
}

const STATUS_FILTER_OPTIONS: Option[] = [
  { value: '', label: 'All' },
  { value: 'request_initiated', label: 'Pending Liner' },
  { value: 'request_reviewed', label: 'RA Assigned' },
  { value: 'request_booking_success', label: 'Booking Successful' },
  { value: 'request_booking_failure', label: 'Booking Failed' },
  { value: 'release_order_received', label: 'Release Order Received' },
  { value: 'release_order_sent_to_customer', label: 'Release Order Sent' },
]

const STAGE_LABELS: Record<string, string> = {
  rate_check_in_progress: 'Rate Check',
  quotation_prep: 'Quotation Prep',
  quotation_sent: 'Quotation Sent',
  customer_response: 'Customer Response',
  booking_request: 'Booking Request',
  booking_confirmed: 'Booking Confirmed',
  documentation: 'Documentation',
  closed: 'Closed',
}

const STAGE_FILTER_OPTIONS: Option[] = [
  { value: '', label: 'All' },
  ...Object.entries(STAGE_LABELS).map(([value, label]) => ({ value, label })),
]

const CARD = 'rounded-card border border-line-soft bg-surface'
const TH = 'border-0 border-b border-line px-2 py-2.5 text-left align-bottom text-label font-semibold tracking-label text-fg-label uppercase'
const TD = 'px-2 py-3 align-middle'
const SECTION_HEAD = 'm-0 mb-2 text-label font-bold tracking-label text-fg-muted uppercase'

function Detail({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <span className={labelClass}>{label}</span>
      <div className="mt-0.5 text-fg">{children}</div>
    </div>
  )
}

const containerSummary = (containers: BookingAllResponse['containers']) =>
  containers.map(c => `${c.qty}x ${c.container_type}`).join(', ') || '-'

const stageLabel = (stage: string | null) =>
  stage ? (STAGE_LABELS[stage] ?? stage) : '-'

export default function BookingList({ activityLog }: BookingListProps) {
  const { activeRole } = useRole()
  const [viewing, setViewing] = useState<BookingAllResponse | null>(null)

  // Data fetching
  const [rows, setRows] = useState<BookingAllResponse[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const loadBookings = () => {
    setLoading(true)
    setError(null)
    apiGetAllBookings()
      .then(data => { setRows(data); setError(null) })
      .catch(err => { console.error('[BookingList] apiGetAllBookings failed:', err); setError('Could not load bookings') })
      .finally(() => setLoading(false))
  }

  useEffect(loadBookings, [])

  // Filters
  const [filterCustomer, setFilterCustomer] = useState('')
  const [filterStatus, setFilterStatus] = useState('')
  const [filterLiner, setFilterLiner] = useState('')
  const [filterOrigin, setFilterOrigin] = useState('')
  const [filterDestination, setFilterDestination] = useState('')
  const [filterStage, setFilterStage] = useState('')
  const [filterDate, setFilterDate] = useState('')

  const filtered = useMemo(() => {
    let list = [...rows]
    if (filterCustomer) list = list.filter(b => b.client_name.toLowerCase().includes(filterCustomer.toLowerCase()))
    if (filterStatus) list = list.filter(b => b.status === filterStatus)
    if (filterLiner) list = list.filter(b => (b.liner_name ?? '').toLowerCase().includes(filterLiner.toLowerCase()))
    if (filterOrigin) list = list.filter(b => b.origin.toLowerCase().includes(filterOrigin.toLowerCase()))
    if (filterDestination) list = list.filter(b => b.destination.toLowerCase().includes(filterDestination.toLowerCase()))
    if (filterStage) list = list.filter(b => b.stage === filterStage)
    if (filterDate) list = list.filter(b => b.created_at.startsWith(filterDate))
    // Sort: most recent first (endpoint already orders by booking_id DESC, but respect client sort)
    list.sort((a, b) => b.created_at.localeCompare(a.created_at))
    return list
  }, [rows, filterCustomer, filterStatus, filterLiner, filterOrigin, filterDestination, filterStage, filterDate])

  const pagination = usePagination(filtered, JSON.stringify([filterCustomer, filterStatus, filterLiner, filterOrigin, filterDestination, filterStage, filterDate]))

  const hasFilters = filterCustomer || filterStatus || filterLiner || filterOrigin || filterDestination || filterStage || filterDate
  const clearFilters = () => { setFilterCustomer(''); setFilterStatus(''); setFilterLiner(''); setFilterOrigin(''); setFilterDestination(''); setFilterStage(''); setFilterDate('') }

  return (
    <div className="mx-auto max-w-[1200px] p-6">
      {/* Page header */}
      <div className="mb-4 flex items-center gap-2">
        <PackageCheck size={18} aria-hidden="true" className="text-primary" />
        <h2 className="m-0 text-title font-bold text-fg">Booking List</h2>
        <span className="ml-2 text-label text-fg-muted">
          {filtered.length} booking{filtered.length !== 1 ? 's' : ''}{hasFilters ? ' (filtered)' : ''} · {activeRole} view
        </span>
        <Button
          variant="primary"
          className="ml-auto"
          icon={<RefreshCw size={14} aria-hidden="true" />}
          isPending={loading}
          onClick={loadBookings}
        >
          Refresh
        </Button>
      </div>

      {/* Filters */}
      <div className={cn(CARD, 'mb-4 px-5 py-4')}>
        <div className="grid grid-cols-4 gap-3 min-[1440px]:grid-cols-7">
          <Field label="Customer">
            {ids => <Input {...ids} value={filterCustomer} onChange={e => setFilterCustomer(e.target.value)} placeholder="Search..." />}
          </Field>
          <Field label="Status">
            {ids => <Select {...ids} value={filterStatus} onChange={setFilterStatus} options={STATUS_FILTER_OPTIONS} />}
          </Field>
          <Field label="Stage">
            {ids => <Select {...ids} value={filterStage} onChange={setFilterStage} options={STAGE_FILTER_OPTIONS} />}
          </Field>
          <Field label="Liner">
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
          <Button variant="ghost" size="sm" className="mt-2.5 -ml-2.5" onClick={clearFilters}>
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
              <th className={TH}>Liner</th>
              <th className={TH}>Route</th>
              <th className={TH}>Containers</th>
              <th className={TH}>Vessel / Voyage</th>
              <th className={TH}>Status</th>
              <th className={TH}>Stage</th>
              <th className={TH}>INTTRA</th>
              <th className={TH}>Created</th>
              <th className={cn(TH, 'w-[50px]')}><span className="sr-only">Actions</span></th>
            </tr>
          </thead>
          <tbody>
            {loading && rows.length === 0 ? (
              <tr>
                <td colSpan={11} className="p-0">
                  <LoadingState label="Loading bookings..." />
                </td>
              </tr>
            ) : error && rows.length === 0 ? (
              <tr>
                <td colSpan={11} className="p-0">
                  <EmptyState title={error} />
                </td>
              </tr>
            ) : filtered.length === 0 ? (
              <tr>
                <td colSpan={11} className="p-0">
                  <EmptyState title={`No bookings found${hasFilters ? ' matching your filters' : ''}.`} />
                </td>
              </tr>
            ) : (
              pagination.pageItems.map(b => {
                const statusLabel = bookingStatusLabel(b.status)
                return (
                  <tr key={b.booking_id} className="is-clickable border-0 border-b border-line-soft hover:bg-surface-hover"
                    onClick={() => setViewing(b)}>
                    <td className={cn(TD, 'font-mono text-label text-fg-muted')}>BKG-{b.booking_id}</td>
                    <td className={cn(TD, 'font-semibold text-fg')}>{b.client_name}</td>
                    <td className={TD}>{b.liner_name || <span className="text-fg-muted">-</span>}</td>
                    <td className={cn(TD, 'whitespace-nowrap')}>
                      <span>{b.origin}</span>
                      <span className="mx-1 text-fg-muted">→</span>
                      <span>{b.destination}</span>
                    </td>
                    <td className={cn(TD, 'text-label')}>{containerSummary(b.containers)}</td>
                    <td className={cn(TD, 'text-label')}>
                      {b.vessel ? (
                        <>{b.vessel}{b.voyage ? ` / ${b.voyage}` : ''}</>
                      ) : (
                        <span className="text-fg-muted">TBD</span>
                      )}
                    </td>
                    <td className={TD}>
                      <Badge tone={STATUS_TONE[statusLabel] ?? 'neutral'}>{statusLabel}</Badge>
                    </td>
                    <td className={cn(TD, 'text-label')}>{stageLabel(b.stage)}</td>
                    <td className={TD}>
                      {b.is_inttra_booking ? (
                        <Badge tone="info">{b.inttra_reference_number || 'INTTRA'}</Badge>
                      ) : (
                        <span className="text-fg-muted">-</span>
                      )}
                    </td>
                    <td className={cn(TD, 'text-label text-fg-muted')}>{b.created_at.slice(0, 10)}</td>
                    <td className={TD}>
                      <Tooltip content="View details">
                        <Button size="sm" variant="ghost" className="w-7 px-0 text-fg-muted" icon={<Eye size={14} aria-hidden="true" />}
                          aria-label={`View details for BKG-${b.booking_id}`}
                          onClick={e => { e.stopPropagation(); setViewing(b) }} />
                      </Tooltip>
                    </td>
                  </tr>
                )
              })
            )}
          </tbody>
        </table>
        <Pagination pagination={pagination} label="Bookings" loadedCount={rows.length} />
      </div>

      <InttraBookings />

      {/* View modal */}
      {viewing && (
        <Modal isOpen onClose={() => setViewing(null)} title="Booking Details"
          footer={<Button onClick={() => setViewing(null)}>Close</Button>}>
          <div className="flex items-center gap-2">
            <span className="font-mono text-label text-fg-muted">BKG-{viewing.booking_id}</span>
            <Badge tone={STATUS_TONE[bookingStatusLabel(viewing.status)] ?? 'neutral'}>{bookingStatusLabel(viewing.status)}</Badge>
            {viewing.stage && <Badge tone="info">{stageLabel(viewing.stage)}</Badge>}
          </div>

          {viewing.failure_reason && (
            <div className="rounded-card border border-danger-line bg-danger-bg px-3 py-2 text-control text-danger">
              <strong>Failure reason:</strong> {viewing.failure_reason}
            </div>
          )}

          {/* Details grid */}
          <div className="grid grid-cols-2 gap-x-6 gap-y-3.5 text-control">
            <Detail label="Customer"><span className="font-semibold">{viewing.client_name}</span></Detail>
            <Detail label="Route">{viewing.origin} → {viewing.destination}</Detail>
            <Detail label="Liner">{viewing.liner_name || '-'}</Detail>
            <Detail label="Containers">{containerSummary(viewing.containers)}</Detail>
            <Detail label="Vessel">{viewing.vessel || 'TBD'}</Detail>
            <Detail label="Voyage">{viewing.voyage || 'TBD'}</Detail>
            <Detail label="ETD">{viewing.vessel_etd?.slice(0, 10) || '-'}</Detail>
            <Detail label="Created">{viewing.created_at.slice(0, 10)}</Detail>
          </div>

          {/* INTTRA */}
          {viewing.is_inttra_booking && (
            <div>
              <h3 className={SECTION_HEAD}>INTTRA Booking</h3>
              <Detail label="Reference Number">
                <span className="font-mono">{viewing.inttra_reference_number || '-'}</span>
              </Detail>
            </div>
          )}

          {/* Container breakdown */}
          {viewing.containers.length > 0 && (
            <div>
              <h3 className={SECTION_HEAD}>Containers</h3>
              <div className="flex flex-col gap-1.5">
                {viewing.containers.map(c => {
                  const commodity = c.com_id != null
                    ? viewing.commodities.find(cm => cm.com_id === c.com_id)
                    : undefined
                  return (
                    <div key={c.cont_id} className="rounded-card bg-canvas px-3 py-2 text-control">
                      <span className="font-semibold">{c.qty}x {c.container_type}</span>
                      <span className="mx-1.5 text-fg-muted">→</span>
                      <span>{c.destination}</span>
                      {commodity?.name && <span className="ml-2 text-fg-muted">({commodity.name})</span>}
                    </div>
                  )
                })}
              </div>
            </div>
          )}

          {/* Commodities */}
          {viewing.commodities.length > 0 && (
            <div>
              <h3 className={SECTION_HEAD}>Commodities</h3>
              <div className="flex flex-col gap-1.5">
                {viewing.commodities.map(c => (
                  <div key={c.com_id} className="rounded-card bg-canvas px-3 py-2 text-control">
                    <span className="font-semibold">{c.name || 'Unnamed'}</span>
                    {c.com_type && <span className="ml-2 text-fg-muted">{c.com_type}</span>}
                    {c.hs_code && <span className="ml-2 font-mono text-label text-fg-muted">HS {c.hs_code}</span>}
                    {c.weight && <span className="ml-2 text-fg-muted">{c.weight} kg</span>}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Recent activity */}
          {(() => {
            const refId = `BKG-${viewing.booking_id}`
            const entries = activityLog.filter(a => a.ref_id === refId).slice(0, 5)
            if (!entries.length) return null
            return (
              <div>
                <h3 className={SECTION_HEAD}>Recent Activity</h3>
                <div className="flex flex-col gap-1.5">
                  {entries.map(a => (
                    <div key={a.id} className="rounded-card bg-canvas px-3 py-2 text-control">
                      <div className="mb-0.5 flex justify-between">
                        <span className="text-label font-semibold text-fg-label">{a.timestamp}</span>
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
