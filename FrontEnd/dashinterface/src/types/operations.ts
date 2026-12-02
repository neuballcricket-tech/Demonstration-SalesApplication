import type { UserRole } from './staff'

export interface KPIItem {
  label: string
  value: string
  change: string
  trend: 'up' | 'down' | 'neutral'
  color: string
  sub?: string
}

// ==================== TASKS ====================
export type TaskStatus = 'pending' | 'completed'

export interface Task {
  id: string
  customer_name: string
  task: string
  status: TaskStatus
  due_date: string
  employee_id: number
  inquiry_id?: string
}

// ==================== MISSING ITEMS (POWER FEATURE) ====================
export interface MissingItem {
  id: string
  customer_name: string
  missing_item: string
  since: string
  cutoff_date?: string
  employee_id: number
}

// ==================== ACTIVITY LOG ====================
export interface ActivityEntry {
  id: string
  timestamp: string
  actor_role: UserRole
  actor_id: number
  action: string
  ref_type: 'inquiry' | 'quote' | 'booking'
  ref_id: string
  customer_name: string
  pushed_to: UserRole
  notes: string
}

// ==================== FOLLOW-UPS LOG (fact_followups) ====================
export interface Followup {
  id: string
  inquiry_id?: string
  customer_name: string
  note: string
  employee_id: number
  created_at: string
  completion_flag: boolean
}
