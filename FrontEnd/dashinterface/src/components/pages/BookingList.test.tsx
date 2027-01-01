import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { I18nProvider } from 'react-aria-components'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { RoleContext, type RoleContextValue } from '../../RoleContext'
import type { InttraBookingRecord, BookingAllResponse } from '../../api'
import type { ActivityEntry } from '../../types'
import BookingList from './BookingList'
import { fmtInttraDate, fmtInttraLocation, parseInttraSearch } from './bookingList/inttraSearch'

const api = vi.hoisted(() => ({ apiFetchAllInttraBookings: vi.fn(), apiSearchInttraBooking: vi.fn(), apiGetAllBookings: vi.fn() }))
vi.mock('../../api', async (importOriginal) => ({ ...(await importOriginal<typeof import('../../api')>()), ...api }))
beforeEach(() => { api.apiFetchAllInttraBookings.mockReset(); api.apiSearchInttraBooking.mockReset(); api.apiGetAllBookings.mockReset() })

type User = ReturnType<typeof userEvent.setup>

const booking = (over: Partial<BookingAllResponse>): BookingAllResponse => ({
  booking_id: 1, inq_id: 10, cli_id: 1, client_name: 'Acme Exports Ltd',
  lin_id: 1, liner_name: 'Maersk', origin: 'LKCMB', destination: 'DEHAM',
  vessel: 'Maersk Elba', voyage: 'EL-447E', vessel_etd: '2026-12-01T00:00:00',
  status: 'request_initiated', failure_reason: null, stage: 'booking_request',
  is_inttra_booking: false, inttra_reference_number: null, created_at: '2026-11-28 09:15',
  containers: [{ cont_id: 1, inq_id: 10, com_id: 1, container_type: '40HC', qty: 2, destination: 'DEHAM', zip_code: null, address: null, temperature: null, is_fully_loaded: null, free_time: null, internal_reference: null }],
  commodities: [{ com_id: 1, inq_id: 10, name: 'Tea', com_type: 'general', hs_code: '0902', weight: '18000', description: null }],
  ...over,
})

const BOOKINGS: BookingAllResponse[] = [
  booking({ booking_id: 1 }),
  booking({ booking_id: 2, client_name: 'Pacific Freight Inc', destination: 'AEJEA', liner_name: 'MSC', status: 'request_booking_success', stage: 'booking_confirmed', created_at: '2026-11-27 10:00' }),
  booking({ booking_id: 3, client_name: 'Sierra Engineering', origin: 'CNNGB', destination: 'LKCMB', liner_name: 'MSC', status: 'release_order_sent_to_customer', stage: 'documentation', created_at: '2026-11-29 08:00', vessel: null, voyage: null }),
  booking({ booking_id: 4, client_name: 'Acme Exports Ltd', origin: 'INNSA', destination: 'USNYC', liner_name: 'Hapag-Lloyd', status: 'request_reviewed', stage: 'booking_request', created_at: '2026-11-25 16:20' }),
]

const ACTIVITY: ActivityEntry[] = [
  { id: 'A1', timestamp: '2026-11-28 09:20', actor_role: 'CS', actor_id: 7, action: 'Booking request created', ref_type: 'booking', ref_id: 'BKG-1', customer_name: 'Acme Exports Ltd', pushed_to: 'Procurement', notes: '' },
]

const role = {
  activeEmployee: { id: 9, name: 'IT-AD', role: 'Admin' },
  activeRole: 'Admin',
  hasPermission: () => true,
  canAccessPage: () => true,
} as unknown as RoleContextValue

function renderPage() {
  api.apiGetAllBookings.mockResolvedValue(BOOKINGS)
  render(
    <I18nProvider locale="en-GB">
      <RoleContext.Provider value={role}>
        <BookingList activityLog={ACTIVITY} />
      </RoleContext.Provider>
    </I18nProvider>,
  )
  return userEvent.setup({ delay: null })
}

const shownIds = () => screen.queryAllByText(/^BKG-\d$/).map(e => e.textContent)
const pickStatus = async (user: User, option: string) => {
  await user.click(screen.getByRole('button', { name: /Status/ }))
  await user.click(screen.getByRole('option', { name: option }))
}

describe('BookingList filters', () => {
  it('lists newest first and narrows by each text filter, case-insensitively', async () => {
    const user = renderPage()
    expect(await screen.findByText('4 bookings · Admin view')).toBeInTheDocument()
    expect(shownIds()).toEqual(['BKG-3', 'BKG-1', 'BKG-2', 'BKG-4'])

    await user.type(screen.getByRole('textbox', { name: 'Customer' }), 'ACME')
    expect(shownIds()).toEqual(['BKG-1', 'BKG-4'])
    expect(screen.getByText('2 bookings (filtered) · Admin view')).toBeInTheDocument()
    await user.clear(screen.getByRole('textbox', { name: 'Customer' }))

    await user.type(screen.getByRole('textbox', { name: 'Liner' }), 'msc')
    expect(shownIds()).toEqual(['BKG-3', 'BKG-2'])
    await user.type(screen.getByRole('textbox', { name: 'Origin' }), 'cn')
    expect(shownIds()).toEqual(['BKG-3'])
    expect(screen.getByText('1 booking (filtered) · Admin view')).toBeInTheDocument()
    await user.clear(screen.getByRole('textbox', { name: 'Liner' }))
    await user.clear(screen.getByRole('textbox', { name: 'Origin' }))

    await user.type(screen.getByRole('textbox', { name: 'Destination' }), 'lk')
    expect(shownIds()).toEqual(['BKG-3'])
    await user.type(screen.getByRole('textbox', { name: 'Destination' }), 'x')
    expect(shownIds()).toEqual([])
    expect(screen.getByText('No bookings found matching your filters.')).toBeInTheDocument()
  })

  it('narrows by status with the shared Select, and "All" can be picked again', async () => {
    const user = renderPage()
    await screen.findByText('4 bookings · Admin view')
    await pickStatus(user, 'Release Order Sent')
    expect(shownIds()).toEqual(['BKG-3'])
    await pickStatus(user, 'Booking Failed')
    expect(shownIds()).toEqual([])
    await pickStatus(user, 'All')
    expect(shownIds()).toHaveLength(4)
    expect(screen.queryByRole('button', { name: 'Clear all filters' })).not.toBeInTheDocument()
  })

  it('narrows by created date with the DatePicker; the clear button and Clear all filters reset everything', async () => {
    const user = renderPage()
    await screen.findByText('4 bookings · Admin view')
    const date = screen.getByRole('group', { name: 'Created Date' })
    await user.click(within(date).getAllByRole('spinbutton')[0])
    await user.keyboard('28112026')
    expect(shownIds()).toEqual(['BKG-1'])

    await user.click(screen.getByRole('button', { name: 'Clear created date' }))
    expect(shownIds()).toHaveLength(4)
    expect(screen.queryByRole('button', { name: 'Clear created date' })).not.toBeInTheDocument()

    await user.type(screen.getByRole('textbox', { name: 'Customer' }), 'pacific')
    await pickStatus(user, 'Booking Successful')
    expect(shownIds()).toEqual(['BKG-2'])
    await user.click(screen.getByRole('button', { name: 'Clear all filters' }))
    expect(shownIds()).toHaveLength(4)
    expect(screen.getByRole('textbox', { name: 'Customer' })).toHaveValue('')
    expect(screen.getByText('4 bookings · Admin view')).toBeInTheDocument()
  })
})

describe('BookingList view dialog', () => {
  it('opens from the View details button by keyboard and returns focus on Escape', async () => {
    const user = renderPage()
    await screen.findByText('4 bookings · Admin view')
    const view = screen.getByRole('button', { name: 'View details for BKG-1' })
    view.focus()
    await user.keyboard('{Enter}')
    const dialog = await screen.findByRole('dialog', { name: 'Booking Details' })
    expect(dialog).toContainElement(document.activeElement as HTMLElement)
    expect(within(dialog).getByText('BKG-1')).toBeInTheDocument()
    expect(within(dialog).getByText('Booking request created')).toBeInTheDocument()
    await user.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    await waitFor(() => expect(view).toHaveFocus())
  })

  it('opens on a row click, and closes from the footer Close button', async () => {
    const user = renderPage()
    await screen.findByText('4 bookings · Admin view')
    await user.click(screen.getByText('Sierra Engineering'))
    const dialog = await screen.findByRole('dialog', { name: 'Booking Details' })
    expect(within(dialog).getByText('BKG-3')).toBeInTheDocument()
    expect(within(dialog).getAllByText('TBD')).toHaveLength(2) // vessel TBD, voyage TBD
    await user.click(within(dialog).getAllByRole('button', { name: 'Close' }).at(-1)!)
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })
})

const inttra = (over: Partial<InttraBookingRecord>): InttraBookingRecord => ({
  bkg_id: 41, booking_id: 41, inq_id: 301, cli_id: 5, lin_id: 2, origin: 'LKCMB', destination: 'SGSIN', status: 'request_booking_success',
  inttra_reference_number: '2001234567', inttra_acceptence: true, inttra_booking_reference_id: 'ONEYCMB123', inttra_response: { state: 'Confirmed' },
  liner_name: 'ONE', liner_scac: 'ONEY', client_name: 'Acme Exports Ltd', incoterm: 'FOB', cargo_ready_date: '2026-11-30', service_mode: 'FCL',
  inq_origin: 'LKCMB', priority: 'High', ...over,
})

const openInttra = async (user: User) => {
  const toggle = screen.getByRole('button', { name: /INTTRA Bookings/ })
  expect(toggle).toHaveAttribute('aria-expanded', 'false')
  await user.click(toggle)
  expect(toggle).toHaveAttribute('aria-expanded', 'true')
  return toggle
}

describe('BookingList INTTRA bookings', () => {
  it('loads nothing until opened, then lists the INTTRA bookings once; Refresh reloads', async () => {
    api.apiFetchAllInttraBookings.mockResolvedValue([inttra({}), inttra({ bkg_id: 42, inttra_reference_number: '2009', inttra_acceptence: false, liner_name: null, liner_scac: null, inttra_booking_reference_id: null })])
    const user = renderPage()
    await screen.findByText(/bookings/)
    expect(api.apiFetchAllInttraBookings).not.toHaveBeenCalled()
    const toggle = await openInttra(user)
    expect(await screen.findByText('2 records')).toBeInTheDocument()
    expect(api.apiFetchAllInttraBookings).toHaveBeenCalledTimes(1)
    const row = screen.getByText('2009').closest('tr')!
    expect(within(row).getByText('Pending')).toBeInTheDocument()
    expect(within(row).getAllByText('-')).toHaveLength(2) // no liner, no carrier ref
    expect(within(screen.getByText('2001234567').closest('tr')!).getByText('(ONEY)')).toBeInTheDocument()

    await user.click(toggle)
    await user.click(toggle)
    expect(api.apiFetchAllInttraBookings).toHaveBeenCalledTimes(1)
    await user.click(within(document.getElementById('inttra-bookings-panel')!).getByRole('button', { name: 'Refresh' }))
    await waitFor(() => expect(api.apiFetchAllInttraBookings).toHaveBeenCalledTimes(2))
  })

  it('shows the fetch error and the empty state, and retries on the next open after a failure', async () => {
    api.apiFetchAllInttraBookings.mockRejectedValueOnce(new Error('Server error (500)')).mockResolvedValueOnce([])
    const user = renderPage()
    await screen.findByText(/bookings/)
    const toggle = await openInttra(user)
    expect(await screen.findByRole('alert')).toHaveTextContent('Server error (500)')
    expect(screen.getByRole('button', { name: 'Fetch All' })).toBeInTheDocument()
    await user.click(toggle)
    await user.click(toggle)
    expect(await screen.findByText('No INTTRA bookings found.')).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(screen.getByText('0 records')).toBeInTheDocument()
  })

  it('opens a booking from its View details button and folds the raw INTTRA response', async () => {
    api.apiFetchAllInttraBookings.mockResolvedValue([inttra({})])
    const user = renderPage()
    await screen.findByText(/bookings/)
    await openInttra(user)
    await user.click(await screen.findByRole('button', { name: 'View details for 2001234567' }))
    const dialog = await screen.findByRole('dialog', { name: 'INTTRA Booking' })
    expect(within(dialog).getByText('BKG-41')).toBeInTheDocument()
    expect(within(dialog).getByText('ONE (ONEY)')).toBeInTheDocument()
    expect(within(dialog).getByText('Confirmed')).toBeInTheDocument()
    const raw = within(dialog).getByRole('button', { name: 'INTTRA Response (raw)' })
    expect(raw).toHaveAttribute('aria-expanded', 'false')
    expect(within(dialog).queryByText(/"state": "Confirmed"/)).not.toBeInTheDocument()
    await user.click(raw)
    expect(within(dialog).getByText(/"state": "Confirmed"/)).toBeInTheDocument()
    await user.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })

  it('searches INTTRA by reference on Enter with the chosen mode and shows the summary and full results', async () => {
    api.apiFetchAllInttraBookings.mockResolvedValue([])
    api.apiSearchInttraBooking.mockResolvedValue({
      total: 1,
      results: [{
        inttraReferenceNumber: '2001234567', state: 'Rejected', carrierName: 'Ocean Network Express', carrierReferenceNumber: 'ONEYCMB123',
        placeOfCarrierReceipt: { identifierValue: 'LKCMB', city: 'Colombo', countryName: 'Sri Lanka' }, placeOfCarrierDelivery: { identifierValue: 'SGSIN' },
        containerTypes: ['22G1', '45G1'], billOfLadingNumbers: [], purchaseOrderNumbers: ['PO-9'],
      }],
    })
    const user = renderPage()
    await screen.findByText(/bookings/)
    await openInttra(user)
    const search = screen.getByRole('button', { name: 'Search' })
    expect(search).toBeDisabled()
    await user.click(screen.getByRole('button', { name: /Search By/ }))
    await user.click(screen.getByRole('option', { name: 'By ID' }))
    await user.type(screen.getByRole('textbox', { name: 'Search INTTRA Booking' }), ' 2001234567 {Enter}')
    expect(api.apiSearchInttraBooking).toHaveBeenCalledWith('2001234567', 'id')
    expect(await screen.findByText('1 result found')).toBeInTheDocument()
    expect(screen.getByText('Ocean Network Express')).toBeInTheDocument()
    expect(screen.getByText('Rejected')).toBeInTheDocument()

    await user.type(screen.getByRole('textbox', { name: 'Search INTTRA Booking' }), 'X')
    await user.click(screen.getByRole('button', { name: 'View Details' }))
    const dialog = await screen.findByRole('dialog', { name: 'INTTRA Search Results' })
    expect(within(dialog).getByText('2001234567', { selector: 'span' })).toBeInTheDocument() // the searched ref, not the edited input
    expect(within(dialog).getByText('LKCMB (Colombo), Sri Lanka')).toBeInTheDocument()
    expect(within(dialog).getByText('22G1, 45G1')).toBeInTheDocument()
    expect(within(dialog).getByText('PO-9')).toBeInTheDocument()
    expect(within(dialog).queryByText('B/L Numbers')).not.toBeInTheDocument()
    expect(within(dialog).queryByText('Meta')).not.toBeInTheDocument()
    await user.click(within(dialog).getAllByRole('button', { name: 'Close' }).at(-1)!)
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())

    await user.click(screen.getByRole('button', { name: 'Clear result' }))
    expect(screen.queryByText('1 result found')).not.toBeInTheDocument()
    expect(screen.getByRole('textbox', { name: 'Search INTTRA Booking' })).toHaveValue('')
  })

  it('shows a search error and searches only once while a search is running', async () => {
    api.apiFetchAllInttraBookings.mockResolvedValue([])
    let reject!: (e: Error) => void
    api.apiSearchInttraBooking.mockReturnValue(new Promise((_, r) => { reject = r }))
    const user = renderPage()
    await screen.findByText(/bookings/)
    await openInttra(user)
    const input = screen.getByRole('textbox', { name: 'Search INTTRA Booking' })
    await user.type(input, 'NOPE{Enter}{Enter}')
    expect(api.apiSearchInttraBooking).toHaveBeenCalledTimes(1)
    expect(api.apiSearchInttraBooking).toHaveBeenCalledWith('NOPE', 'number')
    reject(new Error('Booking not found'))
    expect(await screen.findByRole('alert')).toHaveTextContent('Booking not found')
  })
})

describe('INTTRA search helpers', () => {
  it('reads a results list or a single booking', () => {
    expect(parseInttraSearch({ results: [{ a: 1 }, { a: 2 }] })).toEqual({ results: [{ a: 1 }, { a: 2 }], total: 2 })
    expect(parseInttraSearch({ results: [{ a: 1 }], total: 7 }).total).toBe(7)
    expect(parseInttraSearch({ inttraReferenceNumber: '1' })).toEqual({ results: [{ inttraReferenceNumber: '1' }], total: 1 })
  })

  it('formats locations and dates, and keeps text that is not a date', () => {
    expect(fmtInttraLocation({ identifierValue: 'SGSIN' })).toBe('SGSIN')
    expect(fmtInttraLocation(null)).toBe('')
    expect(fmtInttraDate('2026-11-26T14:05:00')).toBe('26 Nov 2026 14:05')
    expect(fmtInttraDate('soon')).toBe('soon')
    expect(fmtInttraDate(null)).toBe('')
  })
})
