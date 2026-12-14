import { useCallback, useEffect, useMemo, useState } from 'react'
import { CheckCheck, Download, Pencil } from 'lucide-react'
import {
  apiApproveRateUpload, apiConfirmUploadFlags, apiDiscardRateUpload, apiGetRateUploadReview, apiPatchUploadRow,
  apiPatchUploadSheet, apiSetUploadRowsDecision, rateUploadFileUrl,
  type RateUploadReview as Review, type UploadFlag, type UploadReviewRow, type UploadRowPatch,
} from '../../../api'
import type { TradeLaneRecord } from '../../../types'
import { cn } from '../../../lib/cn'
import { Badge, type BadgeProps, Button, DatePicker, EmptyState, ErrorState, Field, Input, LoadingState, Modal, NumberInput, Select, Tooltip } from '../../ui'

const CARD = 'mb-4 rounded-card border border-line-soft bg-surface p-4'
const SECTION_TITLE = 'mb-3 text-body font-semibold text-fg'
const TH = 'border-0 border-b border-line px-2 py-2 text-left align-bottom text-label font-semibold tracking-label text-fg-label uppercase'
const TD = 'px-2 py-2 align-top text-control'
const MUTED = 'text-label text-fg-muted'

const TONE: Record<UploadFlag['severity'], BadgeProps['tone']> = { block: 'danger', confirm: 'warning', info: 'neutral' }
const CONTAINER_OPTIONS = ['20GP', '40GP', '40HC', '20RF', '40RF', '20OT', '40OT', '20FR', '40FR', 'TANKER'].map(v => ({ value: v, label: v }))
const ROW_LIMIT = 200

type RowFilter = 'attention' | 'all' | 'excluded'

const money = (n: number | null | undefined) => (n == null ? '-' : n.toLocaleString(undefined, { maximumFractionDigits: 2 }))
const signed = (n: number) => `${n > 0 ? '+' : ''}${money(n)}`
const openFlags = (flags: UploadFlag[]) => flags.filter(f => f.severity !== 'info' && !(f.severity === 'confirm' && f.confirmed_by))

function FlagList({ flags }: { flags: UploadFlag[] }) {
  if (!flags.length) return <span className={MUTED}>-</span>
  return (
    <div className="flex flex-wrap gap-1">
      {flags.map((f, i) => (
        <Tooltip key={`${f.code}-${i}`} content={f.message}>
          <button type="button" className="rounded-control">
            <Badge tone={f.confirmed_by ? 'success' : TONE[f.severity]}>{f.code.replaceAll('_', ' ')}</Badge>
          </button>
        </Tooltip>
      ))}
    </div>
  )
}

interface RateUploadReviewProps {
  uploadId: number
  tradeLanes: TradeLaneRecord[]
  onFlash: (msg: string) => void
  /** Called after the upload is approved or discarded. */
  onDone: () => void
}

/** Review of an AI-read carrier workbook: confirm what is flagged, edit or exclude rows, then approve. */
export function RateUploadReview({ uploadId, tradeLanes, onFlash, onDone }: RateUploadReviewProps) {
  const [review, setReview] = useState<Review | null>(null)
  const [loadError, setLoadError] = useState('')
  const [busy, setBusy] = useState(false)
  const [filter, setFilter] = useState<RowFilter>('attention')
  const [editing, setEditing] = useState<UploadReviewRow | null>(null)
  const [approving, setApproving] = useState(false)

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

  const sheetName = useMemo(() => new Map(review?.sheets.map(s => [s.sheet_id, s.sheet_name]) ?? []), [review])
  const laneOptions = useMemo(() => tradeLanes.map(t => ({ value: String(t.trln_id), label: t.trln_name })), [tradeLanes])

  const rows = useMemo(() => {
    const all = review?.rows ?? []
    if (filter === 'attention') return all.filter(r => r.blocked)
    if (filter === 'excluded') return all.filter(r => r.decision === 'exclude')
    return all
  }, [review, filter])

  if (loadError && !review) return <ErrorState message={`Could not load the review: ${loadError}`} onRetry={load} />
  if (!review) return <LoadingState label="Loading review..." />

  const { upload, summary, approval_preview: preview } = review
  const groups = review.groups.filter(g => g.open > 0)
  const attention = review.rows.filter(r => r.blocked)

  const approve = () => run(async () => {
    const res = await apiApproveRateUpload(uploadId)
    setApproving(false)
    onFlash(`Approved: ${res.inserted} new, ${res.updated} updated, ${res.unchanged} unchanged, ${res.trimmed} older rate(s) shortened`)
    onDone()
  })

  return (
    <div>
      {/* Summary */}
      <div className={CARD}>
        <div className="flex flex-wrap items-start gap-3">
          <div className="min-w-0">
            <div className="truncate text-body font-semibold text-fg">{upload.filename}</div>
            <div className={MUTED}>
              {summary.rows ?? 0} rates read in {summary.ai_seconds ?? '-'}s
              {summary.file_validity ? ` - file says ${summary.file_validity[0]} to ${summary.file_validity[1]}` : ''}
            </div>
            {review.flags.length > 0 && <div className="mt-2"><FlagList flags={review.flags} /></div>}
          </div>
          <div className="ml-auto flex flex-wrap items-center gap-2">
            <a href={rateUploadFileUrl(uploadId)} className="flex items-center gap-1 text-label font-semibold text-primary">
              <Download size={12} aria-hidden="true" /> Original file
            </a>
            <Button variant="danger" disabled={busy} onClick={() => run(async () => { await apiDiscardRateUpload(uploadId); onDone() }, 'Upload discarded')}>
              Discard
            </Button>
            <Button variant="primary" disabled={busy || !review.can_approve} onClick={() => setApproving(true)}>
              Approve
            </Button>
          </div>
        </div>
        <div role="status" className="mt-3 text-control text-fg">
          {review.blockers > 0
            ? <><strong>{review.blockers} item(s) need attention</strong> before approval.</>
            : review.can_approve ? <strong>Ready to approve.</strong> : <strong>No rows are included.</strong>}
          {' '}On approval: {preview.insert} new, {preview.update} updated, {preview.unchanged} unchanged, {preview.trim} older rate(s) shortened, {preview.excluded} excluded.
        </div>
      </div>

      {/* Change groups: confirm a whole block of the same price move at once */}
      {groups.length > 0 && (
        <div className={CARD}>
          <div className={SECTION_TITLE}>Changes to confirm</div>
          <div className="flex flex-col gap-2">
            {groups.map(g => (
              <div key={g.change_group} className="flex flex-wrap items-center gap-3 rounded-control border border-line-soft px-3 py-2">
                <span className="font-semibold text-fg">{g.sheet_name}</span>
                <span className="text-control text-fg">
                  {g.kind === 'new' ? `${g.rows} new lane(s)` : g.kind === 'currency' ? `${g.rows} currency change(s)` : `${g.container_type} ${signed(g.delta ?? 0)} on ${g.rows} lane(s)`}
                </span>
                <Button size="sm" className="ml-auto" disabled={busy} icon={<CheckCheck size={12} aria-hidden="true" />}
                  onClick={() => run(() => apiConfirmUploadFlags(uploadId, { change_group: g.change_group }))}>
                  Confirm {g.open}
                </Button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Sheets */}
      <div className={CARD}>
        <div className={SECTION_TITLE}>Sheets</div>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse">
            <thead>
              <tr>{['Sheet', 'Status', 'Rows', 'Trade lane', 'Sheet flags', ''].map(h => <th key={h} className={TH}>{h}</th>)}</tr>
            </thead>
            <tbody>
              {review.sheets.map(s => {
                const toConfirm = [...new Set(review.rows.filter(r => r.sheet_id === s.sheet_id)
                  .flatMap(r => r.flags).filter(f => f.severity === 'confirm' && !f.confirmed_by).map(f => f.code)
                  .concat(s.flags.filter(f => f.severity === 'confirm' && !f.confirmed_by).map(f => f.code)))]
                  .filter(c => c !== 'price_change' && c !== 'new_lane')
                return (
                  <tr key={s.sheet_id} className="border-b border-line-soft">
                    <td className={TD}>{s.sheet_name}</td>
                    <td className={TD}><Badge tone={s.status === 'failed' ? 'danger' : s.status === 'read' ? 'success' : 'neutral'}>{s.status}</Badge></td>
                    <td className={TD}>{s.row_count}</td>
                    <td className={cn(TD, 'min-w-48')}>
                      <Select aria-label={`Trade lane for ${s.sheet_name}`} controlSize="sm" value={s.tr_ln_id ? String(s.tr_ln_id) : ''} options={laneOptions}
                        isDisabled={busy || s.status === 'skipped'} onChange={v => run(() => apiPatchUploadSheet(uploadId, s.sheet_id, { tr_ln_id: Number(v) }))} />
                    </td>
                    <td className={TD}><FlagList flags={s.flags} /></td>
                    <td className={cn(TD, 'whitespace-nowrap')}>
                      <div className="flex flex-wrap justify-end gap-1">
                        {toConfirm.map(code => (
                          <Button key={code} size="sm" disabled={busy} onClick={() => run(() => apiConfirmUploadFlags(uploadId, { sheet_id: s.sheet_id, flag_code: code }))}>
                            Confirm {code.replaceAll('_', ' ')}
                          </Button>
                        ))}
                        <Button size="sm" disabled={busy || !s.row_count} onClick={() => run(() => apiPatchUploadSheet(uploadId, s.sheet_id, { decision: 'include' }))}>Include all</Button>
                        <Button size="sm" disabled={busy || !s.row_count} onClick={() => run(() => apiPatchUploadSheet(uploadId, s.sheet_id, { decision: 'exclude' }))}>Exclude all</Button>
                        {s.status === 'failed' && <Button size="sm" disabled={busy} onClick={() => run(() => apiPatchUploadSheet(uploadId, s.sheet_id, { skip: true }))}>Skip</Button>}
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Rows */}
      <div className={CARD}>
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <div className={cn(SECTION_TITLE, 'mb-0')}>Rates</div>
          <div role="group" aria-label="Show rates" className="flex gap-1">
            {([['attention', `Needs attention (${attention.length})`], ['all', `All (${review.rows.length})`], ['excluded', 'Excluded']] as const).map(([key, label]) => (
              <Button key={key} size="sm" aria-pressed={filter === key} className={cn(filter === key && 'border-primary bg-primary text-white')} onClick={() => setFilter(key)}>
                {label}
              </Button>
            ))}
          </div>
          {attention.length > 0 && (
            <Button size="sm" className="ml-auto" disabled={busy}
              onClick={() => run(() => apiSetUploadRowsDecision(uploadId, attention.map(r => r.row_id), 'exclude'), `${attention.length} rate(s) excluded`)}>
              Exclude all needing attention
            </Button>
          )}
        </div>
        {rows.length === 0 ? (
          <EmptyState title={filter === 'attention' ? 'Nothing needs attention' : 'No rates here'} />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse">
              <thead>
                <tr>{['Sheet', 'Origin', 'Destination', 'Container', 'Rate', 'Change', 'Valid', 'Flags', ''].map(h => <th key={h} className={TH}>{h}</th>)}</tr>
              </thead>
              <tbody>
                {rows.slice(0, ROW_LIMIT).map(r => {
                  const pending = openFlags(r.flags).filter(f => f.severity === 'confirm')
                  return (
                    <tr key={r.row_id} className={cn('border-b border-line-soft', r.decision === 'exclude' && 'opacity-60')}>
                      <td className={cn(TD, MUTED)}>{sheetName.get(r.sheet_id)}</td>
                      <td className={TD}>{r.origin ?? '-'}</td>
                      <td className={TD}>
                        <div>{r.destination_text ?? '-'}</div>
                        <div className={MUTED}>{r.destination ?? 'no code'}{r.routing ? ` - ${r.routing}` : ''}</div>
                      </td>
                      <td className={TD}>{r.container_type ?? <span className="text-danger">{r.container_raw}</span>}</td>
                      <td className={cn(TD, 'font-semibold whitespace-nowrap')}>{r.rate == null ? (r.rate_raw ?? '-') : `${r.currency ?? ''} ${money(r.rate)}`}</td>
                      <td className={cn(TD, 'whitespace-nowrap')}>
                        {r.change_kind === 'changed' && r.delta != null ? <>{money(r.prev_rate)} <span className="font-semibold">{signed(r.delta)}</span></> : <span className={MUTED}>{r.change_kind ?? '-'}</span>}
                      </td>
                      <td className={cn(TD, MUTED, 'whitespace-nowrap')}>{r.valid_from ?? '?'} - {r.valid_to ?? '?'}</td>
                      <td className={cn(TD, 'max-w-80')}><FlagList flags={r.flags} /></td>
                      <td className={cn(TD, 'whitespace-nowrap')}>
                        <div className="flex justify-end gap-1">
                          {pending.length > 0 && r.decision === 'include' && (
                            <Button size="sm" disabled={busy} onClick={() => run(() => apiConfirmUploadFlags(uploadId, { row_ids: [r.row_id] }))}>Confirm</Button>
                          )}
                          <Button size="sm" disabled={busy} aria-pressed={r.decision === 'include'}
                            onClick={() => run(() => apiPatchUploadRow(uploadId, r.row_id, { decision: r.decision === 'include' ? 'exclude' : 'include' }))}>
                            {r.decision === 'include' ? 'Exclude' : 'Include'}
                          </Button>
                          <Button size="sm" variant="ghost" className="w-7 px-0" aria-label={`Edit ${r.destination_text ?? 'rate'} ${r.container_raw ?? ''}`}
                            icon={<Pencil size={12} aria-hidden="true" />} disabled={busy} onClick={() => setEditing(r)} />
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
            {rows.length > ROW_LIMIT && <div className={cn(MUTED, 'mt-2')}>Showing the first {ROW_LIMIT} of {rows.length}. Confirm or exclude some to see the rest.</div>}
          </div>
        )}
      </div>

      {editing && (
        <EditRowModal row={editing} busy={busy} onClose={() => setEditing(null)}
          onSave={patch => run(async () => { await apiPatchUploadRow(uploadId, editing.row_id, patch); setEditing(null) }, 'Rate updated')} />
      )}

      <Modal isOpen={approving} onClose={() => setApproving(false)} title="Approve these rates?" isDismissable={!busy}
        footer={<>
          <Button onClick={() => setApproving(false)} disabled={busy}>Cancel</Button>
          <Button variant="primary" isPending={busy} onClick={approve}>Approve</Button>
        </>}>
        <p className="text-control text-fg">
          {preview.insert} new rate(s) will be added and {preview.update} updated. {preview.trim} older rate(s) for the same lanes will be shortened to end
          the day before the new ones start. Nothing is deleted. {preview.excluded} excluded row(s) are not saved.
        </p>
      </Modal>
    </div>
  )
}

function EditRowModal({ row, busy, onClose, onSave }: { row: UploadReviewRow; busy: boolean; onClose: () => void; onSave: (p: UploadRowPatch) => void }) {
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
  return (
    <Modal isOpen onClose={onClose} title={`Edit ${row.destination_text ?? 'rate'} ${row.container_raw ?? ''}`} isDismissable={!busy} size="md"
      footer={<>
        <Button onClick={onClose} disabled={busy}>Cancel</Button>
        <Button variant="primary" isPending={busy} onClick={save}>Save</Button>
      </>}>
      {source?.ref && <p className={MUTED}>Read from cell {source.ref} (cell shows {String(source.cell_value ?? '-')}).</p>}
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
      <FlagList flags={row.flags} />
    </Modal>
  )
}
