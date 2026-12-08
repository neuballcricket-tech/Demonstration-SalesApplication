import type { BadgeProps } from '../../ui'

/** One booking from the INTTRA search endpoint (INTTRA's own camelCase shape, passed through by the backend). */
export type InttraSearchRecord = Record<string, unknown>

/** The search endpoint returns either `{ results: [...], total }` or a single booking. */
export function parseInttraSearch(raw: Record<string, unknown>): { results: InttraSearchRecord[]; total: number } {
  const results = (Array.isArray(raw.results) ? raw.results : [raw]) as InttraSearchRecord[]
  const total = typeof raw.total === 'number' ? raw.total : results.length
  return { results, total }
}

/** A field as display text: '' for null, undefined, empty and non-scalar values. */
export function text(v: unknown): string {
  if (typeof v === 'string') return v
  if (typeof v === 'number' || typeof v === 'boolean') return String(v)
  return ''
}

/** A nested object field, or undefined. */
export function obj(v: unknown): Record<string, unknown> | undefined {
  return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : undefined
}

/** A list field joined with commas, or ''. */
export function joinList(v: unknown): string {
  return Array.isArray(v) ? v.map(text).filter(Boolean).join(', ') : ''
}

/** INTTRA timestamp as "26 Nov 2026 14:05"; text that is not a date is shown as it is. */
export function fmtInttraDate(v: unknown): string {
  const s = text(v)
  if (!s) return ''
  const d = new Date(s)
  if (Number.isNaN(d.getTime())) return s
  return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) + ' ' + d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })
}

/** INTTRA location as "LKCMB (Colombo), Sri Lanka". */
export function fmtInttraLocation(loc: unknown): string {
  const l = obj(loc)
  if (!l) return ''
  return `${text(l.identifierValue)}${text(l.city) ? ` (${text(l.city)})` : ''}${text(l.countryName) ? `, ${text(l.countryName)}` : ''}`
}

const STATE_TONE: Record<string, BadgeProps['tone']> = {
  Confirmed: 'success',
  Pending: 'warning',
  Rejected: 'danger',
  Cancelled: 'neutral',
}

export const inttraStateTone = (state: string): BadgeProps['tone'] => STATE_TONE[state] ?? 'info'
