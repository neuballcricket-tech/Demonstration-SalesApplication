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

// ---------------------------------------------------------------------------
// Session: access token in memory, refresh token in an httpOnly cookie
// ---------------------------------------------------------------------------

/** The access token from /auth/session (Microsoft sign-in) or /auth/switch-user (dev login). Memory only, never storage. */
let sessionBearerToken: string | undefined

export function setSessionBearerToken(token: string | undefined): void {
  sessionBearerToken = token
}

export function getSessionBearerToken(): string | undefined {
  return sessionBearerToken
}

export const ACCESS_DENIED_MESSAGE = "You don't have access to this. Ask your administrator if you need it."
export const SESSION_ENDED_MESSAGE = 'Your session has ended. Please sign in again.'
export const SERVER_UNREACHABLE_MESSAGE = "Can't reach the server right now. Try again in a moment."

const signedOutListeners = new Set<() => void>()

/** Called when the session cannot be renewed (the refresh cookie is gone, expired or revoked). Returns an unsubscribe. */
export function onSignedOut(listener: () => void): () => void {
  signedOutListeners.add(listener)
  return () => { signedOutListeners.delete(listener) }
}

let signInInFlight: Promise<unknown> = Promise.resolve()

/** Calls made while a sign-in is in flight wait for it, so they go out with its token. */
export function trackSignIn(signIn: Promise<unknown>): void {
  signInInFlight = signIn.catch(() => undefined)
}

export function signInSettled(): Promise<void> {
  return signInInFlight.then(() => undefined)
}

const isAuthPath = (path: string) => path.startsWith('/auth/')

async function postRefresh(): Promise<Response> {
  return fetch(`${BASE}/auth/refresh`, { method: 'POST', credentials: 'include', signal: AbortSignal.timeout(15_000) })
}

/** ok: renewed. ended: the server refused the session (sign in again). unavailable: no answer; the session may be fine. */
type RenewResult = 'ok' | 'ended' | 'unavailable'

let renewing: Promise<RenewResult> | null = null

/**
 * Renews the access token from the refresh cookie. One renewal at a time: concurrent callers share it.
 * A 409 means another tab rotated the cookie a moment ago; the browser already has the new one, so retry once.
 */
function renewSession(): Promise<RenewResult> {
  renewing ??= (async (): Promise<RenewResult> => {
    try {
      let res = await postRefresh()
      if (res.status === 409) {
        await new Promise(resolve => setTimeout(resolve, 300))
        res = await postRefresh()
      }
      if (res.status === 401) return 'ended'
      if (!res.ok) return 'unavailable'      // 5xx, a proxy error, or still 409
      const body = await res.json() as { access_token?: string }
      if (!body.access_token) return 'ended'
      setSessionBearerToken(body.access_token)
      return 'ok'
    } catch {
      return 'unavailable'                   // network error or timeout
    } finally {
      renewing = null
    }
  })()
  return renewing
}

/** True when the session was renewed. */
export async function refreshSession(): Promise<boolean> {
  return await renewSession() === 'ok'
}

interface RequestOptions {
  timeoutMs?: number
  headers?: HeadersInit
  /** The caller's own abort signal; used instead of timeoutMs. */
  signal?: AbortSignal
}

/**
 * fetch with the session: sends the Bearer token, and the cookie on /auth/ calls. On a 401 outside /auth/ it
 * renews the session once and repeats the call once; if renewal fails it signs out and throws (status 401).
 */
export async function fetchWithSession(method: string, path: string, body?: unknown, opts: RequestOptions = {}): Promise<Response> {
  const auth = isAuthPath(path)
  if (!auth) await signInSettled()
  const send = () => {
    const headers = new Headers(opts.headers)
    if (sessionBearerToken && !headers.has('Authorization')) headers.set('Authorization', `Bearer ${sessionBearerToken}`)
    const isForm = body instanceof FormData
    if (body !== undefined && !isForm) headers.set('Content-Type', 'application/json')
    return fetch(`${BASE}${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : isForm ? body : JSON.stringify(body),
      credentials: auth ? 'include' : undefined,
      signal: opts.signal ?? (opts.timeoutMs ? AbortSignal.timeout(opts.timeoutMs) : undefined),
    })
  }
  let res = await send()
  if (res.status === 401 && !auth) {
    const renewed = await renewSession()
    if (renewed === 'unavailable') {
      // The server did not answer (deploy, network, database blip): keep the session and the user's work
      throw Object.assign(new Error(SERVER_UNREACHABLE_MESSAGE), { status: 503 })
    }
    if (renewed === 'ended') {
      setSessionBearerToken(undefined)
      signedOutListeners.forEach(listener => listener())
      throw Object.assign(new Error(SESSION_ENDED_MESSAGE), { status: 401 })
    }
    res = await send()
  }
  return res
}

/** One API call: the session as in fetchWithSession, readable errors, 403 as the access message, money as numbers. */
export async function request<T>(method: string, path: string, body?: unknown, opts?: RequestOptions): Promise<T> {
  const res = await fetchWithSession(method, path, body, opts)
  if (res.status === 403) {
    console.error(`${method} ${path} failed 403`)
    // A self-approval refusal is not missing access: the person needs a colleague to approve (RBAC Phase 6)
    const detail = (await res.json().catch(() => null) as { detail?: { error?: string; message?: string } } | null)?.detail
    if (detail?.error === 'self_approval' && detail.message) {
      throw Object.assign(new Error(detail.message), { status: 403, code: 'self_approval' })
    }
    throw Object.assign(new Error(ACCESS_DENIED_MESSAGE), { status: 403 })
  }
  if (!res.ok) await throwApiError(method, path, res)
  // 204 No Content (or any empty body) has nothing to parse
  const text = await res.text()
  return (text ? moneyToNumbers(JSON.parse(text)) : undefined) as T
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

export function get<T>(path: string, timeoutMs = 15_000, headers?: HeadersInit): Promise<T> {
  return request<T>('GET', path, undefined, { timeoutMs, headers })
}

export function post<T>(path: string, body: unknown, timeoutMs = 15_000): Promise<T> {
  return request<T>('POST', path, body, { timeoutMs })
}

export function patch<T>(path: string, body?: unknown, timeoutMs = 15_000): Promise<T> {
  return request<T>('PATCH', path, body || undefined, { timeoutMs })
}

export function del<T>(path: string): Promise<T> {
  return request<T>('DELETE', path)
}

export function postFile<T>(path: string, file: File): Promise<T> {
  const form = new FormData()
  form.append('file', file)
  // No Content-Type header - the browser sets it with the multipart boundary
  return request<T>('POST', path, form)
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
