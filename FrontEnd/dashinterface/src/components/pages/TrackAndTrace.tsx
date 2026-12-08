import { useState, useMemo } from 'react'
import { Radar, Search, Ship, MapPin, Package, ChevronDown, ChevronRight } from 'lucide-react'
import { apiTrackingEvents } from '../../api'
import type { TrackingContainer, TrackingEvent, TrackingEventDateTime } from '../../types'
import { Badge, Button, EmptyState, Field, Input, LoadingState } from '../ui'
import { cn } from '../../lib/cn'

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Parse CCYYMMDDHHMM date string → Date */
function parseTrackingDate(dt: TrackingEventDateTime | null): Date | null {
  if (!dt?.dateValue) return null
  const v = dt.dateValue
  if (v.length < 12) return null
  const y = parseInt(v.slice(0, 4), 10)
  const m = parseInt(v.slice(4, 6), 10) - 1
  const d = parseInt(v.slice(6, 8), 10)
  const h = parseInt(v.slice(8, 10), 10)
  const min = parseInt(v.slice(10, 12), 10)
  return new Date(y, m, d, h, min)
}

function fmtDateShort(dt: TrackingEventDateTime | null): string {
  const d = parseTrackingDate(dt)
  if (!d) return '-'
  return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short' }) +
    ' ' + d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })
}

/** Color & icon mapping for event type codes */
const EVENT_STYLE: Record<string, { color: string; bg: string }> = {
  EE: { color: '#64748b', bg: 'rgba(100,116,139,0.1)' },   // Gate Out (Empty)
  I:  { color: '#2563eb', bg: 'rgba(37,99,235,0.1)' },      // Gate In
  AE: { color: '#0891b2', bg: 'rgba(8,145,178,0.1)' },      // Vessel Load
  VD: { color: '#16a34a', bg: 'rgba(22,163,74,0.1)' },      // Vessel Departure
  VA: { color: '#d97706', bg: 'rgba(217,119,6,0.1)' },      // Vessel Arrival
  UV: { color: '#7c3aed', bg: 'rgba(124,58,237,0.1)' },     // Vessel Discharge
  OA: { color: '#059669', bg: 'rgba(5,150,105,0.1)' },      // Gate Out (Full)
}
const DEFAULT_EVENT_STYLE = { color: '#64748b', bg: 'rgba(100,116,139,0.1)' }

const CARD = 'rounded-card border border-line-soft bg-surface'

/** Event type colour-code, as a small chip */
function EventChip({ style, children }: { style: { color: string; bg: string }; children: string }) {
  return <Badge className="border-transparent" style={{ background: style.bg, color: style.color }}>{children}</Badge>
}

// ---------------------------------------------------------------------------
// EventTimeline - chronological list of events for a container
// ---------------------------------------------------------------------------

function EventTimeline({ events }: { events: TrackingEvent[] }) {
  // Sort events by date descending (most recent first)
  const sorted = useMemo(() =>
    [...events].sort((a, b) => {
      const da = parseTrackingDate(a.eventDateTime)?.getTime() ?? 0
      const db = parseTrackingDate(b.eventDateTime)?.getTime() ?? 0
      return db - da
    }),
  [events])

  return (
    <div className="flex flex-col">
      {sorted.map((ev, idx) => {
        const style = EVENT_STYLE[ev.eventTypeCode] ?? DEFAULT_EVENT_STYLE
        const isLast = idx === sorted.length - 1

        // Extract POL / POD from transportationDetails
        const pol = ev.transportationDetails?.find(td => td.transportationLocationType === 'PortOfLoad')
        const pod = ev.transportationDetails?.find(td => td.transportationLocationType === 'PortOfDischarge')
        const polDate = pol?.transportationDates?.[0]
        const podDate = pod?.transportationDates?.[0]

        return (
          <div key={idx} className="flex gap-3">
            {/* Timeline spine */}
            <div className="flex w-5 shrink-0 flex-col items-center">
              <div className="mt-4 size-2.5 shrink-0 rounded-full" style={{ background: style.color }} />
              {!isLast && <div className="min-h-5 w-0.5 flex-1 bg-line-soft" />}
            </div>

            {/* Event card */}
            <div className={cn(CARD, 'mb-2 min-w-0 flex-1 px-3 py-2')}>
              <div className="mb-1 flex flex-wrap items-center justify-between gap-1.5">
                <div className="flex items-center gap-1.5">
                  <EventChip style={style}>{ev.eventTypeCode}</EventChip>
                  <span className="text-label font-semibold text-fg">{ev.eventTypeDescription}</span>
                  {ev.eventClassifierCode === 'ACT' && (
                    <span className="text-label font-semibold text-success uppercase">Actual</span>
                  )}
                  {ev.eventClassifierCode === 'EST' && (
                    <span className="text-label font-semibold text-warning uppercase">Estimated</span>
                  )}
                </div>
                <span className="text-label whitespace-nowrap text-fg-muted">{fmtDateShort(ev.eventDateTime)}</span>
              </div>

              <div className="flex flex-wrap items-center gap-3 text-label text-fg-label">
                {/* Location */}
                {ev.eventLocation?.locationName && (
                  <div className="flex items-center gap-1">
                    <MapPin size={12} aria-hidden="true" className="shrink-0 text-fg-muted" />
                    <span>
                      {ev.eventLocation.locationName}{ev.eventLocation.unLocode ? ` (${ev.eventLocation.unLocode})` : ''}
                      {ev.eventLocation.countryName && <span className="text-fg-muted">, {ev.eventLocation.countryName}</span>}
                    </span>
                  </div>
                )}

                {/* Vessel */}
                {ev.vesselName && (
                  <div className="flex items-center gap-1">
                    <Ship size={12} aria-hidden="true" className="shrink-0 text-fg-muted" />
                    <span>{ev.vesselName}{ev.voyageNumber ? ` / ${ev.voyageNumber}` : ''}</span>
                  </div>
                )}

                {/* Load status */}
                {ev.emptyIndicatorCodeDescription && (
                  <Badge tone={ev.emptyIndicatorCode === 'L' ? 'success' : 'neutral'}>{ev.emptyIndicatorCodeDescription}</Badge>
                )}

                {/* Seal */}
                {ev.sealNumber && <span className="text-fg-muted">Seal: {ev.sealNumber}</span>}
              </div>

              {/* Transportation route: POL → POD */}
              {(pol || pod) && (
                <div className="mt-1 flex flex-wrap items-center gap-1.5 text-label text-fg-muted">
                  {pol && (
                    <span>
                      POL: {pol.transportationLocationCode}
                      {polDate && <> ({polDate.transportationDateType === 'ActualDepartureDate' ? 'ATD' : 'ETD'}: {fmtDateShort(polDate.transportationDateTime)})</>}
                    </span>
                  )}
                  {pol && pod && <span>&rarr;</span>}
                  {pod && (
                    <span>
                      POD: {pod.transportationLocationCode}
                      {podDate && <> ({podDate.transportationDateType === 'EstimatedArrivalDate' ? 'ETA' : 'ATA'}: {fmtDateShort(podDate.transportationDateTime)})</>}
                    </span>
                  )}
                </div>
              )}
            </div>
          </div>
        )
      })}
    </div>
  )
}

// ---------------------------------------------------------------------------
// ContainerCard - one card per tracked container
// ---------------------------------------------------------------------------

function ContainerCard({ container, defaultExpanded }: { container: TrackingContainer; defaultExpanded: boolean }) {
  const [expanded, setExpanded] = useState(defaultExpanded)

  const latestEvent = container.events.length > 0
    ? [...container.events].sort((a, b) => {
        const da = parseTrackingDate(a.eventDateTime)?.getTime() ?? 0
        const db = parseTrackingDate(b.eventDateTime)?.getTime() ?? 0
        return db - da
      })[0]
    : null

  const latestStyle = latestEvent
    ? (EVENT_STYLE[latestEvent.eventTypeCode] ?? DEFAULT_EVENT_STYLE)
    : DEFAULT_EVENT_STYLE

  return (
    <div className={CARD}>
      {/* Card header */}
      <button
        type="button"
        aria-expanded={expanded}
        onClick={() => setExpanded(e => !e)}
        className={cn(
          'flex w-full flex-wrap items-center gap-3 border-0 px-4 py-3 text-left font-sans text-control leading-normal text-fg',
          expanded ? 'rounded-t-card border-b border-line-soft bg-canvas' : 'rounded-card bg-transparent',
        )}
      >
        {/* Expand chevron */}
        <span aria-hidden="true" className="flex shrink-0 text-fg-muted">
          {expanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
        </span>

        {/* Container / B-L identifiers */}
        <span className="flex min-w-[200px] flex-1 flex-col gap-1">
          <span className="flex flex-wrap items-center gap-2">
            {container.equipmentReference && (
              <span className="flex items-center gap-1">
                <Package size={12} aria-hidden="true" className="text-primary" />
                <span className="font-bold tracking-wide">{container.equipmentReference}</span>
              </span>
            )}
            {container.equipmentSizeTypeDescription && (
              <Badge tone="info">{container.equipmentSizeTypeDescription}</Badge>
            )}
          </span>
          <span className="flex flex-wrap gap-x-3 gap-y-0.5 text-label text-fg-muted">
            {container.billOfLadingNumber && <span>B/L: <b className="text-fg-label">{container.billOfLadingNumber}</b></span>}
            {container.carrierBookingReference && <span>Booking: <b className="text-fg-label">{container.carrierBookingReference}</b></span>}
            {container.inttraBookingReference && <span>INTTRA: <b className="text-fg-label">{container.inttraBookingReference}</b></span>}
            {container.carrierScac && <span>Carrier: <b className="text-fg-label">{container.carrierScac}</b></span>}
            {container.sealNumber && <span>Seal: {container.sealNumber}</span>}
          </span>
        </span>

        {/* Latest event badge */}
        {latestEvent && (
          <span className="flex shrink-0 flex-col items-end gap-1">
            <EventChip style={latestStyle}>{latestEvent.eventTypeDescription}</EventChip>
            <span className="text-label text-fg-muted">
              {fmtDateShort(latestEvent.eventDateTime)}
              {latestEvent.eventLocation?.locationName && (
                <> &middot; {latestEvent.eventLocation.locationName}</>
              )}
            </span>
          </span>
        )}

        {/* Event count */}
        <Badge className="shrink-0">
          {container.events.length} event{container.events.length !== 1 ? 's' : ''}
        </Badge>
      </button>

      {/* Expanded detail: event timeline */}
      {expanded && (
        <div className="p-4">
          {container.events.length > 0 ? (
            <EventTimeline events={container.events} />
          ) : (
            <div className="p-4 text-center text-label text-fg-muted">
              No events available for this container.
            </div>
          )}
        </div>
      )}
    </div>
  )
}

// ---------------------------------------------------------------------------
// Main TrackAndTrace page
// ---------------------------------------------------------------------------

interface TrackAndTraceProps {
  onFlash: (msg: string) => void
}

export default function TrackAndTrace({ onFlash }: TrackAndTraceProps) {
  const [inttraRef, setInttraRef] = useState('')
  const [carrierRef, setCarrierRef] = useState('')
  const [blNumber, setBlNumber] = useState('')
  const [equipmentRef, setEquipmentRef] = useState('')

  const [results, setResults] = useState<TrackingContainer[]>([])
  const [loading, setLoading] = useState(false)
  const [searched, setSearched] = useState(false)

  const hasInput = !!(inttraRef || carrierRef || blNumber || equipmentRef)

  const handleSearch = () => {
    if (!hasInput || loading) return
    setLoading(true)
    setSearched(true)
    apiTrackingEvents({
      inttra_booking_reference: inttraRef || undefined,
      carrier_booking_reference: carrierRef || undefined,
      bill_of_lading_number: blNumber || undefined,
      equipment_reference: equipmentRef || undefined,
    })
      .then(setResults)
      .catch(() => { setResults([]); onFlash('Failed to fetch tracking events') })
      .finally(() => setLoading(false))
  }

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') handleSearch()
  }

  // Count total events across all containers
  const totalEvents = results.reduce((sum, c) => sum + c.events.length, 0)

  return (
    <div className="mx-auto max-w-[1200px] p-6">
      {/* Page title */}
      <div className="mb-4 flex items-center gap-2">
        <Radar size={18} aria-hidden="true" className="text-primary" />
        <h2 className="m-0 text-title font-bold text-fg">Track &amp; Trace</h2>
      </div>

      {/* Search form */}
      <div className={cn(CARD, 'mb-5 p-4')}>
        <div className="mb-3 text-label font-bold tracking-label text-fg-label uppercase">
          Search by Reference
        </div>
        <div className="mb-4 grid grid-cols-2 gap-x-4 gap-y-3">
          <Field label="INTTRA Booking Ref">
            {ids => <Input {...ids} value={inttraRef} onChange={e => setInttraRef(e.target.value)} onKeyDown={handleKeyDown} placeholder="e.g. INTTRA-123456" />}
          </Field>
          <Field label="Carrier Booking Ref">
            {ids => <Input {...ids} value={carrierRef} onChange={e => setCarrierRef(e.target.value)} onKeyDown={handleKeyDown} placeholder="e.g. 2742429380" />}
          </Field>
          <Field label="Bill of Lading Number">
            {ids => <Input {...ids} value={blNumber} onChange={e => setBlNumber(e.target.value)} onKeyDown={handleKeyDown} placeholder="e.g. MEDU123456789" />}
          </Field>
          <Field label="Equipment / Container Ref">
            {ids => <Input {...ids} value={equipmentRef} onChange={e => setEquipmentRef(e.target.value)} onKeyDown={handleKeyDown} placeholder="e.g. MSCU1234567" />}
          </Field>
        </div>
        <div className="flex justify-end">
          <Button
            variant="primary"
            icon={<Search size={14} aria-hidden="true" />}
            isPending={loading}
            disabled={!hasInput}
            onClick={handleSearch}
          >
            Search
          </Button>
        </div>
      </div>

      {/* Results */}
      {loading && results.length === 0 && <LoadingState label="Searching tracking events..." />}

      {!loading && searched && results.length === 0 && (
        <div className={CARD}>
          <EmptyState title="No tracking events found for the provided references." />
        </div>
      )}

      {results.length > 0 && (
        <>
          <div className="mb-3 text-label text-fg-muted">
            {results.length} container{results.length !== 1 ? 's' : ''} &middot; {totalEvents} event{totalEvents !== 1 ? 's' : ''}
          </div>
          <div className="flex flex-col gap-3">
            {results.map((c, i) => (
              <ContainerCard
                key={`${c.equipmentReference ?? c.billOfLadingNumber ?? i}`}
                container={c}
                defaultExpanded={results.length === 1}
              />
            ))}
          </div>
        </>
      )}

      {/* Initial state - not searched yet */}
      {!searched && !loading && (
        <EmptyState
          icon={<Radar size={24} />}
          title="Enter a booking reference, bill of lading, or container number to track shipments."
        />
      )}
    </div>
  )
}
