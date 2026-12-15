import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { RateUploadReview as Review } from '../../../api'
import { flag, MSC_ROWS, review, reviewRow, sheet } from '../../../test/rateUploadReview'
import { RateUploadReview } from './RateUploadReview'

const api = vi.hoisted(() => ({
  apiGetRateUploadReview: vi.fn(), apiConfirmUploadFlags: vi.fn(), apiApproveRateUpload: vi.fn(), apiDiscardRateUpload: vi.fn(),
  apiPatchUploadRow: vi.fn(), apiPatchUploadSheet: vi.fn(), apiSetUploadRowsDecision: vi.fn(),
}))
vi.mock('../../../api', async (importOriginal) => ({ ...(await importOriginal<typeof import('../../../api')>()), ...api }))

const LANES = [{ trln_id: 4, trln_name: 'ISC - Middle East' }, { trln_id: 9, trln_name: 'Mediterranean' }]

async function renderReview(data: Review) {
  api.apiGetRateUploadReview.mockResolvedValue(data)
  const onFlash = vi.fn()
  const onDone = vi.fn()
  render(<RateUploadReview uploadId={7} carrierName="MSC" tradeLanes={LANES as never} onFlash={onFlash} onDone={onDone} />)
  await screen.findByText('MSC · Tariff rates')
  return { onFlash, onDone, user: userEvent.setup({ delay: null }) }
}

const price = (name: string) => screen.getByRole('button', { name })

beforeEach(() => {
  for (const fn of Object.values(api)) fn.mockReset()
  api.apiConfirmUploadFlags.mockResolvedValue({ message: 'ok' })
  api.apiPatchUploadRow.mockResolvedValue({})
})

describe('RateUploadReview', () => {
  it('shows what applies to every rate once, and one line per route', async () => {
    await renderReview(review())
    expect(screen.getByText('USD')).toBeInTheDocument()
    expect(screen.getByText('14 Dec 2026 → 15 Jan 2027')).toBeInTheDocument()
    expect(screen.getByText('From a pasted message')).toBeInTheDocument()
    expect(screen.getByText('4 new rates: no earlier rate on the route')).toBeInTheDocument()
    expect(screen.getByText('1 price change since the last upload')).toBeInTheDocument()

    const grid = screen.getByRole('table', { name: 'Rates on Pasted text' })
    expect(within(grid).getAllByRole('columnheader').map(h => h.textContent)).toEqual(['Route', '20GP', '40HC'])
    expect(within(grid).getAllByRole('row')).toHaveLength(4)
    expect(within(grid).getByText('LKCMB → INNSA')).toBeInTheDocument()
    const changed = price('Colombo to Jebel Ali, 40HC: 980')
    expect(within(changed).getByText('▲ 80')).toBeInTheDocument()
    expect(within(changed).getByText('900')).toBeInTheDocument()
    expect(within(price('Colombo to Felixstowe, 40HC: 1,950')).getByText('new')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Approve' })).not.toBeInTheDocument()
  })

  it('shows under a price only what differs from the rest', async () => {
    await renderReview(review({ rows: [...MSC_ROWS, reviewRow({ row_id: 6, destination_text: 'Felixstowe', destination: 'GBFXT',
      rate: 1100, valid_from: '2027-01-16', valid_to: '2027-01-31' })] }))
    expect(screen.getByText('Valid').parentElement).toHaveTextContent('Valid varies')
    expect(within(price('Colombo to Felixstowe, 20GP: 1,100')).getByText('16 Jan 2027 → 31 Jan 2027')).toBeInTheDocument()
  })

  it('saves in one step once the reviewer ticks that they checked', async () => {
    api.apiApproveRateUpload.mockResolvedValue({ upload_id: 7, inserted: 4, updated: 1, unchanged: 0, trimmed: 1, excluded: 0, tar_ids: [] })
    const { user, onFlash, onDone } = await renderReview(review({
      sheets: [sheet({ flags: [flag('unclaimed_numbers', 'confirm', null, 'Numbers inside a rate table were not extracted')] })],
    }))
    await user.click(screen.getByRole('button', { name: 'Save 5 rates to Rate List' }))
    const dialog = screen.getByRole('dialog', { name: 'Save 5 MSC tariff rates?' })
    expect(within(dialog).getByText('Jebel Ali 40HC: 900 → 980')).toBeInTheDocument()
    expect(within(dialog).getByText('Numbers inside a rate table were not extracted')).toBeInTheDocument()
    const save = within(dialog).getByRole('button', { name: 'Save 5 rates' })
    expect(save).toBeDisabled()

    await user.click(within(dialog).getByRole('checkbox', { name: "I've checked these against the carrier's rates" }))
    await user.click(save)
    await waitFor(() => expect(onDone).toHaveBeenCalled())
    expect(api.apiConfirmUploadFlags.mock.calls).toEqual([[7, { row_ids: [1, 2, 3, 4, 5] }], [7, { sheet_id: 3, flag_code: 'unclaimed_numbers' }]])
    expect(api.apiApproveRateUpload).toHaveBeenCalledWith(7)
    expect(onFlash).toHaveBeenCalledWith('Saved: 4 new, 1 updated, 0 unchanged, 1 older rate(s) shortened')
  })

  it('keeps the dialog open and reloads when saving fails', async () => {
    api.apiApproveRateUpload.mockRejectedValue(new Error('1 item(s) still need attention'))
    const { user, onFlash, onDone } = await renderReview(review())
    await user.click(screen.getByRole('button', { name: 'Save 5 rates to Rate List' }))
    await user.click(screen.getByRole('checkbox', { name: "I've checked these against the carrier's rates" }))
    await user.click(screen.getByRole('button', { name: 'Save 5 rates' }))
    await waitFor(() => expect(onFlash).toHaveBeenCalledWith('1 item(s) still need attention'))
    expect(screen.getByRole('dialog', { name: 'Save 5 MSC tariff rates?' })).toBeInTheDocument()
    expect(api.apiGetRateUploadReview).toHaveBeenCalledTimes(2)
    expect(onDone).not.toHaveBeenCalled()
  })

  it('blocks saving while a rate has a problem', async () => {
    await renderReview(review({ rows: [...MSC_ROWS, reviewRow({ row_id: 6, destination_text: 'Felixstowe', destination: 'GBFXT',
      flags: [flag('validity_missing', 'block', null, 'No validity dates')] })] }))
    expect(screen.getByRole('button', { name: 'Fix 1 problem first' })).toBeDisabled()
    expect(screen.getAllByRole('listitem')[0]).toHaveTextContent('No validity dates')           // first in the list of things to check
    expect(within(price('Colombo to Felixstowe, 20GP: 620')).getByText('No validity dates')).toBeInTheDocument()   // and on the rate
  })

  it('offers nothing to save when every rate is left out', async () => {
    await renderReview(review({ rows: MSC_ROWS.map(r => ({ ...r, decision: 'exclude' as const, blocked: false })) }))
    expect(screen.getByRole('button', { name: 'No rates to save' })).toBeDisabled()
  })

  it('leaves a rate out, or puts it back, from its dialog', async () => {
    const { user } = await renderReview(review({ rows: [...MSC_ROWS.slice(0, 4), { ...MSC_ROWS[4], decision: 'exclude' }] }))
    await user.click(price('Colombo to Jebel Ali, 20GP: 620'))
    const dialog = screen.getByRole('dialog', { name: 'Colombo → Jebel Ali · 20GP' })
    await user.click(within(dialog).getByRole('button', { name: 'Leave this rate out' }))
    expect(api.apiPatchUploadRow).toHaveBeenCalledWith(7, 1, { decision: 'exclude' })

    await user.click(price('Colombo to Felixstowe, 40HC: 1,950 (left out)'))
    await user.click(within(screen.getByRole('dialog', { name: 'Colombo → Felixstowe · 40HC' })).getByRole('button', { name: 'Put it back' }))
    expect(api.apiPatchUploadRow).toHaveBeenCalledWith(7, 5, { decision: 'include' })
  })

  it('shows a section per sheet for a workbook, with Skip for one that could not be read', async () => {
    await renderReview(review({
      upload: { ...review().upload, filename: 'msc.xlsx', source_kind: 'xlsx' },
      sheets: [sheet({ sheet_name: 'MED', tr_ln_id: 9 }),
        sheet({ sheet_id: 4, sheet_name: 'NEUR', status: 'failed', row_count: 0, flags: [flag('sheet_unreadable', 'block', null, 'Sheet could not be read')] })],
    }))
    expect(screen.getByText('From msc.xlsx')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'MED' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Trade lane for MED$/ })).toHaveTextContent('Mediterranean')
    expect(screen.getByRole('heading', { name: 'NEUR' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Skip NEUR' })).toBeEnabled()
    expect(screen.getByRole('button', { name: 'Fix 1 problem first' })).toBeDisabled()
  })

  it('filters a long upload to the routes that need a look, or the ones left out', async () => {
    const many = Array.from({ length: 21 }, (_, i) => reviewRow({ row_id: i + 1, destination_text: `Port ${i}`, destination: `XX${i}`,
      decision: i === 20 ? 'exclude' : 'include',
      flags: i === 3 ? [flag('hc_gap', 'confirm', null, '40HC is 40% above 40GP')] : [flag('new_lane', 'confirm')] }))
    const { user } = await renderReview(review({ rows: many }))
    const rows = () => within(screen.getByRole('table', { name: 'Rates on Pasted text' })).getAllByRole('row')
    expect(rows()).toHaveLength(22)
    expect(screen.getByRole('button', { name: 'All routes (21)' })).toHaveAttribute('aria-pressed', 'true')

    await user.click(screen.getByRole('button', { name: 'Need a look (1)' }))
    expect(rows()).toHaveLength(2)
    expect(rows()[1]).toHaveTextContent('Port 3')

    await user.click(screen.getByRole('button', { name: 'Left out (1)' }))
    expect(rows()).toHaveLength(2)
    expect(rows()[1]).toHaveTextContent('Port 20')
  })

  it('does not offer the filter for a handful of routes', async () => {
    await renderReview(review())
    expect(screen.queryByRole('group', { name: 'Show' })).not.toBeInTheDocument()
  })

  it('shows on the rate a check that is not routine', async () => {
    await renderReview(review({ rows: [MSC_ROWS[0], { ...MSC_ROWS[1], flags: [...MSC_ROWS[1].flags, flag('hc_gap', 'confirm', null, '40HC is 58% above 40GP')] }] }))
    expect(within(price('Colombo to Jebel Ali, 40HC: 980')).getByText('40HC is 58% above 40GP')).toBeInTheDocument()
    expect(within(price('Colombo to Jebel Ali, 20GP: 620')).queryByText(/above/)).not.toBeInTheDocument()
  })

  it('marks a currency change as one, not as a price rise', async () => {
    await renderReview(review({ rows: [MSC_ROWS[0], { ...MSC_ROWS[1], currency: 'EUR', delta: null, change_group: 'Pasted text|currency',
      flags: [flag('price_change', 'confirm', null, 'Currency changed USD -> EUR')] }] }))
    const cell = price('Colombo to Jebel Ali, 40HC: 980')
    expect(within(cell).getByText('currency')).toBeInTheDocument()
    expect(within(cell).getByText('EUR')).toBeInTheDocument()
    expect(screen.getByText('1 currency change: check the currency')).toBeInTheDocument()

    await userEvent.setup({ delay: null }).click(screen.getByRole('button', { name: 'Save 2 rates to Rate List' }))
    expect(within(screen.getByRole('dialog')).getByText('Jebel Ali 40HC: 980 EUR, Currency changed USD -> EUR')).toBeInTheDocument()
  })

  it('leaves out every rate with a problem in one go', async () => {
    api.apiSetUploadRowsDecision.mockResolvedValue({ message: 'ok' })
    const { user } = await renderReview(review({ rows: [...MSC_ROWS, reviewRow({ row_id: 6, destination_text: 'Felixstowe', destination: 'GBFXT',
      flags: [flag('validity_missing', 'block', null, 'No validity dates')] })] }))
    await user.click(screen.getByRole('button', { name: 'Leave out the 1 rate with problems' }))
    expect(api.apiSetUploadRowsDecision).toHaveBeenCalledWith(7, [6], 'exclude')
  })

  it('asks for the tick again after a failed save', async () => {
    api.apiApproveRateUpload.mockRejectedValue(new Error('Server busy'))
    const { user, onFlash } = await renderReview(review())
    await user.click(screen.getByRole('button', { name: 'Save 5 rates to Rate List' }))
    const tick = screen.getByRole('checkbox', { name: "I've checked these against the carrier's rates" })
    await user.click(tick)
    await user.click(screen.getByRole('button', { name: 'Save 5 rates' }))
    await waitFor(() => expect(onFlash).toHaveBeenCalledWith('Server busy'))
    expect(tick).not.toBeChecked()
    expect(screen.getByRole('button', { name: 'Save 5 rates' })).toBeDisabled()
  })

  it('can leave out a whole single-sheet upload', async () => {
    api.apiPatchUploadSheet.mockResolvedValue(sheet())
    const { user } = await renderReview(review())
    await user.click(screen.getByRole('button', { name: 'Leave out all' }))
    expect(api.apiPatchUploadSheet).toHaveBeenCalledWith(7, 3, { decision: 'exclude' })
  })
})
