import type { Employee, EmployeeRecord } from '../types'
import { get, post } from './client'

// ---------------------------------------------------------------------------
// Authentication
// ---------------------------------------------------------------------------

export function apiSwitchUser(empId: number): Promise<Employee> {
  return post<Employee>(`/auth/switch-user/${empId}`, {})
}

export function apiGetEmployeesDb(): Promise<EmployeeRecord[]> {
  return get<EmployeeRecord[]>('/auth/employees')
}

/** Fetch employees from auth module, optionally filtered by department. */
export function apiGetAuthEmployees(dept?: string): Promise<EmployeeRecord[]> {
  const qs = dept ? `?dept=${encodeURIComponent(dept)}` : ''
  return get<EmployeeRecord[]>(`/auth/employees${qs}`)
}
