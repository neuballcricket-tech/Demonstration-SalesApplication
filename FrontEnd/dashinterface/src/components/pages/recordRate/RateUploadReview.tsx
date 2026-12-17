import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AlertCircle, AlertTriangle, Check, Info } from 'lucide-react'
import { useSearchParams } from 'react-router'
import {
  apiApproveRateUpload, apiConfirmUploadFlags, apiDiscardRateUpload, apiEditUploadRows, apiGetRateUploadReview, apiPatchUploadRow,
  apiPatchUploadSheet, apiReviewUploadRows,
  type RateUploadApproval, type RateUploadReview as Review, type ReviewVerdict, type UploadReviewRow, type UploadRowPatch, type UploadSheet,
} from '../../../api'
import type { TradeLaneRecord } from '../../../types'
import { cn } from '../../../lib/cn'
import { Button, DatePicker, ErrorState, Field, Input, LoadingState, Modal, NumberInput, Select } from '../../ui'
import { ReviewLegend } from './ReviewLegend'
import { ReviewTopBar } from './ReviewTopBar'
import {
  askedQuestions, cleanToCheckIds, containerColumns, containerKey, filterLines, finishSummary, isCurrencyChange, isSaved, isTextUpload, lineCounts, mergeRows,
  money, placeName,
  plural, routeLines, saveState, SHEET_PANEL_ID, sharedValues, sheetState, sheetTabId, shortRange, visibleLines,
  type CheckItem, type LineFilter, type Question,
} from './reviewModel'
import { RouteGrid } from './RouteGrid'
import { SavedPanel } from './SavedPanel'
import { SheetQuestions } from './SheetQuestions'
import { SheetTabs } from './SheetTabs'

const CARD = 'rounded-card border border-line-soft bg-surface p-4'
const MUTED = 'text-label text-fg-muted'
const CONTAINER_OPTIONS = ['20GP', '40GP', '40HC', '20RF', '40RF', '20OT', '40OT', '20FR', '40FR', 'TANKER'].map(v => ({ value: v, label: v }))
const LINE_LIMIT = 200      // routes drawn per sheet; the ones with an issue are drawn as well
const CHANGES_SHOWN = 10
const FILTERS: { key: LineFilter; label: string; icon?: string }[] = [
  { key: 'all', label: 'All' }, { key: 'to_check', label: 'To check' }, { key: 'issues', label: 'Issues', icon: '⚠' },
  { key: 'approved', label: 'Approved', icon: '✓' }, { key: 'rejected', label: 'Rejected or left out', icon: '✗' },
]

const CHECK_STYLE: Record<CheckItem['kind'], { icon: React.ReactNode; className: string }> = {
  fix: { icon: <AlertCircle size={14} aria-hidden="true" />, className: 'text-danger' },
  check: { icon: <AlertTriangle size={14} aria-hidden="true" />, className: 'text-warning-fg' },
  note: { icon: <Info size={14} aria-hidden="true" />, className: 'text-fg-muted' },
}

/** What to check, in plain words (the chat card's summary of pasted rates). */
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

const hasRows = (x: unknown): x is { rows: UploadReviewRow[] } =>
  typeof x === 'object' && x !== null && Array.isArray((x as { rows?: unknown }).rows)

interface RateUploadReviewProps {
  uploadId: number
  /** The carrier the rates are from, as the user knows it. */
  carrierName: string
  tradeLanes: TradeLaneRecord[]
  onFlash: (msg: string) => void
  /** Called after the upload is rejected, or when the reviewer moves on after saving. */
  onDone: () => void
}

/** Review of rates the AI read (a carrier workbook or a pasted message): sheet by sheet, ✓ or ✗ each rate, then save. */
export function RateUploadReview({ uploadId, carrierName, tradeLanes, onFlash, onDone }: RateUploadReviewProps) {
  const [review, setReview] = useState<Review | null>(null)
  const [loadError, setLoadError] = useState('')
  const [busy, setBusy] = useState(false)
  const busyRef = useRef(false)
  // The sheet open is kept in the address (?sheet=), so a reload opens the same sheet
  const [searchParams, setSearchParams] = useSearchParams()
  const selected = Number(searchParams.get('sheet')) || null
  const setSelected = (id: number) => setSearchParams(p => { const next = new URLSearchParams(p); next.set('sheet', String(id)); return next }, { replace: true })
  const [filter, setFilter] = useState<LineFilter>('all')
  const [search, setSearch] = useState('')
  const [only, setOnly] = useState<number[] | null>(null)
  const [editing, setEditing] = useState<UploadReviewRow | null>(null)
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState<RateUploadApproval | null>(null)
  const [rejectingSheet, setRejectingSheet] = useState<UploadSheet | null>(null)
  // After rejecting a sheet (or bringing it back) the button pressed is gone: the one that undoes it takes the focus
  const [focusTo, setFocusTo] = useState<'bring_back' | 'reject' | null>(null)
  const bringBackRef = useRef<HTMLButtonElement>(null)
  const rejectRef = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    const target = focusTo === 'bring_back' ? bringBackRef.current : focusTo === 'reject' ? rejectRef.current : null
    if (!target || target.disabled) return
    target.focus()
    setFocusTo(null)
  }, [focusTo, busy, review])           // the button appears with the new review and is enabled once not busy
  const [rejectingUpload, setRejectingUpload] = useState(false)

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

  const setBusyFlag = (on: boolean) => { busyRef.current = on; setBusy(on) }

  /** Runs one action at a time. Rates the server sends back are merged in place; anything else reloads the review. */
  const run = async (action: () => Promise<unknown>): Promise<boolean> => {
    if (busyRef.current) return false
    setBusyFlag(true)
    try {
      const res = await action()
      if (hasRows(res)) setReview(r => r && mergeRows(r, res.rows))
      else await load()
      return true
    } catch (e) {
      onFlash((e as Error).message)
      await load()                                     // the server may know something this copy does not
      return false
    } finally {
      setBusyFlag(false)
    }
  }

  const lines = useMemo(() => routeLines(review?.rows ?? []), [review])
  const laneOptions = useMemo(() => tradeLanes.map(t => ({ value: String(t.trln_id), label: t.trln_name })), [tradeLanes])

  if (loadError && !review) return <ErrorState message={`Could not load the review: ${loadError}`} onRetry={load} />
  if (!review) return <LoadingState label="Loading review..." />
  if (saved) return <SavedPanel carrierName={carrierName} result={saved} onAnother={onDone} />

  const sheets = [...review.sheets].sort((a, b) => a.sheet_index - b.sheet_index)
  const sheet = sheets.find(s => s.sheet_id === selected) ?? sheets[0]
  const multi = sheets.length > 1
  const approved = review.rows.filter(r => r.review_state === 'approved')

  const verdict = (rowIds: number[], v: ReviewVerdict) => run(() => apiReviewUploadRows(uploadId, rowIds, v))
  const portPick = (r: UploadReviewRow, end: 'origin' | 'destination', code: string) =>
    run(() => apiPatchUploadRow(uploadId, r.row_id, { [end]: code }))
  const selectSheet = (id: number) => { setSelected(id); setOnly(null) }

  const keep = (q: Question) => run(() => q.rowIds.length
    ? apiConfirmUploadFlags(uploadId, { row_ids: q.openIds, flag_code: q.code, flag_message: q.message })
    : apiConfirmUploadFlags(uploadId, { sheet_id: q.sheetId, flag_code: q.code, flag_message: q.message }))

  const openSave = async () => {
    if (busyRef.current) return
    setBusyFlag(true)
    try {
      const fresh = await apiGetRateUploadReview(uploadId)     // what saving does is counted on the server, on the approved rates
      setReview(fresh)
      const state = saveState(fresh)
      if (state.ok) setSaving(true)
      else onFlash(state.label)
    } catch (e) {
      onFlash((e as Error).message)
    } finally {
      setBusyFlag(false)
    }
  }

  const save = async () => {
    if (busyRef.current) return
    setBusyFlag(true)
    try {
      const res = await apiApproveRateUpload(uploadId)
      setSaving(false)
      setSaved(res)
    } catch (e) {
      onFlash((e as Error).message)
      await load()
    } finally {
      setBusyFlag(false)
    }
  }

  const rejectUpload = async () => {
    const kept = review.rows.filter(isSaved).length
    if (await run(() => apiDiscardRateUpload(uploadId))) {
      setRejectingUpload(false)
      onFlash(kept ? `Upload rejected: the ${plural(kept, 'rate')} already in the Rate List ${kept === 1 ? 'stays' : 'stay'} there`
        : 'Upload rejected: nothing from it was saved')
      onDone()
    }
  }

  const rejectSheet = async (s: UploadSheet) => {
    if (await run(() => apiPatchUploadSheet(uploadId, s.sheet_id, { skip: true }))) { setRejectingSheet(null); setFocusTo('bring_back') }
  }

  // ---- The selected sheet ------------------------------------------------------------------------
  const state = sheetState(review, sheet)
  const sheetLines = lines.filter(l => l.sheetId === sheet.sheet_id)
  const counts = lineCounts(sheetLines)
  const onlyIds = only ? new Set(only) : null
  const filtered = filterLines(sheetLines, filter, search)
    .filter(l => !onlyIds || Object.values(l.cells).flat().some(r => onlyIds.has(r.row_id)))
  const { lines: drawn, hidden } = visibleLines(filtered, 'all', LINE_LIMIT)
  const clean = cleanToCheckIds(review, sheet.sheet_id)
  const sheetRows = review.rows.filter(r => r.sheet_id === sheet.sheet_id)
  const sheetShared = sharedValues(sheetRows)
  const name = sheet.sheet_name.trim()

  const panel = state === 'failed'
    ? (
      <div className={cn(CARD, 'flex flex-col items-start gap-2 border-danger-line bg-danger-bg')}>
        <p className="m-0 text-body font-semibold text-danger">This sheet could not be read.</p>
        {sheet.flags.filter(f => f.code === 'sheet_unreadable').map((f, i) => <p key={i} className={cn(MUTED, 'm-0')}>{f.message}</p>)}
        <p className={cn(MUTED, 'm-0')}>Check it in the original file. It has to be rejected before the upload can be saved.</p>
        <Button size="sm" disabled={busy} onClick={() => void rejectSheet(sheet)}>Reject sheet</Button>
      </div>
    )
    : <>
      {state === 'rejected'
        ? (
          <div className={cn(CARD, 'flex flex-wrap items-center gap-3 bg-surface-hover')}>
            <span className="text-control text-fg">✗ You rejected this sheet. Its rates will not be saved.</span>
            <Button ref={bringBackRef} size="sm" className="ml-auto" disabled={busy}
              onClick={async () => { if (await run(() => apiPatchUploadSheet(uploadId, sheet.sheet_id, { skip: false }))) setFocusTo('reject') }}>
              Bring the sheet back
            </Button>
          </div>
        )
        : <SheetQuestions review={review} sheetId={sheet.sheet_id} busy={busy} onKeep={q => void keep(q)}
            onDates={(q, from, to) => void run(() => apiEditUploadRows(uploadId, q.rowIds, { valid_from: from, valid_to: to }))}
            onOrigin={(q, code) => void run(() => apiEditUploadRows(uploadId, q.rowIds, { origin: code }))}
            onPort={(q, code) => void run(() => apiPatchUploadRow(uploadId, q.rowIds[0], { [q.end ?? 'destination']: code }))}
            onShow={q => { setOnly(q.rowIds); setFilter('all') }} />}

      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <div role="group" aria-label="Show" className="flex flex-wrap gap-1">
            {FILTERS.map(f => (
              <Button key={f.key} size="sm" aria-pressed={filter === f.key}
                className={cn(filter === f.key && 'border-primary bg-primary text-white hover:bg-primary-hover')}
                onClick={() => setFilter(f.key)}>
                {f.icon && <span aria-hidden="true">{f.icon}</span>}{f.label} ({counts[f.key]})
              </Button>
            ))}
          </div>
          <span className="w-48">
            <Input type="search" controlSize="sm" aria-label="Search port" placeholder="Search port…" value={search}
              onChange={e => setSearch(e.target.value)} />
          </span>
          {state !== 'rejected' && (
            <span className="min-w-44">
              <Select aria-label={`Trade lane for ${name}`} controlSize="sm" placeholder="Trade lane" isDisabled={busy}
                value={sheet.tr_ln_id ? String(sheet.tr_ln_id) : ''} options={laneOptions}
                onChange={v => void run(() => apiPatchUploadSheet(uploadId, sheet.sheet_id, { tr_ln_id: Number(v) }))} />
            </span>
          )}
          <span className="ml-auto flex flex-wrap gap-2">
            {state !== 'rejected' && clean.length > 0 && (
              <Button size="sm" variant="primary" icon={<Check size={14} aria-hidden="true" />} disabled={busy}
                onClick={() => void verdict(clean, 'approve')}>
                Approve the {plural(clean.length, 'rate')} with no issues
              </Button>
            )}
            {state !== 'rejected' && <Button ref={rejectRef} size="sm" disabled={busy} onClick={() => setRejectingSheet(sheet)}>Reject sheet</Button>}
          </span>
        </div>
        <p className={cn(MUTED, 'm-0')}>
          {sheetShared.validFrom && sheetShared.validTo ? `Valid ${shortRange(sheetShared.validFrom, sheetShared.validTo)}` : 'Dates vary'}
          {' · '}{sheetShared.currency ?? 'currencies vary'} · Click a price to see where it came from or to correct it.
        </p>
        <ReviewLegend />
      </div>

      {only && (
        <div className="flex items-center gap-2 text-control text-fg">
          Showing the {plural(only.length, 'rate')} this question covers.
          <Button size="sm" variant="ghost" onClick={() => setOnly(null)}>Show all rates</Button>
        </div>
      )}
      {drawn.length > 0
        ? <RouteGrid name={name} lines={drawn} columns={containerColumns(drawn)} shared={sheetShared} busy={busy} onOpen={setEditing}
            onVerdict={state === 'rejected' ? undefined : (ids, v) => void verdict(ids, v)} onPortPick={(r, end, code) => void portPick(r, end, code)}
            asked={askedQuestions(review.rows)} />
        : <p className={cn(MUTED, 'm-0')}>{sheetLines.length ? 'No routes match.' : 'The AI found no rates on this sheet.'}</p>}
      {hidden > 0 && <p className={cn(MUTED, 'm-0')}>{hidden} more {hidden === 1 ? 'route' : 'routes'}: use the search or the filters. Routes with an issue are always shown.</p>}
    </>

  // ---- The finish dialog: what is in the Rate List, what finishing still saves, the biggest price changes ----
  const finish = finishSummary(review)
  const did = [finish.added && `${finish.added} new`, finish.updated && `${finish.updated} updated`, finish.same && `${finish.same} already the same`]
    .filter(Boolean).join(', ')
  const inList = review.rows.filter(isSaved).length
  const sheetInList = review.rows.filter(r => r.sheet_id === rejectingSheet?.sheet_id && isSaved(r)).length
  const changes = approved.filter(r => r.change_kind === 'changed' && r.prev_rate != null)
    .sort((a, b) => Math.abs(b.delta ?? 0) - Math.abs(a.delta ?? 0))
  const changeLine = (r: UploadReviewRow) => `${placeName(r.destination_text, r.destination)} ${containerKey(r)}: ` + (isCurrencyChange(r)
    ? `${money(r.rate)} ${r.currency ?? ''} (currency changed)`
    : `${money(r.prev_rate)} → ${money(r.rate)} (${(r.delta ?? 0) > 0 ? '▲' : '▼'} ${money(Math.abs(r.delta ?? 0))})`)

  return (
    <div className="flex flex-col gap-4">
      <ReviewTopBar carrierName={carrierName} review={review} busy={busy} onReject={() => setRejectingUpload(true)} onSave={() => void openSave()} />

      {multi && <SheetTabs review={review} selected={sheet.sheet_id} onSelect={selectSheet} />}
      <div className="flex flex-col gap-3" {...(multi ? { role: 'tabpanel', id: SHEET_PANEL_ID, 'aria-labelledby': sheetTabId(sheet.sheet_id) } : {})}>
        {panel}
      </div>

      {editing && (
        <EditRowModal row={editing} busy={busy} text={isTextUpload(review)} onClose={() => setEditing(null)}
          onSave={async patch => { if (await run(() => apiPatchUploadRow(uploadId, editing.row_id, patch))) setEditing(null) }} />
      )}

      <Modal isOpen={saving} onClose={() => setSaving(false)} isDismissable={!busy}
        title={`Finish the review of this ${carrierName} file?`}
        footer={<>
          <Button onClick={() => setSaving(false)} disabled={busy}>Back to review</Button>
          <Button variant="primary" isPending={busy} disabled={!saveState(review).ok} onClick={() => void save()}>Finish review</Button>
        </>}>
        <ul className="ml-4 list-disc text-control leading-relaxed text-fg">
          {finish.saved > 0 && <li>{plural(finish.saved, 'rate')} {finish.saved === 1 ? 'is' : 'are'} in the Rate List already{did ? ` (${did})` : ''}</li>}
          {finish.pending > 0 && <li>Saves {plural(finish.pending, 'approved rate')} not in the Rate List yet</li>}
          {finish.notSaved > 0 && <li>{plural(finish.notSaved, 'rate')} not saved (rejected or left out)</li>}
        </ul>
        <p className={cn(MUTED, 'm-0')}>After this, Undo is no longer offered here: change these rates in the Rate List.</p>
        {changes.length > 0 && (
          <div>
            <div className={cn(MUTED, 'mb-1')}>Biggest price changes</div>
            <ul className="flex flex-col gap-0.5 text-control text-fg">
              {changes.slice(0, CHANGES_SHOWN).map(r => <li key={r.row_id}>{changeLine(r)}</li>)}
              {changes.length > CHANGES_SHOWN && <li className={MUTED}>and {changes.length - CHANGES_SHOWN} more</li>}
            </ul>
          </div>
        )}
      </Modal>

      <Modal isOpen={rejectingSheet != null} onClose={() => setRejectingSheet(null)} isDismissable={!busy} size="sm"
        title={`Reject ${rejectingSheet?.sheet_name.trim() ?? 'sheet'}?`}
        footer={<>
          <Button onClick={() => setRejectingSheet(null)} disabled={busy}>Cancel</Button>
          <Button variant="danger" isPending={busy} onClick={() => rejectingSheet && void rejectSheet(rejectingSheet)}>Reject sheet</Button>
        </>}>
        <p className="m-0 text-body text-fg">
          Its {plural(review.rows.filter(r => r.sheet_id === rejectingSheet?.sheet_id && r.decision === 'include' && !isSaved(r)).length, 'rate')} will not be saved.
          {sheetInList > 0 && ` ${plural(sheetInList, 'rate')} of it ${sheetInList === 1 ? 'is' : 'are'} in the Rate List already and ${sheetInList === 1 ? 'stays' : 'stay'} there: Undo ${sheetInList === 1 ? 'it' : 'them'} first to take ${sheetInList === 1 ? 'it' : 'them'} out.`}
          {' '}You can bring the sheet back later.
        </p>
      </Modal>

      <Modal isOpen={rejectingUpload} onClose={() => setRejectingUpload(false)} isDismissable={!busy} size="sm" title="Reject this upload?"
        footer={<>
          <Button onClick={() => setRejectingUpload(false)} disabled={busy}>Keep reviewing</Button>
          <Button variant="danger" isPending={busy} onClick={() => void rejectUpload()}>Reject upload</Button>
        </>}>
        <p className="m-0 text-body text-fg">
          {inList
            ? `The ${plural(inList, 'rate')} you approved ${inList === 1 ? 'is' : 'are'} in the Rate List already and ${inList === 1 ? 'stays' : 'stay'} there. Undo ${inList === 1 ? 'it' : 'them'} first to take ${inList === 1 ? 'it' : 'them'} out. Nothing else from this file is saved.`
            : 'Nothing from this file will be saved.'}
        </p>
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

  const source = row.extracted.rate
  const line = source?.ref ? /\d+/.exec(source.ref)?.[0] : undefined
  return (
    <Modal isOpen onClose={onClose} isDismissable={!busy} size="md"
      title={`${placeName(row.origin_text, row.origin)} → ${placeName(row.destination_text, row.destination)} · ${containerKey(row)}`}
      footer={<>
        <Button onClick={onClose} disabled={busy}>Cancel</Button>
        <Button variant="primary" isPending={busy} disabled={isSaved(row)} onClick={save}>Save</Button>
      </>}>
      {isSaved(row) && <p className="m-0 text-body font-semibold text-fg">This rate is in the Rate List. Undo it first to change it.</p>}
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
