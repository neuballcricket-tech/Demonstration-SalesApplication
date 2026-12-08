import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import type { Inquiry, MissingItem, Task } from '../../types'
import NLQBox from './NLQBox'

const INQUIRIES = [
  { id: 'INQ-1', customer_name: 'Hayleys PLC', request: '40HC', destination: 'Hamburg', channel: 'Email', employee_id: 8, status: 'pending', created_at: '2026-11-25' },
  { id: 'INQ-2', customer_name: 'Dilmah', request: 'Tea', destination: 'Sydney', employee_id: 7, status: 'completed', created_at: '2026-11-26' },
] as Inquiry[]
const TASKS = [{ id: 'T1', customer_name: 'Hayleys PLC', task: 'Send quote', status: 'pending', due_date: '2020-01-01', employee_id: 8 }] as Task[]
const MISSING = [{ id: 'M1', customer_name: 'Hayleys PLC', missing_item: 'VGM', since: '2026-11-20', employee_id: 7 }] as MissingItem[]

function renderBox() {
  render(<NLQBox inquiries={INQUIRIES} tasks={TASKS} missingItems={MISSING} followups={[]} />)
  return { user: userEvent.setup({ delay: null }), input: screen.getByRole('textbox', { name: 'Ask anything' }), ask: screen.getByRole('button', { name: 'Ask' }) }
}

const cells = () => within(screen.getByRole('table')).getAllByRole('row').slice(1).map(r => within(r).getAllByRole('cell').map(c => c.textContent))

describe('NLQBox', () => {
  it('keeps Ask disabled until there is a question', async () => {
    const { user, input, ask } = renderBox()
    expect(ask).toBeDisabled()
    await user.type(input, '  ')
    expect(ask).toBeDisabled()
    await user.type(input, 'pending')
    expect(ask).toBeEnabled()
  })

  it('answers from the Ask button and from Enter', async () => {
    const { user, input, ask } = renderBox()
    await user.type(input, 'pending')
    await user.click(ask)
    expect(screen.getByText('1 pending inquiry:')).toBeInTheDocument()
    expect(screen.getAllByRole('columnheader').map(h => h.textContent)).toEqual(['Customer', 'Request', 'Destination', 'Channel', 'Owner'])
    expect(cells()).toEqual([['Hayleys PLC', '40HC', 'Hamburg', 'Email', 'sales-test']])

    await user.clear(input)
    await user.type(input, 'dilmah{Enter}')
    expect(screen.getByText('1 inquiry for Dilmah:')).toBeInTheDocument()
    expect(cells()).toEqual([['INQ-2', 'completed', 'Tea', '2026-11-26']])
  })

  it('runs a suggestion and puts it in the box', async () => {
    const { user, input } = renderBox()
    await user.click(screen.getByRole('button', { name: 'What is missing for Hayleys?' }))
    expect(input).toHaveValue('What is missing for Hayleys?')
    // Known bug, see backlog (docs/09): the "?" stays in the name, so this suggestion never matches
    expect(screen.getByText('Nothing flagged as missing for "hayleys?".')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Which tasks are overdue?' }))
    expect(screen.getByText('1 overdue item:')).toBeInTheDocument()
    expect(cells()[0].slice(0, 3)).toEqual(['Task', 'Hayleys PLC', 'Send quote'])
  })

  it('shows a message without a table when nothing matches or the question is unknown', async () => {
    const { user, input } = renderBox()
    await user.click(screen.getByRole('button', { name: 'Follow-ups today' }))
    expect(screen.getByText('No follow-ups logged today.')).toBeInTheDocument()
    await user.clear(input)
    await user.type(input, 'weather{Enter}')
    expect(screen.getByText(/^I didn't recognise "weather"/)).toBeInTheDocument()
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
  })
})
