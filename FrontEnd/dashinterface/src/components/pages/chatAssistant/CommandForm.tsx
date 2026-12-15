import { useEffect, useMemo, useState } from 'react'
import { Plus, Send, X } from 'lucide-react'
import { apiGetClientContacts } from '../../../api'
import { runCommand } from '../../../api/assistant'
import { CONTAINER_TYPES, linerDisplay, type ContainerType, type Customer, type LinerRecord } from '../../../types'
import { Button, ComboBox, DatePicker, Field, Input, NumberInput, Select, Textarea, Tooltip, uniqueItems, type Option } from '../../ui'
import { cn } from '../../../lib/cn'
import PortCombobox from '../../shared/PortCombobox'
import { CHAT_RATE_TYPES, RATE_TYPES, SERVICE_MODES, type QuickCommand } from './commands'

/* ------------------------------------------------------------------ */
/*  Forms                                                              */
/* ------------------------------------------------------------------ */
const ROW = 'grid grid-cols-2 gap-x-4 gap-y-3'
const NEW_CONTACT = 'new'
const CONTAINER_OPTIONS: Option[] = CONTAINER_TYPES.map(t => ({ value: t, label: t }))
const ANY_CONTAINER_OPTIONS: Option[] = [{ value: '', label: 'Any' }, ...CONTAINER_OPTIONS]
const SERVICE_MODE_OPTIONS: Option[] = [{ value: '', label: '- None -' }, ...SERVICE_MODES]
const isReefer = (type: string) => type.endsWith('RF')
// A port field holds a UN/LOCODE only once the port is picked or checked by the backend (PortCombobox)
/** Leaves out empty optional fields, so the backend sees them as not given. */
const optional = (value: string) => value.trim() || undefined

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

/** The commands that act on one inquiry or booking: the read command that lists what to pick from, and the picked id's name. */
const PICKERS: Record<string, { label: string; id: 'inq_id' | 'booking_id'; lookup: string; args: Row; options: (r: Row) => Option[]; empty: string; reason?: boolean }> = {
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

interface ContainerRow { type: ContainerType; qty: number; destination: string; temperature: string }
const emptyContainer = (): ContainerRow => ({ type: '40HC', qty: 1, destination: '', temperature: '' })

interface CommandFormProps {
  command: QuickCommand
  customers: Customer[]
  linerList: LinerRecord[]
  busy: boolean
  /** The backend command's arguments, and the line the thread shows for what the user asked. */
  onSubmit: (args: Record<string, unknown>, summary: string) => void
  onClose: () => void
}

export default function CommandForm({ command, customers, linerList, busy, onSubmit, onClose }: CommandFormProps) {
  // /new inquiry
  const [customerName, setCustomerName] = useState('')
  // The picked customer's contacts, and the contact picked for that customer
  const [loadedContacts, setLoadedContacts] = useState<{ cliId: number; options: Option[] } | null>(null)
  const [contactChoice, setContactChoice] = useState<{ cliId: number | null; value: string } | null>(null)
  const [contactName, setContactName] = useState('')
  const [origin, setOrigin] = useState('')
  const [containers, setContainers] = useState<ContainerRow[]>([emptyContainer()])
  const [commodity, setCommodity] = useState('')
  const [readyDate, setReadyDate] = useState('')
  const [incoterm, setIncoterm] = useState('')
  const [serviceMode, setServiceMode] = useState('')
  const [remark, setRemark] = useState('')
  // /new customer
  const [company, setCompany] = useState({ name: '', street: '', city: '', country: '', vat: '', tin: '' })
  const [person, setPerson] = useState({ name: '', designation: '', email: '', phone: '' })
  // /rates from text
  const [linId, setLinId] = useState('')
  const [rateType, setRateType] = useState('')
  const [rateText, setRateText] = useState('')
  // the look-ups
  const [query, setQuery] = useState('')
  const [pol, setPol] = useState('')
  const [pod, setPod] = useState('')
  const [containerType, setContainerType] = useState('')
  // the commands that act on one inquiry or booking
  const picker = PICKERS[command.id]
  const [choices, setChoices] = useState<{ options: Option[]; problem?: string } | null>(null)
  const [picked, setPicked] = useState('')
  const [reason, setReason] = useState('')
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

  const customerItems = useMemo(() => uniqueItems(customers.map(c => ({ value: c.name }))), [customers])
  const customer = customers.find(c => c.name === customerName.trim())
  const linerOptions = useMemo(() => linerList.map(l => ({ value: String(l.lin_id), label: linerDisplay(l) })), [linerList])
  const rateTypeLabel = RATE_TYPES.find(t => t.value === rateType)?.label ?? ''
  const rateTypeError = rateType !== '' && !CHAT_RATE_TYPES.has(rateType)
    ? `Saving ${rateTypeLabel} rates here is not available yet. Only Tariff rates can be sent for now.`
    : undefined

  const cliId = customer ? Number(customer.id) : null
  useEffect(() => {
    if (cliId === null) return
    let current = true
    apiGetClientContacts({ cli_id: cliId, name: customerName })
      .then(found => {
        if (current) setLoadedContacts({ cliId, options: found.map(c => ({ value: String(c.cp_id), label: c.name || `Contact #${c.cp_id}` })) })
      })
      .catch(() => {})
    return () => { current = false }
  }, [cliId]) // eslint-disable-line react-hooks/exhaustive-deps
  const contacts = loadedContacts && loadedContacts.cliId === cliId ? loadedContacts.options : []
  // The first existing contact unless the user picked another; a new contact when there are none
  const contact = contactChoice && contactChoice.cliId === cliId ? contactChoice.value : contacts[0]?.value ?? NEW_CONTACT
  const setContact = (value: string) => setContactChoice({ cliId, value })

  const updateContainer = (idx: number, patch: Partial<ContainerRow>) =>
    setContainers(prev => prev.map((c, i) => i === idx ? { ...c, ...patch } : c))

  // What each form needs before it can be sent; the backend checks everything again
  let ready = false
  switch (command.id) {
    case 'new_customer':
      ready = [company.name, company.street, company.city, company.country, person.name].every(v => v.trim() !== '')
      break
    case 'new_inquiry':
      ready = cliId !== null && (contact !== NEW_CONTACT || contactName.trim() !== '') && origin !== ''
        && containers.every(c => c.qty >= 1 && c.destination !== '')
      break
    case 'rates_from_text':
      ready = linId !== '' && CHAT_RATE_TYPES.has(rateType) && rateText.trim() !== ''
      break
    case 'find_customer':
      ready = query.trim() !== ''
      break
    case 'find_inquiry':
      ready = true
      break
    case 'find_rates':
      ready = pol !== '' && pod !== ''
      break
    default:
      ready = !!picker && picked !== '' && (!picker.reason || reason.trim() !== '')
  }

  const submit = () => {
    if (!ready || busy) return
    switch (command.id) {
      case 'new_customer':
        onSubmit({
          name: company.name.trim(),
          addr_street_ln: company.street.trim(),
          addr_city: company.city.trim(),
          addr_country: company.country.trim(),
          vat_no: optional(company.vat),
          tin: optional(company.tin),
          contact: {
            name: person.name.trim(),
            designation: optional(person.designation),
            email: optional(person.email),
            phone: optional(person.phone),
          },
        }, `/new customer - ${company.name.trim()}, ${company.city.trim()}, ${company.country.trim()}; contact ${person.name.trim()}`)
        break
      case 'new_inquiry':
        onSubmit({
          cli_id: cliId,
          ...(contact === NEW_CONTACT ? { contact_name: contactName.trim() } : { cp_id: Number(contact) }),
          origin,
          containers: containers.map(c => ({
            container_type: c.type,
            qty: c.qty,
            destination: c.destination,
            temperature: isReefer(c.type) && c.temperature !== '' ? Number(c.temperature) : undefined,
          })),
          commodity: optional(commodity),
          cargo_ready_date: optional(readyDate),
          incoterm: optional(incoterm),
          service_mode: optional(serviceMode),
          remark: optional(remark),
        }, `/new inquiry - ${customerName.trim()}, from ${origin}: ${containers.map(c => `${c.qty}x ${c.type} to ${c.destination}`).join(', ')}`)
        break
      case 'rates_from_text':
        onSubmit({ lin_id: Number(linId), rate_type: rateType, text: rateText },
          `/rates from text - ${linerOptions.find(o => o.value === linId)?.label ?? linId}, ${rateTypeLabel}\n${rateText}`)
        break
      case 'find_customer':
        onSubmit({ query: query.trim() }, `/find customer - ${query.trim()}`)
        break
      case 'find_inquiry':
        onSubmit(query.trim() ? { query: query.trim() } : {}, `/find inquiry - ${query.trim() || 'latest'}`)
        break
      case 'find_rates':
        onSubmit({
          pol, pod, cargo_ready_date: optional(readyDate), container_type: optional(containerType),
        }, `/find rates - ${pol} to ${pod}${containerType ? `, ${containerType}` : ''}${readyDate ? `, ready ${readyDate}` : ''}`)
        break
      default:
        if (!picker) return
        onSubmit({ [picker.id]: Number(picked), ...(picker.reason ? { reason: reason.trim() } : {}) },
          `${command.label} - ${choices?.options.find(o => o.value === picked)?.label ?? picked}${picker.reason ? `: ${reason.trim()}` : ''}`)
    }
  }

  const portField = (value: string, onChange: (v: string) => void, placeholder: string) =>
    (ids: object) => <PortCombobox {...ids} value={value} onChange={onChange} placeholder={placeholder} />

  return (
    <section aria-label={`${command.label} form`} className="border-0 border-t border-line-soft bg-surface">
      <div className="flex items-center justify-between border-0 border-b border-line-soft px-4 py-2.5">
        <div className="flex items-center gap-2">
          <span aria-hidden="true" className="flex size-7 items-center justify-center rounded-card" style={{ color: command.color, background: command.color + '12' }}>{command.icon}</span>
          <h3 className="m-0 font-mono text-control font-bold text-fg">{command.label}</h3>
        </div>
        <Tooltip content="Close">
          <Button size="sm" className="w-7 px-0" icon={<X size={14} aria-hidden="true" />} aria-label="Close form" onClick={onClose} />
        </Tooltip>
      </div>
      <div className={cn('flex flex-col gap-3 overflow-y-auto p-4', ['new_customer', 'new_inquiry', 'rates_from_text'].includes(command.id) ? 'max-h-[500px]' : 'max-h-[280px]')}>
        {command.id === 'new_customer' && (
          <>
            <Field label="Company Name" required>
              {ids => <Input {...ids} value={company.name} onChange={e => setCompany({ ...company, name: e.target.value })} maxLength={150} placeholder="e.g. Acme Trading (Pvt) Ltd" autoFocus />}
            </Field>
            <Field label="Street" required>
              {ids => <Input {...ids} value={company.street} onChange={e => setCompany({ ...company, street: e.target.value })} maxLength={50} placeholder="e.g. 12 Galle Road" />}
            </Field>
            <div className={ROW}>
              <Field label="City" required>
                {ids => <Input {...ids} value={company.city} onChange={e => setCompany({ ...company, city: e.target.value })} maxLength={20} placeholder="e.g. Colombo" />}
              </Field>
              <Field label="Country" required>
                {ids => <Input {...ids} value={company.country} onChange={e => setCompany({ ...company, country: e.target.value })} maxLength={20} placeholder="e.g. Sri Lanka" />}
              </Field>
            </div>
            <div className={ROW}>
              <Field label="VAT No">
                {ids => <Input {...ids} value={company.vat} onChange={e => setCompany({ ...company, vat: e.target.value })} maxLength={40} />}
              </Field>
              <Field label="TIN">
                {ids => <Input {...ids} value={company.tin} onChange={e => setCompany({ ...company, tin: e.target.value })} maxLength={40} />}
              </Field>
            </div>
            <div className="flex flex-col gap-3 border-0 border-t border-line-soft pt-3">
              <div className="text-control font-bold text-fg">Main Contact</div>
              <div className={ROW}>
                <Field label="Contact Name" required>
                  {ids => <Input {...ids} value={person.name} onChange={e => setPerson({ ...person, name: e.target.value })} maxLength={100} placeholder="e.g. Ravi Perera" />}
                </Field>
                <Field label="Designation">
                  {ids => <Input {...ids} value={person.designation} onChange={e => setPerson({ ...person, designation: e.target.value })} maxLength={20} placeholder="e.g. Manager" />}
                </Field>
              </div>
              <div className={ROW}>
                <Field label="Email">
                  {ids => <Input {...ids} type="email" value={person.email} onChange={e => setPerson({ ...person, email: e.target.value })} maxLength={120} />}
                </Field>
                <Field label="Phone">
                  {ids => <Input {...ids} type="tel" value={person.phone} onChange={e => setPerson({ ...person, phone: e.target.value })} maxLength={20} />}
                </Field>
              </div>
            </div>
          </>
        )}
        {command.id === 'new_inquiry' && (
          <>
            <Field label="Customer" required hint={customerName.trim() && !customer ? 'Pick a customer from the list' : undefined}>
              {ids => <ComboBox {...ids} value={customerName} onChange={setCustomerName} items={customerItems} placeholder="Select a customer" autoFocus />}
            </Field>
            <div className={ROW}>
              <Field label="Contact Person" required>
                {ids => <Select {...ids} value={contact} onChange={setContact} options={[...contacts, { value: NEW_CONTACT, label: 'New contact...' }]} />}
              </Field>
              {contact === NEW_CONTACT && (
                <Field label="New Contact Name" required>
                  {ids => <Input {...ids} value={contactName} onChange={e => setContactName(e.target.value)} placeholder="e.g. Ravi Perera" />}
                </Field>
              )}
            </div>
            <div className={ROW}>
              <Field label="Origin Port" required>
                {portField(origin, setOrigin, 'e.g. Colombo or LKCMB')}
              </Field>
              <Field label="Cargo Ready Date">
                {ids => <DatePicker {...ids} value={readyDate} onChange={setReadyDate} />}
              </Field>
            </div>
            <div className={ROW}>
              <Field label="Commodity">
                {ids => <Input {...ids} value={commodity} onChange={e => setCommodity(e.target.value)} placeholder="e.g. Garments" />}
              </Field>
              <Field label="Service Mode">
                {ids => <Select {...ids} value={serviceMode} onChange={setServiceMode} options={SERVICE_MODE_OPTIONS} />}
              </Field>
            </div>
            <div className={ROW}>
              <Field label="Incoterm">
                {ids => <Input {...ids} value={incoterm} onChange={e => setIncoterm(e.target.value)} placeholder="e.g. FOB" />}
              </Field>
              <Field label="Remarks">
                {ids => <Input {...ids} value={remark} onChange={e => setRemark(e.target.value)} placeholder="Any special instructions" />}
              </Field>
            </div>

            <div className="flex flex-col gap-2 border-0 border-t border-line-soft pt-3">
              <div className="text-control font-bold text-fg">Containers</div>
              {containers.map((c, idx) => (
                <div key={idx} className="flex flex-col gap-3 rounded-card border border-line-soft bg-canvas p-3">
                  <div className="flex h-7 items-center justify-between">
                    <span className="text-label font-semibold text-fg-muted">Container {idx + 1}</span>
                    {containers.length > 1 && (
                      <Tooltip content="Remove container">
                        <Button variant="ghost" size="sm" className="w-7 px-0 text-fg-muted" icon={<X size={14} aria-hidden="true" />} aria-label={`Remove container ${idx + 1}`} onClick={() => setContainers(prev => prev.filter((_, i) => i !== idx))} />
                      </Tooltip>
                    )}
                  </div>
                  <div className="grid grid-cols-3 gap-x-4 gap-y-3">
                    <Field label="Type">
                      {ids => <Select {...ids} value={c.type} onChange={v => updateContainer(idx, { type: v as ContainerType })} options={CONTAINER_OPTIONS} />}
                    </Field>
                    <Field label="Qty">
                      {ids => <NumberInput {...ids} value={c.qty} onChange={e => updateContainer(idx, { qty: Math.max(1, Number(e.target.value)) })} min={1} />}
                    </Field>
                    <Field label="Destination Port" required>
                      {portField(c.destination, v => updateContainer(idx, { destination: v }), 'e.g. Hamburg or DEHAM')}
                    </Field>
                  </div>
                  {isReefer(c.type) && (
                    <Field label="Temperature (°C)">
                      {ids => <NumberInput {...ids} value={c.temperature} onChange={e => updateContainer(idx, { temperature: e.target.value })} placeholder="e.g. -18" />}
                    </Field>
                  )}
                </div>
              ))}
              <Button
                size="sm"
                className="self-start"
                icon={<Plus size={14} aria-hidden="true" />}
                onClick={() => setContainers(prev => [...prev, { ...emptyContainer(), destination: prev[0]?.destination ?? '' }])}
              >
                Add Container
              </Button>
            </div>
          </>
        )}
        {command.id === 'rates_from_text' && (
          <>
            <Field label="Carrier" required>
              {ids => <Select {...ids} value={linId} onChange={setLinId} options={linerOptions} placeholder="- Select carrier -" />}
            </Field>
            <Field label="Rate type" required error={rateTypeError}>
              {ids => <Select {...ids} value={rateType} onChange={setRateType} options={RATE_TYPES} placeholder="- Select rate type -" />}
            </Field>
            <Field label="Rates" required hint="Paste the email or WhatsApp message as it came">
              {ids => <Textarea {...ids} value={rateText} onChange={e => setRateText(e.target.value)} rows={8} placeholder="e.g. CMB-HAM 40HC USD 1850 valid till 31 Dec" />}
            </Field>
          </>
        )}
        {command.id === 'find_customer' && (
          <Field label="Customer Name" required>
            {ids => <Input {...ids} value={query} onChange={e => setQuery(e.target.value)} placeholder="Part of the name, e.g. Acme" autoFocus />}
          </Field>
        )}
        {command.id === 'find_inquiry' && (
          <Field label="Search" hint="Customer name, RFQ ref or port code; empty for the latest">
            {ids => <Input {...ids} value={query} onChange={e => setQuery(e.target.value)} placeholder="e.g. Acme or DEHAM" autoFocus />}
          </Field>
        )}
        {picker && (
          <>
            <Field label={picker.label} required
              hint={choices === null ? 'Loading...' : choices.problem ?? (choices.options.length === 0 ? picker.empty : undefined)}>
              {ids => <Select {...ids} value={picked} onChange={setPicked} options={choices?.options ?? []} placeholder={`- Select ${picker.label.toLowerCase()} -`} />}
            </Field>
            {picker.reason && (
              <Field label="Reason" required>
                {ids => <Textarea {...ids} value={reason} onChange={e => setReason(e.target.value)} maxLength={200} rows={2}
                  placeholder={command.id === 'close_inquiry' ? 'e.g. The customer went with another forwarder' : 'e.g. No space on the vessel'} />}
              </Field>
            )}
          </>
        )}
        {command.id === 'find_rates' && (
          <>
            <div className={ROW}>
              <Field label="Port of Loading" required>
                {portField(pol, setPol, 'e.g. Colombo or LKCMB')}
              </Field>
              <Field label="Port of Discharge" required>
                {portField(pod, setPod, 'e.g. Hamburg or DEHAM')}
              </Field>
            </div>
            <div className={ROW}>
              <Field label="Cargo Ready Date" hint="Today if empty">
                {ids => <DatePicker {...ids} value={readyDate} onChange={setReadyDate} />}
              </Field>
              <Field label="Container Type">
                {ids => <Select {...ids} value={containerType} onChange={setContainerType} options={ANY_CONTAINER_OPTIONS} />}
              </Field>
            </div>
          </>
        )}
      </div>
      <div className="flex justify-end gap-2 border-0 border-t border-line-soft px-4 py-2.5">
        <Button onClick={onClose}>Cancel</Button>
        <Button variant="primary" icon={<Send size={12} aria-hidden="true" />} onClick={submit} disabled={!ready || busy}>
          {command.id.startsWith('find_') ? 'Search' : 'Prepare'}
        </Button>
      </div>
    </section>
  )
}
