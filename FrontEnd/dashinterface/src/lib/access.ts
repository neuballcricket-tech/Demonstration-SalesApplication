/**
 * What the signed-in user may do, from the features in /auth/me (RBAC Phase 3). The backend checks every call
 * itself; this decides what the app shows, so nobody meets a page or button that would be refused.
 *
 * A need is 'signed-in' (anyone signed in), 'hidden' (nobody) or 'feature:L|feature:L' (any one is enough),
 * written the same way as the backend's unit_tests/route_policy_expected.py. Levels: V view, E edit, A approve, F full.
 */
import type { Me } from '../api/auth'
import type { ActionId, PageId, RateSourceType } from '../types'

export type Level = 'V' | 'E' | 'A' | 'F'
export type Features = Me['features']

const RANK: Record<Level, number> = { V: 1, E: 2, A: 3, F: 4 }

export function can(features: Features, feature: string, level: Level): boolean {
  return (features[feature]?.level ?? 0) >= RANK[level]
}

export function allows(features: Features, need: string): boolean {
  if (need === 'signed-in') return true
  if (need === 'hidden') return false
  return need.split('|').some(part => {
    const [feature, level] = part.split(':')
    return can(features, feature, level as Level)
  })
}

export function hasAnyAccess(features: Features): boolean {
  return Object.values(features).some(grant => grant.level >= 1)
}

/** The rate types a person may be given, each a feature of its own (RBAC Phase 5). Everyone outside Procurement starts with none. */
export const RATE_TYPE_FEATURES = ['rate.tariff', 'rate.contracted', 'rate.fak', 'rate.special', 'rate.vbv', 'rate.adhoc', 'rate.nac'] as const
export const ANY_RATE_TYPE = RATE_TYPE_FEATURES.map(f => `${f}:V`).join('|')

/** The Rate List's types (in its own order) and the feature each needs. Ad hoc rates are not listed there. */
const SOURCE_FEATURE: [RateSourceType, string][] = [
  ['Contracted', 'rate.contracted'], ['FAK', 'rate.fak'], ['Spot', 'rate.vbv'], ['Tariff Rate', 'rate.tariff'], ['NAC', 'rate.nac'],
  ['Special', 'rate.special'], ['Adhoc', 'rate.adhoc'],
]

/** The Rate List types the person may see. */
export function rateSourcesFor(features: Features): RateSourceType[] {
  return SOURCE_FEATURE.filter(([, feature]) => can(features, feature, 'V')).map(([source]) => source)
}

/** Those who may decide a quote's margin approval (a Sales Manager for their team, the Sales Head for anyone). */
export const DECIDE_QUOTES = 'quotation.approve_below_margin:A|quotation.approve_low_margin:A'

export const PAGE_NEEDS: Record<PageId, string> = {
  dashboard: 'signed-in', workspace: 'signed-in', profile: 'signed-in',
  chat: 'rate.assistant:V', 'new-inquiry': 'inquiry.capture:E', 'rfq-new': 'inquiry.capture:E',
  'record-rate': 'rate.manage:E', 'rate-check': 'rate.spot:V', 'inquiry-list': 'inquiry.view:V',
  // rate.contract keeps the page for those still waiting for rate types: they see how to ask for them
  'rate-list': `rate.contract:V|${ANY_RATE_TYPE}`, 'rate-access': 'admin.rate_access:E',
  // RBAC Phase 6: those who send quotes see their requests; those who approve margins see what waits for them
  approvals: `quotation.send:E|${DECIDE_QUOTES}`, 'margin-limits': 'admin.margin_limits:V',
  'booking-list': 'booking.procurement_review:E|release_order.send:E', followups: 'inquiry.view:V',
  customers: 'customer.profile:V', kyc: 'customer.kyc_submit:V', schedules: 'tracking.view:V', tracking: 'tracking.view:V',
  quotations: 'hidden', shipments: 'hidden',   // unfinished pages: no role reaches them today either
}

/** What each start-up list needs: a list the user may not see is skipped (left empty), not reported as failed. */
export const LOAD_NEEDS = {
  clients: 'customer.profile:V', liners: 'signed-in', bookings: 'job.view:V', inquiries: 'inquiry.view:V',
  kycPending: 'customer.kyc_submit:V', kycRequests: 'customer.kyc_submit:V', hsCodes: 'signed-in', packageTypes: 'signed-in',
  completedRateRequests: 'inquiry.view:V', unsentQuotations: 'quotation.history:V', sentQuotations: 'quotation.history:V',
  acceptedQuotations: 'quotation.history:V',
} as const

/** The pages the side menu offers, in order, to those who may open them. */
export const NAV_PAGES: PageId[] = ['chat', 'workspace', 'inquiry-list', 'rfq-new', 'rate-list', 'booking-list', 'customers', 'approvals', 'margin-limits', 'schedules', 'tracking', 'rate-access']

export const ACTION_NEEDS: Record<ActionId, string> = {
  'inquiry:create': 'inquiry.capture:E', 'inquiry:complete': 'inquiry.capture:E', 'inquiry:view': 'inquiry.view:V',
  'followup:create': 'inquiry.view:V', 'followup:view': 'inquiry.view:V', 'task:create': 'inquiry.view:V', 'task:complete': 'inquiry.view:V',
  'quote:create': 'quotation.create:E', 'quote:approve': 'quotation.approve_below_margin:A', 'quote:send': 'quotation.send:E',
  'quote:confirm': 'quotation.send:E', 'quote:reject': 'quotation.send:E',
  'shipment:advance-leg': 'tracking.manual:E', 'shipment:record-pod': 'tracking.manual:E',
  'customer:create': 'customer.request:E', 'customer:edit-flags': 'customer.credit:A', 'customer:edit-tier': 'customer.credit:A',
  'customer:assign-sales': 'customer.assign_sales:A', 'customer:assign-cs': 'customer.assign_cs:E',
  'kyc:send': 'customer.kyc_submit:E', 'kyc:verify': 'customer.kyc_approve:A',
  'booking:create': 'booking.convert:E', 'booking:confirm': 'booking.procurement_review:E', 'booking:release': 'release_order.send:E',
  'booking:view': 'job.view:V',
}

/** Quick commands (the Command Center's slash commands) and what each needs. */
export const COMMAND_NEEDS: Record<string, string> = {
  'new-customer': 'customer.request:E', 'new-inquiry': 'inquiry.capture:E', 'follow-up': 'inquiry.view:V', 'new-task': 'inquiry.view:V',
  quote: 'quotation.create:E', lookup: 'customer.profile:V', blacklist: 'customer.credit:A', 'credit-hold': 'customer.credit:A',
  'change-tier': 'customer.credit:A', complete: 'inquiry.capture:E', 'new-booking': 'booking.convert:E',
  'confirm-booking': 'booking.procurement_review:E', 'release-booking': 'release_order.send:E',
}
