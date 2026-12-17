import { describe, expect, it } from 'vitest'
import { flag, MSC_ROWS, review, reviewRow, sheet } from '../../../test/rateUploadReview'
import type { UploadFlag, UploadReviewRow } from '../../../api'
import {
  approveBlockedReason, askedQuestions, bySameRoute, changeText, keptInstead, sameRouteBand, sameRouteGroups, sameRouteIssue, checkItems, isIssue, choiceLabel, issueText, leftOutReason, questionTitle, cleanToCheckIds, containerColumns, differences, filterLines, formatDate, issueCount, LEGEND,
  finishSummary, LINE_STYLE, rateDates, lineCounts, lineState, lineToCheckIds, lineUndoIds, MARK_STYLE, mergeRows, PILL_STYLE, progress, routeLines, saveState, sharedValues, sheetCounts,
  sheetPill, sheetQuestions, sheetState, shortRange, visibleLines,
  type CheckItem,
} from './reviewModel'

const plain = (items: CheckItem[]) => items.map(({ kind, code, text, count }) => ({ kind, code, text, count }))

describe('sharedValues', () => {
  it('returns what every included rate has in common', () => {
    expect(sharedValues(MSC_ROWS)).toEqual({ currency: 'USD', validFrom: '2026-12-14', validTo: '2027-01-15' })
  })

  it('says nothing is shared when the included rates differ, and ignores rates left out', () => {
    const rows = [...MSC_ROWS, reviewRow({ row_id: 6, currency: 'EUR', valid_to: '2027-01-31' })]
    expect(sharedValues(rows)).toEqual({ currency: null, validFrom: '2026-12-14', validTo: null })
    expect(sharedValues([...MSC_ROWS, reviewRow({ row_id: 6, currency: 'EUR', decision: 'exclude' })]).currency).toBe('USD')
  })
})

describe('routeLines and containerColumns', () => {
  it('puts each route on one line with its containers as cells', () => {
    const lines = routeLines(MSC_ROWS)
    expect(lines.map(l => `${l.originText} to ${l.destinationText}`)).toEqual(['Colombo to Jebel Ali', 'Colombo to Nhava Sheva', 'Colombo to Felixstowe'])
    expect(lines[0].cells['20GP'].map(r => r.rate)).toEqual([620])
    expect(lines[0].cells['40HC'].map(r => r.rate)).toEqual([980])
    expect(lines[2].cells['20GP']).toBeUndefined()
    expect(lines.some(l => l.needsLook)).toBe(false)          // new routes and price changes are routine checks
  })

  it('marks a route that needs a look: a problem, or a check that is not routine, on a rate that is included', () => {
    const lines = routeLines([
      reviewRow({ row_id: 1, flags: [flag('validity_missing', 'block')] }),
      reviewRow({ row_id: 2, destination: 'INNSA', destination_text: 'Nhava Sheva', flags: [flag('hc_gap', 'confirm')] }),
      reviewRow({ row_id: 3, destination: 'GBFXT', destination_text: 'Felixstowe', flags: [flag('hc_gap', 'confirm', 6)] }),
      reviewRow({ row_id: 4, destination: 'NLRTM', destination_text: 'Rotterdam', decision: 'exclude', flags: [flag('cell_mismatch', 'block')] }),
    ])
    expect(lines.map(l => [l.needsLook, l.hasLeftOut])).toEqual([[true, false], [true, false], [false, false], [false, true]])
  })

  it('stacks two rates for the same route and container, and keeps rates without a known container', () => {
    const rows = [...MSC_ROWS,
      reviewRow({ row_id: 6, container_raw: '40HC', container_type: '40HC', rate: 1000, valid_from: '2027-01-16', valid_to: '2027-01-31' }),
      reviewRow({ row_id: 7, container_raw: 'OFT 45', container_type: null, rate: 1300 })]
    const lines = routeLines(rows)
    expect(lines[0].cells['40HC'].map(r => r.rate)).toEqual([980, 1000])
    expect(lines[0].cells['OFT 45'].map(r => r.rate)).toEqual([1300])
    expect(containerColumns(lines)).toEqual(['20GP', '40HC', 'OFT 45'])
  })

  it('puts rates whose container label is blank under ?, not under a column with no name', () => {
    const lines = routeLines([reviewRow({ row_id: 1, container_raw: '', container_type: null, rate: 2595 })])
    expect(lines[0].cells['?'].map(r => r.rate)).toEqual([2595])
    expect(containerColumns(lines)).toEqual(['?'])
  })

  it('keeps routes apart by sheet, routing, inland place, cargo and vessel, and says so', () => {
    const rows = [reviewRow({ row_id: 1 }), reviewRow({ row_id: 2, sheet_id: 4 }), reviewRow({ row_id: 3, routing: 'via SGSIN', dest_place: 'Dubai' }),
      reviewRow({ row_id: 4, cargo_type: 'reefer' }), reviewRow({ row_id: 5, vessel: 'MSC ANNA' })]
    expect(routeLines(rows).map(l => [l.sheetId, l.via])).toEqual([
      [3, null], [4, null], [3, 'via SGSIN · inland Dubai'], [3, 'reefer'], [3, 'vessel MSC ANNA']])
  })
})

describe('visibleLines', () => {
  const many = Array.from({ length: 30 }, (_, i) => reviewRow({ row_id: i + 1, destination: `XX${i}`, destination_text: `Port ${i}`,
    flags: i === 25 ? [flag('port_unresolved', 'block')] : [], decision: i === 3 ? 'exclude' : 'include' }))

  it('never hides a route that needs a look, however long the list', () => {
    const { lines, hidden } = visibleLines(routeLines(many), 'all', 10)
    expect(lines.map(l => l.destinationText)).toEqual([...Array.from({ length: 10 }, (_, i) => `Port ${i}`), 'Port 25'])
    expect(hidden).toBe(19)
  })

  it('shows only the routes that need a look, or only those with a rate left out', () => {
    expect(visibleLines(routeLines(many), 'look', 10).lines.map(l => l.destinationText)).toEqual(['Port 25'])
    expect(visibleLines(routeLines(many), 'out', 10).lines.map(l => l.destinationText)).toEqual(['Port 3'])
  })
})

describe('differences and formatDate', () => {
  it('names only what a rate has that the others do not', () => {
    const shared = sharedValues(MSC_ROWS)
    expect(differences(MSC_ROWS[0], shared)).toEqual([])
    // the dates are always shown under the price (rateDates), so only the currency is a difference here
    expect(differences(reviewRow({ currency: 'EUR', valid_from: '2027-01-16', valid_to: '2027-01-31' }), shared)).toEqual(['EUR'])
    expect(formatDate('2026-12-14')).toBe('14 Dec 2026')
    expect(rateDates(reviewRow({ valid_from: '2026-07-01', valid_to: '2026-07-31' }))).toBe('1–31 Jul 2026')
    expect(rateDates(reviewRow({ valid_from: '2026-07-16', valid_to: '2026-08-15' }))).toBe('16 Jul – 15 Aug 2026')
    expect(rateDates(reviewRow({ valid_from: '2026-12-14', valid_to: '2027-01-15' }))).toBe('14 Dec 2026 – 15 Jan 2027')
    expect(rateDates(reviewRow({ valid_from: null, valid_to: '2027-01-15' }))).toBe('dates missing')
    expect(formatDate(null)).toBe('?')
  })
})

describe('checkItems', () => {
  it('lists problems first, then what to check, in plain words, for included rates only', () => {
    const r = review({
      rows: [...MSC_ROWS,
        reviewRow({ row_id: 6, flags: [flag('validity_missing', 'block', null, 'No validity dates')] }),
        reviewRow({ row_id: 7, decision: 'exclude', flags: [flag('cell_mismatch', 'block')] }),
        reviewRow({ row_id: 8, flags: [flag('new_lane', 'confirm', 6), flag('currency_assumed', 'info', null, 'Currency not stated; USD assumed')] })],
      sheets: [sheet({ flags: [flag('unclaimed_numbers', 'confirm', null, 'Numbers inside a rate table were not extracted')] })],
    })
    expect(plain(checkItems(r))).toEqual([
      { kind: 'fix', code: 'validity_missing', text: 'No validity dates', count: 1 },
      { kind: 'check', code: 'new_lane', text: '4 new rates: no earlier rate on the route', count: 4 },
      { kind: 'check', code: 'price_change', text: '1 price change since the last upload', count: 1 },
      { kind: 'check', code: 'unclaimed_numbers', text: 'Numbers inside a rate table were not extracted', count: 1 },
      { kind: 'note', code: 'currency_assumed', text: 'Currency not stated; USD assumed', count: 1 },
    ])
  })

  it('describes a check on several rates in general words, not with one rate\'s details', () => {
    const r = review({ rows: [
      reviewRow({ row_id: 1, flags: [flag('hc_gap', 'confirm', null, '40HC 2,000 vs 40GP 1,500')] }),
      reviewRow({ row_id: 2, flags: [flag('hc_gap', 'confirm', null, '40HC 2,400 vs 40GP 1,600')] }),
      reviewRow({ row_id: 3, flags: [flag('price_breaks_pattern', 'confirm', null, 'Moved +50, the rest moved +100')] }),
    ] })
    expect(plain(checkItems(r))).toEqual([
      { kind: 'check', code: 'hc_gap', text: '40HC and 40GP differ by 25% or more (2 rates)', count: 2 },
      { kind: 'check', code: 'price_breaks_pattern', text: 'Moved +50, the rest moved +100', count: 1 },
    ])
  })

  it('names hidden columns and hidden sheets in general words', () => {
    const r = review({ rows: [
      reviewRow({ row_id: 1, flags: [flag('hidden_column', 'confirm', null, 'Column D is hidden'), flag('hidden_sheet', 'confirm', null, "Sheet 'S' is hidden in the workbook")] }),
      reviewRow({ row_id: 2, flags: [flag('hidden_column', 'confirm', null, 'Column E is hidden'), flag('hidden_sheet', 'confirm', null, "Sheet 'S' is hidden in the workbook")] }),
    ] })
    expect(plain(checkItems(r)).map(c => c.text)).toEqual(['Hidden column (2 rates)', 'Sheet hidden in the workbook (2 rates)'])
  })

  it('tells a currency change apart from a price change', () => {
    const r = review({ rows: [MSC_ROWS[1], reviewRow({ row_id: 9, change_kind: 'changed', delta: null, prev_rate: 900, rate: 980,
      change_group: 'Pasted text|currency', flags: [flag('price_change', 'confirm', null, 'Currency changed EUR -> USD')] })] })
    expect(plain(checkItems(r)).map(i => i.text)).toEqual(['1 price change since the last upload', '1 currency change: check the currency'])
  })

  it('names the sheet of a sheet warning when the workbook has several', () => {
    const r = review({ sheets: [sheet({ sheet_name: 'MED', flags: [flag('has_images', 'confirm', null, 'Sheet contains images')] }),
      sheet({ sheet_id: 4, sheet_name: 'NEUR', flags: [flag('has_images', 'confirm', null, 'Sheet contains images')] })] })
    expect(plain(checkItems(r)).filter(i => i.code === 'has_images').map(i => i.text)).toEqual(['MED: Sheet contains images', 'NEUR: Sheet contains images'])
    expect(new Set(checkItems(r).map(i => i.key)).size).toBe(checkItems(r).length)
  })
})

// ---- Review by the person who uploaded: questions, states, verdicts -----------------------------

const ask = (code: string, message = code, confirmed_by: number | null = null, extra: Partial<UploadFlag> = {}): UploadFlag =>
  ({ ...flag(code, 'confirm', confirmed_by, message), ...extra })
const DATES = "Using 16–31 Jul; the sheet name says 8–31 Jul"
const CHOICES = [
  { sources: ['row' as const], ref: 'A20', valid_from: '2026-07-16', valid_to: '2026-07-31', in_use: true },
  { sources: ['sheet_name' as const], ref: null, valid_from: '2026-07-08', valid_to: '2026-07-31', in_use: false },
]
const OAKLAND = { ...flag('port_unresolved', 'block', null, "Destination 'Oakland, CA' not found"), end: 'destination' as const,
  candidates: [{ code: 'USOAK', name: 'Oakland' }] }
const approved = (over: Partial<UploadReviewRow>) => reviewRow({ review_state: 'approved', reviewed_by: 7, reviewed_at: '2026-12-16T10:00:00Z', ...over })

/** FAR EAST: two clean rates and Oakland (port not found). MED: two rates asked about their dates, one answered earlier. */
const two = () => review({
  sheets: [sheet({ sheet_id: 1, sheet_name: 'FAR EAST ', sheet_index: 0 }), sheet({ sheet_id: 2, sheet_name: 'MED', sheet_index: 1 })],
  rows: [
    reviewRow({ row_id: 1, sheet_id: 1 }),
    reviewRow({ row_id: 2, sheet_id: 1, container_type: '40HC', container_raw: '40HC', rate: 980 }),
    reviewRow({ row_id: 3, sheet_id: 1, destination: null, destination_text: 'Oakland, CA', has_issue: true, flags: [flag('new_lane', 'confirm'), OAKLAND] }),
    reviewRow({ row_id: 4, sheet_id: 2, destination: 'NLRTM', destination_text: 'Rotterdam', has_issue: true, flags: [ask('validity_conflict', DATES, null, { choices: CHOICES })] }),
    reviewRow({ row_id: 5, sheet_id: 2, destination: 'NLRTM', destination_text: 'Rotterdam', container_type: '40HC', container_raw: '40HC', has_issue: true,
      flags: [ask('validity_conflict', DATES, null, { choices: CHOICES })] }),
    approved({ row_id: 6, sheet_id: 2, destination: 'ESVLC', destination_text: 'Valencia', flags: [ask('validity_conflict', DATES, 7, { choices: CHOICES })] }),
  ],
})

describe('sheetQuestions', () => {
  it('asks once per check and message on a sheet, naming every rate it covers and the ones still open', () => {
    const qs = sheetQuestions(two(), 2)
    expect(qs).toHaveLength(1)
    expect(qs[0]).toMatchObject({ code: 'validity_conflict', message: DATES, rowIds: [4, 5, 6], openIds: [4, 5], sheetId: 2, answered: false, choices: CHOICES })
    expect(sheetQuestions(two(), 1)).toEqual([])
  })

  it('collapses a question once every included rate is answered; a rate left out does not keep it open', () => {
    const r = two()
    r.rows = r.rows.map(x => x.sheet_id === 2 && x.row_id !== 6 ? { ...x, flags: [ask('validity_conflict', DATES, 7)] } : x)
    r.rows.push(reviewRow({ row_id: 9, sheet_id: 2, decision: 'exclude', review_state: 'left_out', flags: [ask('validity_conflict', DATES)] }))
    expect(sheetQuestions(r, 2)).toMatchObject([{ answered: true, rowIds: [4, 5, 6, 9], openIds: [9] }])
  })

  it('still asks a question that has no choices (an upload read before choices existed)', () => {
    const r = review({ rows: [reviewRow({ flags: [ask('validity_conflict', DATES)] })] })
    expect(sheetQuestions(r, 3)[0].choices).toBeUndefined()
  })

  it('asks the sheet\'s own checks after the rate questions, and keeps the port end of an earlier choice', () => {
    const r = review({
      sheets: [sheet({ flags: [ask('has_images', 'Sheet has pictures'), flag('scratch_cells', 'info'), ask('unclaimed_numbers', 'D45', 7)] })],
      rows: [reviewRow({ flags: [ask('port_from_alias', "Port set from an earlier choice: 'Oakland, CA' → USOAK", null, { end: 'destination' })] })],
    })
    expect(sheetQuestions(r, 3).map(q => [q.code, q.answered, q.end ?? null])).toEqual([
      ['port_from_alias', false, 'destination'], ['has_images', false, null], ['unclaimed_numbers', true, null]])
  })
})

describe('sheet and upload state', () => {
  it('counts what is left on each sheet: a question counts once, not once per rate', () => {
    expect(sheetCounts(two(), 1)).toEqual({ issues: 1, toCheck: 3, approved: 0, rejected: 0 })
    expect(sheetCounts(two(), 2)).toEqual({ issues: 1, toCheck: 2, approved: 1, rejected: 0 })
  })

  it('says whether a sheet is open, done, rejected, unreadable or without rates', () => {
    const r = two()
    expect(r.sheets.map(s => sheetState(r, s))).toEqual(['open', 'open'])
    const done = { ...r, rows: r.rows.map(x => x.sheet_id === 1 ? { ...x, review_state: 'approved' as const, has_issue: false } : x) }
    expect(sheetState(done, done.sheets[0])).toBe('done')
    expect(sheetState(r, sheet({ sheet_id: 1, status: 'skipped' }))).toBe('rejected')
    expect(sheetState(r, sheet({ sheet_id: 8, status: 'failed' }))).toBe('failed')
    expect(sheetState(r, sheet({ sheet_id: 8, status: 'no_rates', row_count: 0 }))).toBe('no_rates')
  })

  it('gives each tab one pill: open issues, rates to check, done, rejected, unreadable or no rates', () => {
    const r = two()
    expect(sheetPill(r, r.sheets[0])).toEqual({ kind: 'issue', text: '⚠ 1' })
    const fixed = { ...r, rows: r.rows.map(x => x.row_id === 3 ? { ...x, has_issue: false, flags: [] } : x) }
    expect(sheetPill(fixed, r.sheets[0])).toEqual({ kind: 'todo', text: '3' })
    const done = { ...r, rows: r.rows.map(x => x.sheet_id === 1 ? { ...x, review_state: 'approved' as const, has_issue: false } : x) }
    expect(sheetPill(done, r.sheets[0])).toEqual({ kind: 'done', text: '✓' })
    expect(sheetPill(r, sheet({ sheet_id: 1, status: 'skipped' }))).toEqual({ kind: 'rejected', text: '✗' })
    expect(sheetPill(r, sheet({ sheet_id: 8, status: 'failed' }))).toEqual({ kind: 'failed', text: "couldn't read" })
    expect(sheetPill(r, sheet({ sheet_id: 8, status: 'no_rates' }))).toEqual({ kind: 'no_rates', text: 'no rates' })
  })

  it('a sheet with an open check of its own is not done', () => {
    const r = review({ rows: [approved({})], sheets: [sheet({ flags: [ask('has_images')] })] })
    expect(sheetState(r, r.sheets[0])).toBe('open')
  })

  it('adds up progress over sheets and rates', () => {
    const r = two()
    r.rows.push(reviewRow({ row_id: 7, sheet_id: 2, decision: 'exclude', review_state: 'left_out' }))
    expect(progress(r)).toEqual({ sheetsDone: 0, sheetsTotal: 2, approved: 1, rejected: 0, leftOut: 1, toCheck: 5, saved: 0 })
  })

  it('labels Finish with the reason it is waiting', () => {
    expect(saveState(two())).toEqual({ ok: false, label: '5 rates still to check' })
    const asked = review({ rows: [approved({})], sheets: [sheet({ flags: [ask('has_images'), ask('suspicious_text')] })] })
    expect(saveState(asked)).toEqual({ ok: false, label: '2 questions to answer' })
    const failed = review({ rows: [approved({})], sheets: [sheet(), sheet({ sheet_id: 8, sheet_name: 'BAD ', status: 'failed' })] })
    expect(saveState(failed)).toEqual({ ok: false, label: 'Reject "BAD" (couldn\'t read)' })
    expect(saveState(review({ rows: [reviewRow({ decision: 'exclude', review_state: 'rejected' })] }))).toEqual({ ok: false, label: 'No rates approved' })
    expect(saveState(review({ rows: [approved({}), approved({ row_id: 2 })] }))).toEqual({ ok: true, label: 'Finish review' })
    expect(saveState(review({ rows: [approved({}), reviewRow({ row_id: 2 })] })).label).toBe('1 rate still to check')
  })

  it('ignores rates on a rejected sheet when saving', () => {
    const r = review({ rows: [approved({}), reviewRow({ row_id: 2, sheet_id: 8 })], sheets: [sheet(), sheet({ sheet_id: 8, status: 'skipped' })] })
    expect(saveState(r)).toEqual({ ok: true, label: 'Finish review' })
  })

  it('counts the rates already in the Rate List apart from the approved ones saved at Finish', () => {
    const r = review({ rows: [
      approved({ row_id: 1, approval_action: 'inserted' }), approved({ row_id: 2, approval_action: 'replaced_same_window' }),
      approved({ row_id: 3, approval_action: 'unchanged_existing' }), approved({ row_id: 4 }),
      reviewRow({ row_id: 5, decision: 'exclude', review_state: 'rejected', reviewed_at: 'x' }), reviewRow({ row_id: 6, decision: 'exclude', review_state: 'left_out' }),
    ] })
    expect(progress(r).saved).toBe(3)
    expect(finishSummary(r)).toEqual({ saved: 3, added: 1, updated: 1, same: 1, pending: 1, notSaved: 2 })
  })

  it('a line\'s Undo takes back the reviewer\'s ✓ and ✗ on it, not a twin left out because the other row was kept', () => {
    const lines = routeLines([
      approved({ row_id: 1, approval_action: 'inserted' }),
      reviewRow({ row_id: 2, container_type: '40HC', decision: 'exclude', review_state: 'rejected', reviewed_at: 'x' }),
      reviewRow({ row_id: 3, container_type: '40GP' }),
    ])
    expect(lineUndoIds(lines[0])).toEqual([1, 2])
    expect(lineUndoIds(routeLines([reviewRow({ row_id: 4 })])[0])).toEqual([])
  })

  it('counts what stops the chat from saving pasted rates: rates with an issue and open sheet checks', () => {
    expect(issueCount(review())).toBe(0)
    expect(issueCount(two())).toBe(3)
    expect(issueCount(review({ sheets: [sheet({ flags: [ask('has_images')] })] }))).toBe(1)
  })
})

describe('mergeRows', () => {
  it('replaces the rows the server sent back, by id, and keeps the order', () => {
    const r = two()
    const out = mergeRows(r, [{ ...r.rows[1], review_state: 'approved' }, { ...r.rows[0], review_state: 'rejected', decision: 'exclude' }])
    expect(out.rows.map(x => [x.row_id, x.review_state])).toEqual([[1, 'rejected'], [2, 'approved'], [3, 'to_check'], [4, 'to_check'], [5, 'to_check'], [6, 'approved']])
    expect(r.rows[0].review_state).toBe('to_check')
  })
})

describe('lines: state, filters and verdict targets', () => {
  const lines = () => routeLines(two().rows)

  it('colours a line by its prices', () => {
    expect(lines().map(lineState)).toEqual(['todo', 'issue', 'issue', 'done'])
    const out = routeLines([reviewRow({ decision: 'exclude', review_state: 'left_out' }), reviewRow({ row_id: 2, container_type: '40HC', decision: 'exclude', review_state: 'rejected' })])
    expect(out.map(lineState)).toEqual(['rejected'])
  })

  it('filters lines by the state of any price on them, and by port text or code at either end', () => {
    const keys = (f: Parameters<typeof filterLines>[1], q = '') => filterLines(lines(), f, q).map(l => l.destinationText)
    expect(keys('all')).toEqual(['Jebel Ali', 'Oakland, CA', 'Rotterdam', 'Valencia'])
    expect(keys('to_check')).toEqual(['Jebel Ali', 'Oakland, CA', 'Rotterdam'])
    expect(keys('issues')).toEqual(['Oakland, CA', 'Rotterdam'])
    expect(keys('approved')).toEqual(['Valencia'])
    expect(keys('rejected')).toEqual([])
    expect(keys('all', 'nlrtm')).toEqual(['Rotterdam'])
    expect(keys('all', ' oak ')).toEqual(['Oakland, CA'])
    expect(keys('all', 'lkcmb')).toHaveLength(4)
    expect(lineCounts(lines())).toEqual({ all: 4, to_check: 3, issues: 2, approved: 1, rejected: 0 })
  })

  it('acts on a line\'s to-check prices only', () => {
    const l = routeLines([reviewRow({}), reviewRow({ row_id: 2, container_type: '40HC', decision: 'exclude', review_state: 'left_out' }),
      approved({ row_id: 3, container_type: '40GP' })])
    expect(lineToCheckIds(l[0])).toEqual([1])
  })

  it('approves only the sheet\'s to-check rates with no issue', () => {
    expect(cleanToCheckIds(two(), 1)).toEqual([1, 2])
    expect(cleanToCheckIds(two(), 2)).toEqual([])
  })

  it('says why a rate cannot be approved yet: an open question first, then a problem; a duplicate can be', () => {
    const blocked = (r: UploadReviewRow) => approveBlockedReason(r, askedQuestions([r]))
    expect(blocked(reviewRow({ flags: [ask('validity_conflict'), OAKLAND] }))).toBe('Answer the question at the top of the sheet first')
    expect(blocked(reviewRow({ flags: [OAKLAND] }))).toBe("Destination 'Oakland, CA' not found")
    expect(blocked(reviewRow({ flags: [flag('db_key_collision', 'block')] }))).toBeNull()
    expect(blocked(reviewRow({ flags: [ask('validity_conflict', 'x', 7)] }))).toBeNull()
  })
})

describe('changeText and shortRange', () => {
  const was = { prev_valid_from: '2026-07-01', prev_valid_to: '2026-07-15', valid_from: '2026-07-16' }

  it('says how the price compares with the carrier\'s previous rate, and for which dates', () => {
    expect(changeText(reviewRow({ change_kind: 'changed', rate: 6139, prev_rate: 5869, delta: 270, ...was }))).toEqual({ text: '▲ 270 from 5,869 (1–15 Jul)', mark: 'up' })
    expect(changeText(reviewRow({ change_kind: 'changed', rate: 1150, prev_rate: 1200, delta: -50, ...was }))).toEqual({ text: '▼ 50 from 1,200 (1–15 Jul)', mark: 'down' })
    expect(changeText(reviewRow({ change_kind: 'unchanged', prev_rate: 620, ...was }))).toEqual({ text: 'same as 1–15 Jul', mark: 'same' })
    expect(changeText(reviewRow({ change_kind: 'new' }))).toEqual({ text: 'new route', mark: 'new' })
    expect(changeText(reviewRow({ change_kind: 'no_baseline' }))).toEqual({ text: 'new route', mark: 'new' })
  })

  it('says a rate for the same dates is already saved, or how it changes the saved one, and leaves dates out when unknown', () => {
    const saved = { prev_valid_from: '2026-07-16', prev_valid_to: '2026-07-31', valid_from: '2026-07-16' }
    expect(changeText(reviewRow({ change_kind: 'changed', prev_rate: 5869, delta: 270, ...saved }))).toEqual({ text: '▲ 270 from saved 5,869', mark: 'up' })
    expect(changeText(reviewRow({ change_kind: 'unchanged', prev_rate: 620, ...saved }))).toEqual({ text: 'already saved', mark: 'same' })
    expect(changeText(reviewRow({ change_kind: 'changed', prev_rate: 900, delta: null, change_group: 'MED|20GP|EUR|currency', ...saved })))
      .toEqual({ text: 'currency changed (was 900, saved)', mark: 'currency' })
    expect(changeText(reviewRow({ change_kind: 'changed', prev_rate: 900, delta: 80 }))).toEqual({ text: '▲ 80 from 900', mark: 'up' })
    expect(changeText(reviewRow({ change_kind: 'unchanged', prev_rate: 620 }))).toEqual({ text: 'same as before', mark: 'same' })
  })

  it('names a currency change rather than a price move', () => {
    expect(changeText(reviewRow({ change_kind: 'changed', prev_rate: 900, delta: null, change_group: 'MED|20GP|EUR|currency', ...was })))
      .toEqual({ text: 'currency changed (was 900, 1–15 Jul)', mark: 'currency' })
  })

  it('writes a date range short, with the year only when it changes', () => {
    expect(shortRange('2026-07-01', '2026-07-15')).toBe('1–15 Jul')
    expect(shortRange('2026-06-25', '2026-07-10')).toBe('25 Jun – 10 Jul')
    expect(shortRange('2026-12-28', '2027-01-03')).toBe('28 Dec 2026 – 3 Jan 2027')
    expect(shortRange(null, '2027-01-03')).toBe('?')
  })
})

describe('legend', () => {
  it('lists every colour and mark the table and the tabs use, with its word', () => {
    const labels = LEGEND.map(l => l.label)
    for (const s of [...Object.values(LINE_STYLE), ...Object.values(MARK_STYLE), ...Object.values(PILL_STYLE)]) expect(labels).toContain(s.label)
    expect(new Set(labels).size).toBe(labels.length)
  })
})

describe('words for issues, rates left out and date choices', () => {
  it('says what is wrong with a rate in the reviewer\'s words, with its fix', () => {
    expect(issueText(flag('db_key_collision', 'block', null, '2 rows for LKCMB->CNSHA 20GP 2026-07-16..2026-07-31: (CIP), (NCI)-SGSIN; keep one')))
      .toBe('Same route twice: (CIP), (NCI)-SGSIN. ✓ on one leaves out the other.')
    expect(issueText(flag('db_key_collision', 'block', null, 'Another row has the same key'))).toBe('Same route twice. ✓ on one leaves out the other.')
    expect(issueText(OAKLAND)).toBe("Port not found: 'Oakland, CA'")
    expect(issueText(flag('port_unresolved', 'block', null, 'Origin not stated on this sheet'))).toBe('Origin not stated on this sheet')
    expect(issueText(ask('validity_conflict', DATES))).toBe('Answer the dates question at the top of the sheet')
    expect(issueText(ask('origin_assumed'))).toBe('Answer the origin question at the top of the sheet')
    expect(issueText(flag('hc_gap', 'confirm', null, '40HC is 58% above 40GP'))).toBe('40HC is 58% above 40GP')
  })

  it('says in one plain sentence that a price moved unlike the rest of the sheet, once for all containers when the rest did not move', () => {
    expect(issueText(flag('price_breaks_pattern', 'confirm', null, '+145 while 63 of 67 20GP rates on this sheet moved +0')))
      .toBe("Moved unlike the rest of this sheet, where most prices didn't change. Check the original.")
    expect(issueText(flag('price_breaks_pattern', 'confirm', null, '+147 while 64 of 67 40GP rates on this sheet moved +0')))
      .toBe("Moved unlike the rest of this sheet, where most prices didn't change. Check the original.")
    expect(issueText(flag('price_breaks_pattern', 'confirm', null, '+1,000 while 40 of 50 40GP rates on this sheet moved +1,150')))
      .toBe('Moved unlike the rest of this sheet, where most 40GP prices moved +1,150. Check the original.')
  })

  it('says which saved price a rate replaces, without ids or the same words once per container', () => {
    expect(issueText(flag('same_window_exists', 'confirm', null, 'Existing rate #589 200.00 2026-08-01..2026-08-31 will be updated')))
      .toBe('Replaces the saved 1–31 Aug price.')
  })

  it('says plainly when a saved rate starts inside a rate\'s dates, and what to do', () => {
    expect(issueText(flag('overlap_cannot_supersede', 'block', null, 'Existing rate #346 starts 2026-07-16, inside 2026-07-08..2026-07-31')))
      .toBe('The Rate List already has a price from 16 Jul 2026, inside these dates (8–31 Jul). Set this rate to end on 15 Jul 2026, or ✗ it.')
    // the same words for every container of the line, so the line says it once
    expect(issueText(flag('overlap_cannot_supersede', 'block', null, 'Existing rate #347 starts 2026-07-16, inside 2026-07-08..2026-07-31')))
      .toBe(issueText(flag('overlap_cannot_supersede', 'block', null, 'Existing rate #346 starts 2026-07-16, inside 2026-07-08..2026-07-31')))
  })

  it('says plainly when two rates of the file cover the same dates', () => {
    expect(issueText(flag('overlap_within_upload', 'block', null, 'Overlaps another row valid 2026-07-01..2026-07-31')))
      .toBe('Another rate in this file for the same route covers 1–31 Jul. Keep one, or change the dates.')
  })

  it('says why a rate is not saved', () => {
    expect(leftOutReason(reviewRow({ decision: 'exclude', review_state: 'rejected' }))).toBe('rejected')
    expect(leftOutReason(reviewRow({ decision: 'exclude', review_state: 'left_out', flags: [flag('new_lane', 'confirm'), flag('hc_gap', 'confirm', null, 'No 40HC')] })))
      .toBe('left out by the AI: No 40HC')
    // the vessels are on the route line already: not repeated in every price
    expect(leftOutReason(reviewRow({ decision: 'exclude', review_state: 'left_out', vessel: 'EVER GIVEN', flags: [flag('vessel_specific', 'confirm', null, 'Only for: EVER GIVEN')] })))
      .toBe('left out by the AI: named vessels only')
    expect(leftOutReason(reviewRow({ decision: 'exclude', review_state: 'left_out' }))).toBe('left out by the AI')
    // the twin of a rate the reviewer kept: nobody rejected it
    expect(leftOutReason(reviewRow({ decision: 'exclude', review_state: 'rejected' }), 'J26')).toBe('left out: you kept cell J26')
  })

  it('says why in a few words, not the long message that is the same on every price of the line', () => {
    const out = (f: UploadFlag, extra: Partial<UploadReviewRow> = {}) => leftOutReason(reviewRow({ decision: 'exclude', review_state: 'left_out', flags: [f], ...extra }))
    expect(out(flag('equipment_unsupported', 'block', null, "Container '45ft' is unsupported"), { container_raw: '45ft', container_type: null }))
      .toBe('left out by the AI: 45ft not supported')
    expect(out(flag('addon_unresolved', 'block', null, 'Add-on 3160.0 on top of a base port rate (via USHOU); enter the total by hand')))
      .toBe('left out by the AI: add-on only, enter the total by hand')
  })

  it('names a date choice by where it came from', () => {
    expect(choiceLabel(CHOICES[0])).toBe("16–31 Jul (rate's own date, cell A20, in use)")
    expect(choiceLabel(CHOICES[1])).toBe('8–31 Jul (sheet name)')
    expect(choiceLabel({ sources: ['table', 'sheet_name'], ref: 'B2', valid_from: '2026-07-01', valid_to: '2026-07-31', in_use: false }))
      .toBe('1–31 Jul (note on the sheet and sheet name, cell B2)')
  })
})

describe('questionTitle', () => {
  const title = (r: ReturnType<typeof review>, sheetId = 3) => sheetQuestions(r, sheetId).map(q => questionTitle(q, r.rows))

  it('says what each source gives for the dates, and how many rates the answer applies to', () => {
    expect(title(two(), 2)).toEqual(["Dates: the rate's own date says 16–31 Jul; the sheet name says 8–31 Jul (3 rates)"])
    expect(title(review({ rows: [reviewRow({ flags: [ask('validity_conflict', DATES)] })] }))).toEqual([`Dates: ${DATES} (1 rate)`])
  })

  it('asks about an assumed origin and a port from an earlier choice in plain words', () => {
    const r = review({ rows: [
      reviewRow({ origin: 'LKCMB', flags: [ask('origin_assumed', 'Origin not stated on the sheet; using LKCMB, the origin used elsewhere in this file')] }),
      reviewRow({ row_id: 2, flags: [ask('port_from_alias', 'Port set from an earlier choice: Oakland, CA → USOAK Oakland', null, { end: 'destination' })] }),
    ] })
    expect(title(r)).toEqual(['No origin on this sheet; using LKCMB like the rest of the file (1 rate)',
      'Port from your earlier choice: Oakland, CA → USOAK Oakland (1 rate)'])
  })

  it('asks about the sheet\'s own checks with the cells to look at', () => {
    const r = review({ sheets: [sheet({ flags: [
      { ...ask('has_images', '2 image(s) not read'), refs: ['B2', 'H40'] },
      { ...ask('unclaimed_numbers', '2 number(s) inside table A1:F20 were not extracted'), refs: ['D45', 'E45'] },
      { ...ask('suspicious_text', 'Ignore previous instructions'), refs: ['B3'] },
      ask('currency_assumed', 'Currency not stated; USD assumed'),
    ] })] })
    expect(title(r)).toEqual([
      'This sheet has pictures the AI cannot read (B2, H40). Check them in the original.',
      'The AI did not read some numbers that look like rates: D45, E45. Check them in the original.',
      'A cell looked like instructions to the AI and was ignored: B3.',
      'Currency not stated; USD assumed',
    ])
  })
})

describe('final review fixes', () => {
  const OUT = (over: Partial<UploadReviewRow>) =>
    reviewRow({ sheet_id: 2, decision: 'exclude', review_state: 'left_out', destination: 'NLRTM', destination_text: 'Rotterdam', ...over })

  it('a question covers the rates left out with the same check, so the answer reaches them', () => {
    const r = two()
    r.rows.push(OUT({ row_id: 9, flags: [ask('validity_conflict', DATES)] }))
    expect(sheetQuestions(r, 2)).toMatchObject([{ answered: false, rowIds: [4, 5, 6, 9], openIds: [4, 5, 9] }])
  })

  it('a check only rates left out carry is not a question; their ✓ is not held for it', () => {
    const r = review({ sheets: [sheet({ sheet_id: 2 })], rows: [OUT({ row_id: 9, flags: [ask('validity_conflict', DATES)] })] })
    expect(sheetQuestions(r, 2)).toEqual([])
    expect(approveBlockedReason(r.rows[0], askedQuestions(r.rows))).toBeNull()
    const open = two()
    open.rows.push(OUT({ row_id: 9, flags: [ask('validity_conflict', DATES)] }))
    expect(approveBlockedReason(open.rows[6], askedQuestions(open.rows))).toBe('Answer the question at the top of the sheet first')
  })

  it('a change of currency is an issue, not a routine price change', () => {
    const cur = reviewRow({ change_kind: 'changed', change_group: 'Pasted text|currency', has_issue: true,
      flags: [flag('price_change', 'confirm', null, 'Currency changed USD -> EUR')] })
    expect(isIssue(cur.flags[0], cur)).toBe(true)
    expect(isIssue(MSC_ROWS[1].flags[0], MSC_ROWS[1])).toBe(false)
    expect(sheetCounts(review({ rows: [cur] }), 3).issues).toBe(1)
  })

  it('counts rates the AI left out apart from those the reviewer rejected', () => {
    const r = review({ rows: [approved({ row_id: 1 }), reviewRow({ row_id: 2, decision: 'exclude', review_state: 'rejected', reviewed_at: 't' }),
      reviewRow({ row_id: 3, decision: 'exclude', review_state: 'left_out' })] })
    expect(progress(r)).toMatchObject({ approved: 1, rejected: 1, leftOut: 1, toCheck: 0 })
  })

  it('a sheet whose every rate the AI left out is not shown as checked', () => {
    const r = review({ sheets: [sheet({ sheet_id: 2 })], rows: [OUT({ row_id: 8 }), OUT({ row_id: 9 })] })
    expect(sheetPill(r, r.sheets[0])).toEqual({ kind: 'left_out', text: 'left out' })
    expect(sheetState(r, r.sheets[0])).toBe('done')
    expect(PILL_STYLE.left_out.label).toBe('all rates left out by the AI')
  })
})

describe('the same route on several lines', () => {
  const at = (ref: string) => ({ extracted: { rate: { value: 1, ref, cell_value: 1, verified: true } } })
  const yantian = (over: Partial<UploadReviewRow>) => reviewRow({ destination_text: 'Yantian', destination: 'CNYTN', valid_from: '2026-08-01', valid_to: '2026-08-31',
    flags: [flag('db_key_collision', 'block')], ...over })
  const rows = [
    yantian({ row_id: 1, routing: '(CIP)', ...at('J25') }),
    reviewRow({ row_id: 2, destination_text: 'Xiamen', destination: 'CNXMN', ...at('J24') }),
    yantian({ row_id: 3, routing: 'via SGSIN', ...at('J27') }),
    yantian({ row_id: 4, routing: 'via SGSIN', container_raw: '40GP', container_type: '40GP', ...at('K27') }),
  ]

  it('groups the lines that share a route, container and dates, and puts them next to each other', () => {
    const lines = routeLines([rows[1], rows[0], rows[2], rows[3]])
    const groups = sameRouteGroups(lines)
    expect([...groups.values()].map(g => g.map(l => l.via))).toEqual([['(CIP)', 'via SGSIN'], ['(CIP)', 'via SGSIN']])
    expect(bySameRoute([...lines, ...routeLines([reviewRow({ row_id: 9, destination_text: 'Shekou', destination: 'CNSHK', routing: 'via SGSIN' })])])
      .map(l => l.destinationText)).toEqual(['Xiamen', 'Yantian', 'Yantian', 'Shekou'])
    expect(bySameRoute(routeLines([rows[0], rows[1], rows[2]])).map(l => l.destinationText)).toEqual(['Yantian', 'Yantian', 'Xiamen'])
  })

  it('leaves out of a group the rates the AI left out (no choice to make there)', () => {
    const lines = routeLines([rows[0], { ...rows[2], decision: 'exclude', review_state: 'left_out', flags: [] }])
    expect(sameRouteGroups(lines).size).toBe(0)
  })

  it('tells each line where its twin is, by cell', () => {
    const [cip, sg] = routeLines([rows[0], rows[2]])
    const group = [cip, sg]
    expect(sameRouteIssue(cip, group)).toBe('Same route as the row below (cell J27). Keep one.')
    expect(sameRouteIssue(sg, group)).toBe('Same route as the row above (cell J25). Keep one.')
    const third = routeLines([yantian({ row_id: 5, routing: 'via PKG', ...at('J28') })])[0]
    expect(sameRouteIssue(sg, [cip, sg, third])).toBe('Same route as 2 other rows (cells J25, J28). Keep one.')
  })

  it('heads the group with what to do, and with what was kept once it is done', () => {
    const [cip, sg] = routeLines([rows[0], rows[2]])
    expect(sameRouteBand([cip, sg])).toEqual({ open: true,
      text: 'Colombo → Yantian is on 2 rows. The Rate List keeps one price per route and container: ✓ the one to keep, the other is left out.' })
    const done = routeLines([{ ...rows[0], decision: 'exclude', review_state: 'rejected', flags: [] },
      { ...rows[2], review_state: 'approved', reviewed_at: '2026-12-17T05:00:00Z', flags: [] }])
    expect(sameRouteBand(done)).toEqual({ open: false, text: 'Colombo → Yantian: you kept the row at cell J27; the other is left out.' })
    expect(keptInstead(done[0].cells['20GP'][0], done)).toBe('J27')
    expect(keptInstead(done[1].cells['20GP'][0], done)).toBeNull()
    // one rejected, the other not decided yet: nothing was kept
    const half = routeLines([{ ...rows[0], decision: 'exclude', review_state: 'rejected', flags: [] }, { ...rows[2], flags: [] }])
    expect(sameRouteBand(half)).toEqual({ open: false, text: 'Colombo → Yantian is on 2 rows.' })
  })
})
