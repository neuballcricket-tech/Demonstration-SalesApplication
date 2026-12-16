import { useEffect, useMemo, useState } from 'react'
import { Loader2 } from 'lucide-react'
import {
  apiGetRateUpload, apiGetRateUploadReview, apiGetTradeLanes, apiPatchUploadSheet,
  type RateUploadReview, type RateUploadStatus,
} from '../../../api'
import type { TradeLaneRecord } from '../../../types'
import { ButtonLink, Select } from '../../ui'
import { CheckList } from '../recordRate/RateUploadReview'
import { checkItems, containerColumns, formatDate, issueCount, routeLines, sharedValues } from '../recordRate/reviewModel'
import { RouteGrid } from '../recordRate/RouteGrid'

const POLL_MS = 1000
const ROUTES_SHOWN = 30
const reading = (s: RateUploadStatus) => s.status === 'queued' || (s.status === 'processing' && !s.stale)
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`

function Chip({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <span className="flex items-center gap-1.5 rounded-control border border-line-soft px-2 py-0.5 text-control text-fg">
      <span className="text-label font-semibold tracking-label text-fg-label uppercase">{label}</span>{' '}{children}
    </span>
  )
}

interface RateUploadPreviewProps {
  uploadId: number
  carrierName: string
  rateType: string
  /** Changes when the card's Confirm failed: the rates are loaded again. */
  reloadKey?: string
  /** True once the rates are read and nothing stops them from being saved. */
  onReadyChange: (ready: boolean) => void
}

/** The rates the AI read from a pasted message, laid out as they will be saved: shared terms once, a line per route. */
export function RateUploadPreview({ uploadId, carrierName, rateType, reloadKey, onReadyChange }: RateUploadPreviewProps) {
  const [status, setStatus] = useState<RateUploadStatus | null>(null)
  const [review, setReview] = useState<RateUploadReview | null>(null)
  const [error, setError] = useState('')
  const [lanes, setLanes] = useState<TradeLaneRecord[]>([])
  const [busy, setBusy] = useState(false)

  useEffect(() => { apiGetTradeLanes().then(setLanes).catch(() => setLanes([])) }, [])

  // Poll until the AI has read the rates, then load them
  useEffect(() => {
    let alive = true
    let timer: ReturnType<typeof setTimeout> | undefined
    const check = async () => {
      try {
        const s = await apiGetRateUpload(uploadId)
        if (!alive) return
        setStatus(s)
        if (reading(s)) timer = setTimeout(check, POLL_MS)
        else if (s.status === 'review') {
          const r = await apiGetRateUploadReview(uploadId)
          if (alive) setReview(r)
        }
      } catch (e) {
        if (alive) setError((e as Error).message)
      }
    }
    void check()
    return () => { alive = false; if (timer) clearTimeout(timer) }
  }, [uploadId, reloadKey])

  const lines = useMemo(() => routeLines(review?.rows ?? []), [review])
  const shared = useMemo(() => sharedValues(review?.rows ?? []), [review])
  // The chat saves only routine checks (new route, price change); anything else is answered in the review
  const fixes = review ? issueCount(review) : 0
  const included = review?.rows.filter(r => r.decision === 'include').length ?? 0
  const ready = review != null && review.upload.status === 'review' && fixes === 0 && included > 0

  useEffect(() => { onReadyChange(ready) }, [ready, onReadyChange])

  if (error) return <p className="m-0 text-control text-danger">Could not load the rates: {error}</p>
  if (status && !reading(status) && status.status !== 'review') {
    const why = status.stale ? 'reading stopped' : (status.error?.message ?? status.status)
    return <p className="m-0 text-control text-danger">Could not read the rates: {why}</p>
  }
  if (!review) {
    return (
      <p className="m-0 flex items-center gap-2 text-control text-fg-muted">
        <Loader2 size={14} aria-hidden="true" className="animate-spin" />Reading the rates...
      </p>
    )
  }

  // Nothing in the message was read as a rate: no terms, lane or grid to show
  if (review.rows.length === 0) {
    return (
      <p className="m-0 text-control text-danger">
        No rates were found in the message. Reject this card and paste the rates again.
      </p>
    )
  }

  const sheet = review.sheets.length === 1 ? review.sheets[0] : undefined
  const drawn = lines.slice(0, ROUTES_SHOWN)
  const setLane = async (value: string) => {
    if (!sheet || busy) return
    setBusy(true)
    try {
      await apiPatchUploadSheet(uploadId, sheet.sheet_id, { tr_ln_id: Number(value) })
      setReview(await apiGetRateUploadReview(uploadId))
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex flex-col gap-2.5">
      <div className="flex flex-wrap items-center gap-2">
        <span className="mr-1 text-control font-semibold text-fg">{carrierName} · {rateType} rates</span>
        <Chip label="Currency">{shared.currency ?? 'varies'}</Chip>
        <Chip label="Valid">{shared.validFrom && shared.validTo ? `${formatDate(shared.validFrom)} → ${formatDate(shared.validTo)}` : 'varies'}</Chip>
        {sheet && (
          <span className="min-w-48">
            <Select aria-label="Trade lane" controlSize="sm" placeholder="Trade lane" isDisabled={busy}
              value={sheet.tr_ln_id ? String(sheet.tr_ln_id) : ''} onChange={v => void setLane(v)}
              options={lanes.map(t => ({ value: String(t.trln_id), label: t.trln_name }))} />
          </span>
        )}
      </div>
      {checkItems(review).length > 0 && <CheckList items={checkItems(review)} />}
      {drawn.length > 0 && (
        <RouteGrid name={sheet?.sheet_name ?? 'this message'} lines={drawn} columns={containerColumns(drawn)} shared={shared}
          disabled onOpen={() => {}} />
      )}
      {lines.length > ROUTES_SHOWN && (
        <p className="m-0 text-label text-fg-muted">{lines.length - ROUTES_SHOWN} more routes; open in Record Rate to see them all.</p>
      )}
      {(fixes > 0 || included === 0) && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-control text-danger">
            {included === 0 ? 'No rates to save.' : `${plural(fixes, 'issue')} to check in the review before saving.`}
          </span>
          <ButtonLink size="sm" to={`/record-rate?upload=${uploadId}`}>Open the review</ButtonLink>
        </div>
      )}
    </div>
  )
}
