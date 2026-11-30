import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { I18nProvider } from 'react-aria-components'
import { describe, expect, it } from 'vitest'
import { RoleContext, type RoleContextValue } from '../../RoleContext'
import type { ActivityEntry, Booking } from '../../types'
import BookingList from './BookingList'

type User = ReturnType<typeof userEvent.setup>

const booking = (over: Partial<Booking>): Booking => ({
  id: 'BKG-1', quote_id: 'QUO-11', customer_name: 'Acme Exports Ltd', origin: 'LKCMB', destination: 'DEHAM', shipping_line: 'Maersk',
  vessel_name: 'Maersk Elba', voyage_number: 'EL-447E', container_type: '40HC', quantity: 2, status: 'Pending Liner', is_urgent: false,
  booked_by: 7, confirmed_by: null, released_by: null, created_at: '2026-11-28 09:15', confirmed_at: null, released_at: null,
  procurement_notified: true, notes: '',
  ...over,
})

const BOOKINGS: Booking[] = [
  booking({ id: 'BKG-1', is_urgent: true, si_cutoff_date: '2026-11-28', vgm_cutoff_date: '2026-12-02', notes: 'Early gate-in' }),
  booking({ id: 'BKG-2', customer_name: 'Pacific Freight Inc', destination: 'AEJEA', shipping_line: 'MSC', status: 'Liner Confirmed', created_at: '2026-11-27 10:00', si_submitted: true }),
  booking({ id: 'BKG-3', customer_name: 'Sierra Engineering', origin: 'CNNGB', destination: 'LKCMB', shipping_line: 'MSC', status: 'Released', created_at: '2026-11-29 08:00', vessel_name: '' }),
  booking({ id: 'BKG-4', customer_name: 'Acme Exports Ltd', origin: 'INNSA', destination: 'USNYC', shipping_line: 'Hapag-Lloyd', status: 'RA Assigned', created_at: '2026-11-25 16:20' }),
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
  render(
    <I18nProvider locale="en-GB">
      <RoleContext.Provider value={role}>
        <BookingList bookings={BOOKINGS} activityLog={ACTIVITY} />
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
    expect(shownIds()).toEqual(['BKG-3', 'BKG-1', 'BKG-2', 'BKG-4'])
    expect(screen.getByText('4 bookings · Admin view')).toBeInTheDocument()

    await user.type(screen.getByRole('textbox', { name: 'Customer' }), 'ACME')
    expect(shownIds()).toEqual(['BKG-1', 'BKG-4'])
    expect(screen.getByText('2 bookings (filtered) · Admin view')).toBeInTheDocument()
    await user.clear(screen.getByRole('textbox', { name: 'Customer' }))

    await user.type(screen.getByRole('textbox', { name: 'Shipping Line' }), 'msc')
    expect(shownIds()).toEqual(['BKG-3', 'BKG-2'])
    await user.type(screen.getByRole('textbox', { name: 'Origin' }), 'cn')
    expect(shownIds()).toEqual(['BKG-3'])
    expect(screen.getByText('1 booking (filtered) · Admin view')).toBeInTheDocument()
    await user.clear(screen.getByRole('textbox', { name: 'Shipping Line' }))
    await user.clear(screen.getByRole('textbox', { name: 'Origin' }))

    await user.type(screen.getByRole('textbox', { name: 'Destination' }), 'lk')
    expect(shownIds()).toEqual(['BKG-3'])
    await user.type(screen.getByRole('textbox', { name: 'Destination' }), 'x')
    expect(shownIds()).toEqual([])
    expect(screen.getByText('No bookings found matching your filters.')).toBeInTheDocument()
  })

  it('narrows by status with the shared Select, and "All" can be picked again', async () => {
    const user = renderPage()
    await pickStatus(user, 'Released')
    expect(shownIds()).toEqual(['BKG-3'])
    await pickStatus(user, 'Cancelled')
    expect(shownIds()).toEqual([])
    await pickStatus(user, 'All')
    expect(shownIds()).toHaveLength(4)
    expect(screen.queryByRole('button', { name: 'Clear all filters' })).not.toBeInTheDocument()
  })

  it('narrows by created date with the DatePicker; the clear button and Clear all filters reset everything', async () => {
    const user = renderPage()
    const date = screen.getByRole('group', { name: 'Created Date' })
    await user.click(within(date).getAllByRole('spinbutton')[0])
    await user.keyboard('28112026')
    expect(shownIds()).toEqual(['BKG-1'])

    await user.click(screen.getByRole('button', { name: 'Clear created date' }))
    expect(shownIds()).toHaveLength(4)
    expect(screen.queryByRole('button', { name: 'Clear created date' })).not.toBeInTheDocument()

    await user.type(screen.getByRole('textbox', { name: 'Customer' }), 'pacific')
    await pickStatus(user, 'Liner Confirmed')
    expect(shownIds()).toEqual(['BKG-2'])
    await user.click(screen.getByRole('button', { name: 'Clear all filters' }))
    expect(shownIds()).toHaveLength(4)
    expect(screen.getByRole('textbox', { name: 'Customer' })).toHaveValue('')
    expect(screen.getByText('4 bookings · Admin view')).toBeInTheDocument()
  })
})

describe('BookingList view dialog', () => {
  it('opens from the View details button by keyboard, keeps focus inside and returns it on Escape', async () => {
    const user = renderPage()
    const view = screen.getByRole('button', { name: 'View details for BKG-1' })
    view.focus()
    await user.keyboard('{Enter}')
    const dialog = await screen.findByRole('dialog', { name: 'Booking Details' })
    expect(dialog).toContainElement(document.activeElement as HTMLElement)
    expect(within(dialog).getByText('BKG-1')).toBeInTheDocument()
    expect(within(dialog).getByText('SI/BL')).toBeInTheDocument()
    expect(within(dialog).getByText('VGM')).toBeInTheDocument()
    expect(within(dialog).getByText('Early gate-in')).toBeInTheDocument()
    expect(within(dialog).getByText('Booking request created')).toBeInTheDocument()
    await user.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    await waitFor(() => expect(view).toHaveFocus())
  })

  it('opens with Space, on a row click, and closes from the footer Close button', async () => {
    const user = renderPage()
    screen.getByRole('button', { name: 'View details for BKG-2' }).focus()
    await user.keyboard(' ')
    let dialog = await screen.findByRole('dialog', { name: 'Booking Details' })
    expect(within(dialog).getByText('✓ SI Submitted')).toBeInTheDocument()
    expect(within(dialog).queryByText('Cutoff Dates')).not.toBeInTheDocument()
    await user.click(within(dialog).getAllByRole('button', { name: 'Close' }).at(-1)!)
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())

    await user.click(screen.getByText('Sierra Engineering'))
    dialog = await screen.findByRole('dialog', { name: 'Booking Details' })
    expect(within(dialog).getByText('BKG-3')).toBeInTheDocument()
    expect(within(dialog).getAllByText('TBD')).toHaveLength(1) // vessel TBD, voyage set
  })
})
