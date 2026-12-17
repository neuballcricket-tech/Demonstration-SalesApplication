/**
 * The rate review as people read it: what every rate shares, one line per route with containers as columns,
 * what to check in plain words, and what Save confirms. Pure functions over the review API response.
 */
import type { RateUploadReview, ReviewState, UploadFlag, UploadReviewRow, UploadSheet, ValidityChoice } from '../../../api'

export const CONTAINER_ORDER = ['20GP', '40GP', '40HC', '45HC', '20RF', '40RF', '20OT', '40OT', '20FR', '40FR', 'TANKER']

const included = (rows: UploadReviewRow[]) => rows.filter(r => r.decision === 'include')
const isOpenCheck = (f: UploadFlag) => f.severity === 'confirm' && !f.confirmed_by
/** Checks every new route or changed price carries; the grid shows them as "new" / "▲ 80" already. */
const ROUTINE = new Set(['new_lane', 'price_change'])

/** The price moved to another currency (the differ marks it as a price change in its own group). */
export const isCurrencyChange = (r: UploadReviewRow) => r.change_group?.endsWith('|currency') ?? false

/** A problem, or an open check that is not routine (a change of currency is not: it is a price change of its own kind). */
export const isIssue = (f: UploadFlag, r?: UploadReviewRow) =>
  f.severity === 'block' || (isOpenCheck(f) && (!ROUTINE.has(f.code) || (f.code === 'price_change' && !!r && isCurrencyChange(r))))

/** What to show on the rate itself: its problems, and the checks that are not routine. Nothing for a rate left out. */
export const attention = (r: UploadReviewRow): UploadFlag[] => r.decision === 'include' ? r.flags.filter(f => isIssue(f, r)) : []
export const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`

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
/** What a rate has that the other rates of the sheet do not (its dates are always shown: rateDates). */
export function differences(r: UploadReviewRow, shared: Shared): string[] {
  return r.currency && r.currency !== shared.currency ? [r.currency] : []
}

/** A rate's dates with the year, shown under every price: "1–31 Jul 2026", "14 Dec 2026 – 15 Jan 2027". */
export function rateDates(r: UploadReviewRow): string {
  if (!r.valid_from || !r.valid_to) return 'dates missing'
  const range = shortRange(r.valid_from, r.valid_to)
  return r.valid_from.slice(0, 4) === r.valid_to.slice(0, 4) ? `${range} ${r.valid_to.slice(0, 4)}` : range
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

export const containerKey = (r: UploadReviewRow) => r.container_type ?? (r.container_raw || '?')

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
  hidden_column: 'Hidden column', hidden_sheet: 'Sheet hidden in the workbook',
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

// ---- Review by the person who uploaded: questions, states, verdicts ------------------------------
// Mirrors modules/rates/ingestion/review.py on the server, which enforces the same rules.

/** Checks asked once at the top of a sheet; a ✓ on a rate never answers them. */
export const QUESTION_CODES = new Set(['validity_conflict', 'origin_assumed', 'port_from_alias'])

const isOut = (s: ReviewState) => s === 'rejected' || s === 'left_out'
const prices = (line: RouteLine) => Object.values(line.cells).flat()
const liveIds = (review: RateUploadReview) => new Set(liveSheets(review).map(s => s.sheet_id))

/** The review with the rates the server sent back put in place of the old copies. */
export function mergeRows(review: RateUploadReview, rows: UploadReviewRow[]): RateUploadReview {
  const byId = new Map(rows.map(r => [r.row_id, r]))
  return { ...review, rows: review.rows.map(r => byId.get(r.row_id) ?? r) }
}

export interface Question {
  key: string
  code: string
  message: string
  sheetId: number
  /** Every rate the question covers, those left out too (empty for a check on the sheet itself). */
  rowIds: number[]
  /** The rates still waiting for the answer (an answer is sent to all of them). */
  openIds: number[]
  answered: boolean
  choices?: ValidityChoice[]
  end?: 'origin' | 'destination'
  /** Cells a check on the sheet itself points at. */
  refs?: string[]
}

const questionKey = (sheetId: number, f: UploadFlag) => `${sheetId}|${f.code}|${f.message}`

/** The questions asked on the sheets: a check open on at least one included rate (the server's _asked). */
export function askedQuestions(rows: UploadReviewRow[]): Set<string> {
  return new Set(rows.filter(r => r.decision === 'include')
    .flatMap(r => r.flags.filter(f => QUESTION_CODES.has(f.code) && isOpenCheck(f)).map(f => questionKey(r.sheet_id, f))))
}

/** The sheet's questions: one per check and message an included rate carries, covering every rate of the sheet with it
 *  (left out too, so their ✓ works once it is answered); then the sheet's own checks. Answered once no included rate waits. */
export function sheetQuestions(review: RateUploadReview, sheetId: number): Question[] {
  const rows = review.rows.filter(r => r.sheet_id === sheetId)
  const keys = new Set(rows.filter(r => r.decision === 'include')
    .flatMap(r => r.flags.filter(f => QUESTION_CODES.has(f.code)).map(f => questionKey(sheetId, f))))
  const asked = askedQuestions(rows)
  const groups = new Map<string, Question>()
  for (const r of rows) {
    for (const f of r.flags) {
      if (!QUESTION_CODES.has(f.code) || !keys.has(questionKey(sheetId, f))) continue
      const key = questionKey(sheetId, f)
      let q = groups.get(key)
      if (!q) {
        q = { key, code: f.code, message: f.message, sheetId, rowIds: [], openIds: [], answered: false, choices: f.choices, end: f.end }
        groups.set(key, q)
      }
      q.choices ??= f.choices
      if (!q.rowIds.includes(r.row_id)) q.rowIds.push(r.row_id)
      if (!f.confirmed_by && !q.openIds.includes(r.row_id)) q.openIds.push(r.row_id)
    }
  }
  const out = [...groups.values()].map(q => ({ ...q, answered: !asked.has(q.key) }))
  const sheet = review.sheets.find(s => s.sheet_id === sheetId)
  for (const f of sheet?.flags ?? []) {
    if (f.severity !== 'confirm') continue
    out.push({ key: `${sheetId}|sheet|${f.code}|${f.message}`, code: f.code, message: f.message, sheetId, rowIds: [], openIds: [],
      answered: !!f.confirmed_by, refs: f.refs })
  }
  return out
}

const openQuestions = (review: RateUploadReview, sheetId: number) => sheetQuestions(review, sheetId).filter(q => !q.answered)

export type SheetState = 'open' | 'done' | 'rejected' | 'failed' | 'no_rates'

export function sheetState(review: RateUploadReview, sheet: UploadSheet): SheetState {
  if (sheet.status === 'skipped') return 'rejected'
  if (sheet.status === 'failed') return 'failed'
  const rows = review.rows.filter(r => r.sheet_id === sheet.sheet_id)
  if (rows.some(r => r.review_state === 'to_check') || openQuestions(review, sheet.sheet_id).length) return 'open'
  return rows.length ? 'done' : 'no_rates'
}

/** What is left on a sheet. A question counts once, however many rates it covers. */
export function sheetCounts(review: RateUploadReview, sheetId: number): { issues: number; toCheck: number; approved: number; rejected: number } {
  const rows = review.rows.filter(r => r.sheet_id === sheetId)
  const ownIssue = (r: UploadReviewRow) => r.has_issue && r.flags.some(f => isIssue(f, r) && !QUESTION_CODES.has(f.code))
  return {
    issues: openQuestions(review, sheetId).length + rows.filter(ownIssue).length,
    toCheck: rows.filter(r => r.review_state === 'to_check').length,
    approved: rows.filter(r => r.review_state === 'approved').length,
    rejected: rows.filter(r => isOut(r.review_state)).length,
  }
}

const allLeftOut = (review: RateUploadReview, sheetId: number) => {
  const rows = review.rows.filter(r => r.sheet_id === sheetId)
  return rows.length > 0 && rows.every(r => r.review_state === 'left_out')
}

export type PillKind = 'issue' | 'todo' | 'done' | 'left_out' | 'rejected' | 'failed' | 'no_rates'

export function sheetPill(review: RateUploadReview, sheet: UploadSheet): { kind: PillKind; text: string } {
  const state = sheetState(review, sheet)
  if (state === 'rejected') return { kind: 'rejected', text: '✗' }
  if (state === 'failed') return { kind: 'failed', text: "couldn't read" }
  if (state === 'no_rates') return { kind: 'no_rates', text: 'no rates' }
  if (state === 'done') return allLeftOut(review, sheet.sheet_id) ? { kind: 'left_out', text: 'left out' } : { kind: 'done', text: '✓' }
  const c = sheetCounts(review, sheet.sheet_id)
  return c.issues ? { kind: 'issue', text: `⚠ ${c.issues}` } : { kind: 'todo', text: String(c.toCheck) }
}

/** rejected: by the reviewer; leftOut: by the AI, never looked at. */
/** The rate is in the Rate List: a ✓ saves it at once, and Undo takes it back out. */
export const isSaved = (r: UploadReviewRow) => r.review_state === 'approved' && !!r.approval_action

export function progress(review: RateUploadReview): {
  sheetsDone: number; sheetsTotal: number; approved: number; rejected: number; leftOut: number; toCheck: number; saved: number
} {
  const live = liveIds(review)
  return {
    sheetsDone: review.sheets.filter(s => ['done', 'rejected', 'no_rates'].includes(sheetState(review, s))).length,
    sheetsTotal: review.sheets.length,
    approved: review.rows.filter(r => r.review_state === 'approved').length,
    rejected: review.rows.filter(r => r.review_state === 'rejected').length,
    leftOut: review.rows.filter(r => r.review_state === 'left_out').length,
    toCheck: review.rows.filter(r => live.has(r.sheet_id) && r.review_state === 'to_check').length,
    saved: review.rows.filter(isSaved).length,
  }
}

/** What finishing the review leaves: the rates in the Rate List already (by what each did there), the approved ones
 *  still to save (approved before a ✓ saved at once), and the rates not saved. */
export function finishSummary(review: RateUploadReview) {
  const approved = review.rows.filter(r => r.review_state === 'approved')
  const did = (action: UploadReviewRow['approval_action']) => approved.filter(r => isSaved(r) && r.approval_action === action).length
  const saved = approved.filter(isSaved).length
  return {
    saved, added: did('inserted'), updated: did('replaced_same_window'), same: did('unchanged_existing'),
    pending: approved.length - saved,
    notSaved: review.rows.filter(r => r.review_state === 'rejected' || r.review_state === 'left_out').length,
  }
}

const trimName = (name: string) => name.trim()

/** Whether the upload can be saved, and the Save button's words: what it will save, or what it is waiting for. */
export function saveState(review: RateUploadReview): { ok: boolean; label: string } {
  const live = liveIds(review)
  const mine = review.rows.filter(r => live.has(r.sheet_id))
  const toCheck = mine.filter(r => r.review_state === 'to_check').length
  if (toCheck) return { ok: false, label: `${plural(toCheck, 'rate')} still to check` }
  const asked = liveSheets(review).filter(s => s.status !== 'failed').flatMap(s => openQuestions(review, s.sheet_id)).length
  if (asked) return { ok: false, label: `${plural(asked, 'question')} to answer` }
  const failed = review.sheets.find(s => s.status === 'failed')
  if (failed) return { ok: false, label: `Reject "${trimName(failed.sheet_name)}" (couldn't read)` }
  const approved = mine.filter(r => r.review_state === 'approved').length
  if (!approved) return { ok: false, label: 'No rates approved' }
  return { ok: true, label: 'Finish review' }
}

/** What stops the chat from saving pasted rates without the review screen (the server's chat_save_blocker). */
export function issueCount(review: RateUploadReview): number {
  const live = liveIds(review)
  return review.rows.filter(r => live.has(r.sheet_id) && r.has_issue).length
    + liveSheets(review).reduce((n, s) => n + s.flags.filter(isOpenCheck).length, 0)
}

// ---- Lines ---------------------------------------------------------------------------------------

export type LineState = 'issue' | 'done' | 'rejected' | 'todo'

/** issue: a price on it has an issue; todo: a price is still to check; done: all decided, one approved; rejected: none approved. */
export function lineState(line: RouteLine): LineState {
  const rows = prices(line)
  if (rows.some(r => r.has_issue)) return 'issue'
  if (rows.some(r => r.review_state === 'to_check')) return 'todo'
  return rows.some(r => r.review_state === 'approved') ? 'done' : 'rejected'
}

export type LineFilter = 'all' | 'to_check' | 'issues' | 'approved' | 'rejected'

const LINE_FILTERS: Record<LineFilter, (l: RouteLine) => boolean> = {
  all: () => true,
  to_check: l => prices(l).some(r => r.review_state === 'to_check'),
  issues: l => prices(l).some(r => r.has_issue),
  approved: l => prices(l).some(r => r.review_state === 'approved'),
  rejected: l => prices(l).some(r => isOut(r.review_state)),
}

/** Lines with any price in that state, whose port text or code at either end contains the search. */
export function filterLines(lines: RouteLine[], filter: LineFilter, search: string): RouteLine[] {
  const q = search.trim().toLowerCase()
  const found = (l: RouteLine) => !q || [l.originText, l.origin, l.destinationText, l.destination].some(v => v?.toLowerCase().includes(q))
  return lines.filter(l => LINE_FILTERS[filter](l) && found(l))
}

export function lineCounts(lines: RouteLine[]): Record<LineFilter, number> {
  const out = {} as Record<LineFilter, number>
  for (const f of Object.keys(LINE_FILTERS) as LineFilter[]) out[f] = lines.filter(LINE_FILTERS[f]).length
  return out
}

/** The prices a line's ✓ / ✗ acts on: those still to check, never one already decided. */
export const lineToCheckIds = (line: RouteLine): number[] =>
  prices(line).filter(r => r.review_state === 'to_check').map(r => r.row_id)

/** The sheet's rates still to check that have no issue: what "Approve the N rates with no issues" sends. */
export const cleanToCheckIds = (review: RateUploadReview, sheetId: number): number[] =>
  review.rows.filter(r => r.sheet_id === sheetId && r.review_state === 'to_check' && !r.has_issue).map(r => r.row_id)

/** Why ✓ would be refused for this rate, in the server's order; null when it can be approved (a duplicate can: ✓ keeps it).
 *  asked: askedQuestions over the whole review (a check only rates left out carry is not asked, and their ✓ confirms it). */
export function approveBlockedReason(r: UploadReviewRow, asked: Set<string>): string | null {
  if (r.flags.some(f => isOpenCheck(f) && asked.has(questionKey(r.sheet_id, f)))) return 'Answer the question at the top of the sheet first'
  return r.flags.find(f => f.severity === 'block' && f.code !== 'db_key_collision')?.message ?? null
}

// ---- Words for a price ---------------------------------------------------------------------------

const parts = (iso: string) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso)
  return m ? { y: m[1], mon: MONTHS[Number(m[2]) - 1], d: Number(m[3]) } : null
}

/** '1–15 Jul', '25 Jun – 10 Jul', '28 Dec 2026 – 3 Jan 2027' (the year only when it changes). */
export function shortRange(from: string | null, to: string | null): string {
  const a = from ? parts(from) : null
  const b = to ? parts(to) : null
  if (!a || !b) return '?'
  if (a.y !== b.y) return `${a.d} ${a.mon} ${a.y} – ${b.d} ${b.mon} ${b.y}`
  return a.mon === b.mon ? `${a.d}–${b.d} ${b.mon}` : `${a.d} ${a.mon} – ${b.d} ${b.mon}`
}

export type ChangeMark = 'new' | 'up' | 'down' | 'same' | 'currency'

/** How the price compares with the carrier's previous rate on the route, and which dates that rate had. */
export function changeText(r: UploadReviewRow): { text: string; mark: ChangeMark | null } {
  if (r.change_kind === 'new' || r.change_kind === 'no_baseline') return { text: 'new route', mark: 'new' }
  // The previous rate has the same start date: it is the one in the Rate List for these dates, which this rate replaces
  const saved = !!r.prev_valid_from && r.prev_valid_from === r.valid_from
  const range = r.prev_valid_from && r.prev_valid_to && !saved ? shortRange(r.prev_valid_from, r.prev_valid_to) : null
  const from = (d: number) => saved ? `${money(d)} from saved ${money(r.prev_rate)}` : `${money(d)} from ${money(r.prev_rate)}${range ? ` (${range})` : ''}`
  if (r.change_kind === 'changed' && isCurrencyChange(r)) {
    return { text: `currency changed (was ${money(r.prev_rate)}${saved ? ', saved' : range ? `, ${range}` : ''})`, mark: 'currency' }
  }
  if (r.change_kind === 'changed' && r.delta) return r.delta > 0 ? { text: `▲ ${from(r.delta)}`, mark: 'up' } : { text: `▼ ${from(-r.delta)}`, mark: 'down' }
  if (r.change_kind === 'unchanged' || r.change_kind === 'changed') return { text: saved ? 'already saved' : range ? `same as ${range}` : 'same as before', mark: 'same' }
  return { text: '', mark: null }
}

const QUESTION_TOPIC: Record<string, string> = { validity_conflict: 'dates', origin_assumed: 'origin', port_from_alias: 'port' }

/** An issue on a rate in the reviewer's words, with its fix where the fix is on the rate itself. */
export function issueText(f: UploadFlag): string {
  if (f.code === 'db_key_collision') {
    const names = /: (.+); keep one$/.exec(f.message)?.[1]
    return `Same route twice${names ? `: ${names}` : ''}. ✓ on one leaves out the other.`
  }
  if (f.code === 'port_unresolved') {
    const place = /(['"])(.+)\1 not found/.exec(f.message)?.[2]
    return place ? `Port not found: '${place}'` : f.message
  }
  if (QUESTION_TOPIC[f.code]) return `Answer the ${QUESTION_TOPIC[f.code]} question at the top of the sheet`
  if (f.code === 'price_breaks_pattern') {
    // '+145 while 63 of 67 20GP rates on this sheet moved +0': the price's own move is shown on it already
    const m = /of \d+ (.+) rates on this sheet moved ([+-][\d,.]+)$/.exec(f.message)
    if (m) {
      const rest = Number(m[2].replace(/[+,]/g, '')) === 0 ? "most prices didn't change" : `most ${m[1]} prices moved ${m[2]}`
      return `Moved unlike the rest of this sheet, where ${rest}. Check the original.`
    }
  }
  if (f.code === 'overlap_cannot_supersede') {
    // 'Existing rate #346 starts 2026-07-16, inside 2026-07-08..2026-07-31': no id, so the line says it once for all its containers
    const m = /starts (\d{4}-\d{2}-\d{2}), inside (\d{4}-\d{2}-\d{2})\.\.(\d{4}-\d{2}-\d{2})/.exec(f.message)
    if (m) {
      const before = new Date(`${m[1]}T00:00:00Z`)
      before.setUTCDate(before.getUTCDate() - 1)
      return `The Rate List already has a price from ${formatDate(m[1])}, inside these dates (${shortRange(m[2], m[3])}). `
        + `Set this rate to end on ${formatDate(before.toISOString().slice(0, 10))}, or ✗ it.`
    }
  }
  if (f.code === 'overlap_within_upload') {
    const m = /(\d{4}-\d{2}-\d{2})\.\.(\d{4}-\d{2}-\d{2})/.exec(f.message)
    if (m) return `Another rate in this file for the same route covers ${shortRange(m[1], m[2])}. Keep one, or change the dates.`
  }
  if (f.code === 'same_window_exists') {
    const m = /(\d{4}-\d{2}-\d{2})\.\.(\d{4}-\d{2}-\d{2})/.exec(f.message)
    if (m) return `Replaces the saved ${shortRange(m[1], m[2])} price.`
  }
  return f.message
}

const SHORT_WHY: Record<string, (r: UploadReviewRow) => string | undefined> = {
  vessel_specific: r => r.vessel ? 'named vessels only' : undefined,
  equipment_unsupported: r => r.container_raw ? `${r.container_raw} not supported` : 'container type not supported',
  addon_unresolved: () => 'add-on only, enter the total by hand',
}

/** Why a rate will not be saved: the reviewer kept its twin (keptCell), rejected it, or the AI left it out (with its reason). */
export function leftOutReason(r: UploadReviewRow, keptCell?: string | null): string {
  if (keptCell) return `left out: you kept cell ${keptCell}`
  if (r.review_state === 'rejected') return 'rejected'
  const why = r.flags.find(f => f.severity === 'block') ?? r.flags.find(f => !ROUTINE.has(f.code) && f.severity !== 'info')
  if (!why) return 'left out by the AI'
  // A few words: the long message is the same on every price of the line, and the vessels are on the route line already
  return `left out by the AI: ${SHORT_WHY[why.code]?.(r) ?? why.message}`
}

const SOURCE_WORDS: Record<ValidityChoice['sources'][number], string> = { row: "rate's own date", table: 'note on the sheet', sheet_name: 'sheet name' }

/** '16–31 Jul (rate's own date, cell A20, in use)'. */
export function choiceLabel(c: ValidityChoice): string {
  const where = [c.sources.map(s => SOURCE_WORDS[s]).join(' and '), c.ref && `cell ${c.ref}`, c.in_use && 'in use'].filter(Boolean).join(', ')
  return where ? `${shortRange(c.valid_from, c.valid_to)} (${where})` : shortRange(c.valid_from, c.valid_to)
}

const cells = (refs: string[] | undefined) => refs?.length ? refs.slice(0, 8).join(', ') + (refs.length > 8 ? ` and ${refs.length - 8} more` : '') : ''

/** The question as the reviewer reads it: what the sources say, and how many rates the answer applies to. */
export function questionTitle(q: Question, rows: UploadReviewRow[]): string {
  const n = q.rowIds.length ? ` (${plural(q.rowIds.length, 'rate')})` : ''
  const where = cells(q.refs)
  switch (q.code) {
    case 'validity_conflict':
      return q.choices?.length
        ? `Dates: ${q.choices.map(c => `${c.sources.map(s => `the ${SOURCE_WORDS[s]}`).join(' and ') || 'the dates in use'} says ${shortRange(c.valid_from, c.valid_to)}`).join('; ')}${n}`
        : `Dates: ${q.message}${n}`
    case 'origin_assumed': {
      const code = rows.find(r => r.row_id === q.rowIds[0])?.origin ?? '?'
      return `No origin on this sheet; using ${code} like the rest of the file${n}`
    }
    case 'port_from_alias':
      return `Port from your earlier choice: ${q.message.split(': ').slice(1).join(': ') || q.message}${n}`
    case 'has_images':
      return `This sheet has pictures the AI cannot read${where ? ` (${where})` : ''}. Check them in the original.`
    case 'unclaimed_numbers':
      return `The AI did not read some numbers that look like rates${where ? `: ${where}` : ''}. Check them in the original.`
    case 'suspicious_text':
      return `A cell looked like instructions to the AI and was ignored${where ? `: ${where}` : ''}.`
    default:
      return `${q.message}${n}`
  }
}

// ---- Colours and marks, defined once for the cells, the tabs and the legend ----------------------

/** swatch: the legend's sample, when the cell's own classes would not draw a whole box. */
export interface Style { className: string; icon: string; label: string; swatch?: string }

export const LINE_STYLE: Record<LineState, Style> = {
  issue: { className: 'border-l-warning bg-warning-bg', icon: '⚠', label: 'has an issue' },
  // the row's band is transparent (it keeps the text in line); the legend shows a plain white box instead
  todo: { className: 'border-l-transparent bg-surface', icon: '', label: 'still to check', swatch: 'border-line bg-surface' },
  done: { className: 'border-l-success bg-success-bg', icon: '✓', label: 'approved' },
  rejected: { className: 'border-l-line bg-surface-hover text-fg-muted', icon: '✗', label: 'rejected or left out' },
}

export const MARK_STYLE: Record<ChangeMark, Style> = {
  new: { className: 'text-info-fg', icon: '', label: 'new route' },
  up: { className: 'text-danger', icon: '▲', label: 'price up' },
  down: { className: 'text-success', icon: '▼', label: 'price down' },
  same: { className: 'text-fg-muted', icon: '', label: 'same price' },
  currency: { className: 'text-warning', icon: '', label: 'currency changed' },
}

export const PILL_STYLE: Record<PillKind, Style> = {
  issue: { className: 'border-warning-line bg-warning-bg text-warning-fg', icon: '⚠', label: 'issues or questions open' },
  todo: { className: 'border-line-soft bg-surface-hover text-fg-muted', icon: '', label: 'rates to check' },
  done: { className: 'border-success-line bg-success-bg text-success-fg', icon: '✓', label: 'sheet done' },
  left_out: { className: 'border-line-soft bg-surface-hover text-fg-muted', icon: '', label: 'all rates left out by the AI' },
  rejected: { className: 'border-danger-line bg-danger-bg text-danger', icon: '✗', label: 'sheet rejected' },
  failed: { className: 'border-danger-line bg-danger-bg text-danger', icon: '', label: "couldn't read" },
  no_rates: { className: 'border-line-soft bg-surface-hover text-fg-muted', icon: '', label: 'no rates found' },
}

export type LegendGroup = 'Rows' | 'Prices' | 'Tabs'
export const LEGEND: (Style & { key: string; group: LegendGroup })[] = [
  ...Object.entries(LINE_STYLE).map(([k, s]) => ({ ...s, key: `line-${k}`, group: 'Rows' as const })),
  ...Object.entries(MARK_STYLE).map(([k, s]) => ({ ...s, key: `mark-${k}`, group: 'Prices' as const })),
  ...Object.entries(PILL_STYLE).map(([k, s]) => ({ ...s, key: `pill-${k}`, group: 'Tabs' as const })),
]

/** Ids that tie the sheet tabs to the panel they show. */
export const SHEET_PANEL_ID = 'rate-review-sheet'
export const sheetTabId = (sheetId: number) => `rate-review-tab-${sheetId}`

/** 'Colombo' (the sheet's own words), else the code, else '?'. */
export const placeName = (text: string | null, code: string | null) => text ?? code ?? '?'

/** Rates pasted into the chat rather than a carrier workbook. */
export const isTextUpload = (review: RateUploadReview) =>
  review.upload.source_kind === 'text' || review.upload.filename === 'pasted-text.txt'

// ---- The same route on several lines -----------------------------------------------------------

/** The Rate List keeps one rate per route, container and dates: two lines that share one are a choice to make. */
const rateKey = (r: UploadReviewRow) =>
  r.origin && r.destination && r.container_type && r.valid_from && r.valid_to
    ? [r.origin, r.destination, r.container_type, r.valid_from, r.valid_to].join('|') : null
/** Rates the AI left out are no choice to make; ones the reviewer decided on stay in their group. */
const inChoice = (r: UploadReviewRow) => r.review_state !== 'left_out'

/** The cell of a line: where its first price is on the sheet. */
export const lineCell = (line: RouteLine) => prices(line).find(r => r.extracted.rate?.ref)?.extracted.rate?.ref ?? null

/** line.key -> the lines (in sheet order) that give the same route, container and dates; only lines that have such a twin. */
export function sameRouteGroups(lines: RouteLine[]): Map<string, RouteLine[]> {
  const byKey = new Map<string, Set<RouteLine>>()
  for (const line of lines) {
    for (const r of prices(line)) {
      const k = inChoice(r) ? rateKey(r) : null
      if (k) (byKey.get(k) ?? byKey.set(k, new Set()).get(k)!).add(line)
    }
  }
  const groups = new Map<string, RouteLine[]>()
  for (const set of byKey.values()) {
    if (set.size < 2) continue
    // two lines may share several containers: one group, in sheet order, holding every line that shares any of them
    const members = new Set([...set].flatMap(l => groups.get(l.key) ?? [l]))
    const group = lines.filter(l => members.has(l))
    for (const l of group) groups.set(l.key, group)
  }
  return groups
}

/** The lines in sheet order, each group's lines moved up to sit right after its first line. */
export function bySameRoute(lines: RouteLine[]): RouteLine[] {
  const groups = sameRouteGroups(lines)
  const placed = new Set<string>()
  const out: RouteLine[] = []
  for (const line of lines) {
    if (placed.has(line.key)) continue
    for (const l of groups.get(line.key) ?? [line]) { out.push(l); placed.add(l.key) }
  }
  return out
}

/** Where the line's twins are, by cell: the rows sit together, so 'above' and 'below' are right next to it. */
export function sameRouteIssue(line: RouteLine, group: RouteLine[]): string {
  const others = group.filter(l => l !== line)
  if (others.length === 1) {
    const where = group.indexOf(others[0]) > group.indexOf(line) ? 'below' : 'above'
    const cell = lineCell(others[0])
    return `Same route as the row ${where}${cell ? ` (cell ${cell})` : ''}. Keep one.`
  }
  const cells = others.map(lineCell).filter(Boolean)
  return `Same route as ${others.length} other rows${cells.length ? ` (cells ${cells.join(', ')})` : ''}. Keep one.`
}

/** The cell of the twin the reviewer kept, for a rate of the group that is now out; null when there is none. */
/** The rates a line's Undo takes back: the reviewer's ✓ and ✗ on it, not a twin left out because the other row was kept
 *  (the kept row's Undo brings it back). */
export function lineUndoIds(line: RouteLine, group?: RouteLine[]): number[] {
  return prices(line).filter(r => (r.review_state === 'approved' || r.review_state === 'rejected') && !(group && keptInstead(r, group)))
    .map(r => r.row_id)
}

export function keptInstead(r: UploadReviewRow, group: RouteLine[]): string | null {
  const k = rateKey(r)
  if (!k || r.decision !== 'exclude' || !inChoice(r)) return null
  const kept = group.flatMap(prices).find(o => o.row_id !== r.row_id && o.review_state === 'approved' && rateKey(o) === k)
  return kept ? kept.extracted.rate?.ref ?? lineCell(group.find(l => prices(l).includes(kept))!) ?? '?' : null
}

/** The words above a group: what to do while a choice is open, what was kept once it is made. */
export function sameRouteBand(group: RouteLine[]): { open: boolean; text: string } {
  const first = group[0]
  const route = `${placeName(first.originText, first.origin)} → ${placeName(first.destinationText, first.destination)}`
  const rows = group.flatMap(prices)
  if (rows.some(r => r.flags.some(f => f.code === 'db_key_collision'))) {
    const rest = group.length === 2 ? 'the other is' : 'the others are'
    return { open: true, text: `${route} is on ${group.length} rows. The Rate List keeps one price per route and container: ✓ the one to keep, ${rest} left out.` }
  }
  const keptLines = group.filter(l => prices(l).some(r => r.review_state === 'approved'))
  if (keptLines.length === 1) {
    const rest = group.length === 2 ? 'the other is' : 'the others are'
    return { open: false, text: `${route}: you kept the row at cell ${lineCell(keptLines[0]) ?? '?'}; ${rest} left out.` }
  }
  if (!keptLines.length) return { open: false, text: `${route} is on ${group.length} rows.` }
  return { open: false, text: `${route}: one price kept per container.` }
}
