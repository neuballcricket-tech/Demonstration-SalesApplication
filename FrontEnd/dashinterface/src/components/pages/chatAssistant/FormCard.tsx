import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Plus, Send, X } from 'lucide-react'
import { apiGetClientContacts } from '../../../api'
import { CONTAINER_TYPES, linerDisplay, type ContainerType, type Customer, type LinerRecord } from '../../../types'
import { Button, ComboBox, DatePicker, Field, Input, NumberInput, Select, Textarea, Tooltip, uniqueItems, type Option } from '../../ui'
import { cn } from '../../../lib/cn'
import PortCombobox from '../../shared/PortCombobox'
import { RATE_TYPES, SERVICE_MODES, type QuickCommand } from './commands'
import { FORM_SPECS, type FillableForm, type FormValues } from './formSpecs'
import SuggestedPrompt from './SuggestedPrompt'

const ROW = 'grid grid-cols-2 gap-x-4 gap-y-3'
const NEW_CONTACT = 'new'
const CONTAINER_OPTIONS: Option[] = CONTAINER_TYPES.map(t => ({ value: t, label: t }))
const ANY_CONTAINER_OPTIONS: Option[] = [{ value: '', label: 'Any' }, ...CONTAINER_OPTIONS]
const SERVICE_MODE_OPTIONS: Option[] = [{ value: '', label: '- None -' }, ...SERVICE_MODES]
const isReefer = (type: string) => type.endsWith('RF')

interface Container { container_type: ContainerType; qty: number; destination: string; temperature?: number | null }
const emptyContainer = (): Container => ({ container_type: '40HC', qty: 1, destination: '', temperature: null })
const str = (x: unknown) => x === null || x === undefined ? '' : String(x)

interface FormCardProps {
  form: FillableForm
  command: QuickCommand
  customers: Customer[]
  linerList: LinerRecord[]
  /** What the form holds: filled by the AI from the chat, or typed here. */
  values: FormValues
  /** The values the latest message changed: their fields are marked until the next message. */
  changed: ReadonlySet<string>
  busy: boolean
  /** A change typed or picked in the form; a null value empties that field. */
  onChange: (set: FormValues) => void
  onSubmit: (args: Record<string, unknown>, summary: string) => void
  /** Cancel or Close: the page asks first when there is something to lose. */
  onCancel: () => void
}

/** A quick-command form: the user types the details in the chat and the AI fills it, or types into it directly. */
export default function FormCard({ form, command, customers, linerList, values, changed, busy, onChange, onSubmit, onCancel }: FormCardProps) {
  const spec = FORM_SPECS[form]
  const problem = spec.problem?.(values) ?? null
  const ready = spec.ready(values) && !problem
  const v = values

  /** A field, marked while the latest message's fill changed it. */
  const mark = (keys: string[], field: ReactNode) => {
    const isChanged = keys.some(k => changed.has(k))
    return (
      <div data-field={keys[0]} data-changed={isChanged ? 'true' : 'false'}
        className={cn('rounded-control transition-colors duration-200', isChanged && 'bg-primary-subtle ring-4 ring-primary-subtle')}>
        {field}
      </div>
    )
  }
  const text = (key: string, label: string, props: { required?: boolean; maxLength?: number; placeholder?: string; type?: string } = {}) =>
    mark([key], (
      <Field label={label} required={props.required}>
        {ids => <Input {...ids} type={props.type} value={str(v[key])} maxLength={props.maxLength} placeholder={props.placeholder}
          onChange={e => onChange({ [key]: e.target.value === '' ? null : e.target.value })} />}
      </Field>
    ))
  const port = (key: string, label: string, placeholder: string) => mark([key], (
    <Field label={label} required>
      {ids => <PortCombobox {...ids} value={str(v[key])} onChange={code => onChange({ [key]: code || null })} placeholder={placeholder} />}
    </Field>
  ))
  const date = (key: string, label: string, hint?: string) => mark([key], (
    <Field label={label} hint={hint}>
      {ids => <DatePicker {...ids} value={str(v[key])} onChange={d => onChange({ [key]: d || null })} />}
    </Field>
  ))

  // /new inquiry: the customer is picked from the list; its contacts come from the backend
  const customerItems = useMemo(() => uniqueItems(customers.map(c => ({ value: c.name }))), [customers])
  const cliId = typeof v.cli_id === 'number' ? v.cli_id : null
  const [loadedContacts, setLoadedContacts] = useState<{ cliId: number; options: Option[] } | null>(null)
  useEffect(() => {
    if (form !== 'new_inquiry' || cliId === null) return
    let current = true
    apiGetClientContacts({ cli_id: cliId, name: str(v.customer) })
      .then(found => {
        if (current) setLoadedContacts({ cliId, options: found.map(c => ({ value: String(c.cp_id), label: c.name || `Contact #${c.cp_id}` })) })
      })
      .catch(() => {})
    return () => { current = false }
  }, [form, cliId]) // eslint-disable-line react-hooks/exhaustive-deps
  const contacts = useMemo(() => loadedContacts && loadedContacts.cliId === cliId ? loadedContacts.options : [], [loadedContacts, cliId])
  // As before: a customer picked here comes with its first contact unless another (or a new one) is chosen.
  // One the chat picked leaves the contact for the user to name, as the AI's reply says.
  const pickedHere = useRef<number | null>(null)
  useEffect(() => {
    if (cliId !== null && cliId === pickedHere.current && contacts.length > 0 && v.cp_id == null && v.contact_name == null) {
      onChange({ cp_id: Number(contacts[0].value), contact: contacts[0].label })
    }
  }, [contacts]) // eslint-disable-line react-hooks/exhaustive-deps
  const contactValue = v.cp_id != null ? String(v.cp_id) : NEW_CONTACT
  const pickCustomer = (name: string) => {
    const found = customers.find(c => c.name === name.trim())
    const id = found ? Number(found.id) : null
    pickedHere.current = id
    onChange({
      customer: name === '' ? null : name, cli_id: id,
      ...(id !== cliId ? { cp_id: null, contact: null, contact_name: null } : {}),
    })
  }
  const pickContact = (value: string) => onChange(value === NEW_CONTACT
    ? { cp_id: null, contact: null }
    : { cp_id: Number(value), contact: contacts.find(o => o.value === value)?.label ?? null, contact_name: null })

  const stored = Array.isArray(v.containers) ? v.containers as Container[] : []
  const containers = stored.length > 0 ? stored : [emptyContainer()]
  const setContainers = (list: Container[]) => onChange({ containers: list })
  const updateContainer = (idx: number, patch: Partial<Container>) =>
    setContainers(containers.map((c, i) => i === idx ? { ...c, ...patch } : c))

  // /rates from text
  const linerOptions = useMemo(() => linerList.map(l => ({ value: String(l.lin_id), label: linerDisplay(l) })), [linerList])
  const pickCarrier = (value: string) => onChange(value === ''
    ? { lin_id: null, carrier: null }
    : { lin_id: Number(value), carrier: linerList.find(l => String(l.lin_id) === value)?.name ?? null })

  return (
    <section aria-label={`${command.label} form`} className="flex w-[560px] max-w-full flex-col rounded-card border border-line-soft bg-surface">
      <div className="flex items-center justify-between border-0 border-b border-line-soft px-4 py-2.5">
        <div className="flex items-center gap-2">
          <span aria-hidden="true" className="flex size-7 items-center justify-center rounded-card" style={{ color: command.color, background: command.color + '12' }}>{command.icon}</span>
          <h3 className="m-0 font-mono text-control font-bold text-fg">{command.label}</h3>
        </div>
        <Tooltip content="Close">
          <Button size="sm" className="w-7 px-0" icon={<X size={14} aria-hidden="true" />} aria-label="Close form" onClick={onCancel} />
        </Tooltip>
      </div>
      <div className="flex flex-col gap-3 p-4">
        {form === 'new_customer' && (
          <>
            {text('name', 'Company Name', { required: true, maxLength: 150, placeholder: 'e.g. Acme Trading (Pvt) Ltd' })}
            {text('addr_street_ln', 'Street', { required: true, maxLength: 50, placeholder: 'e.g. 12 Galle Road' })}
            <div className={ROW}>
              {text('addr_city', 'City', { required: true, maxLength: 20, placeholder: 'e.g. Colombo' })}
              {text('addr_country', 'Country', { required: true, maxLength: 20, placeholder: 'e.g. Sri Lanka' })}
            </div>
            <div className={ROW}>
              {text('vat_no', 'VAT No', { maxLength: 40 })}
              {text('tin', 'TIN', { maxLength: 40 })}
            </div>
            <div className="flex flex-col gap-3 border-0 border-t border-line-soft pt-3">
              <div className="text-control font-bold text-fg">Main Contact</div>
              <div className={ROW}>
                {text('contact_name', 'Contact Name', { required: true, maxLength: 100, placeholder: 'e.g. Ravi Perera' })}
                {text('contact_designation', 'Designation', { maxLength: 20, placeholder: 'e.g. Manager' })}
              </div>
              <div className={ROW}>
                {text('contact_email', 'Email', { maxLength: 120, type: 'email' })}
                {text('contact_phone', 'Phone', { maxLength: 20, type: 'tel' })}
              </div>
            </div>
          </>
        )}
        {form === 'new_inquiry' && (
          <>
            {mark(['cli_id', 'customer'], (
              <Field label="Customer" required hint={str(v.customer).trim() && cliId === null ? 'Pick a customer from the list' : undefined}>
                {ids => <ComboBox {...ids} value={str(v.customer)} onChange={pickCustomer} items={customerItems} placeholder="Select a customer" />}
              </Field>
            ))}
            <div className={ROW}>
              {mark(['cp_id', 'contact'], (
                <Field label="Contact Person" required>
                  {ids => <Select {...ids} value={contactValue} onChange={pickContact}
                    options={[
                      ...contacts,
                      // A contact the AI picked shows before the customer's list has loaded
                      ...(v.cp_id != null && !contacts.some(o => o.value === String(v.cp_id)) ? [{ value: String(v.cp_id), label: str(v.contact) || `Contact #${v.cp_id}` }] : []),
                      { value: NEW_CONTACT, label: 'New contact...' },
                    ]} />}
                </Field>
              ))}
              {contactValue === NEW_CONTACT && text('contact_name', 'New Contact Name', { required: true, placeholder: 'e.g. Ravi Perera' })}
            </div>
            <div className={ROW}>
              {port('origin', 'Origin Port', 'e.g. Colombo or LKCMB')}
              {date('cargo_ready_date', 'Cargo Ready Date')}
            </div>
            <div className={ROW}>
              {text('commodity', 'Commodity', { placeholder: 'e.g. Garments' })}
              {mark(['service_mode'], (
                <Field label="Service Mode">
                  {ids => <Select {...ids} value={str(v.service_mode)} onChange={x => onChange({ service_mode: x || null })} options={SERVICE_MODE_OPTIONS} />}
                </Field>
              ))}
            </div>
            <div className={ROW}>
              {text('incoterm', 'Incoterm', { placeholder: 'e.g. FOB' })}
              {text('remark', 'Remarks', { placeholder: 'Any special instructions' })}
            </div>

            {mark(['containers'], (
              <div className="flex flex-col gap-2 border-0 border-t border-line-soft pt-3">
                <div className="text-control font-bold text-fg">Containers</div>
                {containers.map((c, idx) => (
                  <div key={idx} className="flex flex-col gap-3 rounded-card border border-line-soft bg-canvas p-3">
                    <div className="flex h-7 items-center justify-between">
                      <span className="text-label font-semibold text-fg-muted">Container {idx + 1}</span>
                      {containers.length > 1 && (
                        <Tooltip content="Remove container">
                          <Button variant="ghost" size="sm" className="w-7 px-0 text-fg-muted" icon={<X size={14} aria-hidden="true" />} aria-label={`Remove container ${idx + 1}`}
                            onClick={() => setContainers(containers.filter((_, i) => i !== idx))} />
                        </Tooltip>
                      )}
                    </div>
                    <div className="grid grid-cols-3 gap-x-4 gap-y-3">
                      <Field label="Type">
                        {ids => <Select {...ids} value={c.container_type}
                          onChange={t => updateContainer(idx, { container_type: t as ContainerType, ...(isReefer(t) ? {} : { temperature: null }) })}
                          options={CONTAINER_OPTIONS} />}
                      </Field>
                      <Field label="Qty">
                        {ids => <NumberInput {...ids} value={c.qty} onChange={e => updateContainer(idx, { qty: Math.max(1, Number(e.target.value)) })} min={1} />}
                      </Field>
                      <Field label="Destination Port" required>
                        {ids => <PortCombobox {...ids} value={c.destination} onChange={code => updateContainer(idx, { destination: code })} placeholder="e.g. Hamburg or DEHAM" />}
                      </Field>
                    </div>
                    {isReefer(c.container_type) && (
                      <Field label="Temperature (°C)">
                        {ids => <NumberInput {...ids} value={c.temperature ?? ''} placeholder="e.g. -18"
                          onChange={e => updateContainer(idx, { temperature: e.target.value === '' ? null : Number(e.target.value) })} />}
                      </Field>
                    )}
                  </div>
                ))}
                <Button size="sm" className="self-start" icon={<Plus size={14} aria-hidden="true" />}
                  onClick={() => setContainers([...containers, { ...emptyContainer(), destination: containers[0]?.destination ?? '' }])}>
                  Add Container
                </Button>
              </div>
            ))}
          </>
        )}
        {form === 'rates_from_text' && (
          <>
            {mark(['lin_id', 'carrier'], (
              <Field label="Carrier" required>
                {ids => <Select {...ids} value={v.lin_id != null ? String(v.lin_id) : ''} onChange={pickCarrier} options={linerOptions} placeholder="- Select carrier -" />}
              </Field>
            ))}
            {mark(['rate_type'], (
              <Field label="Rate type" required error={problem ?? undefined}>
                {ids => <Select {...ids} value={str(v.rate_type)} onChange={x => onChange({ rate_type: x || null })} options={RATE_TYPES} placeholder="- Select rate type -" />}
              </Field>
            ))}
            {mark(['text'], (
              <Field label="Rates" required hint="Paste the email or WhatsApp message as it came">
                {ids => <Textarea {...ids} value={str(v.text)} onChange={e => onChange({ text: e.target.value === '' ? null : e.target.value })} rows={8}
                  placeholder="e.g. CMB-HAM 40HC USD 1850 valid till 31 Dec" />}
              </Field>
            ))}
          </>
        )}
        {form === 'find_rates' && (
          <>
            <div className={ROW}>
              {port('pol', 'Port of Loading', 'e.g. Colombo or LKCMB')}
              {port('pod', 'Port of Discharge', 'e.g. Hamburg or DEHAM')}
            </div>
            <div className={ROW}>
              {date('cargo_ready_date', 'Cargo Ready Date', 'Today if empty')}
              {mark(['container_type'], (
                <Field label="Container Type">
                  {ids => <Select {...ids} value={str(v.container_type)} onChange={x => onChange({ container_type: x || null })} options={ANY_CONTAINER_OPTIONS} />}
                </Field>
              ))}
            </div>
          </>
        )}
      </div>
      <div className="flex flex-col gap-3 border-0 border-t border-line-soft p-4">
        <SuggestedPrompt text={spec.suggested(values)} lead="Or type it in the chat, e.g.: " />
        <div className="flex justify-end gap-2">
          <Button onClick={onCancel}>Cancel</Button>
          <Button variant="primary" icon={<Send size={12} aria-hidden="true" />} disabled={!ready || busy}
            onClick={() => { if (ready && !busy) onSubmit(spec.toArgs(values), spec.summary(values)) }}>
            {spec.submitLabel}
          </Button>
        </div>
      </div>
    </section>
  )
}
