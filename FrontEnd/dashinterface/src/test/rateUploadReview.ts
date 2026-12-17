/** Sample review data for the rate review tests: the MSC message (5 rates on 3 routes). */
import type { RateUploadReview, UploadFlag, UploadReviewRow, UploadSheet } from '../api'

export const flag = (code: string, severity: UploadFlag['severity'], confirmed_by: number | null = null, message = code): UploadFlag =>
  ({ code, severity, message, refs: [], confirmed_by, confirmed_at: null })

export const reviewRow = (over: Partial<UploadReviewRow>): UploadReviewRow => ({
  row_id: 1, sheet_id: 3, table_ref: 'T1', extracted: {},
  origin_text: 'Colombo', origin: 'LKCMB', destination_text: 'Jebel Ali', destination: 'AEJEA', dest_place: null, routing: null,
  container_raw: '20GP', container_type: '20GP', cargo_type: 'dry', rate: 620, rate_raw: '620', currency: 'USD',
  valid_from: '2026-12-14', valid_to: '2027-01-15', free_time: null, transit: null, tr_ln_id: 4, vessel: null, note: null,
  special_remark: null, change_kind: 'no_baseline', prev_rate: null, delta: null, change_group: 'Pasted text|new',
  flags: [flag('new_lane', 'confirm')], decision: 'include', edits: [], blocked: true,
  review_state: 'to_check', has_issue: false, reviewed_by: null, reviewed_at: null, prev_valid_from: null, prev_valid_to: null,
  ...over,
})

/** The MSC message: 5 rates on 3 routes; Jebel Ali 40HC is a price change from 900. */
export const MSC_ROWS: UploadReviewRow[] = [
  reviewRow({ row_id: 1 }),
  reviewRow({ row_id: 2, container_raw: '40HC', container_type: '40HC', rate: 980, change_kind: 'changed', prev_rate: 900, delta: 80,
    change_group: 'Pasted text|40HC|USD|+80', flags: [flag('price_change', 'confirm')] }),
  reviewRow({ row_id: 3, destination_text: 'Nhava Sheva', destination: 'INNSA', rate: 310 }),
  reviewRow({ row_id: 4, destination_text: 'Nhava Sheva', destination: 'INNSA', container_raw: '40HC', container_type: '40HC', rate: 540 }),
  reviewRow({ row_id: 5, destination_text: 'Felixstowe', destination: 'GBFXT', container_raw: '40HC', container_type: '40HC', rate: 1950 }),
]

export const sheet = (over: Partial<UploadSheet> = {}): UploadSheet => ({
  sheet_id: 3, sheet_index: 0, sheet_name: 'Pasted text', status: 'read', tr_ln_id: 4, suggested_tr_ln_id: 4,
  signals: {}, flags: [], row_count: 5, ...over,
})

export const review = (over: Partial<RateUploadReview> = {}): RateUploadReview => ({
  upload: { upload_id: 7, lin_id: 45, filename: 'pasted-text.txt', source_kind: 'text', status: 'review', progress: {},
    error: null, stale: false, created_at: '', approved_at: null },
  summary: { rows: 5, ai_seconds: 14 }, flags: [], sheets: [sheet()], groups: [], rows: MSC_ROWS,
  can_approve: false, blockers: 5, approval_preview: { insert: 4, update: 1, unchanged: 0, trim: 1, excluded: 0 },
  questions: [], progress: { to_check: 5, questions: 0, failed_sheets: [], approved: 0, checked: 0, total: 5 },
  ...over,
})
