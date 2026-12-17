import type { RateUploadApproval } from '../../../api'
import { pagePath } from '../../../types/pages'
import { Button, ButtonLink } from '../../ui'
import { plural } from './reviewModel'

interface SavedPanelProps {
  carrierName: string
  result: RateUploadApproval
  onAnother: () => void
}

/** Replaces the review once the rates are saved: what went into the Rate List, and where to go next. */
export function SavedPanel({ carrierName, result, onAnother }: SavedPanelProps) {
  const added = result.inserted + result.updated
  const parts = [
    `${result.inserted} new`, `${result.updated} updated`,
    result.unchanged ? `${result.unchanged} unchanged` : null,
    result.trimmed ? `${plural(result.trimmed, 'older rate')} shortened` : null,
  ].filter(Boolean).join(', ')
  return (
    <div role="status" className="flex flex-col gap-3 rounded-card border border-success-line bg-success-bg p-5">
      <p className="m-0 text-body font-semibold text-success-fg">
        {added
          ? `✓ ${plural(added, `${carrierName} rate`)} added to the Rate List (${parts})`
          : `✓ The Rate List already had these ${carrierName} rates (${parts})`}
      </p>
      <span className="flex flex-wrap gap-2">
        <ButtonLink variant="primary" to={pagePath('rate-list')}>Open Rate List</ButtonLink>
        <Button onClick={onAnother}>Upload another file</Button>
      </span>
    </div>
  )
}
