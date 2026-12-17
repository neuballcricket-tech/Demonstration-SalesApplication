import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { I18nProvider } from 'react-aria-components'
import { describe, expect, it, vi } from 'vitest'
import type { BookingOption, NewBookingForm } from '../../../api/assistant'
import type { LinerRecord } from '../../../types'
import BookingForm from './BookingForm'

const LINERS: LinerRecord[] = [
  { lin_id: 4, name: 'MSC', scac: 'MSCU', is_on_intra: true, has_portal: false },
  { lin_id: 52, name: 'ONE', scac: 'ONEY', is_on_intra: true, has_portal: false },
]

const option = (over: Partial<BookingOption> = {}): BookingOption => ({
  option_id: 5, cont_id: 8, container_type: '20GP', qty: 1, destination: 'SGSIN', lin_id: 52,
  vessel: 'ONE PROCESSION', voyage: '25N', vessel_etd: '2026-12-20T00:00:00', agreed_rate: '1351.00', currency: 'USD',
  ...over,
})

const DRAFT: NewBookingForm = {
  form: 'new_booking',
  inq_id: 8,
  customer: 'Fresh Corp',
  values: {
    inq_id: 8, cli_id: 3, lin_id: 52, origin: 'LKCMB', destination: 'SGSIN', vessel: 'ONE PROCESSION', voyage: '25N',
    vessel_etd: '2026-12-20T00:00:00', cargo_ready_date: '2026-12-18', delivery_type: 'PORT_TO_PORT', delivery_term: 'FOB',
    agreed_rate: '1351.00', rate_remark: null, commodity: 7, hs_code: '2106.90',
    containers: [{ container_type: '20GP', qty: 1 }],
  },
  options: [option()],
  commodities: [
    { com_id: 7, name: 'Coconut milk', hs_code: '2106.90' },
    { com_id: 9, name: 'Desiccated coconut', hs_code: '0801.11' },
  ],
}

type User = ReturnType<typeof userEvent.setup>

function renderForm(draft: NewBookingForm = DRAFT, sent = false) {
  const onSubmit = vi.fn()
  render(
    <I18nProvider locale="en-GB">
      <BookingForm draft={draft} linerList={LINERS} busy={false} sent={sent} onSubmit={onSubmit} />
    </I18nProvider>,
  )
  return { user: userEvent.setup({ delay: null }), onSubmit }
}

const form = () => screen.getByRole('region', { name: 'New booking request for inquiry 8' })
const box = (name: string) => within(form()).getByRole('textbox', { name })
const pick = async (user: User, label: string, choice: string, nth = 0) => {
  await user.click(within(form()).getAllByRole('button', { name: new RegExp(` ${label.replace(/[/()]/g, '\\$&')}$`) })[nth])
  await user.click(screen.getByRole('option', { name: choice }))
}
/** A container's type; the other "... Type" fields have longer names. */
const pickContainer = async (user: User, choice: string, nth = 0) => {
  await user.click(within(form()).getAllByRole('button', { name: /^\w+ Type$/ })[nth])
  await user.click(screen.getByRole('option', { name: choice }))
}
const retype = async (user: User, name: string, text: string) => {
  await user.clear(box(name))
  await user.type(box(name), text)
}
const send = () => within(form()).getByRole('button', { name: 'Send' })
const finish = async (user: User) => {
  await pick(user, 'B/L Type', 'Seaway Bill')
  await user.type(box('Notes'), 'Shipper wants the morning slot')
}

/** What the form sends for the draft as it came, with the B/L type and notes filled in. */
const SENT = {
  inq_id: 8, cli_id: 3, lin_id: 52, origin: 'LKCMB', destination: 'SGSIN', vessel: 'ONE PROCESSION', voyage: '25N',
  vessel_etd: '2026-12-20T00:00:00', cargo_ready_date: '2026-12-18', delivery_type: 'PORT_TO_PORT', delivery_term: 'FOB',
  agreed_rate: '1351.00', commodity: 7, hs_code: '2106.90', bl_type: 'SEAWAY_BILL',
  notes: 'Shipper wants the morning slot', containers: [{ container_type: '20GP', qty: 1 }],
}

describe('BookingForm', () => {
  it('prefills from the draft', () => {
    renderForm()
    expect(within(form()).getByText('Fresh Corp')).toBeInTheDocument()
    expect(box('Vessel')).toHaveValue('ONE PROCESSION')
    expect(box('Voyage')).toHaveValue('25N')
    expect(box('HS Code')).toHaveValue('2106.90')
    expect(box('Agreed Rate')).toHaveValue('1351.00')
    expect(within(form()).getByRole('button', { name: /^ONE – ONEY Carrier$/ })).toBeInTheDocument()
    expect(within(form()).getByRole('button', { name: /^Coconut milk \(HS 2106\.90\) Commodity$/ })).toBeInTheDocument()
    expect(within(form()).getByRole('button', { name: /^20GP Type$/ })).toBeInTheDocument()
    expect(within(form()).getByRole('spinbutton', { name: 'Qty' })).toHaveValue(1)
  })

  it('asks for what is missing before sending', async () => {
    const { user, onSubmit } = renderForm()
    expect(send()).toBeDisabled()
    expect(within(form()).getByText('Missing: B/L Type, Notes')).toBeInTheDocument()
    expect(box('Notes')).toHaveAttribute('aria-required', 'true')
    await user.clear(box('Vessel'))
    expect(within(form()).getByText('Missing: Vessel, B/L Type, Notes')).toBeInTheDocument()
    await user.click(send())
    expect(onSubmit).not.toHaveBeenCalled()
  })

  it('sends the booking fields', async () => {
    const { user, onSubmit } = renderForm()
    await finish(user)
    expect(within(form()).queryByText(/^Missing:/)).not.toBeInTheDocument()
    await user.click(send())
    expect(onSubmit).toHaveBeenCalledWith(SENT, '/new booking - inquiry #8, Fresh Corp: ONE, ONE PROCESSION 25N, 1 x 20GP, LKCMB to SGSIN')
  })

  it('every field can be changed', async () => {
    const { user, onSubmit } = renderForm()
    await pick(user, 'Carrier', 'MSC – MSCU')
    await retype(user, 'Origin', 'lkcmb')
    await retype(user, 'Destination', 'DEHAM')
    await retype(user, 'Vessel', 'MSC ANNA')
    await retype(user, 'Voyage', '611W')
    await retype(user, 'Agreed Rate', '1200.50')
    await user.type(box('Rate Remark'), 'All in')
    await pick(user, 'Delivery Type', 'Door to Door')
    await retype(user, 'Delivery Term', 'CIF')
    await pick(user, 'Commodity', 'Desiccated coconut (HS 0801.11)')
    expect(box('HS Code')).toHaveValue('0801.11')
    await user.type(box('Contract No'), 'C-26')
    await user.type(box('RA No'), 'RA-1')
    await user.type(box('Specific Routing'), 'via Colombo')
    await pick(user, 'Booking Type', 'FAK')
    await user.type(box('Reefer / PTI'), '-18C')
    await user.type(box('Delivery Agent'), 'Will advise')
    await pickContainer(user, '40HC')
    await user.click(within(form()).getByRole('button', { name: 'Add Container' }))
    await pickContainer(user, '40RF', 1)
    await user.type(within(form()).getAllByRole('spinbutton', { name: 'Qty' })[1], '3', { initialSelectionStart: 0, initialSelectionEnd: 1 })
    const etd = within(within(form()).getByRole('group', { name: 'ETD' })).getAllByRole('spinbutton')
    await user.click(etd[0])
    await user.keyboard('22122026')
    const ready = within(within(form()).getByRole('group', { name: 'Cargo Ready Date' })).getAllByRole('spinbutton')
    await user.click(ready[0])
    await user.keyboard('19122026')
    await finish(user)
    await user.click(send())
    expect(onSubmit.mock.calls[0][0]).toEqual({
      ...SENT,
      lin_id: 4, origin: 'LKCMB', destination: 'DEHAM', vessel: 'MSC ANNA', voyage: '611W', agreed_rate: '1200.50',
      rate_remark: 'All in', delivery_type: 'DOOR_TO_DOOR', delivery_term: 'CIF', commodity: 9, hs_code: '0801.11',
      contract_no: 'C-26', ra_number: 'RA-1', specific_routing: 'via Colombo', booking_type: 'FAK', reefer_temp: '-18C',
      delivery_agent: 'Will advise', vessel_etd: '2026-12-22T00:00:00', cargo_ready_date: '2026-12-19',
      containers: [{ container_type: '40HC', qty: 1 }, { container_type: '40RF', qty: 3 }],
    })
  })

  it('keeps what the AI filled in from the message', () => {
    renderForm({
      ...DRAFT,
      values: {
        ...DRAFT.values, bl_type: 'SEAWAY_BILL', notes: 'Morning slot', contract_no: 'C-26', ra_number: 'RA-1',
        specific_routing: 'via Colombo', booking_type: 'FAK', reefer_temp: '-18C', delivery_agent: 'Will advise',
      },
    })
    expect(within(form()).getByRole('button', { name: /^Seaway Bill B\/L Type$/ })).toBeInTheDocument()
    expect(within(form()).getByRole('button', { name: /^FAK Booking Type$/ })).toBeInTheDocument()
    expect(box('Notes')).toHaveValue('Morning slot')
    expect(box('Contract No')).toHaveValue('C-26')
    expect(box('RA No')).toHaveValue('RA-1')
    expect(box('Specific Routing')).toHaveValue('via Colombo')
    expect(box('Reefer / PTI')).toHaveValue('-18C')
    expect(box('Delivery Agent')).toHaveValue('Will advise')
    expect(within(form()).queryByText(/^Missing:/)).not.toBeInTheDocument()
  })

  it('clears the HS code when the picked commodity has none', async () => {
    const { user } = renderForm({ ...DRAFT, commodities: [...DRAFT.commodities, { com_id: 11, name: 'Copra', hs_code: null }] })
    await pick(user, 'Commodity', 'Copra')
    expect(box('HS Code')).toHaveValue('')
    expect(within(form()).getByText('Missing: HS Code, B/L Type, Notes')).toBeInTheDocument()
  })

  it('lists the accepted options when they disagree', () => {
    renderForm({
      ...DRAFT,
      values: { ...DRAFT.values, lin_id: null, agreed_rate: null },
      options: [option(), option({ option_id: 6, cont_id: 9, container_type: '40HC', qty: 2, lin_id: 4, agreed_rate: '2330.00' })],
    })
    const list = within(form()).getByRole('list', { name: 'Accepted options' })
    expect(within(list).getAllByRole('listitem').map(li => li.textContent)).toEqual([
      '1 x 20GP to SGSIN: ONE, ONE PROCESSION 25N, ETD 2026-12-20, USD 1351.00',
      '2 x 40HC to SGSIN: MSC, ONE PROCESSION 25N, ETD 2026-12-20, USD 2330.00',
    ])
    expect(within(form()).getByText('Missing: Carrier, Agreed Rate, B/L Type, Notes')).toBeInTheDocument()
  })

  it('shows no option list when there is one accepted option', () => {
    renderForm()
    expect(within(form()).queryByRole('list', { name: 'Accepted options' })).not.toBeInTheDocument()
  })

  it('shows Sent once sent, so it is not sent twice', () => {
    renderForm(DRAFT, true)
    expect(within(form()).getByText('Sent. Confirm it on the card below.')).toBeInTheDocument()
    expect(within(form()).queryByRole('button', { name: 'Send' })).not.toBeInTheDocument()
  })

  it('shows the booking as a sentence the user could have typed, kept up to date', async () => {
    const { user } = renderForm()
    const note = () => screen.getByRole('note', { name: 'Suggested prompt' })
    expect(note()).toHaveTextContent(`Book inquiry ${DRAFT.inq_id} on`)
    const voyage = screen.getByLabelText(/^Voyage/)
    await user.clear(voyage)
    await user.type(voyage, '99X')
    expect(note()).toHaveTextContent('voyage 99X')
  })
})
