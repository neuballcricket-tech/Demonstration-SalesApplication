import { Percent } from 'lucide-react'
import { useEffect, useState } from 'react'
import { apiMarginLimits, apiSetMarginLimits, type MarginLimitRow, type MarginLimitsView } from '../../api'
import { allows } from '../../lib/access'
import { todayISO } from '../../lib/date'
import { useRole } from '../../RoleContext'
import { Button, DatePicker, EmptyState, ErrorState, Field, Input, LoadingState, NumberInput } from '../ui'

const CARD = 'rounded-card border border-line-soft bg-surface'
const TH = 'border-0 border-b border-line px-3 py-2.5 text-left align-bottom text-label font-semibold tracking-label text-fg-label uppercase'
const TD = 'border-t border-line-soft px-3 py-2.5 align-middle'

const pct = (value: string) => `${Number(value).toLocaleString('en', { maximumFractionDigits: 2 })}%`
/** A calendar day (YYYY-MM-DD) as "01 Jan 2027", read as a local date so no time zone moves it. */
const fmtDay = (day: string) => {
  const [y, m, d] = day.split('-').map(Number)
  return new Date(y, m - 1, d).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
}
const errorText = (err: unknown) => (err instanceof Error ? err.message : 'Something went wrong. Please try again.')
const numberText = (value: string | undefined) => (value === undefined ? '' : String(Number(value)))

/** The margins the Business Council decided (RBAC Phase 6). Finance Managers and the Finance Head record them. */
export default function MarginLimits({ onFlash }: { onFlash: (message: string) => void }) {
  const { features } = useRole()
  const canEdit = allows(features, 'admin.margin_limits:E')
  const [view, setView] = useState<MarginLimitsView | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)

  const load = async () => {
    setLoadError(null)
    try {
      setView(await apiMarginLimits())
    } catch (err) {
      setLoadError(errorText(err))
    }
  }

  useEffect(() => {
    let live = true
    apiMarginLimits().then(
      v => { if (live) setView(v) },
      err => { if (live) setLoadError(errorText(err)) },
    )
    return () => { live = false }
  }, [])

  const saved = (next: MarginLimitsView) => {
    setView(next)
    onFlash('Margin limits saved')
  }

  return (
    <div className="mx-auto max-w-[1000px] p-6">
      <div className="mb-1 flex items-center gap-2">
        <Percent size={18} aria-hidden="true" className="text-primary" />
        <h2 className="m-0 text-title font-bold text-fg">Margin Limits</h2>
      </div>
      <p className="m-0 mb-4 text-control text-fg-muted">
        The margins the Business Council decided. Quotes below these need approval before they are sent.
      </p>

      {loadError && <ErrorState message={loadError} onRetry={() => void load()} />}
      {!loadError && view === null && <LoadingState label="Loading margin limits…" />}
      {view !== null && (
        <>
          {/* Keyed so the form starts again from the new current limits after a save */}
          {canEdit && <LimitsForm key={view.current?.margin_id ?? 0} current={view.current} onSaved={saved} />}
          <div className="mb-4 rounded-card border border-info-line bg-info-bg px-3 py-2.5 text-control text-info-fg">
            Zero or negative margin always needs the Sales Head. Until limits are saved, only that rule applies.
          </div>
          <History rows={view.history} />
        </>
      )}
    </div>
  )
}

function LimitsForm({ current, onSaved }: { current: MarginLimitRow | null; onSaved: (view: MarginLimitsView) => void }) {
  const [target, setTarget] = useState(numberText(current?.target_pct))
  const [floor, setFloor] = useState(numberText(current?.floor_pct))
  const [from, setFrom] = useState(todayISO())
  const [ref, setRef] = useState('')
  const [errors, setErrors] = useState<{ target?: string; floor?: string; ref?: string }>({})
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  const save = async () => {
    const next: typeof errors = {}
    if (target.trim() === '') next.target = 'Enter the target margin.'
    if (floor.trim() === '') next.floor = 'Enter the floor.'
    if (!next.target && !next.floor && Number(floor) > Number(target)) next.floor = "The floor can't be above the target."
    if (!ref.trim()) next.ref = 'Say which decision set these limits.'
    setErrors(next)
    if (Object.keys(next).length > 0) return
    setError(null)
    setSaving(true)
    try {
      onSaved(await apiSetMarginLimits({
        target_pct: Number(target), floor_pct: Number(floor), effective_from: from || todayISO(), decision_ref: ref.trim(),
      }))
    } catch (err) {
      setError(errorText(err))
      setSaving(false)
    }
  }

  return (
    <form className={`${CARD} mb-4 flex flex-col gap-3 p-4`} onSubmit={e => { e.preventDefault(); void save() }}>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Field label="Target margin %" required error={errors.target} hint={errors.target ? undefined : 'Below this: Sales Manager approves'}>
          {ids => <NumberInput {...ids} min={0} max={1000} step="0.01" value={target} onChange={e => setTarget(e.target.value)} />}
        </Field>
        <Field label="Floor %" required error={errors.floor} hint={errors.floor ? undefined : 'Below this: Sales Head approves'}>
          {ids => <NumberInput {...ids} min={-100} max={1000} step="0.01" value={floor} onChange={e => setFloor(e.target.value)} />}
        </Field>
        <Field label="From">
          {ids => <DatePicker {...ids} value={from} onChange={setFrom} minValue={todayISO()} />}
        </Field>
        <Field label="Decision reference" required error={errors.ref}>
          {ids => <Input {...ids} maxLength={200} value={ref} onChange={e => setRef(e.target.value)} placeholder="e.g. BC minutes 2026-12-18" />}
        </Field>
      </div>
      {error && <p role="alert" className="m-0 text-control text-danger">{error}</p>}
      <div>
        <Button type="submit" variant="primary" isPending={saving}>Save</Button>
      </div>
    </form>
  )
}

function History({ rows }: { rows: MarginLimitRow[] }) {
  if (rows.length === 0) return <div className={CARD}><EmptyState title="No limits saved yet." /></div>
  return (
    <div className={`${CARD} overflow-x-auto`}>
      <table className="w-full border-collapse text-control">
        <thead>
          <tr>{['From', 'Target', 'Floor', 'Reference', 'Recorded by'].map(h => <th key={h} scope="col" className={TH}>{h}</th>)}</tr>
        </thead>
        <tbody>
          {rows.map(r => (
            <tr key={r.margin_id}>
              <td className={TD}>{fmtDay(r.effective_from)}</td>
              <td className={TD}>{pct(r.target_pct)}</td>
              <td className={TD}>{pct(r.floor_pct)}</td>
              <td className={TD}>{r.decision_ref}</td>
              <td className={TD}>{r.recorded_by_name ?? `Employee ${r.recorded_by}`}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
