import { describe, expect, it } from 'vitest'
import { bookingStatusLabel, STATUS_TONE } from './bookingStatus'

describe('bookingStatusLabel', () => {
  it('shows backend booking statuses with the app labels and their badge tone', () => {
    expect(bookingStatusLabel('request_initiated')).toBe('Pending Liner')
    expect(bookingStatusLabel('request_reviewed')).toBe('RA Assigned')
    expect(bookingStatusLabel('request_booking_success')).toBe('Booking Request Successful')
    expect(bookingStatusLabel('release_order_received')).toBe('Release Order Received')
    expect(bookingStatusLabel('release_order_sent_to_customer')).toBe('Released')
    expect(STATUS_TONE[bookingStatusLabel('release_order_received')]).toBe('orange')
    expect(STATUS_TONE[bookingStatusLabel('request_booking_success')]).toBe('success')
    expect(bookingStatusLabel('request_booking_failure')).toBe('Booking Failed')
    expect(STATUS_TONE[bookingStatusLabel('request_booking_failure')]).toBe('danger')
  })

  it('keeps app labels and unknown text as they are, and shows a dash for no status', () => {
    expect(bookingStatusLabel('Booking Request Successful')).toBe('Booking Request Successful')
    expect(bookingStatusLabel('something_new')).toBe('something_new')
    expect(bookingStatusLabel(null)).toBe('-')
    expect(bookingStatusLabel('')).toBe('-')
  })
})
