// Shared helpers for the workspace actions: API error text and the quotation id cache.

// ---------------------------------------------------------------------------
// Module-scope cache: inq_id → quote_id
// Survives React re-renders and Workspace remounts (but not full page refresh).
// Backed by sessionStorage for page-refresh survival.
// ---------------------------------------------------------------------------
const QUOTE_CACHE_KEY = 'ws_inq_quote_map'

/** Short, user-facing text for an API error. */
export function errorText(err: unknown): string {
  return (err instanceof Error ? err.message : String(err)).slice(0, 160)
}

export function saveQuotationId(inqId: number, quoteId: number) {
  try {
    const raw = sessionStorage.getItem(QUOTE_CACHE_KEY)
    const map: Record<string, number> = raw ? JSON.parse(raw) : {}
    map[String(inqId)] = quoteId
    sessionStorage.setItem(QUOTE_CACHE_KEY, JSON.stringify(map))
  } catch { /* storage unavailable */ }
}

export function lookupQuotationId(inqId: number | undefined): number | null {
  if (!inqId) return null
  try {
    const raw = sessionStorage.getItem(QUOTE_CACHE_KEY)
    if (!raw) return null
    const map: Record<string, number> = JSON.parse(raw)
    return map[String(inqId)] ?? null
  } catch { return null }
}
