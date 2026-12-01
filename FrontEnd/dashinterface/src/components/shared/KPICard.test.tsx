import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import KPICard from './KPICard'

describe('KPICard', () => {
  it('shows the label, value, change and sub line', () => {
    render(<KPICard label="Pending Approvals" value="2" change="margin reviews" trend="down" color="purple" sub="1 confirmed quotes" />)
    for (const text of ['Pending Approvals', '2', 'margin reviews', '1 confirmed quotes', 'vs prev']) expect(screen.getByText(text)).toBeInTheDocument()
  })

  it('only compares with the previous period when there is a trend', () => {
    render(<KPICard label="Active Customers" value="3" change="with open requests" trend="neutral" color="accent" />)
    expect(screen.queryByText('vs prev')).not.toBeInTheDocument()
  })
})
