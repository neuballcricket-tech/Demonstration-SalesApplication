import { ROLE_LABELS, ROLE_COLORS, type UserRole } from './staff'

// ==================== WORKFLOW STAGES ====================

// Stages match the backend WorkflowStage enum exactly (snake_case → kebab-case via BE_STAGE_TO_FE).
// inquiry_received / customer_check_pending are NOT backend stages - they were removed.
export type WorkflowStage =
  | 'rate-check'
  | 'procurement-request'
  | 'quotation-prep'
  | 'quotation-sent'
  | 'customer-response'
  | 'booking-request'
  | 'booking-confirmed'
  | 'release-order-received'
  | 'shipping-instructions-generated'
  | 'hbl-drafted'
  | 'mbl-drafted'
  | 'pre-advice-sent'
  | 'pre-alert-sent'
  | 'completed'

export const WORKFLOW_STAGES: { id: WorkflowStage; label: string; roles: UserRole[]; step: number; skippable?: boolean }[] = [
  { id: 'rate-check',          label: 'Rate Check',            roles: ['CS', 'Sales'],  step: 1 },
  { id: 'procurement-request', label: 'Procurement Escalation', roles: ['Procurement'], step: 2, skippable: true },
  { id: 'quotation-prep',      label: 'Quotation Prep',        roles: ['CS', 'Sales'],  step: 3 },
  { id: 'quotation-sent',      label: 'Quote Sent',            roles: ['CS', 'Sales'],  step: 4 },
  { id: 'customer-response',   label: 'Customer Response',     roles: ['CS', 'Sales'],  step: 5 },
  { id: 'booking-request',     label: 'Booking Request',       roles: ['CS', 'Sales'],  step: 6 },
  { id: 'booking-confirmed', label: 'Carrier Confirmed', roles: ['CS', 'Sales'], step: 7 },
  { id: 'release-order-received', label: 'Release Order Received', roles: ['CS', 'Sales'], step: 8 },
  { id: 'shipping-instructions-generated', label: 'Shipping Instructions Generated', roles: ['CS', 'Sales'], step: 9 },
  { id: 'hbl-drafted', label: 'HBL Drafted', roles: ['CS', 'Sales'], step: 10 },
  { id: 'mbl-drafted', label: 'MBL Drafted', roles: ['CS', 'Sales'], step: 11 },
  { id: 'pre-advice-sent', label: 'Pre-Advice Sent', roles: ['CS', 'Sales'], step: 12 },
  { id: 'pre-alert-sent', label: 'Pre-Alert Sent', roles: ['CS', 'Sales'], step: 13 },
  { id: 'completed',           label: 'Completed',             roles: ['CS', 'Sales'],  step: 14 },
]

/** Display helper - join role labels for a stage (e.g. "CS / Sales") */
export function stageRoleLabel(stage: typeof WORKFLOW_STAGES[number]): string {
  return stage.roles.map(r => ROLE_LABELS[r]).join(' / ')
}

/** Color for a stage - uses the first role's color */
export function stageRoleColor(stage: typeof WORKFLOW_STAGES[number]): string {
  return ROLE_COLORS[stage.roles[0]]
}
