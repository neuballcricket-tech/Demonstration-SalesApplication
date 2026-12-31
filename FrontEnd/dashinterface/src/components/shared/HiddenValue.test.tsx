import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { HiddenValue } from './HiddenValue'
import { isMasked } from '../../lib/masked'

describe('HiddenValue', () => {
  it('says Hidden, never 0, and explains why on focus', async () => {
    render(<HiddenValue />)
    const value = screen.getByText('Hidden')
    expect(value).toHaveClass('italic', 'text-fg-muted')
    await userEvent.setup().tab()
    expect(value).toHaveFocus()
    expect(await screen.findByRole('tooltip')).toHaveTextContent("You don't have access to this")
    expect(value).toHaveAccessibleDescription("You don't have access to this")
  })

  it('takes its own reason', async () => {
    render(<HiddenValue hint="Only Finance can see or change this." />)
    await userEvent.setup().tab()
    expect(await screen.findByRole('tooltip')).toHaveTextContent('Only Finance can see or change this.')
  })
})

describe('isMasked', () => {
  it('reads the row\'s masked_fields', () => {
    expect(isMasked({ masked_fields: ['margin', 'amt'] }, 'amt')).toBe(true)
    expect(isMasked({ masked_fields: [] }, 'amt')).toBe(false)
    expect(isMasked({}, 'credit_limit')).toBe(false)
  })
})
