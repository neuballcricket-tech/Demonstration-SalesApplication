// ==================== FREIGHTOS ====================
export type PageId =
  | 'dashboard'
  | 'chat'
  | 'workspace'
  | 'new-inquiry'
  | 'rfq-new'
  | 'record-rate'
  | 'rate-check'
  | 'inquiry-list'
  | 'rate-list'
  | 'booking-list'
  | 'quotations'
  | 'shipments'
  | 'followups'
  | 'customers'
  | 'kyc'
  | 'schedules'
  | 'tracking'
  | 'profile'
  | 'rate-access'
  | 'approvals'
  | 'margin-limits'

export const PAGE_LABELS: Record<PageId, string> = {
  dashboard: 'Dashboard',
  chat: 'Command Center',
  workspace: 'Workspace',
  'new-inquiry': 'New Inquiry',
  'rfq-new': 'New RFQ',
  'record-rate': 'Record Rate',
  'rate-check': 'Rate Check',
  'inquiry-list': 'Inquiry List',
  'rate-list': 'Rate List',
  'booking-list': 'Booking List',
  quotations: 'Quotations',
  shipments: 'Shipments',
  followups: 'Operations',
  customers: 'Customers',
  kyc: 'KYC Form',
  schedules: 'Schedules',
  tracking: 'Track & Trace',
  profile: 'Profile',
  'rate-access': 'Rate Access',
  approvals: 'Approvals',
  'margin-limits': 'Margin Limits',
}

/** Every page. Each one is a route at `/<page id>`. */
export const PAGE_IDS = Object.keys(PAGE_LABELS) as PageId[]

export const pagePath = (page: PageId) => `/${page}`
