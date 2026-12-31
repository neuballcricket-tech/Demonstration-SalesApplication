import { ChevronDown, ChevronRight, Plus, Star } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import {
  apiAddAssignment, apiEndAssignment, apiGetEmployeesDb, apiListAssignments,
  type AssignmentKind, type AssignmentNew, type AssignmentRow,
} from '../../api'
import type { EmployeeRecord } from '../../types'
import { todayISO } from '../../lib/date'
import { Badge, Button, Checkbox, DatePicker, ErrorState, Field, Input, LoadingState, Modal, Select } from '../ui'

interface Props {
  cliId: number
  customerName: string
  canAssignSales: boolean
  canAssignCs: boolean
  onClose: () => void
  onFlash: (message: string) => void
}

const KIND_LABEL: Record<AssignmentKind, string> = { sales: 'Sales', cs: 'CS' }
const KIND_WORD: Record<AssignmentKind, string> = { sales: 'sales', cs: 'CS' }

const fmtDate = (iso: string) =>
  new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })

/** Current = no end date, or an end date still in the future. */
const isCurrent = (row: AssignmentRow, now: number) => !row.valid_to || new Date(row.valid_to).getTime() > now

/** The owners as loaded, split at the moment they arrived. */
interface Loaded { current: AssignmentRow[]; past: AssignmentRow[] }

const split = (rows: AssignmentRow[]): Loaded => {
  const now = Date.now()
  return { current: rows.filter(r => isCurrent(r, now)), past: rows.filter(r => !isCurrent(r, now)) }
}

const displayName = (row: AssignmentRow) => row.name ?? `Employee ${row.emp_id}`

const errorText = (err: unknown) => (err instanceof Error ? err.message : 'Something went wrong. Please try again.')

/**
 * Who looks after a customer: its sales and CS owners, with the primary marked.
 * The list is open to anyone who can see the customer; Add and End need the right for that kind.
 */
export default function CustomerOwnersModal({ cliId, customerName, canAssignSales, canAssignCs, onClose, onFlash }: Props) {
  const [owners, setOwners] = useState<Loaded | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [staff, setStaff] = useState<EmployeeRecord[]>([])
  const [adding, setAdding] = useState<AssignmentKind | null>(null)
  const [showPast, setShowPast] = useState(false)
  const [endingId, setEndingId] = useState<number | null>(null)
  const [endError, setEndError] = useState<string | null>(null)

  const canManage = useCallback(
    (kind: AssignmentKind) => (kind === 'sales' ? canAssignSales : canAssignCs),
    [canAssignSales, canAssignCs],
  )

  useEffect(() => {
    let live = true
    apiListAssignments(cliId).then(
      rows => { if (live) setOwners(split(rows)) },
      err => { if (live) setLoadError(errorText(err)) },
    )
    return () => { live = false }
  }, [cliId])

  /** After a change, or on Retry. */
  const reload = async () => {
    setLoadError(null)
    try {
      setOwners(split(await apiListAssignments(cliId)))
    } catch (err) {
      setLoadError(errorText(err))
    }
  }

  useEffect(() => {
    if (!canAssignSales && !canAssignCs) return
    let live = true
    apiGetEmployeesDb().then(list => { if (live) setStaff(list) }).catch(() => { /* the picker stays empty; the server still checks */ })
    return () => { live = false }
  }, [canAssignSales, canAssignCs])

  const current = owners?.current ?? []
  const past = owners?.past ?? []

  const endOwner = async (row: AssignmentRow) => {
    setEndingId(row.assign_id)
    setEndError(null)
    try {
      await apiEndAssignment(cliId, row.assign_id)
      onFlash(`${displayName(row)} is no longer a ${KIND_WORD[row.kind]} owner of ${customerName}`)
      await reload()
    } catch (err) {
      setEndError(errorText(err))
    } finally {
      setEndingId(null)
    }
  }

  const added = async (row: AssignmentRow, name: string) => {
    setAdding(null)
    onFlash(`${name} is now a ${KIND_WORD[row.kind]} owner of ${customerName}`)
    await reload()
  }

  return (
    <Modal isOpen onClose={onClose} title={`Owners · ${customerName}`}
      footer={<Button variant="secondary" onClick={onClose}>Close</Button>}>
      {loadError && <ErrorState message={loadError} onRetry={() => void reload()} />}
      {!loadError && owners === null && <LoadingState label="Loading owners…" />}
      {owners !== null && (
        <>
          {endError && <p role="alert" className="m-0 text-control text-danger">{endError}</p>}
          {(['sales', 'cs'] as const).map(kind => (
            <OwnerSection
              key={kind}
              kind={kind}
              owners={current.filter(r => r.kind === kind)}
              canManage={canManage(kind)}
              endingId={endingId}
              onEnd={endOwner}
              adding={adding === kind}
              onStartAdd={() => setAdding(kind)}
              form={adding === kind && (
                <AddOwnerForm
                  cliId={cliId}
                  kind={kind}
                  staff={staff}
                  owners={current.filter(r => r.kind === kind)}
                  onCancel={() => setAdding(null)}
                  onAdded={added}
                />
              )}
            />
          ))}
          {past.length > 0 && (
            <div className="flex flex-col gap-1.5">
              <button type="button" aria-expanded={showPast} onClick={() => setShowPast(v => !v)}
                className="flex items-center gap-1 self-start text-control text-fg-muted hover:text-fg">
                {showPast ? <ChevronDown aria-hidden="true" size={14} /> : <ChevronRight aria-hidden="true" size={14} />}
                Past owners ({past.length})
              </button>
              {showPast && (
                <ul className="m-0 flex list-none flex-col gap-1 p-0 pl-5">
                  {past.map(r => (
                    <li key={r.assign_id} className="text-control text-fg-muted">
                      <span className="text-fg">{displayName(r)}</span>
                      {` · ${KIND_LABEL[r.kind]} · ${fmtDate(r.valid_from)} – ${r.valid_to ? fmtDate(r.valid_to) : ''}`}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </>
      )}
    </Modal>
  )
}

interface SectionProps {
  kind: AssignmentKind
  owners: AssignmentRow[]
  canManage: boolean
  endingId: number | null
  onEnd: (row: AssignmentRow) => void
  adding: boolean
  onStartAdd: () => void
  form: React.ReactNode
}

function OwnerSection({ kind, owners, canManage, endingId, onEnd, adding, onStartAdd, form }: SectionProps) {
  const headingId = `owners-${kind}`
  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-2">
      <div className="flex items-center justify-between">
        <h3 id={headingId} className="m-0 text-xs font-semibold tracking-wide text-fg-muted uppercase">{KIND_LABEL[kind]}</h3>
        {canManage && !adding && (
          <Button size="sm" variant="ghost" icon={<Plus aria-hidden="true" size={14} />} onClick={onStartAdd}
            aria-label={`Add ${KIND_WORD[kind]} owner`}>
            Add {KIND_WORD[kind]}
          </Button>
        )}
      </div>
      {owners.length === 0 && <p className="m-0 text-control text-fg-muted">No {KIND_WORD[kind]} owner yet.</p>}
      {owners.length > 0 && (
        <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
          {owners.map(r => (
            <li key={r.assign_id} className="flex items-center gap-2 rounded-control border border-line-soft px-3 py-2">
              {r.is_primary
                ? <Star aria-hidden="true" size={14} className="shrink-0 fill-current text-warning" />
                : <span aria-hidden="true" className="w-3.5 shrink-0" />}
              <span className="text-control font-medium text-fg">{displayName(r)}</span>
              {r.is_primary && <Badge tone="info">Primary</Badge>}
              <span className="ml-auto text-xs text-fg-muted">
                {r.valid_to ? `cover until ${fmtDate(r.valid_to)}` : `since ${fmtDate(r.valid_from)}`}
              </span>
              {canManage && (
                <Button size="sm" variant="ghost" isPending={endingId === r.assign_id} onClick={() => onEnd(r)}
                  aria-label={`End ${displayName(r)}`}>
                  End
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
      {form}
    </section>
  )
}

interface FormProps {
  cliId: number
  kind: AssignmentKind
  staff: EmployeeRecord[]
  owners: AssignmentRow[]
  onCancel: () => void
  onAdded: (row: AssignmentRow, name: string) => Promise<void>
}

function AddOwnerForm({ cliId, kind, staff, owners, onCancel, onAdded }: FormProps) {
  const [empId, setEmpId] = useState('')
  const [primary, setPrimary] = useState(false)
  const [until, setUntil] = useState('')
  const [reason, setReason] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const taken = new Set(owners.map(o => o.emp_id))
  const options = staff
    .filter(s => (s.dept ?? '').toLowerCase() === kind && !taken.has(s.emp_id))
    .map(s => ({ value: String(s.emp_id), label: s.name }))
  const currentPrimary = owners.find(o => o.is_primary)

  const submit = async () => {
    if (!empId) { setError('Choose a person.'); return }
    setSaving(true)
    setError(null)
    const body: AssignmentNew = { emp_id: Number(empId), kind, is_primary: primary }
    // End of the chosen day in local time, so "until 31 Jan" covers all of 31 Jan.
    if (until) body.valid_to = new Date(`${until}T23:59:59`).toISOString()
    if (reason.trim()) body.reason = reason.trim()
    try {
      const row = await apiAddAssignment(cliId, body)
      await onAdded(row, options.find(o => o.value === empId)?.label ?? displayName(row))
    } catch (err) {
      setError(errorText(err))
      setSaving(false)
    }
  }

  return (
    <div className="flex flex-col gap-3 rounded-control border border-line-soft bg-canvas p-3">
      <Field label="Person" required>
        {ids => (
          <Select {...ids} value={empId} onChange={setEmpId} options={options}
            placeholder={options.length ? '- Choose -' : `No other ${KIND_WORD[kind]} staff`} />
        )}
      </Field>
      <Checkbox checked={primary} onChange={setPrimary}>
        Make primary{currentPrimary ? ` (ends ${displayName(currentPrimary)}'s)` : ''}
      </Checkbox>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Until" hint="Optional. Leave empty for an ongoing owner.">
          {ids => <DatePicker {...ids} value={until} onChange={setUntil} minValue={todayISO()} />}
        </Field>
        <Field label="Reason" hint="Optional">
          {ids => <Input {...ids} value={reason} maxLength={200} onChange={e => setReason(e.target.value)} placeholder="e.g. leave cover" />}
        </Field>
      </div>
      {error && <p role="alert" className="m-0 text-control text-danger">{error}</p>}
      <div className="flex justify-end gap-2">
        <Button variant="secondary" size="sm" onClick={onCancel} disabled={saving}>Cancel</Button>
        <Button variant="primary" size="sm" isPending={saving} onClick={() => void submit()}>Add owner</Button>
      </div>
    </div>
  )
}
