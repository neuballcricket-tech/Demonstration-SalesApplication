import { useState } from 'react'
import { Check, X } from 'lucide-react'
import type { AssistantAction } from '../../../api/assistant'
import { cn } from '../../../lib/cn'
import { Button } from '../../ui'
import { RateUploadPreview } from './RateUploadPreview'

/** A preview value as text: lists joined, objects as JSON, empty as a dash. */
function previewValue(value: unknown): string {
  if (value === null || value === undefined || value === '') return '-'
  if (Array.isArray(value)) return value.map(previewValue).join(', ')
  if (typeof value === 'object') return JSON.stringify(value)
  return String(value)
}

const errorText = (error: Record<string, unknown> | null): string | undefined =>
  typeof error?.message === 'string' ? error.message : typeof error?.error === 'string' ? error.error : undefined

/** What happened to the action, once it is no longer waiting for the user. */
function outcome(action: AssistantAction): { text: string; tone: 'success' | 'danger' | 'muted' } | null {
  const result = action.result ?? {}
  switch (action.status) {
    case 'proposed':
      return null
    case 'executing':
      return { text: 'Saving...', tone: 'muted' }
    case 'executed':
      if (action.tool_name === 'create_inquiry' && result.inq_id != null) return { text: `Inquiry #${result.inq_id} created.`, tone: 'success' }
      if (action.tool_name === 'create_customer' && result.cli_id != null) return { text: `Customer #${result.cli_id} added.`, tone: 'success' }
      if (action.tool_name === 'submit_rate_text' && result.inserted != null) {
        return { text: `Saved to the Rate List: ${result.inserted} new, ${result.updated} updated, ${result.unchanged} unchanged.`, tone: 'success' }
      }
      if (action.tool_name === 'submit_rate_text' && result.upload_id != null) {
        return { text: `Sent to rate review as upload #${result.upload_id}. Approve the rates in Record Rate before they are used.`, tone: 'success' }
      }
      return { text: 'Done.', tone: 'success' }
    case 'failed':
      return { text: `Not saved: ${errorText(action.error) ?? 'something went wrong'}.`, tone: 'danger' }
    case 'rejected':
      if (action.error?.error === 'superseded') return { text: 'Closed: you sent a new message before confirming. Nothing was saved.', tone: 'muted' }
      return { text: 'Rejected. Nothing was saved.', tone: 'muted' }
    case 'expired':
      return { text: 'Expired before it was confirmed. Nothing was saved.', tone: 'muted' }
  }
}

interface ActionCardProps {
  action: AssistantAction
  /** True while this card's Confirm or Reject is on its way. */
  deciding: boolean
  /** Why the last Confirm or Reject did not go through. */
  problem?: string
  onConfirm: () => void
  onReject: () => void
}

/** What the assistant wants to save, with Confirm and Reject. Nothing is saved until Confirm. */
export default function ActionCard({ action, deciding, problem, onConfirm, onReject }: ActionCardProps) {
  const { preview } = action
  const done = outcome(action)
  // Pasted rates: the card shows the rates themselves, and Confirm waits until they are read and can be saved
  const rates = action.tool_name === 'submit_rate_text' && preview.upload_id != null && action.status === 'proposed'
  const [ratesReady, setRatesReady] = useState(false)
  const field = (label: string) => previewValue(preview.fields.find(f => f.label === label)?.value)
  return (
    <section aria-label={preview.title} className="flex flex-col gap-2 rounded-card border border-line-soft bg-surface px-3.5 py-3">
      <h4 className="m-0 text-control font-bold text-fg">{preview.title}</h4>
      {rates ? (
        <RateUploadPreview uploadId={preview.upload_id!} carrierName={field('Carrier')} rateType={field('Rate type')}
          reloadKey={problem} onReadyChange={setRatesReady} />
      ) : (
        <dl className="m-0 grid grid-cols-[max-content_1fr] gap-x-3 gap-y-1 text-control">
          {preview.fields.map((f, i) => (
            <div key={i} className="contents">
              <dt className="text-fg-muted">{f.label}</dt>
              <dd className="m-0 break-words whitespace-pre-wrap text-fg">{previewValue(f.value)}</dd>
            </div>
          ))}
        </dl>
      )}
      {preview.note && <p className="m-0 text-label text-fg-muted">{preview.note}</p>}
      {problem && <p role="alert" className="m-0 text-label text-danger">{problem}</p>}
      {done ? (
        <p
          role="status"
          className={cn('m-0 text-control font-semibold', done.tone === 'success' ? 'text-success' : done.tone === 'danger' ? 'text-danger' : 'text-fg-muted')}
        >
          {done.text}
        </p>
      ) : (
        <div className="flex gap-2">
          <Button variant="primary" size="sm" icon={<Check size={12} aria-hidden="true" />} onClick={onConfirm} disabled={deciding || (rates && !ratesReady)} isPending={deciding}>
            Confirm
          </Button>
          <Button size="sm" icon={<X size={12} aria-hidden="true" />} onClick={onReject} disabled={deciding}>
            Reject
          </Button>
        </div>
      )}
    </section>
  )
}
