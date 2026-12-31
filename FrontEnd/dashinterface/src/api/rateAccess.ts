import { ACCESS_DENIED_MESSAGE, fetchWithSession, get, throwApiError } from './client'

/** A rate table, as the backend names it (modules/authz/rate_types.py RATE_TYPES). */
export type RateTypeKey =
  | 'tariff_rates' | 'contracted_rates' | 'fak_rates' | 'special_rate' | 'vessel_by_vessel_rate' | 'adhoc_rates' | 'nac'

/** A person and the rate types they may see (GET /access/rate-types/staff). */
export interface StaffRateAccess {
  emp_id: number
  name: string | null
  /** CL Synergy role code, e.g. SE */
  primary_role: string | null
  rate_types: string[]
  /** ISO time the access ends, or null for ongoing */
  valid_to: string | null
  reason: string | null
}

export interface RateAccessSet {
  rate_types: RateTypeKey[]
  reason: string
  /** ISO time in the future */
  valid_to?: string
}

/** The people the caller may set rate types for. */
export function apiListRateAccess(): Promise<StaffRateAccess[]> {
  return get<StaffRateAccess[]>('/access/rate-types/staff')
}

/** Replace a person's rate types. 403 for yourself or someone outside your department; 404 for a leaver. */
export async function apiSetRateAccess(empId: number, data: RateAccessSet): Promise<StaffRateAccess> {
  const path = `/access/rate-types/${empId}`
  const res = await fetchWithSession('PUT', path, data)
  if (res.status === 403) {
    // The server says why (your own, or not your department); other screens keep the general access message
    const body = await res.json().catch(() => null) as { detail?: { message?: string } } | null
    console.error(`PUT ${path} failed 403`)
    throw Object.assign(new Error(body?.detail?.message ?? ACCESS_DENIED_MESSAGE), { status: 403 })
  }
  if (!res.ok) await throwApiError('PUT', path, res)
  return await res.json() as StaffRateAccess
}
