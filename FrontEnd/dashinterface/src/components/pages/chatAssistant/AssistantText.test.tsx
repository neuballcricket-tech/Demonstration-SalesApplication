import { render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import AssistantText from './AssistantText'

describe('AssistantText tables', () => {
  it('shows a markdown table as a table with a header row', () => {
    render(<AssistantText text={'Bookings:\n\n| # | Customer | Status |\n|---|---|---|\n| 3 | Fresh Corp | release order received |\n| 1 | Fresh Corp | booked |'} />)
    const table = screen.getByRole('table')
    expect(within(table).getAllByRole('columnheader').map(h => h.textContent)).toEqual(['#', 'Customer', 'Status'])
    const rows = within(table).getAllByRole('row').slice(1)
    expect(rows.map(r => within(r).getAllByRole('cell').map(c => c.textContent))).toEqual([
      ['3', 'Fresh Corp', 'release order received'], ['1', 'Fresh Corp', 'booked'],
    ])
  })
})
