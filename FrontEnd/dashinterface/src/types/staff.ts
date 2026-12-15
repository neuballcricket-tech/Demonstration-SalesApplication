import { COLOR } from '../components/ui/tokens'
import type { PageId } from './pages'

// ==================== IAM / ROLE DEFINITIONS ====================

export type UserRole = 'CS' | 'Sales' | 'Finance' | 'Procurement' | 'Admin'

export const ROLE_LABELS: Record<UserRole, string> = {
  CS:          'Customer Service',
  Sales:       'Sales Executive',
  Finance:     'Finance',
  Procurement: 'Procurement',
  Admin:       'Admin (All Access)',
}

export const ROLE_COLORS: Record<UserRole, string> = {
  CS:          COLOR.primary,
  Sales:       COLOR.primary,
  Finance:     COLOR.primary,
  Procurement: COLOR.primary,
  Admin:       COLOR.primary,
}

export const ROLE_PAGE_ACCESS: Record<UserRole, PageId[]> = {
  CS:          ['dashboard', 'chat', 'workspace', 'new-inquiry', 'rfq-new', 'inquiry-list', 'rate-list', 'booking-list', 'followups', 'customers', 'kyc', 'schedules', 'tracking', 'profile'],
  Sales:       ['dashboard', 'chat', 'workspace', 'new-inquiry', 'rfq-new', 'inquiry-list', 'rate-list', 'followups', 'customers', 'schedules', 'tracking', 'profile'],
  Finance:     ['dashboard', 'chat', 'workspace', 'customers', 'kyc', 'schedules', 'tracking', 'profile'],
  Procurement: ['dashboard', 'chat', 'workspace', 'inquiry-list', 'record-rate', 'rate-check', 'rate-list', 'booking-list', 'followups', 'schedules', 'tracking', 'profile'],
  Admin:       ['dashboard', 'chat', 'workspace', 'new-inquiry', 'rfq-new', 'record-rate', 'rate-check', 'inquiry-list', 'rate-list', 'booking-list', 'shipments', 'followups', 'customers', 'kyc', 'schedules', 'tracking', 'profile'],
}

export const ROLE_QUICK_COMMANDS: Record<UserRole, string[]> = {
  CS:          ['new-customer', 'new-inquiry', 'follow-up', 'new-task', 'lookup', 'complete', 'new-booking', 'release-booking'],
  Sales:       ['new-inquiry', 'follow-up', 'new-task', 'quote', 'lookup', 'complete'],
  Finance:     ['lookup', 'blacklist', 'credit-hold', 'change-tier'],
  Procurement: ['follow-up', 'new-task', 'lookup', 'confirm-booking'],
  Admin:       ['new-customer', 'new-inquiry', 'follow-up', 'new-task', 'quote', 'lookup', 'blacklist', 'credit-hold', 'change-tier', 'complete', 'new-booking', 'confirm-booking', 'release-booking'],
}

export type ActionId =
  | 'inquiry:create'
  | 'inquiry:complete'
  | 'inquiry:view'
  | 'followup:create'
  | 'followup:view'
  | 'task:create'
  | 'task:complete'
  | 'quote:create'
  | 'quote:approve'
  | 'quote:send'
  | 'quote:confirm'
  | 'quote:reject'
  | 'shipment:advance-leg'
  | 'shipment:record-pod'
  | 'customer:create'
  | 'customer:edit-flags'
  | 'customer:edit-tier'
  | 'kyc:send'
  | 'kyc:verify'
  | 'booking:create'
  | 'booking:confirm'
  | 'booking:release'
  | 'booking:view'

export const ROLE_ACTIONS: Record<UserRole, ActionId[]> = {
  CS: [
    'inquiry:create', 'inquiry:complete', 'inquiry:view',
    'followup:create', 'followup:view',
    'task:create', 'task:complete',
    'customer:create',
    'kyc:send',
    'quote:send',
    'booking:create', 'booking:release', 'booking:view',
  ],
  Sales: [
    'inquiry:create', 'inquiry:complete', 'inquiry:view',
    'followup:create', 'followup:view',
    'task:create', 'task:complete',
    'quote:create', 'quote:send', 'quote:confirm', 'quote:reject',
    'booking:view',
  ],
  Finance: [
    'inquiry:view', 'followup:view',
    'quote:approve', 'quote:reject',
    'customer:edit-flags', 'customer:edit-tier',
    'kyc:verify',
  ],
  Procurement: [
    'inquiry:view', 'followup:view',
    'followup:create',
    'task:create', 'task:complete',
    'booking:confirm', 'booking:view',
  ],
  Admin: [
    'inquiry:create', 'inquiry:complete', 'inquiry:view',
    'followup:create', 'followup:view',
    'task:create', 'task:complete',
    'quote:create', 'quote:approve', 'quote:send', 'quote:confirm', 'quote:reject',
    'shipment:advance-leg', 'shipment:record-pod',
    'customer:create', 'customer:edit-flags', 'customer:edit-tier',
    'kyc:send', 'kyc:verify',
    'booking:create', 'booking:confirm', 'booking:release', 'booking:view',
  ],
}

export const EMPLOYEE_ROLE_MAP: Record<number, UserRole> = {
  5: 'Procurement',
  6: 'Finance',
  7: 'CS',
  8: 'Sales',
  9: 'Admin',
}

/**
 * The backend employee each test login signs in as (POST /auth/switch-user), as the test logins' own
 * ids are not backend employees. IT-AD has none: the backend has no IT or admin employee yet, so it
 * gets no token and the AI assistant asks it to sign in.
 */
export const BACKEND_EMPLOYEE_ID: Record<number, number> = {
  5: 2, // Bob Procurement
  6: 4, // Dave Finance
  7: 3, // Carol CS
  8: 1, // Alice Sales
}

export interface Employee {
  id: number
  name: string
  role: string
}

export const EMPLOYEES: Employee[] = [
  { id: 5, name: 'procu-test',         role: 'Procurement' },
  { id: 6, name: 'fin-test',           role: 'Finance' },
  { id: 7, name: 'cs-test',            role: 'Customer Service' },
  { id: 8, name: 'sales-test',         role: 'Sales Executive' },
  { id: 9, name: 'IT-AD',              role: 'Admin (All Access)' },
]
