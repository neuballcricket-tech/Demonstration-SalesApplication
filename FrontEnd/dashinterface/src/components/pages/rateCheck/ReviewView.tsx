import { Button } from '../../ui'
import { cn } from '../../../lib/cn'
import { renderRateBrief } from './RateBrief'
import type { RateCheckRenderContext } from './context'

// The review screen: the rate brief and the send button.
export function renderReviewView(ctx: RateCheckRenderContext) {
  const {
    inquiry, isProcurement, setMode, skipProcurement, submitting, formNote, dest, hasManualEntries,
    hasDbSelections, hasAggregateSelections, handleSubmit, reviewAction,
  } = ctx
  return (
          <div className="flex min-w-0 flex-col gap-4">
            <div className="rounded-card border border-info-line bg-info-bg px-3.5 py-2.5 text-control text-info-fg">
              {(hasDbSelections || hasAggregateSelections)
                ? <>Review the rate brief below. Click <strong>{reviewAction.label}</strong> to send, or go back to make changes.</>
                : !isProcurement && skipProcurement
                  ? <>You chose to <strong>skip procurement escalation</strong>. The inquiry will be sent directly to Sales for quotation.</>
                  : !isProcurement
                    ? <>No rates were selected. The inquiry will be <strong>escalated to Procurement</strong> for rate sourcing.</>
                    : <>Review the rate brief below. Click <strong>Push to Sales</strong> to send, or go back to make changes.</>
              }
            </div>

            {renderRateBrief(ctx)}

            {/* CS/Sales: escalation / skip info on review */}
            {!isProcurement && !hasDbSelections && !hasAggregateSelections && (
              <div className={cn('rounded-card border p-3.5', skipProcurement ? 'border-warning-line bg-warning-bg' : 'border-info-line bg-primary-subtle')}>
                <div className={cn('mb-1 text-control font-bold', skipProcurement ? 'text-warning' : 'text-primary')}>
                  {skipProcurement ? 'Skip Procurement' : 'Escalate to Procurement'}
                </div>
                <div className="text-control text-fg-label">
                  {skipProcurement
                    ? `${inquiry.id} will be sent directly to Sales for quotation preparation without procurement sourcing.`
                    : `${inquiry.id} will be escalated to the Procurement team to source rates for ${inquiry.origin} → ${dest}.`
                  }
                </div>
              </div>
            )}

            {formNote && (
              <div className="rounded-card border border-line-soft bg-canvas px-3.5 py-2.5 text-control">
                <span className="font-semibold text-fg-label">Notes:</span>{' '}
                <span className="text-fg">{formNote}</span>
              </div>
            )}

            {/* Footer */}
            <div className="mt-1 flex justify-end gap-2 border-t border-line-soft pt-4">
              <Button onClick={() => setMode(hasManualEntries ? 'manual-entry' : 'db-select')}>Back to Edit</Button>
              <Button variant="primary" icon={reviewAction.icon} isPending={submitting} onClick={handleSubmit}>
                {reviewAction.label}
              </Button>
            </div>
          </div>
  )
}
