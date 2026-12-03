import type { Employee, EmployeeRecord } from '../types'
import { BASE, get, setSessionBearerToken, throwApiError } from './client'

// ---------------------------------------------------------------------------
// Authentication
// ---------------------------------------------------------------------------

/**
 * Sets the backend user for the test login. The backends deployed so far have no switch-user route
 * (the new build runs as a test employee without a token), so a 404 resolves to null without an
 * error; any other failure rejects. Real sign-in replaces this (backend question 4).
 */
export async function apiSwitchUser(empId: number): Promise<Employee | null> {
  setSessionBearerToken(undefined)
  const path = `/auth/switch-user/${empId}`
  const res = await fetch(`${BASE}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: '{}',
    signal: AbortSignal.timeout(15_000),
  })
  if (res.status === 404) return null
  if (!res.ok) await throwApiError('POST', path, res)
  const employee = await res.json() as Employee & { access_token?: string; token?: string }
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
