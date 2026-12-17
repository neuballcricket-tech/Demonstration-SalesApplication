import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, useLocation } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { RateUploadReview as Review, UploadFlag, UploadReviewRow } from '../../../api'
import { flag, MSC_ROWS, review, reviewRow, sheet } from '../../../test/rateUploadReview'
import { RateUploadReview } from './RateUploadReview'
import { LEGEND } from './reviewModel'

const api = vi.hoisted(() => ({
  apiGetRateUploadReview: vi.fn(), apiConfirmUploadFlags: vi.fn(), apiApproveRateUpload: vi.fn(), apiDiscardRateUpload: vi.fn(),
  apiPatchUploadRow: vi.fn(), apiPatchUploadSheet: vi.fn(), apiReviewUploadRows: vi.fn(), apiEditUploadRows: vi.fn(), apiValidatePort: vi.fn(),
}))
vi.mock('../../../api', async (importOriginal) => ({ ...(await importOriginal<typeof import('../../../api')>()), ...api }))

const LANES = [{ trln_id: 4, trln_name: 'Far East' }, { trln_id: 9, trln_name: 'Mediterranean' }]

// ---- ONE's July workbook, cut down: FAR EAST (clean rates, a duplicate pair, a port not found) and MED (a dates question) ----

const DATES = 'Using 2026-07-16..2026-07-31; sheet name says 2026-07-08..2026-07-31'
const CHOICES = [
  { sources: ['row' as const], ref: 'A20', valid_from: '2026-07-16', valid_to: '2026-07-31', in_use: true },
  { sources: ['sheet_name' as const], ref: null, valid_from: '2026-07-08', valid_to: '2026-07-31', in_use: false },
]
const dates = (confirmed_by: number | null = null): UploadFlag => ({ ...flag('validity_conflict', 'confirm', confirmed_by, DATES), choices: CHOICES })
const COLLIDE = '2 rows for LKCMB->CNSHA 20GP 2026-07-16..2026-07-31: (CIP), (NCI)-SGSIN; keep one'
const OAK: UploadFlag = { ...flag('port_unresolved', 'block', null, "Destination 'Oakland, CA' not found (candidates USOAK, USDN8)"),
  end: 'destination', candidates: [{ code: 'USOAK', name: 'Oakland' }, { code: 'USDN8', name: 'Oakland' }] }
const row = (over: Partial<UploadReviewRow>) =>
  reviewRow({ valid_from: '2026-07-16', valid_to: '2026-07-31', sheet_id: 1, change_kind: 'new', change_group: null, rate: 100, ...over })
const done = (r: UploadReviewRow, state: 'approved' | 'rejected' = 'approved'): UploadReviewRow =>
  ({ ...r, review_state: state, has_issue: false, reviewed_by: 7, reviewed_at: '2026-12-16T10:00:00Z', decision: state === 'approved' ? 'include' : 'exclude' })

const ROWS = [
  row({ row_id: 1, destination_text: 'Singapore', destination: 'SGSIN' }),
  row({ row_id: 2, destination_text: 'Singapore', destination: 'SGSIN', container_type: '40HC', container_raw: '40HC', rate: 180, change_kind: 'changed',
    prev_rate: 150, delta: 30, prev_valid_from: '2026-07-01', prev_valid_to: '2026-07-15', flags: [flag('price_change', 'confirm')] }),
  row({ row_id: 3, destination_text: 'Shanghai', destination: 'CNSHA', routing: '(CIP)', has_issue: true,
    flags: [flag('new_lane', 'confirm'), flag('db_key_collision', 'block', null, COLLIDE)] }),
  row({ row_id: 4, destination_text: 'Shanghai', destination: 'CNSHA', routing: '(NCI)-SGSIN', has_issue: true,
    flags: [flag('new_lane', 'confirm'), flag('db_key_collision', 'block', null, COLLIDE)] }),
  row({ row_id: 5, destination_text: 'Oakland, CA', destination: null, has_issue: true, flags: [flag('new_lane', 'confirm'), OAK] }),
  row({ row_id: 6, sheet_id: 2, destination_text: 'Rotterdam', destination: 'NLRTM', has_issue: true, flags: [dates()] }),
  row({ row_id: 7, sheet_id: 2, destination_text: 'Rotterdam', destination: 'NLRTM', container_type: '40HC', container_raw: '40HC', has_issue: true, flags: [dates()] }),
  row({ row_id: 8, sheet_id: 2, destination_text: 'Valencia', destination: 'ESVLC', decision: 'exclude', review_state: 'left_out',
    flags: [flag('vessel_specific', 'confirm', null, 'Only for: EVER GIVEN')] }),
]

const workbook = (over: Partial<Review> = {}) => review({
  upload: { ...review().upload, filename: 'ONE July.xlsx', source_kind: 'xlsx', lin_id: 52 },
  sheets: [sheet({ sheet_id: 1, sheet_name: 'FAR EAST ', sheet_index: 0, tr_ln_id: 4 }), sheet({ sheet_id: 2, sheet_name: 'MED', sheet_index: 1, tr_ln_id: 9 })],
  rows: ROWS,
  approval_preview: { insert: 1, update: 1, unchanged: 0, trim: 0, excluded: 6 },
  ...over,
})
/** Only Singapore left, both prices approved: ready to save. */
const ready = () => workbook({ sheets: [sheet({ sheet_id: 1, sheet_name: 'FAR EAST', tr_ln_id: 4 })], rows: [done(ROWS[0]), done(ROWS[1])] })

/** Shows the address, as a reload would read it. */
const Where = () => <output aria-label="Address">{useLocation().search}</output>

async function renderReview(data: Review, address = '/record-rate?upload=7') {
  api.apiGetRateUploadReview.mockResolvedValue(data)
  const onFlash = vi.fn()
  const onDone = vi.fn()
  render(
    <MemoryRouter initialEntries={[address]}>
      <RateUploadReview uploadId={7} carrierName="ONE" tradeLanes={LANES as never} onFlash={onFlash} onDone={onDone} />
      <Where />
    </MemoryRouter>,
  )
  await screen.findByText(/^ONE · Tariff/)
  return { onFlash, onDone, user: userEvent.setup({ delay: null }) }
}

const table = (name: string) => screen.getByRole('table', { name: `Rates on ${name}` })
// the lines of a sheet, without the header and the bands over the lines of one route
const lines = (name: string) => within(table(name)).getAllByRole('row').slice(1).filter(r => !r.hasAttribute('data-band'))
const btn = (name: string | RegExp) => screen.getByRole('button', { name })

beforeEach(() => {
  for (const fn of Object.values(api)) fn.mockReset()
  api.apiConfirmUploadFlags.mockResolvedValue({ message: 'ok' })
  api.apiReviewUploadRows.mockResolvedValue({ rows: [] })
  api.apiEditUploadRows.mockResolvedValue({ rows: [] })
  api.apiPatchUploadRow.mockResolvedValue({ rows: [] })
  api.apiPatchUploadSheet.mockResolvedValue(sheet())
})

describe('RateUploadReview: sheets and questions', () => {
  it('shows one tab per Excel sheet, in order, with what is left on it; the arrow keys move between tabs', async () => {
    const { user } = await renderReview(workbook())
    const tabs = screen.getAllByRole('tab')
    expect(tabs).toHaveLength(2)
    expect(tabs[0]).toHaveTextContent('FAR EAST')
    expect(tabs[0]).toHaveTextContent('⚠ 3')
    expect(tabs[1]).toHaveTextContent('MED')
    expect(tabs[1]).toHaveTextContent('⚠ 1')
    expect(tabs[0]).toHaveAttribute('aria-selected', 'true')
    expect(table('FAR EAST')).toBeInTheDocument()

    await user.click(tabs[0])
    await user.keyboard('{ArrowRight}')
    expect(screen.getAllByRole('tab')[1]).toHaveAttribute('aria-selected', 'true')
    expect(screen.getAllByRole('tab')[1]).toHaveFocus()
    expect(table('MED')).toBeInTheDocument()
  })

  it('keeps the sheet open in the address, so a reload opens the same sheet', async () => {
    const { user } = await renderReview(workbook(), '/record-rate?upload=7&sheet=2')
    expect(screen.getAllByRole('tab')[1]).toHaveAttribute('aria-selected', 'true')
    expect(table('MED')).toBeInTheDocument()

    await user.click(screen.getAllByRole('tab')[0])
    expect(screen.getByRole('status', { name: 'Address' })).toHaveTextContent('?upload=7&sheet=1')
  })

  it('asks the dates question once for the sheet; keeping the dates in use confirms that check on its rates', async () => {
    const { user } = await renderReview(workbook())
    await user.click(screen.getByRole('tab', { name: /MED/ }))
    const group = screen.getByRole('radiogroup', { name: "Dates: the rate's own date says 16–31 Jul; the sheet name says 8–31 Jul (2 rates)" })
    expect(within(group).getByRole('radio', { name: "16–31 Jul (rate's own date, cell A20, in use)" })).toBeChecked()
    await user.click(btn('Use these dates'))
    expect(api.apiConfirmUploadFlags).toHaveBeenCalledWith(7, { row_ids: [6, 7], flag_code: 'validity_conflict', flag_message: DATES })
    await waitFor(() => expect(api.apiGetRateUploadReview).toHaveBeenCalledTimes(2))
  })

  it('sets the other dates on every rate the question covers', async () => {
    const { user } = await renderReview(workbook())
    await user.click(screen.getByRole('tab', { name: /MED/ }))
    await user.click(screen.getByRole('radio', { name: '8–31 Jul (sheet name)' }))
    await user.click(btn('Use these dates'))
    expect(api.apiEditUploadRows).toHaveBeenCalledWith(7, [6, 7], { valid_from: '2026-07-08', valid_to: '2026-07-31' })
    expect(api.apiConfirmUploadFlags).not.toHaveBeenCalled()
  })

  it('folds an answered question to one line that can be reopened', async () => {
    const { user } = await renderReview(workbook({ rows: ROWS.map(r => r.sheet_id === 2 && r.row_id !== 8 ? { ...r, has_issue: false, flags: [dates(7)] } : r) }))
    await user.click(screen.getByRole('tab', { name: /MED/ }))
    expect(screen.queryByRole('radiogroup')).not.toBeInTheDocument()
    expect(screen.getByText('Dates: 16–31 Jul')).toBeInTheDocument()
    await user.click(btn('Change the answer to: Dates'))
    expect(screen.getByRole('radiogroup')).toBeInTheDocument()
  })

  it('shows only the rates a question covers when asked', async () => {
    const { user } = await renderReview(workbook())
    await user.click(screen.getByRole('tab', { name: /MED/ }))
    expect(lines('MED')).toHaveLength(2)
    await user.click(btn('Show these 2 rates'))
    expect(lines('MED')).toHaveLength(1)
    await user.click(btn('Show all rates'))
    expect(lines('MED')).toHaveLength(2)
  })

  it('asks for a check on the sheet itself, and asks only to reject a sheet that could not be read', async () => {
    const { user } = await renderReview(workbook({ sheets: [
      sheet({ sheet_id: 1, sheet_name: 'FAR EAST', flags: [{ ...flag('has_images', 'confirm', null, '1 image(s) not read'), refs: ['B2'] }] }),
      sheet({ sheet_id: 9, sheet_name: 'BAD', sheet_index: 2, status: 'failed', row_count: 0, flags: [flag('sheet_unreadable', 'block', null, 'boom')] }),
    ], rows: ROWS.slice(0, 2) }))
    expect(screen.getByText('This sheet has pictures the AI cannot read (B2). Check them in the original.')).toBeInTheDocument()
    await user.click(btn('I checked'))
    expect(api.apiConfirmUploadFlags).toHaveBeenCalledWith(7, { sheet_id: 1, flag_code: 'has_images', flag_message: '1 image(s) not read' })

    expect(screen.getByRole('tab', { name: /BAD/ })).toHaveTextContent("couldn't read")
    await user.click(screen.getByRole('tab', { name: /BAD/ }))
    expect(screen.getByText('This sheet could not be read.')).toBeInTheDocument()
    expect(btn('Reject sheet')).toBeEnabled()
  })
})

describe('RateUploadReview: approving and rejecting rates', () => {
  it('approves the sheet\'s rates with no issues in one click and merges what comes back, without reloading', async () => {
    api.apiReviewUploadRows.mockResolvedValue({ rows: [done(ROWS[0]), done(ROWS[1])] })
    const { user } = await renderReview(workbook())
    await user.click(btn('Approve the 2 rates with no issues'))
    expect(api.apiReviewUploadRows).toHaveBeenCalledWith(7, [1, 2], 'approve')
    await waitFor(() => expect(btn('Approve Colombo to Singapore, 20GP: 100')).toHaveAttribute('aria-pressed', 'true'))
    expect(api.apiGetRateUploadReview).toHaveBeenCalledTimes(1)
    expect(screen.queryByRole('button', { name: /rates? with no issues/ })).not.toBeInTheDocument()
  })

  it('shows each price with its comparison, and the line\'s issue with its fix', async () => {
    await renderReview(workbook())
    expect(lines('FAR EAST')[0]).toHaveTextContent('▲ 30 from 150 (1–15 Jul)')
    expect(within(lines('FAR EAST')[0]).getByText('new route')).toBeInTheDocument()
    expect(within(lines('FAR EAST')[1]).getByText('Same route as the row below. Keep one.')).toBeInTheDocument()
    expect(within(lines('FAR EAST')[2]).getByText('Same route as the row above. Keep one.')).toBeInTheDocument()
    expect(screen.getByText(/Colombo → Shanghai is on 2 rows\./)).toBeInTheDocument()
    expect(within(lines('FAR EAST')[3]).getByText("Port not found: 'Oakland, CA'")).toBeInTheDocument()
    expect(within(lines('FAR EAST')[3]).getByText((_, el) => el?.tagName === 'DIV' && el.textContent === 'LKCMB → ?')).toBeInTheDocument()   // the ? in amber
  })

  it('keeps ✓ off a rate with an open question, and says why', async () => {
    const { user } = await renderReview(workbook())
    await user.click(screen.getByRole('tab', { name: /MED/ }))
    const ok = btn('Approve Colombo to Rotterdam, 20GP: 100')
    expect(ok).toHaveAttribute('aria-disabled', 'true')
    expect(ok).toHaveAccessibleDescription('Answer the question at the top of the sheet first')
    await user.click(ok)
    expect(api.apiReviewUploadRows).not.toHaveBeenCalled()
  })

  it('rejects one price, and a second click undoes it', async () => {
    api.apiReviewUploadRows.mockResolvedValueOnce({ rows: [done(ROWS[0], 'rejected')] })
    const { user } = await renderReview(workbook())
    await user.click(btn('Reject Colombo to Singapore, 20GP: 100'))
    expect(api.apiReviewUploadRows).toHaveBeenCalledWith(7, [1], 'reject')
    await waitFor(() => expect(btn('Reject Colombo to Singapore, 20GP: 100 (rejected)')).toHaveAttribute('aria-pressed', 'true'))
    await user.click(btn('Reject Colombo to Singapore, 20GP: 100 (rejected)'))
    expect(api.apiReviewUploadRows).toHaveBeenLastCalledWith(7, [1], 'reset')
  })

  it('a line\'s ✓ acts only on its prices still to check', async () => {
    const { user } = await renderReview(workbook({ rows: [ROWS[0], done(ROWS[1]), ...ROWS.slice(2)] }))
    await user.click(btn('Approve the line Colombo to Singapore'))
    expect(api.apiReviewUploadRows).toHaveBeenCalledWith(7, [1], 'approve')
  })

  it('keeps a line\'s ✓ off while a price on it has a problem, and says which', async () => {
    await renderReview(workbook())
    const ok = btn('Approve the line Colombo to Oakland, CA')
    expect(ok).toHaveAttribute('aria-disabled', 'true')
    expect(ok).toHaveAccessibleDescription("Destination 'Oakland, CA' not found (candidates USOAK, USDN8)")
  })

  it('fixes a port not found with one of the ports the AI found', async () => {
    const { user } = await renderReview(workbook())
    await user.click(within(lines('FAR EAST')[3]).getByRole('button', { name: 'USOAK Oakland' }))
    expect(api.apiPatchUploadRow).toHaveBeenCalledWith(7, 5, { destination: 'USOAK' })
  })

  it('works from the keyboard: A approves the focused line, X rejects it, and typing in the search does neither', async () => {
    const { user } = await renderReview(workbook())
    lines('FAR EAST')[0].focus()
    await user.keyboard('a')
    expect(api.apiReviewUploadRows).toHaveBeenCalledWith(7, [1, 2], 'approve')
    await waitFor(() => expect(btn('Approve the line Colombo to Singapore')).not.toHaveAttribute('aria-disabled', 'true'))
    await user.keyboard('{ArrowDown}')
    expect(lines('FAR EAST')[1]).toHaveFocus()
    await user.keyboard('x')
    expect(api.apiReviewUploadRows).toHaveBeenLastCalledWith(7, [3], 'reject')
    await user.type(screen.getByRole('searchbox', { name: 'Search port' }), 'a')
    expect(api.apiReviewUploadRows).toHaveBeenCalledTimes(2)
  })

  it('keeps the keyboard on the table when a filter hides the line just approved: the next line takes the focus', async () => {
    const { user } = await renderReview(workbook())
    await user.click(btn(/^To check/))
    api.apiReviewUploadRows.mockResolvedValue({ rows: [done(ROWS[0]), done(ROWS[1])] })
    lines('FAR EAST')[0].focus()
    await user.keyboard('a')
    await waitFor(() => expect(lines('FAR EAST')[0]).toHaveTextContent('Shanghai'))
    expect(lines('FAR EAST')[0]).toHaveFocus()
  })

  it('keeps the focus on a question once it is answered', async () => {
    const answered = workbook({ rows: ROWS.map(r => r.sheet_id === 2 && r.row_id !== 8 ? { ...r, flags: [dates(7)], has_issue: false } : r) })
    const { user } = await renderReview(workbook())
    await user.click(screen.getByRole('tab', { name: /MED/ }))
    api.apiGetRateUploadReview.mockResolvedValue(answered)
    await user.click(btn('Use these dates'))
    const change = await screen.findByRole('button', { name: 'Change the answer to: Dates' })
    expect(change).toHaveFocus()
  })

  it('keeps the focus on a question once it is answered, also when the browser blurs the button it disables', async () => {
    // Chrome blurs a focused button the moment it is disabled (the busy state while the answer saves); jsdom does not
    const fixup = new MutationObserver(ms => ms.forEach(m => {
      const el = m.target as HTMLButtonElement
      if (el.disabled && document.activeElement === el) el.blur()
    }))
    fixup.observe(document.body, { subtree: true, attributes: true, attributeFilter: ['disabled'] })
    try {
      const answered = workbook({ rows: ROWS.map(r => r.sheet_id === 2 && r.row_id !== 8 ? { ...r, flags: [dates(7)], has_issue: false } : r) })
      const { user } = await renderReview(workbook())
      await user.click(screen.getByRole('tab', { name: /MED/ }))
      api.apiGetRateUploadReview.mockResolvedValue(answered)
      await user.click(btn('Use these dates'))
      const change = await screen.findByRole('button', { name: 'Change the answer to: Dates' })
      expect(change).toHaveFocus()
    } finally {
      fixup.disconnect()
    }
  })

  it('moves the focus to "Bring the sheet back" after rejecting a sheet, and back to "Reject sheet" after bringing it back', async () => {
    const { user } = await renderReview(workbook())
    const rejected = workbook({ sheets: [sheet({ sheet_id: 1, sheet_name: 'FAR EAST ', sheet_index: 0, tr_ln_id: 4, status: 'skipped' }),
      sheet({ sheet_id: 2, sheet_name: 'MED', sheet_index: 1, tr_ln_id: 9 })] })
    await user.click(btn('Reject sheet'))
    api.apiGetRateUploadReview.mockResolvedValue(rejected)
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Reject sheet' }))
    const back = await screen.findByRole('button', { name: 'Bring the sheet back' })
    await waitFor(() => expect(back).toHaveFocus())
    api.apiGetRateUploadReview.mockResolvedValue(workbook())
    await user.click(back)
    await waitFor(() => expect(btn('Reject sheet')).toHaveFocus())
  })

  it('lets a screen reader hear what is written under a price: its change, or why the AI left it out', async () => {
    const { user } = await renderReview(workbook())
    const price = (name: RegExp) => screen.getByRole('button', { name })
    expect(price(/^(?!Approve|Reject).* to Singapore, 40HC: 180$/)).toHaveAccessibleDescription(/30 from 150/)
    await user.click(screen.getByRole('tab', { name: /MED/ }))
    expect(price(/^(?!Approve|Reject).* to Valencia, 20GP: 100 \(left out\)$/)).toHaveAccessibleDescription(/EVER GIVEN|vessel/i)
  })

  it('filters the lines by state and by port', async () => {
    const { user } = await renderReview(workbook())
    expect(lines('FAR EAST')).toHaveLength(4)
    await user.click(btn('Issues (3)'))
    expect(lines('FAR EAST')).toHaveLength(3)
    await user.click(btn('All (4)'))
    await user.type(screen.getByRole('searchbox', { name: 'Search port' }), 'cnsha')
    expect(lines('FAR EAST')).toHaveLength(2)
  })

  it('rejects a sheet after asking, and brings it back', async () => {
    const { user } = await renderReview(workbook())
    await user.click(btn('Reject sheet'))
    const dialog = screen.getByRole('dialog', { name: 'Reject FAR EAST?' })
    expect(dialog).toHaveTextContent('Its 5 rates will not be saved.')
    api.apiGetRateUploadReview.mockResolvedValue(workbook({ sheets: [sheet({ sheet_id: 1, sheet_name: 'FAR EAST', status: 'skipped' }), workbook().sheets[1]],
      rows: ROWS.map(r => r.sheet_id === 1 ? done(r, 'rejected') : r) }))
    await user.click(within(dialog).getByRole('button', { name: 'Reject sheet' }))
    expect(api.apiPatchUploadSheet).toHaveBeenCalledWith(7, 1, { skip: true })
    await user.click(await screen.findByRole('button', { name: 'Bring the sheet back' }))
    expect(api.apiPatchUploadSheet).toHaveBeenLastCalledWith(7, 1, { skip: false })
  })

  it('edits a rate from its dialog and merges the rates that come back', async () => {
    api.apiPatchUploadRow.mockResolvedValue({ rows: [{ ...ROWS[0], rate: 120 }] })
    const { user } = await renderReview(workbook())
    await user.click(btn('Colombo to Singapore, 20GP: 100'))
    const dialog = screen.getByRole('dialog', { name: 'Colombo → Singapore · 20GP' })
    expect(within(dialog).queryByRole('button', { name: /Leave this rate out|Put it back/ })).not.toBeInTheDocument()
    const rate = within(dialog).getByRole('spinbutton', { name: 'Rate' })
    await user.clear(rate)
    await user.type(rate, '120')
    await user.click(within(dialog).getByRole('button', { name: 'Save' }))
    expect(api.apiPatchUploadRow).toHaveBeenCalledWith(7, 1, { rate: 120 })
    expect(await screen.findByRole('button', { name: 'Colombo to Singapore, 20GP: 120' })).toBeInTheDocument()
    expect(api.apiGetRateUploadReview).toHaveBeenCalledTimes(1)
  })

  it('shows a legend for every colour and mark it uses', async () => {
    await renderReview(workbook())
    const legend = screen.getByRole('note', { name: 'Legend' })
    for (const item of LEGEND) expect(legend).toHaveTextContent(item.label)
    expect(legend).toHaveTextContent('A approve · X reject · U undo · Enter open')
  })

  it('draws the "still to check" row swatch as a whole box, not one missing its left side', async () => {
    await renderReview(workbook())
    const swatch = within(screen.getByRole('note', { name: 'Legend' })).getByText('still to check').previousElementSibling
    expect(swatch).not.toHaveClass('border-l-transparent')
    expect(swatch).toHaveClass('border-line', 'bg-surface')
  })
})

describe('RateUploadReview: saving', () => {
  it('keeps Save off, saying what is left, until every sheet is done', async () => {
    await renderReview(workbook())
    expect(btn('7 rates still to check')).toBeDisabled()
    expect(screen.getByText(/0 of 2 sheets done/)).toBeInTheDocument()
  })

  it('says what finishing will do, then shows what was saved', async () => {
    api.apiApproveRateUpload.mockResolvedValue({ upload_id: 7, inserted: 1, updated: 1, unchanged: 0, trimmed: 0, excluded: 0, tar_ids: [] })
    const { user, onDone } = await renderReview(ready())
    await user.click(btn('Finish review'))
    const dialog = await screen.findByRole('dialog', { name: 'Finish the review of this ONE file?' })
    expect(api.apiGetRateUploadReview).toHaveBeenCalledTimes(2)              // recounted on the server's copy
    expect(dialog).toHaveTextContent('Saves 2 approved rates not in the Rate List yet')
    expect(within(dialog).getByText('Singapore 40HC: 150 → 180 (▲ 30)')).toBeInTheDocument()
    expect(within(dialog).queryByRole('checkbox')).not.toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', { name: 'Finish review' }))
    expect(api.apiApproveRateUpload).toHaveBeenCalledWith(7)
    expect(await screen.findByText('✓ 2 ONE rates added to the Rate List (1 new, 1 updated)')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Open Rate List' })).toHaveAttribute('href', '/rate-list')
    await user.click(btn('Upload another file'))
    expect(onDone).toHaveBeenCalled()
  })

  it('keeps the dialog open and reloads when saving fails', async () => {
    api.apiApproveRateUpload.mockRejectedValue(new Error('1 rate still to check'))
    const { user, onFlash, onDone } = await renderReview(ready())
    await user.click(btn('Finish review'))
    const dialog = await screen.findByRole('dialog', { name: 'Finish the review of this ONE file?' })
    await user.click(within(dialog).getByRole('button', { name: 'Finish review' }))
    await waitFor(() => expect(onFlash).toHaveBeenCalledWith('1 rate still to check'))
    expect(api.apiGetRateUploadReview).toHaveBeenCalledTimes(3)
    expect(onDone).not.toHaveBeenCalled()
  })

  it('asks before rejecting the whole upload', async () => {
    api.apiDiscardRateUpload.mockResolvedValue({ message: 'ok' })
    const { user, onDone } = await renderReview(workbook())
    await user.click(btn('Reject upload'))
    const dialog = screen.getByRole('dialog', { name: 'Reject this upload?' })
    expect(dialog).toHaveTextContent('Nothing from this file will be saved.')
    await user.click(within(dialog).getByRole('button', { name: 'Reject upload' }))
    expect(api.apiDiscardRateUpload).toHaveBeenCalledWith(7)
    await waitFor(() => expect(onDone).toHaveBeenCalled())
  })

  it('counts the rates in the Rate List, and says finishing keeps them and ends Undo', async () => {
    const inList = (r: UploadReviewRow, action: UploadReviewRow['approval_action']) => ({ ...done(r), approval_action: action })
    const { user } = await renderReview(workbook({ sheets: [sheet({ sheet_id: 1, sheet_name: 'FAR EAST', tr_ln_id: 4 })],
      rows: [inList(ROWS[0], 'inserted'), inList(ROWS[1], 'replaced_same_window'), done(ROWS[2], 'rejected')] }))
    expect(screen.getByText(/✓ 2 approved \(2 in the Rate List\)/)).toBeInTheDocument()
    await user.click(btn('Finish review'))
    const dialog = await screen.findByRole('dialog', { name: 'Finish the review of this ONE file?' })
    expect(dialog).toHaveTextContent('2 rates are in the Rate List already (1 new, 1 updated)')
    expect(dialog).toHaveTextContent('1 rate not saved (rejected or left out)')
    expect(dialog).toHaveTextContent('After this, Undo is no longer offered here')
    expect(dialog).not.toHaveTextContent('not in the Rate List yet')
  })

  it('says the rates in the Rate List stay there when the upload is rejected', async () => {
    api.apiDiscardRateUpload.mockResolvedValue({ message: 'ok' })
    const { user, onFlash } = await renderReview(workbook({ rows: [{ ...done(ROWS[0]), approval_action: 'inserted' }, ...ROWS.slice(1)] }))
    await user.click(btn('Reject upload'))
    const dialog = screen.getByRole('dialog', { name: 'Reject this upload?' })
    expect(dialog).toHaveTextContent('The 1 rate you approved is in the Rate List already and stays there. Undo it first to take it out.')
    await user.click(within(dialog).getByRole('button', { name: 'Reject upload' }))
    await waitFor(() => expect(onFlash).toHaveBeenCalledWith('Upload rejected: the 1 rate already in the Rate List stays there'))
  })

  it('says a rate in the Rate List is changed after Undo, and does not offer to save the edit', async () => {
    const { user } = await renderReview(workbook({ rows: [{ ...done(ROWS[0]), approval_action: 'inserted' }, ...ROWS.slice(1)] }))
    await user.click(btn('Colombo to Singapore, 20GP: 100 (in the Rate List)'))
    const dialog = screen.getByRole('dialog', { name: 'Colombo → Singapore · 20GP' })
    expect(dialog).toHaveTextContent('This rate is in the Rate List. Undo it first to change it.')
    expect(within(dialog).getByRole('button', { name: 'Save' })).toBeDisabled()
  })

  it('names a sheet that could not be read as the reason Save waits', async () => {
    await renderReview(workbook({ sheets: [sheet({ sheet_id: 1, sheet_name: 'FAR EAST' }), sheet({ sheet_id: 9, sheet_name: 'BAD ', status: 'failed' })],
      rows: [done(ROWS[0])] }))
    expect(btn('Reject "BAD" (couldn\'t read)')).toBeDisabled()
  })

  it('shows a pasted message without tabs', async () => {
    await renderReview(review({ rows: MSC_ROWS }))
    expect(screen.queryByRole('tablist')).not.toBeInTheDocument()
    expect(screen.getByText('From a pasted message')).toBeInTheDocument()
    expect(table('Pasted text')).toBeInTheDocument()
  })
})

describe('RateUploadReview: final review fixes', () => {
  it('sends the answer to a sheet question to the rates the AI left out too, so their ✓ works afterwards', async () => {
    const rows = ROWS.map(r => r.row_id === 8 ? { ...r, flags: [...r.flags, dates()] } : r)
    const { user } = await renderReview(workbook({ rows }))
    await user.click(screen.getByRole('tab', { name: /MED/ }))
    await user.click(btn('Use these dates'))
    expect(api.apiConfirmUploadFlags).toHaveBeenCalledWith(7, { row_ids: [6, 7, 8], flag_code: 'validity_conflict', flag_message: DATES })
  })

  it('shows ✗ pressed only for a rate the reviewer rejected, and counts the AI\'s left-out rates apart', async () => {
    const { user } = await renderReview(workbook())
    expect(screen.getByText(/1 left out by the AI/)).toBeInTheDocument()
    await user.click(screen.getByRole('tab', { name: /MED/ }))
    expect(btn('Reject Colombo to Valencia, 20GP: 100 (left out)')).toHaveAttribute('aria-pressed', 'false')
    expect(screen.getByText('left out by the AI: Only for: EVER GIVEN')).toBeInTheDocument()
  })

  it('says the same issue once per line, however many prices carry it', async () => {
    const msg = (c: string) => `2 rows for LKCMB->CNSHA ${c} 2026-07-16..2026-07-31: (CIP), (NCI)-SGSIN; keep one`
    const collide = (id: number, c: string, routing: string) => row({ row_id: id, destination_text: 'Shanghai', destination: 'CNSHA', routing,
      container_type: c, container_raw: c, has_issue: true, flags: [flag('db_key_collision', 'block', null, msg(c))] })
    await renderReview(workbook({ sheets: [sheet({ sheet_id: 1, sheet_name: 'FAR EAST', tr_ln_id: 4 })],
      rows: [collide(3, '20GP', '(CIP)'), collide(13, '40HC', '(CIP)'), collide(4, '20GP', '(NCI)-SGSIN'), collide(14, '40HC', '(NCI)-SGSIN')] }))
    const line = lines('FAR EAST')[0]
    expect(within(line).getAllByText(/^Same route as/)).toHaveLength(1)
  })

  it('keeps the table to one tab stop: only the focused line\'s buttons are in the tab order', async () => {
    const { user } = await renderReview(workbook())
    const [first, second] = lines('FAR EAST')
    const tabbable = (tr: HTMLElement) => within(tr).getAllByRole('button').filter(b => b.tabIndex !== -1).length
    expect(tabbable(first)).toBeGreaterThan(0)
    expect(tabbable(second)).toBe(0)
    second.focus()
    await user.keyboard('{ArrowUp}{ArrowDown}')
    expect(tabbable(lines('FAR EAST')[1])).toBeGreaterThan(0)
    expect(tabbable(lines('FAR EAST')[0])).toBe(0)
  })

  it('names the ✗ filter as the row legend does, since it also lists the rates the AI left out', async () => {
    const { user } = await renderReview(workbook())
    await user.click(screen.getByRole('tab', { name: /MED/ }))
    expect(screen.getByRole('button', { name: /Rejected or left out \(\d+\)/ })).toBeInTheDocument()
  })

  it('keeps the previous rate\'s dates on one line under the price', async () => {
    await renderReview(workbook())
    expect(within(lines('FAR EAST')[0]).getByText('(1–15 Jul)')).toHaveClass('whitespace-nowrap')
  })
})
