import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { I18nProvider } from 'react-aria-components'
import { describe, expect, it, vi } from 'vitest'
import { RoleContext, type RoleContextValue } from '../../RoleContext'
import type { Booking, Shipment, ShipmentLeg } from '../../types'
import Shipments from './Shipments'

type User = ReturnType<typeof userEvent.setup>

const leg = (id: string, port: string, type: ShipmentLeg['type'], status: ShipmentLeg['status']): ShipmentLeg => ({ id, port, type, status, expected_at: '2026-12-01' })

const SHIPMENTS: Shipment[] = [
  { id: 'SHP-1', quote_id: 'QUO-11', customer_name: 'Acme Exports Ltd', origin: 'Colombo', destination: 'Hamburg', shipping_line: 'Maersk', status: 'At Transshipment', booked_at: '2026-11-10', expected_delivery: '2026-12-08',
    legs: [leg('L1', 'Colombo', 'Origin', 'Departed'), { ...leg('L2', 'Singapore', 'Transshipment', 'Arrived'), actual_at: '2026-11-19' }, leg('L3', 'Hamburg', 'Destination', 'Pending')] },
  { id: 'SHP-2', quote_id: 'QUO-12', customer_name: 'Pacific Freight Inc', origin: 'Colombo', destination: 'Jebel Ali', shipping_line: 'MSC', status: 'In Transit', booked_at: '2026-11-20', expected_delivery: '2026-12-02',
    legs: [leg('L4', 'Colombo', 'Origin', 'Departed'), leg('L5', 'Jebel Ali', 'Destination', 'Pending')] },
  { id: 'SHP-3', quote_id: 'QUO-13', customer_name: 'Sierra Engineering', origin: 'Colombo', destination: 'Singapore', shipping_line: 'CMA CGM', status: 'Delivered', booked_at: '2026-11-01', expected_delivery: '2026-11-09', pod_received: '2026-11-10 14:00',
    legs: [leg('L6', 'Colombo', 'Origin', 'Departed'), leg('L7', 'Singapore', 'Destination', 'Arrived')] },
  { id: 'SHP-4', quote_id: 'QUO-14', customer_name: 'Acme Exports Ltd', origin: 'Colombo', destination: 'Rotterdam', shipping_line: 'Hapag-Lloyd', status: 'Delayed', booked_at: '2026-11-15', expected_delivery: '2026-12-15',
    legs: [leg('L8', 'Colombo', 'Origin', 'Delayed'), leg('L9', 'Rotterdam', 'Destination', 'Pending')] },
]

const BOOKINGS: Booking[] = [{
  id: 'BKG-11', quote_id: 'QUO-11', customer_name: 'Acme Exports Ltd', origin: 'LKCMB', destination: 'DEHAM', shipping_line: 'Maersk',
  vessel_name: 'Maersk Elba', voyage_number: 'EL-447E', container_type: '40HC', quantity: 2, status: 'Booking Request Successful', is_urgent: true,
  booked_by: 7, confirmed_by: 5, released_by: null, created_at: '2026-11-28 09:15', confirmed_at: '2026-11-28 12:00', released_at: null,
  procurement_notified: false, notes: 'Early gate-in',
}]

const role = (allowed: boolean) => ({
  activeEmployee: { id: 9, name: 'IT-AD', role: 'Admin' },
  activeRole: 'Admin',
  hasPermission: () => allowed,
  canAccessPage: () => true,
} as unknown as RoleContextValue)

function renderPage({ allowed = true } = {}) {
  const onAdvanceLeg = vi.fn()
  const onRecordPOD = vi.fn()
  render(
    <I18nProvider locale="en-GB">
      <RoleContext.Provider value={role(allowed)}>
        <Shipments shipments={SHIPMENTS} bookings={BOOKINGS} onAdvanceLeg={onAdvanceLeg} onRecordPOD={onRecordPOD} />
      </RoleContext.Provider>
    </I18nProvider>,
  )
  return { onAdvanceLeg, onRecordPOD, user: userEvent.setup({ delay: null }) }
}

/** Shipment ids on the cards (the Critical Watch banner also names SHP-1, so count card headings only). */
const shownIds = () => screen.queryAllByText(/^SHP-\d$/).filter(e => e.classList.contains('font-mono')).map(e => e.textContent)
const pickStatus = async (user: User, option: string) => {
  await user.click(screen.getByRole('button', { name: /By Status/ }))
  await user.click(screen.getByRole('option', { name: option }))
}

describe('Shipments filters', () => {
  it('narrows by status with the shared Select and by customer text, and "All" can be picked again', async () => {
    const { user } = renderPage()
    expect(shownIds()).toEqual(['SHP-1', 'SHP-2', 'SHP-3', 'SHP-4'])
    await pickStatus(user, 'Delivered')
    expect(shownIds()).toEqual(['SHP-3'])
    await pickStatus(user, 'Booked')
    expect(shownIds()).toEqual([])
    expect(screen.getByText('No shipments match these filters.')).toBeInTheDocument()
    await pickStatus(user, 'All')
    expect(shownIds()).toHaveLength(4)

    await user.type(screen.getByRole('textbox', { name: 'By Customer' }), 'ACME')
    expect(shownIds()).toEqual(['SHP-1', 'SHP-4'])
    await pickStatus(user, 'Delayed')
    expect(shownIds()).toEqual(['SHP-4'])
    await pickStatus(user, 'In Transit')
    expect(shownIds()).toEqual([])
  })
})

describe('Shipments actions', () => {
  it('records POD and advances legs with the same arguments, by keyboard', async () => {
    const { user, onRecordPOD, onAdvanceLeg } = renderPage()
    // Delivered shipments have no Record POD button.
    const pods = screen.getAllByRole('button', { name: /Record POD/ })
    expect(pods).toHaveLength(3)
    pods[0].focus()
    await user.keyboard('{Enter}')
    expect(onRecordPOD).toHaveBeenCalledWith('SHP-1')

    // Departed legs and an arrived destination have no advance button: of four Colombo legs only the delayed one has one.
    expect(screen.getAllByRole('button', { name: /at Colombo$/ })).toHaveLength(1)
    const departSingapore = screen.getAllByRole('button', { name: 'Mark Departed at Singapore' })
    expect(departSingapore).toHaveLength(1)
    departSingapore[0].focus()
    await user.keyboard(' ')
    expect(onAdvanceLeg).toHaveBeenCalledWith('SHP-1', 'L2')
    await user.click(screen.getByRole('button', { name: 'Mark Arrived at Hamburg' }))
    expect(onAdvanceLeg).toHaveBeenLastCalledWith('SHP-1', 'L3')
    // A delayed leg advances as "Mark Departed", as before.
    await user.click(screen.getByRole('button', { name: 'Mark Departed at Colombo' }))
    expect(onAdvanceLeg).toHaveBeenLastCalledWith('SHP-4', 'L8')
  })

  it('locks POD and leg actions without permission and keeps the restriction titles', () => {
    const { onRecordPOD, onAdvanceLeg } = renderPage({ allowed: false })
    for (const b of screen.getAllByRole('button', { name: /Record POD/ })) {
      expect(b).toBeDisabled()
      expect(b).toHaveAttribute('title', 'Restricted - requires Admin role')
    }
    const legs = screen.getAllByRole('button', { name: 'Restricted - requires Admin role' })
    expect(legs).toHaveLength(5)
    legs.forEach(b => expect(b).toBeDisabled())
    expect(onRecordPOD).not.toHaveBeenCalled()
    expect(onAdvanceLeg).not.toHaveBeenCalled()
  })

  it('shows the critical watch and bookings pipeline', () => {
    renderPage()
    expect(screen.getByText('1 shipment')).toBeInTheDocument()
    expect(screen.getByText('Singapore', { selector: 'strong' })).toBeInTheDocument()
    expect(screen.getByText('Procurement not notified')).toBeInTheDocument()
    expect(screen.getByText(/1 urgent - procurement not notified/)).toBeInTheDocument()
    const steps = within(screen.getByText('BKG-11').closest('div.rounded-card')! as HTMLElement)
    expect(screen.getByText(/1 booking requests successful · 0 release orders received · 0 sent to customer/)).toBeInTheDocument()
    // Five steps: the current one is solid, earlier ones are pale, later ones are blank
    expect(steps.getByText('Booking Request Successful', { selector: 'div' })).toHaveClass('bg-primary')
    expect(steps.getByText('CS Created')).toHaveClass('bg-primary/50')
    expect(steps.getByText('Reviewed')).toHaveClass('bg-primary/50')
    expect(steps.getByText('Release Order Received', { selector: 'div' })).toHaveClass('bg-canvas')
    expect(steps.getByText('Sent to Customer')).toHaveClass('bg-canvas')
  })
})
