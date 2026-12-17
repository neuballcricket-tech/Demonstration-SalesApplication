import { useEffect, useState } from 'react'
import { Send, X } from 'lucide-react'
import { runCommand } from '../../../api/assistant'
import { Button, Field, Select, Textarea, Tooltip, type Option } from '../../ui'
import type { QuickCommand } from './commands'

/*
 * The quick commands that act on one inquiry or booking: pick it (and say why, for some), then send.
 * The forms with details to fill (new customer, new inquiry, find rates, rates from text) are filled from the
 * chat instead: see FormCard.
 */
type Row = Record<string, unknown>
const rowsOf = (value: unknown): Row[] => Array.isArray(value) ? value as Row[] : []
const human = (value: unknown) => String(value ?? '').replace(/_/g, ' ')
const BOOKING_STATUS: Record<string, string> = {
  request_initiated: 'requested', request_booking_success: 'booked', request_booking_failure: 'failed',
  release_order_received: 'release order received',
}
const bookingLabel = (b: Row) => `#${b.booking_id} ${b.customer} - ${b.origin} to ${b.destination}`
  + `${b.liner ? `, ${b.liner}` : ''} (${BOOKING_STATUS[String(b.status)] ?? human(b.status)})`
const inquiryLabel = (i: Row) => `#${i.inq_id} ${i.customer} - ${i.origin} to ${i.destinations} (${human(i.workflow_stage)})`
const openBookings = (r: Row) => rowsOf(r.bookings).filter(b => b.status !== 'release_order_received')
const quotationLabel = (q: Row) => `#Q${q.quote_id} ${q.customer} - inquiry #${q.inq_id} from ${q.origin}`
const quotations = (r: Row) => rowsOf(r.quotations).map(q => ({ value: String(q.quote_id), label: quotationLabel(q) }))
const SEND_BY: Option[] = [{ value: 'email', label: 'Email' }, { value: 'whatsapp', label: 'WhatsApp' }]

/** The commands that act on one inquiry or booking: the read command that lists what to pick from, and the picked id's name. */
const PICKERS: Record<string, {
  label: string; id: 'inq_id' | 'booking_id' | 'quote_id'; lookup: string; args: Row; options: (r: Row) => Option[]; empty: string
  /** Asks why (close inquiry, booking failed). */
  reason?: boolean
  /** Asks how the quotation went to the customer (sent_via). */
  via?: boolean
}> = {
  new_quotation: {
    label: 'Inquiry', id: 'inq_id', lookup: 'quotable_inquiries', args: {},
    options: r => rowsOf(r.inquiries).map(i => ({ value: String(i.inq_id), label: `#${i.inq_id} ${i.customer} - from ${i.origin}` })),
    empty: "No inquiry is ready to quote: none has procurement's rates without a quotation under way.",
  },
  send_quotation: {
    label: 'Quotation', id: 'quote_id', lookup: 'find_quotation', args: { status: 'saved', limit: 25 }, via: true,
    options: quotations, empty: 'No saved quotation is waiting to be sent.',
  },
  quotation_answer: {
    label: 'Quotation', id: 'quote_id', lookup: 'find_quotation', args: { status: 'sent', limit: 25 },
    options: quotations, empty: 'No quotation is waiting for the customer.',
  },
  new_booking: {
    label: 'Inquiry', id: 'inq_id', lookup: 'bookable_inquiries', args: {},
    options: r => rowsOf(r.inquiries).map(i => ({ value: String(i.inq_id), label: `#${i.inq_id} ${i.customer} - from ${i.origin}` })),
    empty: 'No inquiry is ready to book: none has an accepted quotation without a booking under way.',
  },
  confirm_booking: {
    label: 'Booking', id: 'booking_id', lookup: 'find_booking', args: { limit: 25 },
    options: r => openBookings(r).map(b => ({ value: String(b.booking_id), label: bookingLabel(b) })),
    empty: 'No booking is waiting for the carrier.',
  },
  booking_failed: {
    label: 'Booking', id: 'booking_id', lookup: 'find_booking', args: { limit: 25 }, reason: true,
    options: r => openBookings(r).map(b => ({ value: String(b.booking_id), label: bookingLabel(b) })),
    empty: 'No booking is waiting for the carrier.',
  },
  release_message: {
    label: 'Booking', id: 'booking_id', lookup: 'find_booking', args: { status: 'release_order_received', limit: 25 },
    options: r => rowsOf(r.bookings).map(b => ({ value: String(b.booking_id), label: bookingLabel(b) })),
    empty: 'No booking has a release order yet.',
  },
  close_inquiry: {
    label: 'Inquiry', id: 'inq_id', lookup: 'find_inquiry', args: {}, reason: true,
    options: r => rowsOf(r.inquiries).filter(i => i.workflow_stage !== 'closed').map(i => ({ value: String(i.inq_id), label: inquiryLabel(i) })),
    empty: 'No open inquiries.',
  },
}

interface CommandFormProps {
  command: QuickCommand
  busy: boolean
  /** The backend command's arguments, and the line the thread shows for what the user asked. */
  onSubmit: (args: Record<string, unknown>, summary: string) => void
  onClose: () => void
}

export default function CommandForm({ command, busy, onSubmit, onClose }: CommandFormProps) {
  const picker = PICKERS[command.id]
  const [choices, setChoices] = useState<{ options: Option[]; problem?: string } | null>(null)
  const [picked, setPicked] = useState('')
  const [reason, setReason] = useState('')
  const [via, setVia] = useState('')
  useEffect(() => {
    if (!picker) return
    let current = true
    runCommand(picker.lookup, picker.args, null)
      .then(res => { if (current) setChoices({ options: picker.options(res.result ?? {}) }) })
      .catch((err: unknown) => {
        if (current) setChoices({ options: [], problem: err instanceof Error ? err.message : 'The list could not be loaded' })
      })
    return () => { current = false }
  }, [picker])

  if (!picker) return null
  const ready = picked !== '' && (!picker.reason || reason.trim() !== '') && (!picker.via || via !== '')
  const submit = () => {
    if (!ready || busy) return
    const viaLabel = SEND_BY.find(o => o.value === via)?.label
    onSubmit({ [picker.id]: Number(picked), ...(picker.reason ? { reason: reason.trim() } : {}), ...(picker.via ? { sent_via: via } : {}) },
      `${command.label} - ${choices?.options.find(o => o.value === picked)?.label ?? picked}`
        + `${picker.reason ? `: ${reason.trim()}` : ''}${picker.via ? ` by ${viaLabel}` : ''}`)
  }

  return (
    <section aria-label={`${command.label} form`} className="flex w-[560px] max-w-full flex-col rounded-card border border-line-soft bg-surface">
      <div className="flex items-center justify-between border-0 border-b border-line-soft px-4 py-2.5">
        <div className="flex items-center gap-2">
          <span aria-hidden="true" className="flex size-7 items-center justify-center rounded-card" style={{ color: command.color, background: command.color + '12' }}>{command.icon}</span>
          <h3 className="m-0 font-mono text-control font-bold text-fg">{command.label}</h3>
        </div>
        <Tooltip content="Close">
          <Button size="sm" className="w-7 px-0" icon={<X size={14} aria-hidden="true" />} aria-label="Close form" onClick={onClose} />
        </Tooltip>
      </div>
      <div className="flex flex-col gap-3 p-4">
        <Field label={picker.label} required
          hint={choices === null ? 'Loading...' : choices.problem ?? (choices.options.length === 0 ? picker.empty : undefined)}>
          {ids => <Select {...ids} value={picked} onChange={setPicked} options={choices?.options ?? []} placeholder={`- Select ${picker.label.toLowerCase()} -`} />}
        </Field>
        {picker.via && (
          <Field label="Send by" required hint="Nothing is sent from FreightOS: you send it to the customer.">
            {ids => <Select {...ids} value={via} onChange={setVia} options={SEND_BY} placeholder="- Select -" />}
          </Field>
        )}
        {picker.reason && (
          <Field label="Reason" required>
            {ids => <Textarea {...ids} value={reason} onChange={e => setReason(e.target.value)} maxLength={200} rows={2}
              placeholder={command.id === 'close_inquiry' ? 'e.g. The customer went with another forwarder' : 'e.g. No space on the vessel'} />}
          </Field>
        )}
      </div>
      <div className="flex justify-end gap-2 border-0 border-t border-line-soft p-4">
        <Button onClick={onClose}>Cancel</Button>
        <Button variant="primary" icon={<Send size={12} aria-hidden="true" />} onClick={submit} disabled={!ready || busy}>
          Prepare
        </Button>
      </div>
    </section>
  )
}
