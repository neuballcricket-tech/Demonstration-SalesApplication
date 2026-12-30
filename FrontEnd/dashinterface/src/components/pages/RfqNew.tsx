import { useId, useState } from 'react'
import { ListChecks, Plus, Trash2, Upload, FileSpreadsheet } from 'lucide-react'
import PortCombobox from '../shared/PortCombobox'
import SearchCombobox from '../shared/SearchCombobox'
import { CONTAINER_TYPES, CONTAINER_TYPE_LABELS, type ClientRecord, type ContainerType } from '../../types'
import { apiCreateRfq, apiPreviewRfq, type RfqLinePayload } from '../../api'
import { Badge, Button, Field, FileButton, Input, NumberInput, Select, Tooltip, type Option } from '../ui'
import { labelClass } from '../ui/controlStyles'
import { cn } from '../../lib/cn'

interface Row { origin: string; destination: string; containerType: ContainerType; qty: number }

const blankRow = (origin = ''): Row => ({
  origin, destination: '', containerType: '40HC', qty: 1,
})

// backend expects codes like 40HC, the UI shows "40 HC"
const toBackendType = (t: string) => t.replace(/\s+/g, '')

const CONTAINER_OPTIONS: Option[] = CONTAINER_TYPES.map(ct => ({ value: ct, label: CONTAINER_TYPE_LABELS[ct] }))

// Shared by the routes header and every route row, so the columns line up
const ROUTE_GRID = 'grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_150px_90px_32px] gap-4 px-2'

interface Props {
  clientList: ClientRecord[]
  onFlash: (msg: string) => void
  onGoBack: () => void
}

function FieldError({ id, message }: { id?: string; message?: string }) {
  return message ? <div id={id} className="mt-1 text-label text-danger">{message}</div> : null
}

export default function RfqNew({ clientList, onFlash, onGoBack }: Props) {
  const id = useId()
  const [customer, setCustomer] = useState('')
  const [contactName, setContactName] = useState('')
  const [contactEmail, setContactEmail] = useState('')
  const [rows, setRows] = useState<Row[]>([blankRow()])
  const [saving, setSaving] = useState(false)
  const [errors, setErrors] = useState<Record<string, string>>({})
  
  const [destination, setDestination] = useState('')
  const [uploading, setUploading] = useState(false)
  const [uploadNote, setUploadNote] = useState('')

  // Read a tender spreadsheet and fill the routes table. Saves nothing.
  const handleFile = async (file: File) => {
    setUploading(true)
    setUploadNote('')
    try {
      const res = await apiPreviewRfq(file)
      if (res.rows.length === 0) {
        onFlash('No routes found in that file')
        return
      }
      setRows(res.rows.map(r => ({
        origin: r.origin_code || r.origin || '',
        destination: r.destination_code || r.destination || (res.destination ?? ''),
        containerType: '40HC' as ContainerType,
        qty: 1,
      })))
      if (res.destination) setDestination(res.destination)
      const bits = [`${res.rows.length} routes loaded`]
      if (res.unknown_count) bits.push(`${res.unknown_count} unrecognised port code(s)`)
      if (res.skipped.length) bits.push(`${res.skipped.length} row(s) skipped`)
      setUploadNote(bits.join(' · '))
      onFlash(bits.join(' · '))
    } catch (e) {
      onFlash(`Could not read the file: ${(e as Error).message}`)
    } finally {
      setUploading(false)
    }
  }

  // Apply the destination box to every row
  const fillDestination = () => {
    if (destination.trim()) {
      setRows(prev => prev.map(r => ({ ...r, destination: destination.trim().toUpperCase() })))
    }
  }

  const matchedCli = clientList.find(
    c => c.name.trim().toLowerCase() === customer.trim().toLowerCase()
  ) ?? null

  const update = (i: number, patch: Partial<Row>) =>
    setRows(prev => prev.map((r, x) => (x === i ? { ...r, ...patch } : r)))

  // Copy row 1's origin into every row - tenders usually share one origin
  const fillOrigin = () => {
    const o = rows[0]?.origin
    if (o) setRows(prev => prev.map(r => ({ ...r, origin: o })))
  }

  const validate = () => {
    const e: Record<string, string> = {}
    if (!matchedCli) e.customer = 'Pick an existing customer from the list'
    if (!contactName.trim()) e.contact = 'Contact person is required'
    if (rows.length === 0) e.rows = 'Add at least one route'
    rows.forEach((r, i) => {
      const CODE = /^[A-Z]{2}[A-Z0-9]{3}$/
      const o = r.origin.trim().toUpperCase()
      const d = r.destination.trim().toUpperCase()

      if (!o) e[`r${i}.origin`] = 'Required'
      else if (!CODE.test(o)) e[`r${i}.origin`] = `"${r.origin}" is not a port code - pick one`

      if (!d) e[`r${i}.destination`] = 'Required'
      else if (!CODE.test(d)) e[`r${i}.destination`] = `"${r.destination}" is not a port code - pick one`
      else if (d === o) e[`r${i}.destination`] = 'Same as origin'
      if (!r.qty || r.qty < 1) e[`r${i}.qty`] = 'Must be 1 or more'
    })
    return e
  }

  // Ties a control to its FieldError (Field does this itself)
  const errorProps = (key: string) =>
    errors[key] ? { 'aria-invalid': true as const, 'aria-describedby': `${id}-${key}-error` } : {}

  const save = async () => {
    const found = validate()
    setErrors(found)
    if (Object.keys(found).length > 0) {
      onFlash(`Please fix ${Object.keys(found).length} field(s)`)
      return
    }
    setSaving(true)
    try {
      const lines: RfqLinePayload[] = rows.map(r => ({
        inquiry: { origin: r.origin.trim().toUpperCase(), service_mode: 'PORT_TO_PORT' },
        commodities: [{ com_type: 'General' }],
        containers: [{
          commodity_index: 0,
          container_type: toBackendType(r.containerType),
          qty: r.qty,
          destination: r.destination.trim().toUpperCase(),
        }],
      }))
      const res = await apiCreateRfq({
        cli_id: matchedCli!.cli_id,
        contact: { name: contactName.trim(), email: contactEmail.trim() || undefined },
        lines,
      })
      onFlash(`RFQ-${res.rfq_ref} created - ${res.line_count} routes`)
      onGoBack()
    } catch (err) {
      onFlash(`Failed: ${(err as Error).message}`)
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="mx-auto max-w-[1200px] p-6">
      <div className="mb-4 flex items-center gap-2">
        <ListChecks size={18} aria-hidden="true" className="text-primary" />
        <h2 className="m-0 text-title font-bold text-fg">New RFQ</h2>
        <span className="ml-2 text-label text-fg-muted">
          One customer, many routes. Each route becomes its own inquiry.
        </span>
      </div>

      <div className="rounded-card border border-line-soft bg-surface p-4">
        {/* Upload a tender spreadsheet */}
        <div className="mb-5 flex flex-wrap items-start gap-3 rounded-card border border-dashed border-line px-4 py-3">
          <div className="flex min-h-8 flex-wrap items-center gap-3 text-control">
            <FileSpreadsheet size={18} aria-hidden="true" className="text-primary" />
            <div id={`${id}-upload`} className="font-semibold text-fg">Upload tender spreadsheet</div>
            <FileButton
              accept=".xlsx,.xls"
              isDisabled={uploading}
              aria-describedby={`${id}-upload`}
              onSelect={files => { const f = files[0]; if (f) handleFile(f) }}
            >
              Choose file
            </FileButton>
            {uploading && <span className="text-fg-muted">Reading…</span>}
            {uploadNote && <span className="text-primary">{uploadNote}</span>}
          </div>

          <div className="ml-auto flex items-start gap-2">
            <label id={`${id}-fill`} htmlFor={`${id}-fill-input`} className={cn(labelClass, 'flex h-8 items-center')}>Destination</label>
            <div className="w-[200px]">
              <PortCombobox id={`${id}-fill-input`} aria-labelledby={`${id}-fill`} value={destination} onChange={setDestination} placeholder="e.g. Hamburg" />
            </div>
            <Button onClick={fillDestination}>Apply to all</Button>
          </div>
        </div>

        {/* Customer + contact */}
        <div className="mb-5 grid grid-cols-3 items-start gap-4">
          <div className="flex flex-col gap-1">
            <div className="flex items-center gap-2">
              <label id={`${id}-customer`} htmlFor={`${id}-customer-input`} className={labelClass}>
                Customer<span aria-hidden="true" className="ml-0.5 text-danger">*</span>
              </label>
              {/* Negative margin: the badge must not make this label row taller than its neighbours */}
              {matchedCli && <Badge tone="success" className="-my-1">✓ found</Badge>}
            </div>
            <div>
              <SearchCombobox
                id={`${id}-customer-input`}
                aria-labelledby={`${id}-customer`}
                aria-required
                {...errorProps('customer')}
                value={customer}
                onChange={setCustomer}
                items={clientList.map(c => ({ label: c.name, sublabel: c.addr_city ?? undefined }))}
                placeholder="Type or select customer"
              />
              <FieldError id={`${id}-customer-error`} message={errors.customer} />
            </div>
          </div>
          <Field label="Contact Person" required error={errors.contact}>
            {ids => <Input {...ids} value={contactName} onChange={e => setContactName(e.target.value)} maxLength={100} placeholder="e.g. John Silva" />}
          </Field>
          <Field label="Contact Email">
            {ids => <Input {...ids} value={contactEmail} onChange={e => setContactEmail(e.target.value)} maxLength={120} placeholder="e.g. john@acme.com" />}
          </Field>
        </div>

        {/* Routes */}
        <div className="mb-3 flex items-center gap-3">
          <strong className="text-body text-fg">Routes ({rows.length})</strong>
          <Button onClick={fillOrigin}>Copy origin to all</Button>
          <Button
            className="ml-auto"
            icon={<Plus size={14} aria-hidden="true" />}
            onClick={() => setRows(p => [...p, blankRow(p[0]?.origin ?? '')])}
          >
            Add route
          </Button>
        </div>
        <FieldError message={errors.rows} />

        {rows.length > 0 && (
          <div className={cn(ROUTE_GRID, labelClass)}>
            <span id={`${id}-origin`}>Origin</span>
            <span id={`${id}-destination`}>Destination</span>
            <span id={`${id}-container`}>Container</span>
            <span id={`${id}-qty`}>Qty</span>
          </div>
        )}

        {rows.map((r, i) => (
          <div
            key={i}
            role="group"
            aria-label={`Route ${i + 1}`}
            className={cn(
              ROUTE_GRID,
              'items-start border-0 border-b border-line-soft py-2',
              (
                (r.origin.trim() !== '' && !/^[A-Z]{2}[A-Z0-9]{3}$/.test(r.origin.trim().toUpperCase())) ||
                (r.destination.trim() !== '' && !/^[A-Z]{2}[A-Z0-9]{3}$/.test(r.destination.trim().toUpperCase()))
              ) && 'bg-danger-bg',
            )}
          >
            <div>
              <PortCombobox aria-labelledby={`${id}-origin`} {...errorProps(`r${i}.origin`)} value={r.origin} onChange={v => update(i, { origin: v })} placeholder="e.g. Colombo" />
              <FieldError id={`${id}-r${i}.origin-error`} message={errors[`r${i}.origin`]} />
            </div>
            <div>
              <PortCombobox aria-labelledby={`${id}-destination`} {...errorProps(`r${i}.destination`)} value={r.destination} onChange={v => update(i, { destination: v })} placeholder="e.g. Hamburg" />
              <FieldError id={`${id}-r${i}.destination-error`} message={errors[`r${i}.destination`]} />
            </div>
            <Select
              aria-labelledby={`${id}-container`}
              value={r.containerType}
              onChange={v => update(i, { containerType: v as ContainerType })}
              options={CONTAINER_OPTIONS}
            />
            <div>
              <NumberInput aria-labelledby={`${id}-qty`} {...errorProps(`r${i}.qty`)} min={1} value={r.qty} onChange={e => update(i, { qty: Math.max(1, Number(e.target.value)) })} />
              <FieldError id={`${id}-r${i}.qty-error`} message={errors[`r${i}.qty`]} />
            </div>
            {rows.length === 1 ? (
              <Button className="w-8 px-0" icon={<Trash2 size={14} aria-hidden="true" />} aria-label={`Remove route ${i + 1}`} title={`Remove route ${i + 1}`} disabled />
            ) : (
              <Tooltip content={`Remove route ${i + 1}`}>
                <Button
                  className="w-8 px-0 text-danger"
                  icon={<Trash2 size={14} aria-hidden="true" />}
                  aria-label={`Remove route ${i + 1}`}
                  onClick={() => setRows(p => p.filter((_, x) => x !== i))}
                />
              </Tooltip>
            )}
          </div>
        ))}

        <div className="mt-5 flex gap-2">
          <Button variant="primary" icon={<Upload size={14} aria-hidden="true" />} isPending={saving} onClick={save}>
            {saving ? 'Creating…' : `Create RFQ (${rows.length} routes)`}
          </Button>
          <Button onClick={onGoBack}>Cancel</Button>
        </div>
      </div>
    </div>
  )
}
