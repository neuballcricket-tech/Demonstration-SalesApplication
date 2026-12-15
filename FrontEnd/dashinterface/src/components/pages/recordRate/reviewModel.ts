/**
 * The rate review as people read it: what every rate shares, one line per route with containers as columns,
 * what to check in plain words, and what Save confirms. Pure functions over the review API response.
 */
import type { RateUploadReview, UploadFlag, UploadReviewRow } from '../../../api'

export const CONTAINER_ORDER = ['20GP', '40GP', '40HC', '45HC', '20RF', '40RF', '20OT', '40OT', '20FR', '40FR', 'TANKER']

const included = (rows: UploadReviewRow[]) => rows.filter(r => r.decision === 'include')
const isOpenCheck = (f: UploadFlag) => f.severity === 'confirm' && !f.confirmed_by
/** Checks every new route or changed price carries; the grid shows them as "new" / "▲ 80" already. */
const ROUTINE = new Set(['new_lane', 'price_change'])

/** The price moved to another currency (the differ marks it as a price change in its own group). */
export const isCurrencyChange = (r: UploadReviewRow) => r.change_group?.endsWith('|currency') ?? false

/** What to show on the rate itself: its problems, and the checks that are not routine. Nothing for a rate left out. */
export const attention = (r: UploadReviewRow): UploadFlag[] =>
  r.decision === 'include' ? r.flags.filter(f => f.severity === 'block' || (isOpenCheck(f) && !ROUTINE.has(f.code))) : []
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`

// ---- What every rate shares -------------------------------------------------------------------

/** A value every included rate has; null when they differ (or there is none). */
export interface Shared { currency: string | null; validFrom: string | null; validTo: string | null }

export function sharedValues(rows: UploadReviewRow[]): Shared {
  const base = included(rows).length ? included(rows) : rows
  const same = <T,>(pick: (r: UploadReviewRow) => T | null): T | null => {
    const values = new Set(base.map(pick))
    return values.size === 1 ? [...values][0] : null
  }
  return { currency: same(r => r.currency), validFrom: same(r => r.valid_from), validTo: same(r => r.valid_to) }
}

/** 1950 -> '1,950' (the same in every locale, like the rest of the review). */
export const money = (n: number | null | undefined) =>
  n == null ? '-' : n.toLocaleString('en-US', { maximumFractionDigits: 2 })

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

/** '2026-12-14' -> '14 Dec 2026' (no time zone involved). */
export function formatDate(iso: string | null): string {
  const m = iso ? /^(\d{4})-(\d{2})-(\d{2})/.exec(iso) : null
  return m ? `${Number(m[3])} ${MONTHS[Number(m[2]) - 1]} ${m[1]}` : '?'
}

/** What this rate has that the shared values do not cover, as short labels. */
export function differences(r: UploadReviewRow, shared: Shared): string[] {
  const out: string[] = []
  if (r.valid_from !== shared.validFrom || r.valid_to !== shared.validTo) out.push(`${formatDate(r.valid_from)} → ${formatDate(r.valid_to)}`)
  if (r.currency && r.currency !== shared.currency) out.push(r.currency)
  return out
}

// ---- One line per route ------------------------------------------------------------------------

export interface RouteLine {
  key: string
  sheetId: number
  origin: string | null
  originText: string | null
  destination: string | null
  destinationText: string | null
  /** What sets this route apart from another between the same ports: routing, inland place, cargo, vessel. */
  via: string | null
  /** Container column -> the rates in it (several when dates differ). */
  cells: Record<string, UploadReviewRow[]>
  /** An included rate on this route has a problem or a check that is not routine. */
  needsLook: boolean
  /** A rate on this route is left out. */
  hasLeftOut: boolean
}

export const containerKey = (r: UploadReviewRow) => r.container_type ?? r.container_raw ?? '?'

export function routeLines(rows: UploadReviewRow[]): RouteLine[] {
  const lines = new Map<string, RouteLine>()
  for (const r of rows) {
    const via = [r.routing, r.dest_place && `inland ${r.dest_place}`, r.cargo_type && r.cargo_type !== 'dry' && r.cargo_type,
      r.vessel && `vessel ${r.vessel}`].filter(Boolean).join(' · ') || null
    const key = [r.sheet_id, r.origin ?? r.origin_text, r.destination ?? r.destination_text, via].join('|')
    let line = lines.get(key)
    if (!line) {
      line = { key, sheetId: r.sheet_id, origin: r.origin, originText: r.origin_text, destination: r.destination,
        destinationText: r.destination_text, via, cells: {}, needsLook: false, hasLeftOut: false }
      lines.set(key, line)
    }
    ;(line.cells[containerKey(r)] ??= []).push(r)
    line.needsLook ||= attention(r).length > 0
    line.hasLeftOut ||= r.decision === 'exclude'
  }
  return [...lines.values()]
}

export type LineView = 'all' | 'look' | 'out'

/** The routes to draw. 'all' draws the first `limit`, plus every route that needs a look wherever it is. */
export function visibleLines(lines: RouteLine[], view: LineView, limit: number): { lines: RouteLine[]; hidden: number } {
  if (view === 'look') return { lines: lines.filter(l => l.needsLook), hidden: 0 }
  if (view === 'out') return { lines: lines.filter(l => l.hasLeftOut), hidden: 0 }
  let room = limit
  const shown = lines.filter(l => l.needsLook || room-- > 0)
  return { lines: shown, hidden: lines.length - shown.length }
}

export function containerColumns(lines: RouteLine[]): string[] {
  const keys = new Set(lines.flatMap(l => Object.keys(l.cells)))
  const known = CONTAINER_ORDER.filter(c => keys.has(c))
  const other = [...keys].filter(c => !CONTAINER_ORDER.includes(c)).sort()
  return [...known, ...other]
}

// ---- What to check -----------------------------------------------------------------------------

export type CheckKind = 'fix' | 'check' | 'note'
export interface CheckItem { key: string; kind: CheckKind; code: string; text: string; count: number }

const KIND_ORDER: CheckKind[] = ['fix', 'check', 'note']

/** General words for a check on several rates (each rate's own message is specific to it). */
const LABELS: Record<string, string> = {
  cell_mismatch: 'Value does not match the source', rate_not_numeric: 'No numeric rate', port_unresolved: 'Port not found',
  equipment_unsupported: 'Container type not supported', validity_missing: 'No validity dates',
  addon_unresolved: 'Add-on rate without a usable base rate', db_key_collision: 'Same route, container and dates twice',
  overlap_within_upload: 'Overlapping dates for the same route', overlap_cannot_supersede: 'An existing rate starts inside these dates',
  same_origin_destination: 'Origin and destination are the same port',
  price_breaks_pattern: 'Price moved differently from the rest', validity_conflict: 'Validity sources disagree',
  validity_unverified: 'Validity could not be checked against the source', ref_alignment: 'Rate not lined up with its route or container',
  unreferenced_value: 'Value without a source reference', origin_assumed: 'Origin not stated; assumed from the rest',
  hidden_row: 'Hidden row', filtered_row: 'Row hidden by a filter', vessel_specific: 'Rate only for named vessels',
  same_window_exists: 'Replaces a rate with the same start date', derived_rate: 'Rate computed as base + add-on',
  sheet_low_trust: 'Many values failed checks', hc_gap: '40HC and 40GP differ by 25% or more',
  inland_point: 'Inland point priced under a port code', currency_assumed: 'Currency not stated; USD assumed',
  currency_non_usd: 'Rate is not in USD', combined_equipment: 'One price covers two container types',
  baseline_from_manual: 'Compared with a rate entered by hand', edited: 'Edited by a reviewer',
  trade_lane_missing: 'Trade lane not set', multi_port_cell: 'One cell listed several ports', cargo_from_sheet_name: 'Cargo type taken from the sheet name',
}

function phrase(code: string, message: string, n: number): string {
  if (code === 'new_lane') return `${plural(n, 'new rate')}: no earlier rate on the route`
  if (code === 'price_change') return `${plural(n, 'price change')} since the last upload`
  if (code === 'currency_change') return `${plural(n, 'currency change')}: check the currency`
  return n > 1 ? `${LABELS[code] ?? message} (${n} rates)` : message
}

const kindOf = (f: UploadFlag): CheckKind | null =>
  f.severity === 'block' ? 'fix' : isOpenCheck(f) ? 'check' : f.severity === 'info' ? 'note' : null

const liveSheets = (review: RateUploadReview) => review.sheets.filter(s => s.status !== 'skipped')

/** Problems to fix, then things to check, then notes; counted per rate for rate flags. */
export function checkItems(review: RateUploadReview): CheckItem[] {
  const found = new Map<string, { key: string; kind: CheckKind; code: string; message: string; count: number; merge: boolean }>()
  const add = (f: UploadFlag, code: string, where: string, message: string, merge: boolean) => {
    const kind = kindOf(f)
    if (!kind) return
    const key = `${kind}|${code}|${where}`
    const item = found.get(key)
    if (item) item.count += 1
    else found.set(key, { key, kind, code, message, count: 1, merge })
  }
  for (const r of included(review.rows)) {
    const seen = new Set<string>()                    // a rate counts once per kind of flag
    for (const f of r.flags) {
      const code = f.code === 'price_change' && isCurrencyChange(r) ? 'currency_change' : f.code
      if (!seen.has(code)) { seen.add(code); add(f, code, 'rates', f.message, true) }
    }
  }
  // Sheet warnings stay with their sheet, named when there are several
  const named = review.sheets.length > 1
  for (const s of liveSheets(review)) {
    for (const f of s.flags) add(f, f.code, `sheet ${s.sheet_id}`, named ? `${s.sheet_name}: ${f.message}` : f.message, false)
  }
  review.flags.forEach((f, i) => add(f, f.code, `upload ${i}`, f.message, false))
  return [...found.values()]
    .sort((a, b) => KIND_ORDER.indexOf(a.kind) - KIND_ORDER.indexOf(b.kind))
    .map(({ key, kind, code, message, count, merge }) => ({ key, kind, code, text: merge ? phrase(code, message, count) : message, count }))
}

// ---- Saving --------------------------------------------------------------------------------------

/** What Save confirms: the open checks the reviewer was shown, on included rates and on sheets. */
export function confirmTargets(review: RateUploadReview): { rowIds: number[]; sheetFlags: { sheet_id: number; flag_code: string }[] } {
  const rowIds = included(review.rows).filter(r => r.flags.some(isOpenCheck)).map(r => r.row_id)
  const sheetFlags = liveSheets(review).flatMap(s =>
    [...new Set(s.flags.filter(isOpenCheck).map(f => f.code))].map(code => ({ sheet_id: s.sheet_id, flag_code: code })))
  return { rowIds, sheetFlags }
}

/** Included rates and sheets with a problem that has to be fixed (or left out / skipped) before saving. */
export function fixCount(review: RateUploadReview): number {
  return included(review.rows).filter(r => r.flags.some(f => f.severity === 'block')).length
    + liveSheets(review).reduce((n, s) => n + s.flags.filter(f => f.severity === 'block').length, 0)
}
