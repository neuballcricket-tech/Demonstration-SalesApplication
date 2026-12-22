import type { EmployeeRecord } from '../types'
import {
  fetchWithSession, get, post, setSessionBearerToken, signInSettled, throwApiError, trackSignIn,
} from './client'

export { onSignedOut, refreshSession } from './client'

// ---------------------------------------------------------------------------
// Authentication
// ---------------------------------------------------------------------------

export interface AuthOptions {
  /** Microsoft sign-in is set up on the server. */
  sso: boolean
  /** Test logins (switch-user) are allowed: AUTH_MODE=dev-bypass only. */
  dev_login: boolean
}

/** The signed-in employee as the backend sees them, with their roles and permissions. */
export interface Me {
  emp_id: number
  name: string
  desig?: string | null
  dept: string
  mail_id?: string | null
  roles: string[]                    // CL Synergy role codes, primary first
  primary_role: string | null
  features: Record<string, { level: number; scope: string }>   // level 1 view … 4 full; scope none … company
  permissions: string[]
}

interface TokenResponse {
  access_token: string
  token_type: string
  expires_in: number
}

export function apiAuthOptions(): Promise<AuthOptions> {
  return get<AuthOptions>('/auth/options')
}

/** Starts Microsoft sign-in: the browser leaves the app and comes back to /auth/callback. */
export async function apiStartSso(): Promise<void> {
  const { auth_url } = await get<{ auth_url: string }>('/auth/login')
  window.location.assign(auth_url)
}

/** Exchanges the one-time code from /auth/callback for the session (access token here, refresh cookie in the browser). */
export function apiCompleteSso(code: string): Promise<void> {
  const signIn = post<TokenResponse>('/auth/session', { code }).then(({ access_token }) => {
    setSessionBearerToken(access_token)
  })
  trackSignIn(signIn)
  return signIn
}

export function apiMe(): Promise<Me> {
  return get<Me>('/auth/me')
}

/** Ends the session on the server (best effort) and forgets the token. */
export async function apiLogout(): Promise<void> {
  try {
    await post('/auth/logout', {})
  } catch {
    // The token is dropped either way; the cookie expires on its own.
  }
  apiSignOut()
}

/**
 * Dev login: signs in to the backend as a test employee (the backend answers 404 unless AUTH_MODE=dev-bypass)
 * and keeps the returned token; the backend also sets the refresh cookie. A 404 resolves to null without an
 * error; any other failure rejects.
 */
export function apiSwitchUser(empId: number): Promise<Me | null> {
  setSessionBearerToken(undefined)
  const result = switchUser(empId)
  trackSignIn(result)
  return result
}

async function switchUser(empId: number): Promise<Me | null> {
  const path = `/auth/switch-user/${empId}`
  const res = await fetchWithSession('POST', path, {}, { timeoutMs: 15_000 })
  if (res.status === 404) return null
  if (!res.ok) await throwApiError('POST', path, res)
  const employee = await res.json() as Me & { access_token?: string }
  setSessionBearerToken(employee.access_token)
  return employee
}

/** Settles once the latest sign-in has finished. */
export function backendSignIn(): Promise<void> {
  return signInSettled()
}

/** Forgets the token locally (no server call), e.g. for a test login with no backend employee. */
export function apiSignOut(): void {
  trackSignIn(Promise.resolve())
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

