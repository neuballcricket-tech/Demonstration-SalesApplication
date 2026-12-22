import { createContext, useContext } from 'react'
import type { UserRole, ActionId, Employee, PageId } from './types'
import type { Features, Level } from './lib/access'

export interface RoleContextValue {
  activeEmployee: Employee
  /** The view (labels, Workspace steps); what the user may do comes from features. */
  activeRole: UserRole
  features: Features
  can: (feature: string, level: Level) => boolean
  hasPermission: (action: ActionId) => boolean
  canAccessPage: (page: PageId) => boolean
}

export const RoleContext = createContext<RoleContextValue>(null!)
export const useRole = () => useContext(RoleContext)
