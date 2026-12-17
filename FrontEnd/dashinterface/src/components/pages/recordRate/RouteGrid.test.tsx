import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { UploadReviewRow } from '../../../api'
import { flag, reviewRow } from '../../../test/rateUploadReview'
import { containerColumns, routeLines } from './reviewModel'
import { RouteGrid } from './RouteGrid'

const btn = (name: string) => screen.getByRole('button', { name })
const at = (ref: string) => ({ extracted: { rate: { value: 1, ref, cell_value: 1, verified: true } } })
const yantian = (over: Partial<UploadReviewRow>) => reviewRow({ destination_text: 'Yantian', destination: 'CNYTN', valid_from: '2026-08-01',
  valid_to: '2026-08-31', has_issue: true, flags: [flag('db_key_collision', 'block', null, '2 rows for …: Yantian [(CIP)], Yantian [via SGSIN]; keep one')], ...over })

function grid(rows: UploadReviewRow[], onVerdict = vi.fn()) {
  const lines = routeLines(rows)
  render(<RouteGrid name="FAR EAST" lines={lines} columns={containerColumns(lines)} shared={{ currency: 'USD', validFrom: null, validTo: null }}
    onOpen={vi.fn()} onVerdict={onVerdict} />)
  return screen.getAllByRole('row').slice(1)       // without the header, with the bands
}

describe('RouteGrid: the same route on several lines', () => {
  it('puts the lines together under a band that says what to do, and tells each line where its twin is', () => {
    const rows = grid([
      yantian({ row_id: 1, routing: '(CIP)', ...at('J25') }),
      reviewRow({ row_id: 2, destination_text: 'Xiamen', destination: 'CNXMN', ...at('J26') }),
      yantian({ row_id: 3, routing: 'via SGSIN', ...at('J27') }),
    ])
    expect(rows.map(r => r.textContent?.slice(0, 40))).toEqual([
      expect.stringContaining('Colombo → Yantian is on 2 rows'),
      expect.stringContaining('Colombo → Yantian'),
      expect.stringContaining('Colombo → Yantian'),
      expect.stringContaining('Colombo → Xiamen'),
    ])
    expect(within(rows[1]).getByText('Same route as the row below (cell J27). Keep one.')).toBeInTheDocument()
    expect(within(rows[2]).getByText('Same route as the row above (cell J25). Keep one.')).toBeInTheDocument()
    expect(screen.queryByText(/Same route twice/)).not.toBeInTheDocument()
  })

  it('says the twin was left out because the reviewer kept the other row, not that it was rejected', () => {
    const rows = grid([
      yantian({ row_id: 1, routing: '(CIP)', decision: 'exclude', review_state: 'rejected', reviewed_at: 'x', has_issue: false, flags: [], ...at('J25') }),
      yantian({ row_id: 3, routing: 'via SGSIN', review_state: 'approved', reviewed_at: 'x', has_issue: false, flags: [], ...at('J27') }),
    ])
    expect(rows[0]).toHaveTextContent('Colombo → Yantian: you kept the row at cell J27; the other is left out.')
    expect(within(rows[1]).getByText('left out: you kept cell J27')).toBeInTheDocument()
    expect(screen.queryByText('rejected')).not.toBeInTheDocument()
  })
})

const ticked = (over: Partial<UploadReviewRow>) =>
  reviewRow({ review_state: 'approved', reviewed_by: 7, reviewed_at: '2026-12-17T10:00:00Z', flags: [], ...over })

describe('RouteGrid: dates', () => {
  it('always shows the dates under each price, with the year', () => {
    grid([reviewRow({ row_id: 1, valid_from: '2026-07-01', valid_to: '2026-07-31' }),
      reviewRow({ row_id: 2, container_type: '40HC', valid_from: '2026-07-01', valid_to: '2026-07-31' })])
    expect(screen.getAllByText('1–31 Jul 2026')).toHaveLength(2)
    expect(btn('Colombo to Jebel Ali, 20GP: 620')).toHaveAccessibleDescription(expect.stringContaining('1–31 Jul 2026'))
  })
})

describe('RouteGrid: a ✓ saves the rate, Undo takes it back', () => {
  it('says a ✓ rate is in the Rate List and offers Undo next to its ✓ and ✗', async () => {
    const onVerdict = vi.fn()
    grid([ticked({ row_id: 1, approval_action: 'inserted' })], onVerdict)
    expect(screen.getByText('In the Rate List')).toBeInTheDocument()
    expect(btn('Approve Colombo to Jebel Ali, 20GP: 620 (in the Rate List)')).toHaveAttribute('aria-pressed', 'true')
    expect(btn('Reject Colombo to Jebel Ali, 20GP: 620 (in the Rate List)')).toBeInTheDocument()
    await userEvent.click(btn('Undo Colombo to Jebel Ali, 20GP: 620 (in the Rate List)'))
    expect(onVerdict).toHaveBeenCalledWith([1], 'reset')
  })

  it('says an approved rate not saved yet is saved when the review is finished', () => {
    grid([ticked({ row_id: 1 })])
    expect(screen.getByText('saved when you finish')).toBeInTheDocument()
    expect(screen.queryByText('In the Rate List')).not.toBeInTheDocument()
  })

  it('does not say "saved when you finish" for a price the Rate List already holds for those dates', () => {
    grid([ticked({ row_id: 1, change_kind: 'unchanged', prev_rate: 620, prev_valid_from: '2026-12-14', prev_valid_to: '2027-01-15' })])
    expect(screen.getByText('already saved')).toBeInTheDocument()
    expect(screen.queryByText('saved when you finish')).not.toBeInTheDocument()
    expect(btn('Undo Colombo to Jebel Ali, 20GP: 620')).toBeInTheDocument()
  })

  it('offers Undo on a rejected rate, but not on one the AI left out', async () => {
    const onVerdict = vi.fn()
    grid([reviewRow({ row_id: 1, decision: 'exclude', review_state: 'rejected', reviewed_at: 'x' }),
      reviewRow({ row_id: 2, container_type: '40HC', decision: 'exclude', review_state: 'left_out' })], onVerdict)
    expect(screen.queryByRole('button', { name: /^Undo Colombo to Jebel Ali, 40HC/ })).not.toBeInTheDocument()
    await userEvent.click(btn('Undo Colombo to Jebel Ali, 20GP: 620 (rejected)'))
    expect(onVerdict).toHaveBeenCalledWith([1], 'reset')
  })

  it('a line\'s Undo takes back every ✓ and ✗ on it; a line with nothing decided has none', async () => {
    const onVerdict = vi.fn()
    grid([ticked({ row_id: 1, approval_action: 'inserted' }), reviewRow({ row_id: 2, container_type: '40HC', decision: 'exclude', review_state: 'rejected', reviewed_at: 'x' }),
      reviewRow({ row_id: 3, destination_text: 'Xiamen', destination: 'CNXMN' })], onVerdict)
    expect(screen.queryByRole('button', { name: 'Undo the line Colombo to Xiamen' })).not.toBeInTheDocument()
    await userEvent.click(btn('Undo the line Colombo to Jebel Ali'))
    expect(onVerdict).toHaveBeenCalledWith([1, 2], 'reset')
  })

  it('U on the focused line takes back its ✓ and ✗', async () => {
    const onVerdict = vi.fn()
    const rows = grid([ticked({ row_id: 1, approval_action: 'inserted' }), reviewRow({ row_id: 2, container_type: '40HC' })], onVerdict)
    rows[0].focus()
    await userEvent.keyboard('u')
    expect(onVerdict).toHaveBeenCalledWith([1], 'reset')
  })

  it('has no Undo on a twin left out because the other row was kept: the kept row\'s Undo brings both back', () => {
    grid([
      yantian({ row_id: 1, routing: '(CIP)', decision: 'exclude', review_state: 'rejected', reviewed_at: 'x', has_issue: false, flags: [], ...at('J25') }),
      yantian({ row_id: 3, routing: 'via SGSIN', review_state: 'approved', reviewed_at: 'x', has_issue: false, flags: [], approval_action: 'inserted', ...at('J27') }),
    ])
    expect(screen.getAllByRole('button', { name: /^Undo Colombo to Yantian/ })).toHaveLength(1)
    expect(btn('Undo Colombo to Yantian, 20GP: 620 (in the Rate List)')).toBeInTheDocument()
    expect(screen.getAllByRole('button', { name: /^Undo the line Colombo to Yantian/ })).toHaveLength(1)
  })
})
