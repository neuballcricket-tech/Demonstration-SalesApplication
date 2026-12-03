import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { I18nProvider } from 'react-aria-components'
import { describe, expect, it, vi } from 'vitest'
import { RoleContext, type RoleContextValue } from '../../RoleContext'
import { todayISO, type Followup, type Inquiry, type MissingItem, type Task } from '../../types'
import Followups from './Followups'

const inquiry = (over: Partial<Inquiry>) => ({
  id: '1', inq_id: 1, customer_name: 'Acme Exports Ltd', origin: 'LKCMB', destination: 'DEHAM', status: 'pending',
  request: '1x 40HC', channel: 'Email', employee_id: 8, created_at: '2026-11-28', inquiry_text: '',
  ...over,
} as unknown as Inquiry)

const INQUIRIES: Inquiry[] = [
  inquiry({}),
  inquiry({ id: '2', customer_name: 'Pacific Freight Inc', inquiry_text: 'URGENT spot rate needed' }),
  inquiry({ id: '3', customer_name: 'Pacific Freight Inc', status: 'completed' }),
]

const daysFromToday = (n: number) => {
  const d = new Date(todayISO())
  d.setDate(d.getDate() + n)
  return d.toISOString().slice(0, 10)
}

const TASKS: Task[] = [
  { id: 'T1', customer_name: 'Acme Exports Ltd', task: 'Send Quotation', status: 'pending', due_date: daysFromToday(-3), employee_id: 8 },
  { id: 'T2', customer_name: 'Pacific Freight Inc', task: 'Collect SI', status: 'pending', due_date: todayISO(), employee_id: 7 },
  { id: 'T3', customer_name: 'Acme Exports Ltd', task: 'Confirm vessel', status: 'completed', due_date: daysFromToday(-5), employee_id: 9 },
]

const FOLLOWUPS: Followup[] = [
  { id: 'F1', inquiry_id: '1', customer_name: 'Acme Exports Ltd', note: 'Chased procurement', employee_id: 8, created_at: '2026-11-29 10:15', completion_flag: false },
  { id: 'F2', inquiry_id: '1', customer_name: 'Acme Exports Ltd', note: 'Chased again', employee_id: 8, created_at: '2026-11-29 11:15', completion_flag: true },
]

const MISSING: MissingItem[] = [
  { id: 'M1', customer_name: 'Acme Exports Ltd', missing_item: 'Commercial invoice', since: '2026-11-20', cutoff_date: daysFromToday(-4), employee_id: 7 },
  { id: 'M2', customer_name: 'Pacific Freight Inc', missing_item: 'VGM declaration', since: '2026-11-25', cutoff_date: todayISO(), employee_id: 8 },
]

const role = (allowed: boolean) => ({
  activeEmployee: { id: 9, name: 'IT-AD', role: 'Admin' },
  activeRole: 'Admin',
  hasPermission: () => allowed,
  canAccessPage: () => true,
} as unknown as RoleContextValue)

function renderPage({ allowed = true, empty = false } = {}) {
  const onAddFollowup = vi.fn()
  const onAddTask = vi.fn()
  const onCompleteTask = vi.fn()
  render(
    <I18nProvider locale="en-GB">
      <RoleContext.Provider value={role(allowed)}>
        <Followups
          inquiries={empty ? [] : INQUIRIES}
          tasks={empty ? [] : TASKS}
          missingItems={empty ? [] : MISSING}
          followups={empty ? [] : FOLLOWUPS}
          onAddFollowup={onAddFollowup}
          onAddTask={onAddTask}
          onCompleteTask={onCompleteTask}
        />
      </RoleContext.Provider>
    </I18nProvider>,
  )
  return { onAddFollowup, onAddTask, onCompleteTask, user: userEvent.setup({ delay: null }) }
}

describe('Followups: Log Follow-up', () => {
  it('sends the picked customer, note, employee and completion flag once on a double click, then clears the text fields', async () => {
    const { user, onAddFollowup } = renderPage()
    const customer = screen.getByRole('combobox', { name: 'Follow-up customer' })
    await user.type(customer, 'pac')
    // Only distinct customer names are offered.
    expect(screen.getAllByRole('option').map(o => o.textContent)).toEqual(['Pacific Freight Inc'])
    await user.click(screen.getByRole('option', { name: 'Pacific Freight Inc' }))
    await user.type(screen.getByRole('textbox', { name: 'Follow-up note' }), '  Called, awaiting SI ')
    await user.click(screen.getByRole('button', { name: /Follow-up employee/ }))
    await user.click(screen.getByRole('option', { name: 'sales-test' }))
    // Space toggles the shared Checkbox off.
    const complete = screen.getByRole('checkbox', { name: 'Mark inquiry as Completed' })
    expect(complete).toBeChecked()
    complete.focus()
    await user.keyboard(' ')
    expect(complete).not.toBeChecked()

    await user.dblClick(screen.getByRole('button', { name: /Log Follow-up/ }))
    expect(onAddFollowup).toHaveBeenCalledTimes(1)
    expect(onAddFollowup).toHaveBeenCalledWith('Pacific Freight Inc', 'Called, awaiting SI', false, 8)
    expect(customer).toHaveValue('')
    expect(screen.getByRole('textbox', { name: 'Follow-up note' })).toHaveValue('')
  })

  it('keeps the defaults (completion on, employee 1), accepts a typed customer and ignores an empty one', async () => {
    const { user, onAddFollowup } = renderPage()
    await user.click(screen.getByRole('button', { name: /Log Follow-up/ }))
    expect(onAddFollowup).not.toHaveBeenCalled()
    await user.type(screen.getByRole('combobox', { name: 'Follow-up customer' }), 'New Customer Ltd')
    await user.keyboard('{Escape}')
    await user.click(screen.getByRole('button', { name: /Log Follow-up/ }))
    expect(onAddFollowup).toHaveBeenCalledWith('New Customer Ltd', '', true, 1)
  })

  it('locks every action without permission and keeps the restriction titles', () => {
    const { onAddFollowup, onAddTask, onCompleteTask } = renderPage({ allowed: false })
    const log = screen.getByRole('button', { name: /Log Follow-up/ })
    expect(log).toBeDisabled()
    expect(log).toHaveAttribute('title', 'Restricted - requires CS, Sales, or Procurement role')
    expect(screen.getByRole('button', { name: /Add Task/ })).toBeDisabled()
    const complete = screen.getAllByRole('button', { name: 'Restricted - requires CS, Sales, or Procurement role' })
    expect(complete).toHaveLength(2)
    complete.forEach(b => expect(b).toBeDisabled())
    expect(onAddFollowup).not.toHaveBeenCalled()
    expect(onAddTask).not.toHaveBeenCalled()
    expect(onCompleteTask).not.toHaveBeenCalled()
  })
})

describe('Followups: Tasks', () => {
  it('sends the task from the ComboBox, DatePicker and Select once on a double click; Add Task waits for customer and task', async () => {
    const { user, onAddTask } = renderPage()
    const add = screen.getByRole('button', { name: /Add Task/ })
    expect(add).toBeDisabled()
    await user.type(screen.getByRole('combobox', { name: 'Task customer' }), 'acm')
    await user.click(screen.getByRole('option', { name: 'Acme Exports Ltd' }))
    expect(add).toBeDisabled()
    await user.type(screen.getByRole('textbox', { name: 'Task' }), 'Send Quotation')
    expect(add).toBeEnabled()

    const due = screen.getByRole('group', { name: 'Task due date' })
    await user.click(within(due).getAllByRole('spinbutton')[0])
    await user.keyboard('05122026')
    await user.click(screen.getByRole('button', { name: /Task employee/ }))
    await user.click(screen.getByRole('option', { name: 'cs-test' }))

    await user.dblClick(add)
    expect(onAddTask).toHaveBeenCalledTimes(1)
    expect(onAddTask).toHaveBeenCalledWith('Acme Exports Ltd', 'Send Quotation', '2026-12-05', 7)
    expect(add).toBeDisabled()
  })

  it('defaults the due date to tomorrow and the employee to 1', async () => {
    const { user, onAddTask } = renderPage()
    await user.type(screen.getByRole('combobox', { name: 'Task customer' }), 'Someone')
    await user.keyboard('{Escape}')
    await user.type(screen.getByRole('textbox', { name: 'Task' }), 'Call back')
    await user.click(screen.getByRole('button', { name: /Add Task/ }))
    const d = new Date()
    d.setDate(d.getDate() + 1)
    expect(onAddTask).toHaveBeenCalledWith('Someone', 'Call back', d.toISOString().slice(0, 10), 1)
  })

  it('completes a pending task from the keyboard and shows overdue and due-today badges', async () => {
    const { user, onCompleteTask } = renderPage()
    expect(screen.getByText('2 pending · 1 overdue · 1 completed')).toBeInTheDocument()
    expect(screen.getByText('3d overdue')).toBeInTheDocument()
    expect(screen.getByText('Due today')).toBeInTheDocument()
    const buttons = screen.getAllByRole('button', { name: 'Complete task' })
    expect(buttons).toHaveLength(2) // the completed task has none
    buttons[0].focus()
    await user.keyboard('{Enter}')
    expect(onCompleteTask).toHaveBeenCalledWith('T1')
    buttons[1].focus()
    await user.keyboard(' ')
    expect(onCompleteTask).toHaveBeenLastCalledWith('T2')
  })
})

describe('Followups: read-only sections', () => {
  it('shows spot inquiries, chase counts, follow-ups and missing items with their flags', () => {
    renderPage()
    expect(screen.getByText('1 urgent')).toBeInTheDocument()
    expect(screen.getByText('SPOT · 15-min window')).toBeInTheDocument()
    expect(screen.getByText('2 chases')).toBeInTheDocument()
    expect(screen.getByText('0 chases')).toBeInTheDocument()
    expect(screen.getByText('2 records · most recent first')).toBeInTheDocument()
    expect(screen.getByText('Yes')).toBeInTheDocument()
    expect(screen.getByText('No')).toBeInTheDocument()
    expect(screen.getByText('2 items')).toBeInTheDocument()
    expect(screen.getByText('4d past')).toBeInTheDocument()
    expect(screen.getByText('Cutoff today')).toBeInTheDocument()
  })

  it('shows the empty states', () => {
    renderPage({ empty: true })
    expect(screen.getByText('No follow-ups logged yet.')).toBeInTheDocument()
    expect(screen.getByText('No tasks yet.')).toBeInTheDocument()
    expect(screen.getByText('Nothing missing - all customers up to date.')).toBeInTheDocument()
    expect(screen.queryByText(/urgent$/)).not.toBeInTheDocument()
  })
})
