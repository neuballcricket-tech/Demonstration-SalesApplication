import type { ActivityEntry } from '../../../types'
import type { BadgeProps } from '../../ui'

// ---------------------------------------------------------------------------
// Internal types
// ---------------------------------------------------------------------------

export type ItemType = 'inquiry' | 'booking' | 'quote' | 'customer'

export interface WorkspaceItem {
  type: ItemType
  refId: string
  customerName: string
  title: string
  subtitle: string
  urgentFlag: boolean
  createdAt: string
  previousContext: ActivityEntry | null
  actionLabel: string
  actionKind: string
  sourceData: any // eslint-disable-line @typescript-eslint/no-explicit-any
  /** Lower = more urgent. Used for cutoff-based sorting (e.g. SI reminders). */
  urgencySortKey?: number
  /** True when the client's KYC is not yet completed for this inquiry. */
  kycIncomplete?: boolean
  /** RFQ group number - present when this inquiry came from an uploaded tender. */
  rfqRef?: number
}

export const TYPE_BADGE_TONE: Record<ItemType, BadgeProps['tone']> = {
  inquiry: 'info',
  booking: 'warning',
  quote: 'orange',
  customer: 'neutral',
}
