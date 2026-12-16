export const BASE = import.meta.env.VITE_API_BASE || '/api'

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/**
 * Parse a backend error response into a user-friendly message.
 *
 * The backend sends three shapes:
 *  1. Pydantic validation (422)  - { detail: [{ loc, msg, type }, …] }
 *  2. DB constraint violation (422) - { detail: { error:"constraint_violation", constraint, message } }
 *  3. Database unavailable (503)  - { detail: { error:"database_unavailable", message } }
 */
export function formatBackendError(status: number, body: unknown): string {
  if (!body || typeof body !== 'object') return `Server error (${status})`
  const detail = (body as Record<string, unknown>).detail

  // Shape 1 - Pydantic validation: detail is an array of field errors
  if (Array.isArray(detail) && detail.length > 0) {
    const msgs = detail.map((e: Record<string, unknown>) => {
      const path = Array.isArray(e.loc) ? e.loc : []
      const loc = (path[0] === 'body' ? path.slice(1) : path).join('.')
      return loc ? `${loc}: ${e.msg}` : String(e.msg)
    })
    return `Validation error - ${msgs.join('; ')}`
  }

  // Shape 2 & 3 - object with error key
  if (detail && typeof detail === 'object' && !Array.isArray(detail)) {
    const d = detail as Record<string, unknown>
    if (d.error === 'database_unavailable') {
      return 'Database unavailable - please try again later'
    }
    if (d.error === 'constraint_violation') {
      const constraint = String(d.constraint ?? '')
      if (constraint.includes('unique')) return `Duplicate entry - this record already exists`
      return `Constraint violation - ${d.message ?? constraint}`
    }
    // Unknown object shape - use message if available
    if (typeof d.message === 'string') return d.message
  }

  // Fallback - detail is a plain string
  if (typeof detail === 'string') return detail

  return `Server error (${status})`
}

/** Shared error handler for all HTTP helpers. The error keeps the HTTP status for callers that branch on it. */
export async function throwApiError(method: string, path: string, res: Response): Promise<never> {
  const body = await res.json().catch(() => null)
  console.error(`${method} ${path} failed ${res.status}:`, body)
  throw Object.assign(new Error(formatBackendError(res.status, body)), { status: res.status })
}

/**
 * Bearer token returned by POST /auth/switch-user, kept in memory only (never in storage).
 * The app signs in this way for the test logins that map to a backend employee; the AI assistant
 * and the port calls send it when one is set.
 */
let sessionBearerToken: string | undefined

export function setSessionBearerToken(token: string | undefined): void {
  sessionBearerToken = token
}

export function getSessionBearerToken(): string | undefined {
  return sessionBearerToken
}

// Money fields the backend returns as decimal strings ("1550.00") since its 3 Dec build; the app works with numbers.
const MONEY_FIELDS = new Set([
  'rate', 'surcharge_amt', 'amt', 'final_amt', 'margin', 'cancellationfee', 'credit_limit', 'preferred_rate',
  'prev_rate', 'delta',     // rate upload review: the previous rate and the move from it
])
const DECIMAL = /^[+-]?(\d+\.?\d*|\.\d+)$/

/** The parsed body with every decimal-string money field, at any depth, turned into a number. */
function moneyToNumbers(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(moneyToNumbers)
  if (value === null || typeof value !== 'object') return value
  return Object.fromEntries(Object.entries(value).map(([key, field]) => [
    key,
    MONEY_FIELDS.has(key) && typeof field === 'string' && DECIMAL.test(field) ? Number(field) : moneyToNumbers(field),
  ]))
}

async function readJson<T>(res: Response): Promise<T> {
  return moneyToNumbers(await res.json()) as T
}

export async function get<T>(path: string, timeoutMs = 15_000, headers?: HeadersInit): Promise<T> {
  const res = await fetch(`${BASE}${path}`, { headers, signal: AbortSignal.timeout(timeoutMs) })
  if (!res.ok) await throwApiError('GET', path, res)
  return readJson<T>(res)
}

export async function post<T>(path: string, body: unknown, timeoutMs = 15_000, bearerToken?: string): Promise<T> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' }
  if (bearerToken) headers.Authorization = `Bearer ${bearerToken}`
  const res = await fetch(`${BASE}${path}`, {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(timeoutMs),
  })
  if (!res.ok) await throwApiError('POST', path, res)
  return readJson<T>(res)
}

export async function patch<T>(path: string, body?: unknown, timeoutMs = 15_000): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(timeoutMs),
  })
  if (!res.ok) await throwApiError('PATCH', path, res)
  return readJson<T>(res)
}

export async function del<T>(path: string): Promise<T> {
  const res = await fetch(`${BASE}${path}`, { method: 'DELETE' })
  if (!res.ok) await throwApiError('DELETE', path, res)
  // 204 No Content (or any empty body) has nothing to parse
  const text = await res.text()
  return (text ? moneyToNumbers(JSON.parse(text)) : undefined) as T
}

export async function postFile<T>(path: string, file: File): Promise<T> {
  const form = new FormData()
  form.append('file', file)
  const res = await fetch(`${BASE}${path}`, {
    method: 'POST',
    // No Content-Type header - the browser sets it with the multipart boundary
    body: form,
  })
  if (!res.ok) await throwApiError('POST', path, res)
  return readJson<T>(res)
}


/**
 * Employee id sent to the backend for "who did this" fields (updated_by, booked_by,
 * emp_id_*, employee_id).
 *
 * TEMPORARY: the test login accounts (ids 5-9) do not exist in the backend's employee
 * table (ids 1-7), so the logged-in user's id cannot be sent yet - it would fail the
 * foreign key. Replace this with the signed-in user's backend emp_id (from /auth/me)
 * when real sign-in is added.
 */
export const BACKEND_ACTOR_ID = 6
