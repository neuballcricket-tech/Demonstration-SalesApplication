import { Download } from 'lucide-react'
import { rateUploadFileUrl, type RateUploadReview } from '../../../api'
import { Button } from '../../ui'
import { isTextUpload, progress, saveState, sharedValues, shortRange } from './reviewModel'

interface ReviewTopBarProps {
  carrierName: string
  review: RateUploadReview
  busy: boolean
  onReject: () => void
  onSave: () => void
}

/** Stays at the top while scrolling: what the upload is, how far the review is, and the two ways to finish. */
export function ReviewTopBar({ carrierName, review, busy, onReject, onSave }: ReviewTopBarProps) {
  const p = progress(review)
  const save = saveState(review)
  const shared = sharedValues(review.rows)
  const text = isTextUpload(review)
  const decided = p.approved + p.rejected
  const total = decided + p.toCheck
  return (
    // -top-7 cancels the page's py-7 padding, so rows never show above the bar while scrolling
    <div className="sticky -top-7 z-10 flex flex-col gap-2 rounded-card border border-line-soft bg-surface p-4 shadow-sm">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="text-body font-semibold text-fg">{carrierName} · Tariff</span>
        <span className="text-control text-fg-muted">{text ? 'From a pasted message' : review.upload.filename}</span>
        <span className="text-control text-fg-muted">
          {shared.validFrom && shared.validTo ? shortRange(shared.validFrom, shared.validTo) : 'dates vary'} · {shared.currency ?? 'currencies vary'}
        </span>
        {!text && (
          <a href={rateUploadFileUrl(review.upload.upload_id)} className="ml-auto flex items-center gap-1 text-label font-semibold text-primary">
            <Download size={12} aria-hidden="true" /> Download original
          </a>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <span className="text-control text-fg">
          {review.sheets.length > 1 ? `${p.sheetsDone} of ${p.sheetsTotal} sheets done · ` : ''}
          <span className="text-success">✓ {p.approved} approved{p.saved ? ` (${p.saved} in the Rate List)` : ''}</span> · <span className="text-danger">✗ {p.rejected} rejected</span>
          {p.leftOut ? <span className="text-fg-muted"> · {p.leftOut} left out by the AI</span> : null} · {p.toCheck} to check
        </span>
        <div role="progressbar" aria-label="Rates checked" aria-valuemin={0} aria-valuemax={total} aria-valuenow={decided}
          className="h-1.5 w-40 overflow-hidden rounded-full bg-line-soft">
          <div className="h-full rounded-full bg-success transition-[width] duration-300" style={{ width: `${total ? Math.round((decided / total) * 100) : 0}%` }} />
        </div>
        <span className="ml-auto flex flex-wrap gap-2">
          <Button variant="ghost" disabled={busy} onClick={onReject}>Reject upload</Button>
          <Button variant="primary" disabled={busy || !save.ok} onClick={onSave}>{save.label}</Button>
        </span>
      </div>
    </div>
  )
}
