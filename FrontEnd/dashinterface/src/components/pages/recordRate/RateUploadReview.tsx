import { useCallback, useEffect, useMemo, useState } from 'react'
import { AlertCircle, AlertTriangle, Download, Info } from 'lucide-react'
import {
  apiApproveRateUpload, apiConfirmUploadFlags, apiDiscardRateUpload, apiGetRateUploadReview, apiPatchUploadRow,
  apiPatchUploadSheet, apiSetUploadRowsDecision, rateUploadFileUrl,
  type RateUploadReview as Review, type UploadReviewRow, type UploadRowPatch, type UploadSheet,
} from '../../../api'
import type { TradeLaneRecord } from '../../../types'
import { cn } from '../../../lib/cn'
import { Badge, Button, Checkbox, DatePicker, ErrorState, Field, Input, LoadingState, Modal, NumberInput, Select } from '../../ui'
import {
  checkItems, confirmTargets, containerColumns, containerKey, fixCount, formatDate, isCurrencyChange, money, routeLines, sharedValues, visibleLines,
  type CheckItem, type LineView,
} from './reviewModel'
import { RouteGrid } from './RouteGrid'

const CARD = 'rounded-card border border-line-soft bg-surface p-4'
const MUTED = 'text-label text-fg-muted'
const CONTAINER_OPTIONS = ['20GP', '40GP', '40HC', '20RF', '40RF', '20OT', '40OT', '20FR', '40FR', 'TANKER'].map(v => ({ value: v, label: v }))
const LINE_LIMIT = 200      // routes drawn per sheet; the ones that need a look are drawn as well
const FILTER_FROM = 20      // more routes than this: offer the All / Need a look / Left out filter
const CHANGES_SHOWN = 10

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`
const place = (text: string | null, code: string | null) => text ?? code ?? '?'
const isText = (review: Review) => review.upload.source_kind === 'text' || review.upload.filename === 'pasted-text.txt'

function Chip({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <span className="flex items-center gap-1.5 rounded-control border border-line-soft px-2.5 py-1 text-control text-fg">
      <span className="text-label font-semibold tracking-label text-fg-label uppercase">{label}</span>{' '}{children}
    </span>
  )
}

const CHECK_STYLE: Record<CheckItem['kind'], { icon: React.ReactNode; className: string }> = {
  fix: { icon: <AlertCircle size={14} aria-hidden="true" />, className: 'text-danger' },
  check: { icon: <AlertTriangle size={14} aria-hidden="true" />, className: 'text-warning-fg' },
  note: { icon: <Info size={14} aria-hidden="true" />, className: 'text-fg-muted' },
}

export function CheckList({ items }: { items: CheckItem[] }) {
  return (
    <ul className="flex flex-col gap-1">
      {items.map(item => (
        <li key={item.key} className={cn('flex items-center gap-2 text-control', CHECK_STYLE[item.kind].className)}>
          {CHECK_STYLE[item.kind].icon}<span className="text-fg">{item.text}</span>
        </li>
      ))}
    </ul>
  )
}

interface RateUploadReviewProps {
  uploadId: number
  /** The carrier the rates are from, as the user knows it. */
  carrierName: string
  tradeLanes: TradeLaneRecord[]
  onFlash: (msg: string) => void
  /** Called after the upload is saved or discarded. */
  onDone: () => void
}

/** Review of rates the AI read (a carrier workbook or a pasted message): check them, fix or leave out, then save. */
export function RateUploadReview({ uploadId, carrierName, tradeLanes, onFlash, onDone }: RateUploadReviewProps) {
  const [review, setReview] = useState<Review | null>(null)
  const [loadError, setLoadError] = useState('')
  const [busy, setBusy] = useState(false)
  const [editing, setEditing] = useState<UploadReviewRow | null>(null)
  const [saving, setSaving] = useState(false)
  const [checked, setChecked] = useState(false)
  const [view, setView] = useState<LineView>('all')

  const load = useCallback(async () => {
    try {
      setReview(await apiGetRateUploadReview(uploadId))
      setLoadError('')
    } catch (e) {
      setLoadError((e as Error).message)
    }
  }, [uploadId])

  useEffect(() => {
    let alive = true
    apiGetRateUploadReview(uploadId)
      .then(r => { if (alive) { setReview(r); setLoadError('') } })
      .catch((e: Error) => { if (alive) setLoadError(e.message) })
    return () => { alive = false }
  }, [uploadId])

  // Every action reloads the review: flags depend on the whole upload (groups, collisions, outliers)
  const run = async (action: () => Promise<unknown>, okMessage?: string) => {
    if (busy) return
    setBusy(true)
    try {
      await action()
      if (okMessage) onFlash(okMessage)
      await load()
    } catch (e) {
      onFlash((e as Error).message)
      await load()
    } finally {
      setBusy(false)
    }
  }

  const lines = useMemo(() => routeLines(review?.rows ?? []), [review])
  const shared = useMemo(() => sharedValues(review?.rows ?? []), [review])
  const laneOptions = useMemo(() => tradeLanes.map(t => ({ value: String(t.trln_id), label: t.trln_name })), [tradeLanes])

  if (loadError && !review) return <ErrorState message={`Could not load the review: ${loadError}`} onRetry={load} />
  if (!review) return <LoadingState label="Loading review..." />

  const { upload, approval_preview: preview } = review
  const checks = checkItems(review)
  const fixes = fixCount(review)
  const includedCount = review.rows.filter(r => r.decision === 'include').length
  const multiSheet = review.sheets.length > 1
  const filtering = lines.length > FILTER_FROM
  const shownView: LineView = filtering ? view : 'all'
  const lookCount = lines.filter(l => l.needsLook).length
  const outCount = lines.filter(l => l.hasLeftOut).length
  const withProblems = review.rows.filter(r => r.decision === 'include' && r.flags.some(f => f.severity === 'block')).map(r => r.row_id)
  // The dialog lists price and currency changes itself
  const dialogChecks = checks.filter(c => c.kind === 'check' && c.code !== 'price_change' && c.code !== 'currency_change')
  const changes = review.rows.filter(r => r.decision === 'include' && r.change_kind === 'changed' && r.prev_rate != null)
  const canSave = includedCount > 0 && fixes === 0 && upload.status === 'review'

  const saveLabel = includedCount === 0 ? 'No rates to save'
    : fixes > 0 ? `Fix ${plural(fixes, 'problem')} first`
    : `Save ${plural(includedCount, 'rate')} to Rate List`

  const save = async () => {
    if (busy) return
    setBusy(true)
    try {
      const { rowIds, sheetFlags } = confirmTargets(review)
      if (rowIds.length) await apiConfirmUploadFlags(uploadId, { row_ids: rowIds })
      for (const target of sheetFlags) await apiConfirmUploadFlags(uploadId, target)
      const res = await apiApproveRateUpload(uploadId)
      setSaving(false)
      onFlash(`Saved: ${res.inserted} new, ${res.updated} updated, ${res.unchanged} unchanged, ${res.trimmed} older rate(s) shortened`)
      onDone()
    } catch (e) {
      setChecked(false)                               // the rates may have changed: check again
      onFlash((e as Error).message)
      await load()
    } finally {
      setBusy(false)
    }
  }

  const laneSelect = (s: UploadSheet, label: string) => (
    <Select aria-label={label} controlSize="sm" value={s.tr_ln_id ? String(s.tr_ln_id) : ''} options={laneOptions}
      placeholder="Choose" isDisabled={busy || s.status === 'skipped'}
      onChange={v => run(() => apiPatchUploadSheet(uploadId, s.sheet_id, { tr_ln_id: Number(v) }))} />
  )

  const sheetActions = (s: UploadSheet) => {
    const rows = review.rows.filter(r => r.sheet_id === s.sheet_id)
    return <>
      {rows.some(r => r.decision === 'exclude') && (
        <Button size="sm" disabled={busy} onClick={() => run(() => apiPatchUploadSheet(uploadId, s.sheet_id, { decision: 'include' }))}>Include all</Button>
      )}
      {rows.some(r => r.decision === 'include') && (
        <Button size="sm" disabled={busy} onClick={() => run(() => apiPatchUploadSheet(uploadId, s.sheet_id, { decision: 'exclude' }))}>Leave out all</Button>
      )}
      {s.status === 'failed' && (
        <Button size="sm" aria-label={`Skip ${s.sheet_name}`} disabled={busy}
          onClick={() => run(() => apiPatchUploadSheet(uploadId, s.sheet_id, { skip: true }))}>Skip</Button>
      )}
    </>
  }

  const grid = (s: UploadSheet | undefined) => {
    const sheetLines = s ? lines.filter(l => l.sheetId === s.sheet_id) : lines
    const { lines: drawn, hidden } = visibleLines(sheetLines, shownView, LINE_LIMIT)
    const name = s?.sheet_name ?? 'this upload'
    return <>
      {drawn.length > 0 && (
        <RouteGrid name={name} lines={drawn} columns={containerColumns(drawn)} shared={shared} disabled={busy} onOpen={setEditing} />
      )}
      {hidden > 0 && (
        <div className={MUTED}>{hidden} more {hidden === 1 ? 'route' : 'routes'} on {name} not shown. Routes that need a look are always shown.</div>
      )}
    </>
  }

  const filterButton = (key: LineView, label: string) => (
    <Button key={key} size="sm" aria-pressed={shownView === key}
      className={cn(shownView === key && 'border-primary bg-primary text-white hover:bg-primary-hover')}
      onClick={() => setView(key)}>
      {label}
    </Button>
  )

  return (
    <div className="flex flex-col gap-4">
      {/* What applies to every rate */}
      <div className={cn(CARD, 'flex flex-wrap items-center gap-2.5')}>
        <span className="mr-1 text-body font-semibold text-fg">{carrierName} · Tariff rates</span>
        <Chip label="Currency">{shared.currency ?? 'varies'}</Chip>
        <Chip label="Valid">{shared.validFrom && shared.validTo ? `${formatDate(shared.validFrom)} → ${formatDate(shared.validTo)}` : 'varies'}</Chip>
        {!multiSheet && review.sheets[0] && (
          <span className="flex items-center gap-1.5">
            <span className="text-label font-semibold tracking-label text-fg-label uppercase">Trade lane</span>
            <span className="min-w-48">{laneSelect(review.sheets[0], 'Trade lane')}</span>
          </span>
        )}
        <span className="ml-auto flex items-center gap-3">
          <span className={MUTED}>{isText(review) ? 'From a pasted message' : `From ${upload.filename}`}</span>
          {!isText(review) && (
            <a href={rateUploadFileUrl(uploadId)} className="flex items-center gap-1 text-label font-semibold text-primary">
              <Download size={12} aria-hidden="true" /> Original file
            </a>
          )}
          <Button size="sm" disabled={busy} onClick={() => run(async () => { await apiDiscardRateUpload(uploadId); onDone() }, 'Upload discarded')}>
            Discard
          </Button>
        </span>
      </div>

      {/* What to check, in plain words */}
      {checks.length > 0 && (
        <div className={cn(CARD, 'flex flex-col gap-3')}>
          <CheckList items={checks} />
          {withProblems.length > 0 && (
            <Button size="sm" className="self-start" disabled={busy}
              onClick={() => run(() => apiSetUploadRowsDecision(uploadId, withProblems, 'exclude'), `${plural(withProblems.length, 'rate')} left out`)}>
              Leave out the {plural(withProblems.length, 'rate')} with problems
            </Button>
          )}
        </div>
      )}

      {(filtering || !multiSheet) && (
        <div className="flex flex-wrap items-center gap-2">
          {filtering && (
            <div role="group" aria-label="Show" className="flex flex-wrap gap-2">
              {filterButton('all', `All routes (${lines.length})`)}
              {filterButton('look', `Need a look (${lookCount})`)}
              {filterButton('out', `Left out (${outCount})`)}
            </div>
          )}
          {!multiSheet && review.sheets[0] && <span className="ml-auto flex flex-wrap gap-2">{sheetActions(review.sheets[0])}</span>}
        </div>
      )}

      {/* The rates: per sheet when the workbook has several */}
      {multiSheet
        ? review.sheets.map(s => (
            <section key={s.sheet_id} aria-labelledby={`sheet-${s.sheet_id}`} className="flex flex-col gap-2">
              <div className="flex flex-wrap items-center gap-2.5">
                <h3 id={`sheet-${s.sheet_id}`} className="text-body font-semibold text-fg">{s.sheet_name}</h3>
                {s.status === 'failed' && <Badge tone="danger">Could not be read</Badge>}
                {s.status === 'skipped' && <Badge>Skipped</Badge>}
                {s.status === 'no_rates' && <Badge>No rates found</Badge>}
                <span className="ml-auto flex flex-wrap items-center gap-2">
                  {s.status !== 'skipped' && s.status !== 'failed' && <span className="min-w-48">{laneSelect(s, `Trade lane for ${s.sheet_name}`)}</span>}
                  {sheetActions(s)}
                </span>
              </div>
              {grid(s)}
            </section>
          ))
        : grid(review.sheets[0])}

      {/* One way to finish */}
      <div className={cn(CARD, 'flex flex-wrap items-center gap-3')}>
        <span className={MUTED}>Click a price to change it or leave it out.</span>
        <Button variant="primary" className="ml-auto" disabled={busy || !canSave}
          onClick={() => { setChecked(false); setSaving(true) }}>
          {saveLabel}
        </Button>
      </div>

      {editing && (
        <EditRowModal row={editing} busy={busy} text={isText(review)} onClose={() => setEditing(null)}
          onSave={patch => run(async () => { await apiPatchUploadRow(uploadId, editing.row_id, patch); setEditing(null) }, 'Rate updated')} />
      )}

      <Modal isOpen={saving} onClose={() => setSaving(false)} title={`Save ${plural(includedCount, `${carrierName} tariff rate`)}?`} isDismissable={!busy}
        footer={<>
          <Button onClick={() => setSaving(false)} disabled={busy}>Cancel</Button>
          <Button variant="primary" isPending={busy} disabled={!checked || !canSave} onClick={save}>Save {plural(includedCount, 'rate')}</Button>
        </>}>
        <ul className="ml-4 list-disc text-control leading-relaxed text-fg">
          {preview.insert > 0 && <li>Adds {plural(preview.insert, 'rate')}</li>}
          {preview.update > 0 && <li>Updates {plural(preview.update, 'price')}</li>}
          {preview.unchanged > 0 && <li>Keeps {preview.unchanged} unchanged</li>}
          {preview.trim > 0 && <li>Ends {plural(preview.trim, 'older rate')} the day before its replacement starts</li>}
          {preview.excluded > 0 && <li>Leaves out {preview.excluded} (not saved)</li>}
        </ul>
        {changes.length > 0 && (
          <div>
            <div className={cn(MUTED, 'mb-1')}>Price changes</div>
            <ul className="flex flex-col gap-0.5 text-control text-fg">
              {changes.slice(0, CHANGES_SHOWN).map(r => (
                <li key={r.row_id}>{place(r.destination_text, r.destination)} {containerKey(r)}: {isCurrencyChange(r)
                  ? `${money(r.rate)} ${r.currency ?? ''}, ${r.flags.find(f => f.code === 'price_change')?.message ?? 'currency changed'}`
                  : `${money(r.prev_rate)} → ${money(r.rate)}`}</li>
              ))}
              {changes.length > CHANGES_SHOWN && <li className={MUTED}>and {changes.length - CHANGES_SHOWN} more</li>}
            </ul>
          </div>
        )}
        {dialogChecks.length > 0 && <CheckList items={dialogChecks} />}
        <Checkbox checked={checked} onChange={setChecked}>I've checked these against the carrier's rates</Checkbox>
      </Modal>
    </div>
  )
}

function EditRowModal({ row, busy, text, onClose, onSave }: {
  row: UploadReviewRow; busy: boolean; text: boolean; onClose: () => void; onSave: (p: UploadRowPatch) => void
}) {
  const [origin, setOrigin] = useState(row.origin ?? '')
  const [destination, setDestination] = useState(row.destination ?? '')
  const [container, setContainer] = useState(row.container_type ?? '')
  const [rate, setRate] = useState(row.rate == null ? '' : String(row.rate))
  const [currency, setCurrency] = useState(row.currency ?? 'USD')
  const [validFrom, setValidFrom] = useState(row.valid_from ?? '')
  const [validTo, setValidTo] = useState(row.valid_to ?? '')

  const save = () => {
    const patch: UploadRowPatch = {}
    if (origin.toUpperCase() !== (row.origin ?? '')) patch.origin = origin.toUpperCase()
    if (destination.toUpperCase() !== (row.destination ?? '')) patch.destination = destination.toUpperCase()
    if (container && container !== row.container_type) patch.container_type = container
    if (rate !== '' && Number(rate) !== row.rate) patch.rate = Number(rate)
    if (currency.toUpperCase() !== (row.currency ?? '')) patch.currency = currency.toUpperCase()
    if (validFrom && validFrom !== row.valid_from) patch.valid_from = validFrom
    if (validTo && validTo !== row.valid_to) patch.valid_to = validTo
    if (Object.keys(patch).length) onSave(patch)
    else onClose()
  }

  const out = row.decision === 'exclude'
  const source = row.extracted.rate
  const line = source?.ref ? /\d+/.exec(source.ref)?.[0] : undefined
  return (
    <Modal isOpen onClose={onClose} isDismissable={!busy} size="md"
      title={`${place(row.origin_text, row.origin)} → ${place(row.destination_text, row.destination)} · ${containerKey(row)}`}
      footer={<>
        <Button className="mr-auto" disabled={busy} onClick={() => onSave({ decision: out ? 'include' : 'exclude' })}>
          {out ? 'Put it back' : 'Leave this rate out'}
        </Button>
        <Button onClick={onClose} disabled={busy}>Cancel</Button>
        <Button variant="primary" isPending={busy} onClick={save}>Save</Button>
      </>}>
      {source?.ref && (
        <p className={MUTED}>
          {text && line ? `Read from line ${line} of the message.` : `Read from cell ${source.ref} (cell shows ${String(source.cell_value ?? '-')}).`}
        </p>
      )}
      {row.flags.length > 0 && (
        <ul className="flex flex-col gap-0.5 text-control text-fg">
          {row.flags.map((f, i) => <li key={`${f.code}-${i}`}>{f.message}{f.confirmed_by ? ' (checked)' : ''}</li>)}
        </ul>
      )}
      <div className="grid grid-cols-2 gap-x-4 gap-y-3">
        <Field label="Origin (UN/LOCODE)">{ids => <Input {...ids} value={origin} maxLength={5} onChange={e => setOrigin(e.target.value)} />}</Field>
        <Field label="Destination (UN/LOCODE)">{ids => <Input {...ids} value={destination} maxLength={5} onChange={e => setDestination(e.target.value)} />}</Field>
        <Field label="Container">{ids => <Select {...ids} value={container} onChange={setContainer} options={CONTAINER_OPTIONS} />}</Field>
        <Field label="Rate">{ids => <NumberInput {...ids} value={rate} min={0} onChange={e => setRate(e.target.value)} />}</Field>
        <Field label="Currency">{ids => <Input {...ids} value={currency} maxLength={3} onChange={e => setCurrency(e.target.value)} />}</Field>
        <div />
        <Field label="Valid from">{ids => <DatePicker {...ids} value={validFrom} onChange={setValidFrom} />}</Field>
        <Field label="Valid to">{ids => <DatePicker {...ids} value={validTo} onChange={setValidTo} />}</Field>
      </div>
    </Modal>
  )
}
