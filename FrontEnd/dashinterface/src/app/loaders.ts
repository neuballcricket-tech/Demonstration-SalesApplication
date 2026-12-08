import type { Booking, ClientRecord, LinerRecord } from '../types'
import {
  apiGetBookingRequests, apiGetReviewedBookingRequests, apiFetchPendingReleaseOrders,
  type BackendBookingRecord,
} from '../api'
import { applyReleaseOrder, mapBackendBooking, normaliseContainer } from './mappers'
/**
 * Loads the made and reviewed booking queues plus the pending release orders, with the names of the
 * queues that failed. `merge` puts them by booking_id onto a booking list; it is called with the list
 * current when the answers arrive (setBookings(prev => ...)), not one captured at the request.
 * Rejects only when all three requests fail.
 */
export async function fetchWorkspaceBookings(): Promise<{
  merge: (previous: Booking[], clients: ClientRecord[], liners: LinerRecord[]) => Booking[]
  failed: string[]
}> {
  const [made, reviewed, orders] = await Promise.allSettled([
    apiGetBookingRequests(), apiGetReviewedBookingRequests(), apiFetchPendingReleaseOrders(),
  ])
  if ([made, reviewed, orders].every(result => result.status === 'rejected')) {
    throw new Error('Booking queues could not be loaded')
  }
  const failed = ([[made, 'new booking requests'], [reviewed, 'reviewed bookings'], [orders, 'release orders']] as const)
    .filter(([result]) => result.status === 'rejected').map(([, label]) => label)

  const merge = (previous: Booking[], clients: ClientRecord[], liners: LinerRecord[]): Booking[] => {
    const previousById = new Map(previous.map(booking => [booking.booking_id, booking]))
    const byId = new Map<number, Booking>()
    const loadRows = (rows: BackendBookingRecord[]) => {
      const seen = new Set<number>()
      for (const row of rows) {
        if (seen.has(row.booking_id)) continue
        seen.add(row.booking_id)
        const mapped = mapBackendBooking(row, clients, liners)
        byId.set(row.booking_id, { ...previousById.get(row.booking_id), ...mapped })
      }
    }
    if (made.status === 'fulfilled') loadRows(made.value)
    if (reviewed.status === 'fulfilled') loadRows(reviewed.value)
    // Other booking statuses are available only after local writes or from the release-order queue.
    for (const booking of previous) {
      if (booking.booking_id && !byId.has(booking.booking_id) &&
          (booking.status !== 'Pending Liner' || made.status === 'rejected')) {
        byId.set(booking.booking_id, booking)
      }
    }

    if (orders.status === 'fulfilled') {
      for (const order of orders.value) {
        const prior = byId.get(order.booking_id) ?? previousById.get(order.booking_id)
        const booking: Booking = prior ?? {
          id: `BKG-${order.booking_id}`,
          booking_id: order.booking_id,
          inq_id: order.inq_id,
          cli_id: order.cli_id,
          quote_id: '',
          customer_name: order.client_name ?? clients.find(c => c.cli_id === order.cli_id)?.name ?? `Client #${order.cli_id}`,
          origin: order.origin ?? '',
          destination: order.destination ?? '',
          shipping_line: '',
          vessel_name: '',
          voyage_number: '',
          container_type: normaliseContainer(order.container_type),
          quantity: order.qty ?? 1,
          status: 'Release Order Received',
          booked_by: order.emp_id ?? 0,
          confirmed_by: null,
          released_by: null,
          is_urgent: false,
          procurement_notified: true,
          created_at: order.created_at ?? '',
          confirmed_at: null,
          released_at: null,
          notes: order.remark ?? '',
        }
        byId.set(order.booking_id, applyReleaseOrder(booking, order))
      }
    }
    return [...byId.values()]
  }
  return { merge, failed }
}

/** Rejection handler for a load: logs the failure and gives its label. */
export const loadFailed = (caller: string, label: string) => (err: unknown): string[] => {
  console.warn(`[${caller}] Could not load ${label}:`, err)
  return [label]
}

/** Resolves to [] when the load succeeds, or to [label] after logging the failure. */
export const tryLoad = (caller: string, label: string, load: Promise<unknown>): Promise<string[]> =>
  load.then(() => [], loadFailed(caller, label))
