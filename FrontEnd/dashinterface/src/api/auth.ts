import type { Employee, EmployeeRecord } from '../types'
import { BASE, get, setSessionBearerToken, throwApiError } from './client'

// ---------------------------------------------------------------------------
// Authentication
// ---------------------------------------------------------------------------

/**
 * Signs in to the backend as a test employee (dev only: the backend answers 404 unless ALLOW_DEV_LOGIN
 * is on) and keeps the returned token for the calls that send it. A 404 resolves to null without an
 * error; any other failure rejects. Real sign-in replaces this (backend question 4).
 */
export function apiSwitchUser(empId: number): Promise<Employee | null> {
  setSessionBearerToken(undefined)
  signedInAs = empId
  const result = switchUser(empId)
  signingIn = result
  return result
}

async function switchUser(empId: number): Promise<Employee | null> {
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

let signingIn: Promise<unknown> = Promise.resolve()
let signedInAs: number | undefined

/** Settles once the latest sign-in has finished, so a call made right after sign-in still sends the token. */
export function backendSignIn(): Promise<void> {
  return signingIn.then(() => undefined, () => undefined)
}

/** Signs in again as the same employee, as the token lasts only 15 minutes. False when nobody is signed in. */
export async function apiRenewSignIn(): Promise<boolean> {
  if (signedInAs === undefined) return false
  return (await apiSwitchUser(signedInAs).catch(() => null)) !== null
}

/** Forgets the backend token, e.g. on sign-out or for a test login with no backend employee. */
export function apiSignOut(): void {
  signingIn = Promise.resolve()
  signedInAs = undefined
  setSessionBearerToken(undefined)
}

export function apiGetEmployeesDb(): Promise<EmployeeRecord[]> {
  return get<EmployeeRecord[]>('/auth/employees')
}

/** Fetch employees from auth module, optionally filtered by department. */
export function apiGetAuthEmployees(dept?: string): Promise<EmployeeRecord[]> {
  const qs = dept ? `?dept=${encodeURIComponent(dept)}` : ''
  return get<EmployeeRecord[]>(`/auth/employees${qs}`)
}
