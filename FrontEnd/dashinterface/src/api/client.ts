export const BASE = import.meta.env.VITE_API_BASE || '/api'

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

export async function get<T>(path: string): Promise<T> {
  const res = await fetch(`${BASE}${path}`)
  if (!res.ok) throw new Error(`GET ${path} failed: ${res.status}`)
  return res.json()
}

export async function post<T>(path: string, body: unknown): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  if (!res.ok) {
    const detail = await res.json().catch(() => null)
    console.error(`POST ${path} failed ${res.status}:`, detail)
    // Surface FastAPI validation detail in the error message
    let msg = `POST ${path} failed: ${res.status}`
    if (detail) {
      msg += ' - ' + JSON.stringify(detail)
    }
    throw new Error(msg)
  }
  return res.json()
}

export async function patch<T>(path: string, body?: unknown): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  })
  if (!res.ok) throw new Error(`PATCH ${path} failed: ${res.status}`)
  return res.json()
}

export async function del<T>(path: string): Promise<T> {
  const res = await fetch(`${BASE}${path}`, { method: 'DELETE' })
  if (!res.ok) throw new Error(`DELETE ${path} failed: ${res.status}`)
  return res.json()
}

export async function postFile<T>(path: string, file: File): Promise<T> {
  const form = new FormData()
  form.append('file', file)
  const res = await fetch(`${BASE}${path}`, {
    method: 'POST',
    // No Content-Type header - the browser sets it with the multipart boundary
    body: form,
  })
  if (!res.ok) {
    const detail = await res.json().catch(() => null)
    throw new Error(`POST ${path} failed: ${res.status}${detail ? ' - ' + JSON.stringify(detail) : ''}`)
  }
  return res.json()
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
