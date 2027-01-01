import { usePagination } from '../../../hooks/usePagination'
import Pagination from '../../shared/Pagination'
import { useState, type ReactNode } from 'react'
import { AlertTriangle, Check, ChevronDown, ChevronRight, Eye, Globe, RefreshCw, Search, X } from 'lucide-react'
import { apiFetchAllInttraBookings, apiSearchInttraBooking, type InttraBookingRecord } from '../../../api'
import { Badge, Button, EmptyState, Field, Input, LoadingState, Modal, Select, Tooltip, type Option } from '../../ui'
import { labelClass } from '../../ui/controlStyles'
import { cn } from '../../../lib/cn'
import { bookingStatusLabel, STATUS_TONE } from './bookingStatus'
import { InttraSearchDialog } from './InttraSearchDialog'
import { inttraStateTone, obj, parseInttraSearch, text } from './inttraSearch'

const CARD = 'mt-4 overflow-hidden rounded-card border border-line-soft bg-surface'
const TH = 'border-0 border-b border-line px-2 py-2.5 text-left align-bottom text-label font-semibold tracking-label text-fg-label uppercase'
const TD = 'px-2 py-3 align-middle'
const ALERT_BOX = 'flex items-center gap-2 border-0 border-b border-line-soft bg-danger-bg px-5 py-2.5 text-control text-danger'

const SEARCH_BY_OPTIONS: Option[] = [
  { value: 'number', label: 'By Number' },
  { value: 'id', label: 'By ID' },
]

const errorText = (err: unknown, fallback: string) => (err instanceof Error ? err.message : fallback)

function Detail({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <span className={labelClass}>{label}</span>
      <div className="mt-0.5 text-fg">{children}</div>
    </div>
  )
}

const AcceptanceBadge = ({ accepted }: { accepted: boolean }) => (
  <Badge tone={accepted ? 'success' : 'warning'}>{accepted ? 'Confirmed' : 'Pending'}</Badge>
)

/** One saved INTTRA booking: the booking-request fields plus INTTRA's raw response, folded away. */
function InttraBookingDialog({ booking: b, onClose }: { booking: InttraBookingRecord; onClose: () => void }) {
  const [rawOpen, setRawOpen] = useState(false)
  return (
    <Modal isOpen onClose={onClose} title="INTTRA Booking" footer={<Button onClick={onClose}>Close</Button>}>
      <div className="flex items-center gap-2">
        <span className="font-mono text-label font-semibold text-fg-muted">{b.inttra_reference_number}</span>
        <AcceptanceBadge accepted={b.inttra_acceptence} />
      </div>
      <div className="grid grid-cols-2 gap-x-6 gap-y-3.5 text-control">
        <Detail label="Client"><span className="font-semibold">{b.client_name}</span></Detail>
        <Detail label="Route">{b.origin} → {b.destination}</Detail>
        <Detail label="Liner">{b.liner_name || '-'}{b.liner_scac ? ` (${b.liner_scac})` : ''}</Detail>
        <Detail label="Status">{bookingStatusLabel(b.status)}</Detail>
        <Detail label="Carrier Booking Ref"><span className="font-mono text-label">{b.inttra_booking_reference_id || '-'}</span></Detail>
        <Detail label="Incoterm">{b.incoterm || '-'}</Detail>
        <Detail label="Service Mode">{b.service_mode || '-'}</Detail>
        <Detail label="Cargo Ready">{b.cargo_ready_date || '-'}</Detail>
        <Detail label="Priority">{b.priority || '-'}</Detail>
        <Detail label="Booking ID"><span className="font-mono text-label">BKG-{b.bkg_id}</span></Detail>
        <Detail label="Inquiry ID"><span className="font-mono text-label">{b.inq_id}</span></Detail>
      </div>
      {b.inttra_response && (
        <div>
          <button type="button" aria-expanded={rawOpen} onClick={() => setRawOpen(o => !o)}
            className="flex items-center gap-1 border-0 bg-transparent p-0 text-label font-bold tracking-label text-fg-muted uppercase">
            <span aria-hidden="true" className="flex">{rawOpen ? <ChevronDown size={12} /> : <ChevronRight size={12} />}</span>
            INTTRA Response (raw)
          </button>
          {rawOpen && (
            <pre className="m-0 mt-1.5 max-h-[300px] overflow-auto rounded-card bg-canvas px-3.5 py-2.5 text-label leading-normal text-fg-label">
              {JSON.stringify(b.inttra_response, null, 2)}
            </pre>
          )}
        </div>
      )}
    </Modal>
  )
}

/**
 * Bookings sent through INTTRA, under the booking table. Collapsed at first; the first open loads them all.
 * Also searches INTTRA itself for one booking by reference number or ID. Read only: nothing here writes.
 */
export function InttraBookings() {
  const [open, setOpen] = useState(false)
  const [bookings, setBookings] = useState<InttraBookingRecord[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [fetched, setFetched] = useState(false)

  const [searchRef, setSearchRef] = useState('')
  const [searchBy, setSearchBy] = useState<'number' | 'id'>('number')
  const [search, setSearch] = useState<{ raw: Record<string, unknown>; ref: string } | null>(null)
  const [searchLoading, setSearchLoading] = useState(false)
  const [searchError, setSearchError] = useState<string | null>(null)

  const [viewing, setViewing] = useState<InttraBookingRecord | null>(null)
  const [viewingSearch, setViewingSearch] = useState(false)

  const pagination = usePagination(bookings)

  const fetchAll = async () => {
    if (loading) return
    setLoading(true)
    setError(null)
    try {
      setBookings(await apiFetchAllInttraBookings())
      setFetched(true)
    } catch (err: unknown) {
      setError(errorText(err, 'Failed to fetch INTTRA bookings'))
    } finally {
      setLoading(false)
    }
  }

  const runSearch = async () => {
    const ref = searchRef.trim()
    if (!ref || searchLoading) return
    setSearchLoading(true)
    setSearchError(null)
    setSearch(null)
    try {
      setSearch({ raw: await apiSearchInttraBooking(ref, searchBy), ref })
    } catch (err: unknown) {
      setSearchError(errorText(err, 'INTTRA search failed'))
    } finally {
      setSearchLoading(false)
    }
  }

  const toggle = () => {
    setOpen(o => !o)
    if (!fetched && !open) fetchAll()
  }

  const parsed = search ? parseInttraSearch(search.raw) : null
  const first = parsed?.results[0]

  return (
    <div className={CARD}>
      <h3 className="m-0">
        <button type="button" aria-expanded={open} aria-controls="inttra-bookings-panel" onClick={toggle}
          className="flex w-full items-center gap-2.5 border-0 bg-transparent px-5 py-3.5 text-left font-sans text-control font-bold text-fg">
          <span aria-hidden="true" className={cn('flex', open ? 'text-accent' : 'text-fg-muted')}>
            {open ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
          </span>
          <Globe size={16} aria-hidden="true" className="text-accent" />
          INTTRA Bookings
          {fetched && (
            <span className="text-label font-normal text-fg-muted">{bookings.length} record{bookings.length !== 1 ? 's' : ''}</span>
          )}
        </button>
      </h3>

      {open && (
        <div id="inttra-bookings-panel" className="border-0 border-t border-line-soft">
          {/* Search bar */}
          <div className="flex flex-wrap items-end gap-3 border-0 border-b border-line-soft bg-canvas px-5 py-3.5">
            <Field label="Search INTTRA Booking" className="min-w-[200px] flex-[1_1_260px]">
              {ids => (
                <Input {...ids} value={searchRef} onChange={e => setSearchRef(e.target.value)} placeholder="INTTRA reference number..."
                  onKeyDown={e => { if (e.key === 'Enter') runSearch() }} />
              )}
            </Field>
            <Field label="Search By" className="w-[130px]">
              {ids => <Select {...ids} value={searchBy} onChange={v => setSearchBy(v as 'number' | 'id')} options={SEARCH_BY_OPTIONS} />}
            </Field>
            <Button variant="primary" icon={<Search size={14} aria-hidden="true" />} isPending={searchLoading}
              disabled={!searchRef.trim()} onClick={runSearch}>
              Search
            </Button>
            <Button icon={<RefreshCw size={14} aria-hidden="true" />} isPending={loading} onClick={fetchAll}>
              {fetched ? 'Refresh' : 'Fetch All'}
            </Button>
          </div>

          {searchError && (
            <div role="alert" className={ALERT_BOX}><AlertTriangle size={14} aria-hidden="true" /> {searchError}</div>
          )}
          {search && parsed && (
            <div className="border-0 border-b border-line-soft">
              <div className="flex items-center justify-between px-5 py-2.5">
                <div role="status" className={cn('flex items-center gap-2 text-control font-semibold', parsed.total > 0 ? 'text-success' : 'text-fg-muted')}>
                  {parsed.total > 0 && <Check size={14} aria-hidden="true" />}
                  {parsed.total} result{parsed.total !== 1 ? 's' : ''} found
                </div>
                <div className="flex gap-1.5">
                  <Button size="sm" icon={<Eye size={12} aria-hidden="true" />} onClick={() => setViewingSearch(true)}>View Details</Button>
                  <Tooltip content="Clear result">
                    <Button size="sm" variant="ghost" className="w-7 px-0 text-fg-muted" icon={<X size={14} aria-hidden="true" />} aria-label="Clear result"
                      onClick={() => { setSearch(null); setSearchRef('') }} />
                  </Tooltip>
                </div>
              </div>
              {first && (
                <div className="flex flex-wrap gap-x-4 gap-y-1.5 px-5 pb-2.5 text-control text-fg-label">
                  {text(first.inttraReferenceNumber) && <span><strong>INTTRA Ref:</strong> {text(first.inttraReferenceNumber)}</span>}
                  {text(first.state) && <Badge tone={inttraStateTone(text(first.state))}>{text(first.state)}</Badge>}
                  {text(first.carrierName) && <span><strong>Carrier:</strong> {text(first.carrierName)}</span>}
                  {text(first.carrierReferenceNumber) && <span><strong>Carrier Ref:</strong> {text(first.carrierReferenceNumber)}</span>}
                  {text(obj(first.placeOfCarrierReceipt)?.identifierValue) && <span><strong>Origin:</strong> {text(obj(first.placeOfCarrierReceipt)?.identifierValue)}</span>}
                  {text(obj(first.placeOfCarrierDelivery)?.identifierValue) && <span><strong>Dest:</strong> {text(obj(first.placeOfCarrierDelivery)?.identifierValue)}</span>}
                </div>
              )}
            </div>
          )}

          {error && (
            <div role="alert" className={ALERT_BOX}><AlertTriangle size={14} aria-hidden="true" /> {error}</div>
          )}

          {loading && !fetched && <LoadingState label="Loading INTTRA bookings..." />}
          {fetched && bookings.length === 0 && <EmptyState title="No INTTRA bookings found." />}

          {bookings.length > 0 && (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-control">
                <thead>
                  <tr>
                    <th className={TH}>INTTRA Ref</th>
                    <th className={TH}>Client</th>
                    <th className={TH}>Route</th>
                    <th className={TH}>Liner</th>
                    <th className={TH}>Status</th>
                    <th className={TH}>Accepted</th>
                    <th className={TH}>Carrier Ref</th>
                    <th className={TH}>Cargo Ready</th>
                    <th className={cn(TH, 'w-[50px]')}><span className="sr-only">Actions</span></th>
                  </tr>
                </thead>
                <tbody>
                  {pagination.pageItems.map(ib => (
                    // Mouse shortcut for the row; keyboard users open the same view with the row's View details button.
                    <tr key={`${ib.bkg_id}-${ib.inttra_reference_number}`} className="is-clickable border-0 border-b border-line-soft hover:bg-surface-hover"
                      onClick={() => setViewing(ib)}>
                      <td className={cn(TD, 'font-mono text-label font-semibold text-accent')}>{ib.inttra_reference_number}</td>
                      <td className={cn(TD, 'font-semibold text-fg')}>{ib.client_name}</td>
                      <td className={cn(TD, 'whitespace-nowrap')}>
                        <span>{ib.origin}</span>
                        <span className="mx-1 text-fg-muted">→</span>
                        <span>{ib.destination}</span>
                      </td>
                      <td className={TD}>
                        {ib.liner_name || <span className="text-fg-muted">-</span>}
                        {ib.liner_scac && <span className="ml-1 text-label text-fg-muted">({ib.liner_scac})</span>}
                      </td>
                      <td className={TD}><Badge tone={STATUS_TONE[bookingStatusLabel(ib.status)] ?? 'neutral'}>{bookingStatusLabel(ib.status)}</Badge></td>
                      <td className={TD}><AcceptanceBadge accepted={ib.inttra_acceptence} /></td>
                      <td className={cn(TD, 'font-mono text-label text-fg-muted')}>{ib.inttra_booking_reference_id || '-'}</td>
                      <td className={cn(TD, 'text-label text-fg-muted')}>{ib.cargo_ready_date || '-'}</td>
                      <td className={TD}>
                        <Tooltip content="View details">
                          <Button size="sm" variant="ghost" className="w-7 px-0 text-fg-muted" icon={<Eye size={14} aria-hidden="true" />}
                            aria-label={`View details for ${ib.inttra_reference_number}`}
                            onClick={e => { e.stopPropagation(); setViewing(ib) }} />
                        </Tooltip>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <Pagination pagination={pagination} label="INTTRA bookings" />
            </div>
          )}
        </div>
      )}

      {viewing && <InttraBookingDialog booking={viewing} onClose={() => setViewing(null)} />}
      {viewingSearch && search && parsed && (
        <InttraSearchDialog results={parsed.results} total={parsed.total} searchedRef={search.ref} onClose={() => setViewingSearch(false)} />
      )}
    </div>
  )
}
