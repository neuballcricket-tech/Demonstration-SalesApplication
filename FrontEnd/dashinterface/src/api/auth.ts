import type { Employee, EmployeeRecord } from '../types'
import { get, post, setSessionBearerToken } from './client'

// ---------------------------------------------------------------------------
// Authentication
// ---------------------------------------------------------------------------

export async function apiSwitchUser(empId: number): Promise<Employee> {
  setSessionBearerToken(undefined)
  const employee = await post<Employee & { access_token?: string; token?: string }>(`/auth/switch-user/${empId}`, {})
  setSessionBearerToken(employee.access_token ?? employee.token)
  return employee
}

export function apiGetEmployeesDb(): Promise<EmployeeRecord[]> {
  return get<EmployeeRecord[]>('/auth/employees')
}

/** Fetch employees from auth module, optionally filtered by department. */
export function apiGetAuthEmployees(dept?: string): Promise<EmployeeRecord[]> {
  const qs = dept ? `?dept=${encodeURIComponent(dept)}` : ''
  return get<EmployeeRecord[]>(`/auth/employees${qs}`)
}
