import { useMemo, useState } from 'react'
import SuggestedPrompt from './SuggestedPrompt'
import { bookingPrompt } from './suggestedPrompts'
import { Plus, Send, X } from 'lucide-react'
import type { BookingOption, NewBookingForm } from '../../../api/assistant'
import { CONTAINER_TYPES, linerDisplay, type ContainerType, type LinerRecord } from '../../../types'
import { Button, DatePicker, Field, Input, NumberInput, Select, Textarea, Tooltip, type Option } from '../../ui'
import { SERVICE_MODES } from './commands'

const ROW = 'grid grid-cols-2 gap-x-4 gap-y-3'
const CONTAINER_OPTIONS: Option[] = CONTAINER_TYPES.map(t => ({ value: t, label: t }))
const BL_TYPES: Option[] = [{ value: 'OBL', label: 'OBL' }, { value: 'SEAWAY_BILL', label: 'Seaway Bill' }]
const BOOKING_TYPES: Option[] = [{ value: '', label: '- None -' }, { value: 'Spot', label: 'Spot' }, { value: 'FAK', label: 'FAK' }]
const MAX_CONTAINERS = 20
const RATE = /^\d{1,10}(\.\d{1,2})?$/

const str = (value: unknown) => value === null || value === undefined ? '' : String(value)
/** Leaves out empty optional fields, so the backend sees them as not given. */
const optional = (value: string) => value.trim() || undefined
/** Where the accepted options differ, the draft leaves the field empty and the form lists them. */
const DIFFER: (keyof BookingOption)[] = ['lin_id', 'vessel', 'voyage', 'vessel_etd', 'agreed_rate', 'currency']

interface ContainerRow { type: ContainerType; qty: number }

interface BookingFormProps {
  draft: NewBookingForm
  linerList: LinerRecord[]
  busy: boolean
  /** Sent already: the card to confirm is further down the thread, so the form cannot be sent again. */
  sent: boolean
  /** The new_booking command's arguments, and the line the thread shows for what the user sent. */
  onSubmit: (args: Record<string, unknown>, summary: string) => void
}

/** The new booking request in the thread, prefilled from the accepted quotation. Sending it brings back a card to confirm. */
export default function BookingForm({ draft, linerList, busy, sent, onSubmit }: BookingFormProps) {
  const v = draft.values
  const draftEtd = str(v.vessel_etd)
  const [linId, setLinId] = useState(str(v.lin_id))
  const [origin, setOrigin] = useState(str(v.origin))
  const [destination, setDestination] = useState(str(v.destination))
  const [vessel, setVessel] = useState(str(v.vessel))
  const [voyage, setVoyage] = useState(str(v.voyage))
  const [etd, setEtd] = useState(draftEtd.slice(0, 10))
  const [readyDate, setReadyDate] = useState(str(v.cargo_ready_date).slice(0, 10))
  const [deliveryType, setDeliveryType] = useState(str(v.delivery_type))
  const [deliveryTerm, setDeliveryTerm] = useState(str(v.delivery_term))
  const [rate, setRate] = useState(str(v.agreed_rate))
  const [rateRemark, setRateRemark] = useState(str(v.rate_remark))
  const [commodity, setCommodity] = useState(str(v.commodity))
  const [hsCode, setHsCode] = useState(str(v.hs_code))
  // Not in the quotation; the AI fills them in when the user's message says them
  const [contractNo, setContractNo] = useState(str(v.contract_no))
  const [raNumber, setRaNumber] = useState(str(v.ra_number))
  const [routing, setRouting] = useState(str(v.specific_routing))
  const [blType, setBlType] = useState(str(v.bl_type))
  const [bookingType, setBookingType] = useState(str(v.booking_type))
  const [reeferTemp, setReeferTemp] = useState(str(v.reefer_temp))
  const [deliveryAgent, setDeliveryAgent] = useState(str(v.delivery_agent))
  const [notes, setNotes] = useState(str(v.notes))
  const [containers, setContainers] = useState<ContainerRow[]>(() => {
    const given = Array.isArray(v.containers) ? v.containers as { container_type?: string; qty?: number }[] : []
    const rows = given.map(c => ({ type: (c.container_type ?? '40HC') as ContainerType, qty: Math.max(1, Number(c.qty) || 1) }))
    return rows.length ? rows : [{ type: '40HC', qty: 1 }]
  })

  const linerOptions = useMemo(() => linerList.map(l => ({ value: String(l.lin_id), label: linerDisplay(l) })), [linerList])
  const linerName = (id: number | string | null) => linerList.find(l => String(l.lin_id) === String(id))?.name ?? (id ? `Carrier #${id}` : '')
  const commodityOptions = draft.commodities.map(c => ({
    value: String(c.com_id),
    label: `${c.name ?? `Commodity #${c.com_id}`}${c.hs_code ? ` (HS ${c.hs_code})` : ''}`,
  }))
  const pickCommodity = (value: string) => {
    setCommodity(value)
    // The HS code belongs to the commodity: a commodity without one leaves it for the user to enter
    setHsCode(draft.commodities.find(c => String(c.com_id) === value)?.hs_code ?? '')
  }
  const updateContainer = (idx: number, patch: Partial<ContainerRow>) =>
    setContainers(prev => prev.map((c, i) => i === idx ? { ...c, ...patch } : c))

  const disagree = draft.options.length > 1 && DIFFER.some(k => new Set(draft.options.map(o => o[k])).size > 1)
  const currencies = new Set(draft.options.map(o => o.currency).filter(Boolean))
  const currency = currencies.size === 1 ? [...currencies][0] : null

  // What must be filled in before sending, in the order of the form; the backend checks everything again
  const required: [string, boolean][] = [
    ['Carrier', linId !== ''], ['Origin', origin.trim() !== ''], ['Destination', destination.trim() !== ''],
    ['Vessel', vessel.trim() !== ''], ['Voyage', voyage.trim() !== ''], ['ETD', etd !== ''], ['Cargo Ready Date', readyDate !== ''],
    ['Delivery Type', deliveryType !== ''], ['Delivery Term', deliveryTerm.trim() !== ''], ['Agreed Rate', RATE.test(rate.trim())],
    ['Commodity', commodity !== ''], ['HS Code', hsCode.trim() !== ''], ['B/L Type', blType !== ''], ['Notes', notes.trim() !== ''],
  ]
  const missing = required.filter(([, ok]) => !ok).map(([label]) => label)
  const rateError = rate.trim() !== '' && !RATE.test(rate.trim()) ? 'A number with up to 2 decimals, e.g. 1350.00' : undefined

  const submit = () => {
    if (missing.length || busy || sent) return
    const containerText = containers.map(c => `${c.qty} x ${c.type}`).join(' + ')
    onSubmit({
      inq_id: draft.inq_id,
      cli_id: v.cli_id,
      lin_id: Number(linId),
      origin: origin.trim().toUpperCase(),
      destination: destination.trim().toUpperCase(),
      vessel: vessel.trim(),
      // The draft's own time when the date was not changed
      vessel_etd: etd === draftEtd.slice(0, 10) ? draftEtd : `${etd}T00:00:00`,
      voyage: voyage.trim(),
      cargo_ready_date: readyDate,
      delivery_type: deliveryType,
      agreed_rate: rate.trim(),
      rate_remark: optional(rateRemark),
      delivery_term: deliveryTerm.trim(),
      commodity: Number(commodity),
      hs_code: hsCode.trim(),
      contract_no: optional(contractNo),
      ra_number: optional(raNumber),
      specific_routing: optional(routing),
      bl_type: blType,
      booking_type: optional(bookingType),
      reefer_temp: optional(reeferTemp),
      delivery_agent: optional(deliveryAgent),
      notes: notes.trim(),
      containers: containers.map(c => ({ container_type: c.type, qty: c.qty })),
    }, `/new booking - inquiry #${draft.inq_id}, ${draft.customer ?? 'customer'}: ${linerName(linId)}, ${vessel.trim()} ${voyage.trim()}, `
      + `${containerText}, ${origin.trim().toUpperCase()} to ${destination.trim().toUpperCase()}`)
  }

  const text = (label: string, value: string, set: (v: string) => void, maxLength: number, isRequired = false, placeholder?: string) => (
    <Field label={label} required={isRequired}>
      {ids => <Input {...ids} value={value} onChange={e => set(e.target.value)} maxLength={maxLength} placeholder={placeholder} />}
    </Field>
  )

  return (
    <section aria-label={`New booking request for inquiry ${draft.inq_id}`} className="flex flex-col gap-3 rounded-card border border-line-soft bg-surface px-3.5 py-3">
      <div className="flex items-baseline justify-between gap-2">
        <p className="m-0 text-control font-semibold text-fg">New booking request, inquiry #{draft.inq_id}</p>
        {draft.customer && <span className="text-label text-fg-muted">{draft.customer}</span>}
      </div>
      {sent ? (
        <p className="m-0 text-label text-fg-muted">Sent. Confirm it on the card below.</p>
      ) : (
        <>
          {disagree && (
            <div className="flex flex-col gap-1 rounded-card border border-line-soft bg-canvas px-3 py-2">
              <p className="m-0 text-label font-semibold text-fg">The accepted options differ. Fill in the booking from the one to book:</p>
              <ul aria-label="Accepted options" className="m-0 flex list-none flex-col gap-0.5 p-0 text-label text-fg-muted">
                {draft.options.map(o => (
                  <li key={o.option_id}>
                    {`${o.qty} x ${o.container_type}${o.destination ? ` to ${o.destination}` : ''}: `
                      + [linerName(o.lin_id), [o.vessel, o.voyage].filter(Boolean).join(' '),
                         o.vessel_etd && `ETD ${o.vessel_etd.slice(0, 10)}`, o.agreed_rate && `${o.currency ?? ''} ${o.agreed_rate}`.trim()]
                        .filter(Boolean).join(', ')}
                  </li>
                ))}
              </ul>
            </div>
          )}
          <Field label="Carrier" required>
            {ids => <Select {...ids} value={linId} onChange={setLinId} options={linerOptions} placeholder="- Select carrier -" />}
          </Field>
          <div className={ROW}>
            {text('Origin', origin, setOrigin, 10, true, 'UN/LOCODE, e.g. LKCMB')}
            {text('Destination', destination, setDestination, 10, true, 'UN/LOCODE, e.g. DEHAM')}
          </div>
          <div className={ROW}>
            {text('Vessel', vessel, setVessel, 100, true)}
            {text('Voyage', voyage, setVoyage, 50, true)}
          </div>
          <div className={ROW}>
            <Field label="ETD" required>
              {ids => <DatePicker {...ids} value={etd} onChange={setEtd} />}
            </Field>
            <Field label="Cargo Ready Date" required>
              {ids => <DatePicker {...ids} value={readyDate} onChange={setReadyDate} />}
            </Field>
          </div>
          <div className={ROW}>
            <Field label="Delivery Type" required>
              {ids => <Select {...ids} value={deliveryType} onChange={setDeliveryType} options={SERVICE_MODES} />}
            </Field>
            {text('Delivery Term', deliveryTerm, setDeliveryTerm, 20, true, 'e.g. FOB')}
          </div>
          <div className={ROW}>
            <Field label="Agreed Rate" required hint={currency ? `In ${currency}` : undefined} error={rateError}>
              {ids => <Input {...ids} inputMode="decimal" value={rate} onChange={e => setRate(e.target.value)} maxLength={13} placeholder="e.g. 1350.00" />}
            </Field>
            {text('Rate Remark', rateRemark, setRateRemark, 255, false, 'e.g. All in')}
          </div>
          <div className={ROW}>
            <Field label="Commodity" required>
              {ids => <Select {...ids} value={commodity} onChange={pickCommodity} options={commodityOptions} placeholder="- Select commodity -" />}
            </Field>
            {text('HS Code', hsCode, setHsCode, 15, true)}
          </div>

          <div className="flex flex-col gap-2 border-0 border-t border-line-soft pt-3">
            <div className="text-control font-bold text-fg">Containers</div>
            {containers.map((c, idx) => (
              <div key={idx} className="flex items-end gap-3">
                <Field label="Type" className="flex-1">
                  {ids => <Select {...ids} value={c.type} onChange={t => updateContainer(idx, { type: t as ContainerType })} options={CONTAINER_OPTIONS} />}
                </Field>
                <Field label="Qty" className="w-24">
                  {ids => <NumberInput {...ids} value={c.qty} onChange={e => updateContainer(idx, { qty: Math.max(1, Number(e.target.value) || 1) })} min={1} />}
                </Field>
                {containers.length > 1 && (
                  <Tooltip content="Remove container">
                    <Button variant="ghost" size="sm" className="w-7 px-0 text-fg-muted" icon={<X size={14} aria-hidden="true" />}
                      aria-label={`Remove container ${idx + 1}`} onClick={() => setContainers(prev => prev.filter((_, i) => i !== idx))} />
                  </Tooltip>
                )}
              </div>
            ))}
            {containers.length < MAX_CONTAINERS && (
              <Button size="sm" className="self-start" icon={<Plus size={14} aria-hidden="true" />}
                onClick={() => setContainers(prev => [...prev, { type: '40HC', qty: 1 }])}>
                Add Container
              </Button>
            )}
          </div>

          <div className={`${ROW} border-0 border-t border-line-soft pt-3`}>
            {text('Contract No', contractNo, setContractNo, 50)}
            {text('RA No', raNumber, setRaNumber, 50)}
            {text('Specific Routing', routing, setRouting, 255, false, 'e.g. via Singapore')}
            <Field label="B/L Type" required>
              {ids => <Select {...ids} value={blType} onChange={setBlType} options={BL_TYPES} />}
            </Field>
            <Field label="Booking Type">
              {ids => <Select {...ids} value={bookingType} onChange={setBookingType} options={BOOKING_TYPES} />}
            </Field>
            {text('Reefer / PTI', reeferTemp, setReeferTemp, 50, false, 'e.g. -18C, PTI required')}
            {text('Delivery Agent', deliveryAgent, setDeliveryAgent, 150, false, 'Will advise / agent name')}
          </div>
          <Field label="Notes" required>
            {ids => <Textarea {...ids} value={notes} onChange={e => setNotes(e.target.value)} maxLength={2000} rows={3} placeholder="For procurement, e.g. the shipper's preferred slot" />}
          </Field>

          <SuggestedPrompt text={bookingPrompt({
            inqId: draft.inq_id, carrier: linerName(linId), vessel, voyage, etd, rate, currency,
            blType: BL_TYPES.find(t => t.value === blType)?.label ?? '',
          })} />
          <div className="flex items-center justify-end gap-3">
            {missing.length > 0 && <span className="text-label text-danger">Missing: {missing.join(', ')}</span>}
            <Button variant="primary" icon={<Send size={12} aria-hidden="true" />} onClick={submit} disabled={missing.length > 0 || busy}>
              Send
            </Button>
          </div>
        </>
      )}
    </section>
  )
}
