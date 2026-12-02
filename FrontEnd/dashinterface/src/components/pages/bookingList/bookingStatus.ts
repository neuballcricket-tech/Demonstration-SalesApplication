import type { BadgeProps } from '../../ui'

/** Badge tone per booking status, shared by the booking table and the INTTRA bookings table. */
export const STATUS_TONE: Record<string, BadgeProps['tone']> = {
  'Pending Liner':   'warning',
  'RA Assigned':     'info',
  'Liner Confirmed': 'success',
  'Released':        'orange',
  'Cancelled':       'danger',
}
