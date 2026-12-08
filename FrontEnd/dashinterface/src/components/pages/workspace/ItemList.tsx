import { PanelLeftClose, PanelLeftOpen, Plus } from 'lucide-react'
import { Badge, Button, ErrorState, LoadingState, Tooltip } from '../../ui'
import { cn } from '../../../lib/cn'
import { TYPE_BADGE_TONE } from './types'
import type { WorkspaceRenderContext } from './context'

// Left panel: the item list for the active step (collapsible).
export function renderItemList(ctx: WorkspaceRenderContext) {
  const {
    onGoTo, effectiveStep, filteredItems, itemGroups, setSelectedItemId, selectedItem, getItemKey, handleAction,
    leftPanelOpen, setLeftPanelOpen,
    isReleaseQueueStep, pendingConfirmationLoading, pendingConfirmationError, onRefreshPendingConfirmation,
  } = ctx
  const queueError = isReleaseQueueStep ? pendingConfirmationError : null
  return (
      <div className={cn('flex min-h-0 shrink-0 flex-col overflow-hidden border-r border-line-soft bg-surface transition-[width] duration-200', leftPanelOpen ? 'w-[344px]' : 'w-12')}>
        {leftPanelOpen ? (
          <>
        <div className="flex items-start justify-between gap-2 px-5 pt-5 pb-3.5">
          <div>
            <h1 className="m-0 text-title font-semibold text-fg">Your workspace</h1>
            <p className="m-0 mt-1 text-control text-fg-muted">
              {filteredItems.length} item{filteredItems.length !== 1 ? 's' : ''} in this step
            </p>
          </div>
          <div className="flex items-center gap-1.5">
          {(effectiveStep === 'cs-inquiry' || effectiveStep === 'adm-inquiry' || effectiveStep === 'sales-inquiry') && (
            <Tooltip content="New Inquiry">
              <Button variant="primary" className="w-8 px-0" aria-label="New Inquiry"
                icon={<Plus size={16} aria-hidden="true" />} onClick={() => onGoTo('new-inquiry')} />
            </Tooltip>
          )}
          {effectiveStep === 'proc-rates' && (
            <Tooltip content="Record Rate">
              <Button variant="primary" className="w-8 px-0" aria-label="Record Rate"
                icon={<Plus size={16} aria-hidden="true" />} onClick={() => onGoTo('record-rate')} />
            </Tooltip>
          )}
          <Tooltip content="Collapse panel">
            <Button className="w-8 px-0 text-fg-muted" aria-label="Collapse panel"
              icon={<PanelLeftClose size={14} aria-hidden="true" />} onClick={() => setLeftPanelOpen(false)} />
          </Tooltip>
          </div>
        </div>
        <div className="flex flex-1 flex-col gap-1 overflow-y-auto px-3 pb-3">
          {queueError && <ErrorState message={queueError} onRetry={() => void onRefreshPendingConfirmation()} />}
          {filteredItems.length === 0 ? (
            isReleaseQueueStep && pendingConfirmationLoading ? (
              <LoadingState label="Loading pending release orders…" />
            ) : !queueError && (
              <p className="m-0 px-2.5 py-7 text-center text-control text-fg-muted">
                Nothing in this step right now.
              </p>
            )
          ) : (
            itemGroups.map(group => (
              <div key={group.rfqRef ?? 'ungrouped'} className="flex flex-col gap-1">
                {group.rfqRef != null && (
                  <div className="mt-2.5 mb-1 rounded-control border-l-[3px] border-l-primary bg-primary-subtle px-3 py-2 text-label font-bold tracking-label text-primary uppercase">
                    RFQ-{group.rfqRef} · {group.items[0].customerName} · {group.items.length} route{group.items.length !== 1 ? 's' : ''}
                  </div>
                )}
                {group.items.map(item => {
              const key = getItemKey(item)
              const isSelected = selectedItem ? getItemKey(selectedItem) === key : false
              return (
                <button
                  type="button"
                  key={key}
                  aria-current={isSelected || undefined}
                  onClick={() => {
                    setSelectedItemId(key)
                    if (item.actionKind === 'send-kyc' || item.actionKind === 'prepare-quotation' || item.actionKind === 'customer-response' || item.actionKind === 'booking-request' || item.actionKind === 'review-booking-request' || item.actionKind === 'confirm-liner-booking' || item.actionKind === 'attach-release-order' || item.actionKind === 'release-booking' || item.actionKind === 'save-draft-bl' || item.actionKind === 'send-draft-bl' || item.actionKind === 'generate-si' || item.actionKind === 'create-hbl' || item.actionKind === 'create-bl' || item.actionKind === 'record-cutoff' || item.actionKind === 'request-si' || item.actionKind === 'submit-si' || item.actionKind === 'send-pre-advice' || item.actionKind === 'send-pre-alert' || item.actionKind === 'save-vessel-schedule' || item.actionKind === 'create-vessel-booking' || item.actionKind === 'check-rates' || item.actionKind === 'check-inttra-rates' || item.actionKind === 'send-to-customer' || item.actionKind === 'confirm-booking' || item.actionKind === 'bl-approval' || item.actionKind === 'verify-kyc' || item.actionKind === 'approve-quote' || item.actionKind === 'record-master-bl' || item.actionKind === 'create-house-bl' || item.actionKind === 'acknowledge-procurement' || item.actionKind === 'advance-workflow') {
                      handleAction(item)
                    }
                  }}
                  className={cn(
                    'flex w-full flex-col items-start rounded-card border p-3.5 text-left text-control text-fg transition-colors',
                    isSelected ? 'border-primary bg-primary-subtle' : 'border-transparent bg-transparent hover:bg-surface-hover',
                  )}
                >
                  <span className="mb-1 flex w-full items-center gap-2">
                    <span className="text-body font-bold text-fg">{item.customerName}</span>
                    {item.urgentFlag && <span role="img" aria-label="Urgent" title="Urgent" className="ml-auto size-1.5 shrink-0 rounded-full bg-danger" />}
                    {item.kycIncomplete && <span role="img" aria-label="KYC pending" title="KYC pending" className={cn('size-1.5 shrink-0 rounded-full bg-warning', !item.urgentFlag && 'ml-auto')} />}
                  </span>
                  <span className="mb-2 text-control text-fg-muted">{item.subtitle}</span>
                  <Badge tone={TYPE_BADGE_TONE[item.type]}>{item.actionLabel}</Badge>
                </button>
              )
                })}
              </div>
            ))
          )}
        </div>
          </>
        ) : (
          <div className="flex flex-col items-center gap-3 px-2 py-4">
            <Tooltip content="Expand panel" placement="right">
              <Button className="w-8 px-0 text-fg-muted" aria-label="Expand panel"
                icon={<PanelLeftOpen size={15} aria-hidden="true" />} onClick={() => setLeftPanelOpen(true)} />
            </Tooltip>
            <div className="rotate-180 text-label font-bold tracking-label whitespace-nowrap text-fg-muted [writing-mode:vertical-rl]">
              {filteredItems.length} item{filteredItems.length !== 1 ? 's' : ''}
            </div>
          </div>
        )}
      </div>
  )
}
