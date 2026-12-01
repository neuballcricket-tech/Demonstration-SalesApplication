import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { TrackingContainer, TrackingEvent } from '../../types'
import TrackAndTrace from './TrackAndTrace'

const api = vi.hoisted(() => ({ apiTrackingEvents: vi.fn() }))
vi.mock('../../api', async (importOriginal) => ({ ...(await importOriginal<typeof import('../../api')>()), ...api }))

const event = (code: string, description: string, dateValue: string, over: Partial<TrackingEvent> = {}) => ({
  eventTypeCode: code, eventTypeDescription: description, eventDateTime: { dateValue },
  eventLocation: { locationName: 'Colombo', unLocode: 'LKCMB', countryName: 'Sri Lanka' },
  eventClassifierCode: 'ACT', transportationDetails: [], ...over,
}) as unknown as TrackingEvent

const container = (equipmentReference: string, events: TrackingEvent[]) => ({
  equipmentReference, events, billOfLadingNumber: 'MEDU1', carrierScac: 'MAEU',
}) as unknown as TrackingContainer

const EVENTS = [event('I', 'Gate In', '202611180900'), event('VA', 'Vessel Arrival', '202612151800', { eventClassifierCode: 'EST' }), event('VD', 'Vessel Departure', '202611201030')]

function renderPage() {
  const onFlash = vi.fn()
  render(<TrackAndTrace onFlash={onFlash} />)
  return { user: userEvent.setup({ delay: null }), onFlash, search: screen.getByRole('button', { name: 'Search' }) }
}

beforeEach(() => { api.apiTrackingEvents.mockReset() })

describe('Track & Trace', () => {
  it('searches with every filled reference and leaves empty ones out', async () => {
    api.apiTrackingEvents.mockResolvedValue([])
    const { user, search } = renderPage()
    expect(search).toBeDisabled()
    expect(screen.getByText(/^Enter a booking reference/)).toBeInTheDocument()
    await user.type(screen.getByRole('textbox', { name: 'INTTRA Booking Ref' }), 'IN-1')
    await user.type(screen.getByRole('textbox', { name: 'Equipment / Container Ref' }), 'MSCU1')
    await user.click(search)
    expect(api.apiTrackingEvents).toHaveBeenLastCalledWith({
      inttra_booking_reference: 'IN-1', carrier_booking_reference: undefined, bill_of_lading_number: undefined, equipment_reference: 'MSCU1',
    })
    expect(await screen.findByText('No tracking events found for the provided references.')).toBeInTheDocument()
  })

  it('searches on Enter, once while the first search is running', async () => {
    let resolve!: (v: TrackingContainer[]) => void
    api.apiTrackingEvents.mockReturnValue(new Promise(r => { resolve = r }))
    const { user, search } = renderPage()
    const bl = screen.getByRole('textbox', { name: 'Bill of Lading Number' })
    await user.type(bl, '{Enter}')
    expect(api.apiTrackingEvents).not.toHaveBeenCalled()
    await user.type(bl, 'MEDU1{Enter}{Enter}')
    expect(api.apiTrackingEvents).toHaveBeenCalledTimes(1)
    expect(search).toBeDisabled()
    expect(screen.getByRole('status')).toHaveTextContent('Searching tracking events...')
    resolve([container('MSCU1', EVENTS)])
    expect(await screen.findByText('1 container · 3 events')).toBeInTheDocument()
    expect(search).toBeEnabled()
  })

  it('opens a single result, newest event first', async () => {
    api.apiTrackingEvents.mockResolvedValue([container('MSCU1', EVENTS)])
    const { user, search } = renderPage()
    await user.type(screen.getByRole('textbox', { name: 'Carrier Booking Ref' }), '27')
    await user.click(search)
    const header = await screen.findByRole('button', { name: /MSCU1/ })
    expect(header).toHaveAttribute('aria-expanded', 'true')
    expect(within(header).getByText('Vessel Arrival')).toBeInTheDocument()
    expect(screen.getAllByText(/^(I|VA|VD)$/).map(e => e.textContent)).toEqual(['VA', 'VD', 'I'])
    expect(screen.getAllByText('Actual')).toHaveLength(2)
    expect(screen.getAllByText('Estimated')).toHaveLength(1)
  })

  it('keeps several results closed and toggles each one by mouse and keyboard', async () => {
    api.apiTrackingEvents.mockResolvedValue([container('MSCU1', EVENTS), container('TCLU2', [])])
    const { user, search } = renderPage()
    await user.type(screen.getByRole('textbox', { name: 'Carrier Booking Ref' }), '27')
    await user.click(search)
    const first = await screen.findByRole('button', { name: /MSCU1/ })
    const second = screen.getByRole('button', { name: /TCLU2/ })
    expect(first).toHaveAttribute('aria-expanded', 'false')
    await user.click(first)
    expect(first).toHaveAttribute('aria-expanded', 'true')
    expect(second).toHaveAttribute('aria-expanded', 'false')
    await user.tab()
    expect(second).toHaveFocus()
    await user.keyboard('{Enter}')
    expect(screen.getByText('No events available for this container.')).toBeInTheDocument()
    await user.keyboard(' ')
    expect(second).toHaveAttribute('aria-expanded', 'false')
  })

  it('reports a failed search', async () => {
    api.apiTrackingEvents.mockRejectedValue(new Error('down'))
    const { user, search, onFlash } = renderPage()
    await user.type(screen.getByRole('textbox', { name: 'Carrier Booking Ref' }), '27')
    await user.click(search)
    // Known bug, see backlog (docs/09): a failed search also says that nothing was found
    await screen.findByText('No tracking events found for the provided references.')
    expect(onFlash).toHaveBeenCalledWith('Failed to fetch tracking events')
  })
})
