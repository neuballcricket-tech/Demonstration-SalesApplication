import { Loader2 } from 'lucide-react'
import type { RateUploadStatus } from '../../../api'
import { cn } from '../../../lib/cn'
import { Button } from '../../ui'

const BOX = 'mb-4 flex flex-col gap-2 rounded-card border border-line-soft bg-surface p-4'

interface ReadingPanelProps {
  job: RateUploadStatus
  carrierName: string
  busy?: boolean
  onRetry: () => void
  onDiscard: () => void
}

/** What the reviewer sees while the AI reads a carrier file (about 2 minutes), or why it stopped. */
export function ReadingPanel({ job, carrierName, busy = false, onRetry, onDiscard }: ReadingPanelProps) {
  const file = <p className="m-0 text-label text-fg-muted">{job.filename} · {carrierName}</p>

  if (job.status === 'failed') {
    return (
      <div role="status" className={BOX}>
        <p className="m-0 text-body font-semibold text-fg">The AI could not read this file.</p>
        {/* the server's message is whole sentences that say what to do (e.g. the AI service is out of credit) */}
        <p className="m-0 text-body text-fg">{job.error?.message ?? 'Something went wrong while reading it.'}</p>
        {file}
        <div className="flex gap-2">
          {/* a file that could not be opened fails the same way again: only a re-saved copy helps */}
          {job.error?.error !== 'file_unreadable' && <Button size="sm" disabled={busy} onClick={onRetry}>Try again</Button>}
          <Button size="sm" disabled={busy} onClick={onDiscard}>Discard</Button>
        </div>
      </div>
    )
  }

  if (job.stale) {
    return (
      <div role="status" className={BOX}>
        <p className="m-0 text-body text-fg">Reading stopped because the server restarted.</p>
        {file}
        <Button size="sm" className="self-start" disabled={busy} onClick={onRetry}>Try again</Button>
      </div>
    )
  }

  const done = job.progress.sheets_done ?? 0
  const total = job.progress.sheets_total
  return (
    <div role="status" className={BOX}>
      <p className="m-0 flex items-center gap-2 text-body font-semibold text-fg">
        <Loader2 size={16} aria-hidden="true" className="animate-spin text-primary" />
        The AI is reading your file. Please wait…
      </p>
      <p className="m-0 text-control text-fg-muted">
        {total ? `Sheet ${Math.min(done + 1, total)} of ${total}` : 'Opening the file…'} · usually about 2 minutes · you can leave this page and come back
      </p>
      <div role="progressbar" aria-label="Sheets read" aria-valuemin={0} aria-valuemax={total || undefined} aria-valuenow={total ? done : undefined}
        className="h-1.5 w-full max-w-md overflow-hidden rounded-full bg-line-soft">
        <div className={cn('h-full rounded-full bg-primary', total ? 'transition-[width] duration-500' : 'w-1/3 animate-pulse')}
          style={total ? { width: `${Math.round((done / total) * 100)}%` } : undefined} />
      </div>
      {file}
    </div>
  )
}
