import { KeyRound, Pencil } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { apiListRateAccess, apiSetRateAccess, type RateAccessSet, type RateTypeKey, type StaffRateAccess } from '../../api'
import { todayISO } from '../../lib/date'
import { Badge, Button, Checkbox, DatePicker, EmptyState, ErrorState, Field, Input, LoadingState, Modal, Select, type Option } from '../ui'

// The seven rate types, in the order people see them; hints say what the server limits further.
const RATE_TYPES: { key: RateTypeKey; label: string; hint?: string }[] = [
  { key: 'tariff_rates', label: 'Tariff' },
  { key: 'contracted_rates', label: 'Contracted', hint: "Only their customers' contracts" },
  { key: 'fak_rates', label: 'FAK' },
  { key: 'special_rate', label: 'Special' },
  { key: 'vessel_by_vessel_rate', label: 'Vessel by vessel' },
  { key: 'adhoc_rates', label: 'Ad hoc' },
  { key: 'nac', label: 'NAC', hint: 'Only for customers they look after' },
]
const LABEL = new Map<string, string>(RATE_TYPES.map(t => [t.key, t.label]))

// CL Synergy role codes, labelled as in the backend's access matrix
const ROLE_LABEL: Record<string, string> = {
  SH: 'Sales Head', SM: 'Sales Manager / SBU head', SE: 'Sales Executive', CSH: 'Customer Service Head',
  CSL: 'Customer Service Lead', CS: 'Customer Service Executive', PRH: 'Procurement Head', PRL: 'Pricing Lead',
  PR: 'Procurement / Pricing Executive', DOCL: 'Documentation Lead', DOC: 'Documentation Executive', FH: 'Finance Head',
  FINM: 'Finance Manager', FIN: 'Finance Executive', MGT: 'Management (view)', SADM: 'Super Administrator', ADM: 'Administrator',
}

type Show = 'all' | 'some' | 'none'
const SHOW_OPTIONS: Option[] = [
  { value: 'all', label: 'Everyone' }, { value: 'some', label: 'With rate types' }, { value: 'none', label: 'None yet' },
]

const CARD = 'rounded-card border border-line-soft bg-surface'
const TH = 'border-0 border-b border-line px-3 py-2.5 text-left align-bottom text-label font-semibold tracking-label text-fg-label uppercase'
const TD = 'border-t border-line-soft px-3 py-2.5 align-middle'

const nameOf = (p: StaffRateAccess) => p.name ?? `Employee ${p.emp_id}`
const roleOf = (p: StaffRateAccess) => (p.primary_role ? ROLE_LABEL[p.primary_role] ?? p.primary_role : '-')
const fmtDate = (iso: string) => new Date(iso).toLocaleDateString('en-GB')
/** The local calendar day of an ISO time, as the DatePicker takes it (YYYY-MM-DD). */
const localDay = (iso: string) => {
  const d = new Date(iso)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
const errorText = (err: unknown) => (err instanceof Error ? err.message : 'Something went wrong. Please try again.')

/** Who sees which rate types (RBAC Phase 5). Heads set them for their department, Sales Managers for their teams. */
export default function RateAccess({ onFlash }: { onFlash: (message: string) => void }) {
  const [staff, setStaff] = useState<StaffRateAccess[] | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [show, setShow] = useState<Show>('all')
  const [editing, setEditing] = useState<StaffRateAccess | null>(null)

  const load = async () => {
    setLoadError(null)
    try {
      setStaff(await apiListRateAccess())
    } catch (err) {
      setLoadError(errorText(err))
    }
  }

  useEffect(() => {
    let live = true
    apiListRateAccess().then(
      rows => { if (live) setStaff(rows) },
      err => { if (live) setLoadError(errorText(err)) },
    )
    return () => { live = false }
  }, [])

  const shown = useMemo(() => {
    const q = search.trim().toLowerCase()
    return (staff ?? []).filter(p => {
      if (show === 'some' && p.rate_types.length === 0) return false
      if (show === 'none' && p.rate_types.length > 0) return false
      return !q || nameOf(p).toLowerCase().includes(q) || roleOf(p).toLowerCase().includes(q)
    })
  }, [staff, search, show])

  const saved = (row: StaffRateAccess) => {
    setStaff(list => (list ?? []).map(p => (p.emp_id === row.emp_id ? row : p)))
    setEditing(null)
    onFlash(`Rate types saved for ${nameOf(row)}`)
  }

  return (
    <div className="mx-auto max-w-[1200px] p-6">
      <div className="mb-1 flex items-center gap-2">
        <KeyRound size={18} aria-hidden="true" className="text-primary" />
        <h2 className="m-0 text-title font-bold text-fg">Rate Access</h2>
      </div>
      <p className="m-0 mb-4 text-control text-fg-muted">Choose which rate types each person can see.</p>

      <div className="mb-4 rounded-card border border-info-line bg-info-bg px-3 py-2.5 text-control text-info-fg">
        Everyone outside Procurement starts with no rate types. You can set them for people in your department (Sales
        Managers: your teams). You can't change your own.
      </div>

      <div className={CARD}>
        <div className="flex items-end gap-3 border-b border-line-soft p-3">
          <div className="w-[260px]">
            <Field label="Search">
              {ids => <Input {...ids} type="search" value={search} onChange={e => setSearch(e.target.value)} placeholder="Name or role…" />}
            </Field>
          </div>
          <div className="w-[200px]">
            <Field label="Show">
              {ids => <Select {...ids} value={show} onChange={v => setShow(v as Show)} options={SHOW_OPTIONS} />}
            </Field>
          </div>
          {staff && <span className="ml-auto text-label text-fg-muted">{shown.length} {shown.length === 1 ? 'person' : 'people'}</span>}
        </div>

        {loadError && <ErrorState message={loadError} onRetry={() => void load()} />}
        {!loadError && staff === null && <LoadingState label="Loading people…" />}
        {staff !== null && shown.length === 0 && (
          <EmptyState title={staff.length === 0 ? 'Nobody to set rate types for' : 'Nobody matches these filters.'} />
        )}
        {staff !== null && shown.length > 0 && (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-control">
              <thead>
                <tr>
                  {['Name', 'Role', 'Rate types', 'Until', 'Reason'].map(h => <th key={h} scope="col" className={TH}>{h}</th>)}
                  <th scope="col" className={TH}><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody>
                {shown.map(p => (
                  <tr key={p.emp_id}>
                    <td className={TD}><span className="font-semibold text-fg">{nameOf(p)}</span></td>
                    <td className={TD}>{roleOf(p)}</td>
                    <td className={TD}>
                      {p.rate_types.length === 0
                        ? <span className="text-fg-muted italic">None yet</span>
                        : (
                          <span className="flex flex-wrap gap-1">
                            {RATE_TYPES.filter(t => p.rate_types.includes(t.key)).map(t => (
                              <Badge key={t.key} tone={t.key === 'nac' ? 'orange' : 'info'}>{t.label}</Badge>
                            ))}
                          </span>
                        )}
                    </td>
                    <td className={TD}>{p.valid_to ? fmtDate(p.valid_to) : '-'}</td>
                    <td className={TD}>{p.reason || '-'}</td>
                    <td className={TD}>
                      <Button size="sm" variant="secondary" icon={<Pencil size={14} aria-hidden="true" />}
                        aria-label={`Edit rate types for ${nameOf(p)}`} onClick={() => setEditing(p)}>
                        Edit
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {editing && <EditRateTypes person={editing} onClose={() => setEditing(null)} onSaved={saved} />}
    </div>
  )
}

interface EditProps {
  person: StaffRateAccess
  onClose: () => void
  onSaved: (row: StaffRateAccess) => void
}

function EditRateTypes({ person, onClose, onSaved }: EditProps) {
  const [ticked, setTicked] = useState<Set<string>>(() => new Set(person.rate_types.filter(t => LABEL.has(t))))
  const [reason, setReason] = useState('')
  // Start from the person's end date: saving without it would make a cover grant permanent
  const [until, setUntil] = useState(person.valid_to ? localDay(person.valid_to) : '')
  const [reasonError, setReasonError] = useState<string | undefined>()
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  const toggle = (key: string, on: boolean) =>
    setTicked(prev => { const next = new Set(prev); if (on) next.add(key); else next.delete(key); return next })

  const save = async () => {
    if (!reason.trim()) { setReasonError('Say why you are making this change.'); return }
    setReasonError(undefined)
    setError(null)
    setSaving(true)
    const body: RateAccessSet = { rate_types: RATE_TYPES.filter(t => ticked.has(t.key)).map(t => t.key), reason: reason.trim() }
    // End of the chosen day in local time, so "until 31 Jan" covers all of 31 Jan
    if (until) body.valid_to = new Date(`${until}T23:59:59`).toISOString()
    try {
      onSaved(await apiSetRateAccess(person.emp_id, body))
    } catch (err) {
      setError(errorText(err))
      setSaving(false)
    }
  }

  return (
    <Modal isOpen onClose={onClose} isDismissable={!saving} title={`Rate types for ${nameOf(person)}`}
      footer={(
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>Cancel</Button>
          <Button variant="primary" isPending={saving} onClick={() => void save()}>Save</Button>
        </>
      )}>
      <p className="m-0 text-control text-fg-muted">{roleOf(person)} · replaces what they have now</p>
      <fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
        <div className="flex items-center justify-between">
          <legend className="text-label font-semibold tracking-label text-fg-label uppercase">Rate types</legend>
          <span className="flex gap-1">
            <Button size="sm" variant="ghost" onClick={() => setTicked(new Set(RATE_TYPES.map(t => t.key)))}>Select all</Button>
            <Button size="sm" variant="ghost" onClick={() => setTicked(new Set())}>Clear</Button>
          </span>
        </div>
        <div className="grid grid-cols-2 gap-x-4 gap-y-2">
          {RATE_TYPES.map(t => (
            <Checkbox key={t.key} checked={ticked.has(t.key)} onChange={on => toggle(t.key, on)}>
              {t.label}
              {t.hint && <span className="block text-label text-fg-muted">{t.hint}</span>}
            </Checkbox>
          ))}
        </div>
      </fieldset>
      <Field label="Reason" required error={reasonError} hint={reasonError ? undefined : 'Say why, e.g. "Handles the FAK desk".'}>
        {ids => <Input {...ids} value={reason} maxLength={300} onChange={e => setReason(e.target.value)} />}
      </Field>
      <Field label="Ends on" hint="Optional. Leave empty to keep it until changed. Good for cover while someone is away.">
        {ids => <DatePicker {...ids} value={until} onChange={setUntil} minValue={todayISO()} />}
      </Field>
      {error && <p role="alert" className="m-0 text-control text-danger">{error}</p>}
    </Modal>
  )
}
