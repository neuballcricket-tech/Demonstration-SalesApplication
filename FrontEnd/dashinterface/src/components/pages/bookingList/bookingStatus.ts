import type { BadgeProps } from '../../ui'
import { BE_TO_FE_BOOKING_STATUS, type BackendBookingStatus } from '../../../types'

/** Badge tone per booking status, shared by the booking table and the INTTRA bookings table. */
export const STATUS_TONE: Record<string, BadgeProps['tone']> = {
  'Pending Liner':   'warning',
  'RA Assigned':     'info',
  'Liner Confirmed': 'success',
  'Released':        'orange',
  'Cancelled':       'danger',
}

/** App label for a booking status: backend names such as `request_booking_success` become "Liner Confirmed"; other text is shown as it is. */
export function bookingStatusLabel(status: string | null | undefined): string {
  if (!status) return '-'
  return BE_TO_FE_BOOKING_STATUS[status as BackendBookingStatus] ?? status
}
