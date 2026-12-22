import type { ReactNode } from 'react'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { todayISO, type Inquiry, type MissingItem, type PageId, type Quote, type Task } from '../../types'
import Dashboard from './Dashboard'

// Recharts needs a measured container, which jsdom has not. The stand-ins expose what the page passes to it.
vi.mock('recharts', () => {
  const Pass = ({ children }: { children?: ReactNode }) => <div>{children}</div>
  const None = () => null
  return {
    ResponsiveContainer: Pass, CartesianGrid: None, Tooltip: None,
    XAxis: ({ tick }: { tick: { fill: string } }) => <i data-testid="colour">{tick.fill}</i>,
    YAxis: None,
    BarChart: ({ data, children }: { data: unknown; children: ReactNode }) => <div data-testid="bars" data-rows={JSON.stringify(data)}>{children}</div>,
    Bar: ({ fill }: { fill: string }) => <i data-testid="colour">{fill}</i>,
    PieChart: Pass,
    Pie: ({ data, children }: { data: unknown; children: ReactNode }) => <div data-testid="pie" data-rows={JSON.stringify(data)}>{children}</div>,
    Cell: ({ fill }: { fill: string }) => <i data-testid="colour">{fill}</i>,
  }
})

const day = (offset: number) => new Date(Date.now() + offset * 864e5).toISOString().slice(0, 10)

const inquiry = (id: number, over: Partial<Inquiry>): Inquiry => ({
  id: `INQ-${id}`, customer_name: 'Hayleys PLC', inquiry_text: `Text ${id}`, origin: 'Colombo', destination: 'Hamburg',
  delivery_type: 'port-to-port', channel: 'Email', sbu: 'Ocean Exports', employee_id: 8, status: 'pending', created_at: '2026-11-25 09:00', ...over,
})

const INQUIRIES: Inquiry[] = [
  inquiry(1, { channel: 'WhatsApp' }),
  inquiry(2, { customer_name: 'Brandix', status: 'completed', completed_at: `${todayISO()} 10:00` }),
  inquiry(3, { customer_name: 'MAS Holdings', sbu: 'Air Freight', channel: 'Phone', employee_id: 7, status: 'completed', completed_at: '2020-01-01 10:00', created_at: '2026-11-26 09:00' }),
  inquiry(4, { sbu: 'Ocean Imports', created_at: '2026-11-24 09:00' }),
  inquiry(5, { customer_name: 'Dilmah', channel: undefined, employee_id: 99 }),
  inquiry(6, { customer_name: 'Sixth' }),
]
const TASKS = [
  { id: 'T1', status: 'pending', due_date: day(-3) },
  { id: 'T2', status: 'pending', due_date: day(2) },
  { id: 'T3', status: 'completed', due_date: day(-3) },
] as Task[]
const MISSING = [{ id: 'M1', cutoff_date: day(-1) }, { id: 'M2' }] as MissingItem[]
const QUOTES = [{ status: 'Awaiting Approval' }, { status: 'Awaiting Approval' }, { status: 'Confirmed' }] as Quote[]

function renderPage(inquiries = INQUIRIES, canGoTo: (page: PageId) => boolean = () => true) {
  const onGoTo = vi.fn()
  render(<Dashboard inquiries={inquiries} tasks={TASKS} followups={[]} missingItems={MISSING} quotes={QUOTES} onGoTo={onGoTo} canGoTo={canGoTo} />)
  return { user: userEvent.setup({ delay: null }), onGoTo }
}

const rowsOf = (testId: string) => JSON.parse(screen.getByTestId(testId).dataset.rows!)
// The value is the element right after its label
const valueOf = (label: string) => screen.getByText(label).nextElementSibling?.textContent

describe('Dashboard', () => {
  it('counts the KPI cards and lifetime tiles', () => {
    renderPage()
    expect(valueOf('Pending Inquiries')).toBe('4')
    expect(valueOf('Completed Today')).toBe('1')
    expect(valueOf('Active Customers')).toBe('3')
    expect(valueOf('Overdue Items')).toBe('2')
    expect(valueOf('Pending Approvals')).toBe('2')
    expect(screen.getByText('1 confirmed quotes')).toBeInTheDocument()
    expect(valueOf('Total Inquiries')).toBe('6')
    expect(valueOf('Completion Rate')).toBe('33%')
  })

  it('charts inquiries per day in date order and per channel, in token hex colours', () => {
    renderPage()
    expect(rowsOf('bars')).toEqual([
      { day: '2026-11-24', pending: 1, completed: 0 },
      { day: '2026-11-25', pending: 3, completed: 1 },
      { day: '2026-11-26', pending: 0, completed: 1 },
    ])
    expect(rowsOf('pie').map((r: { name: string; value: number }) => [r.name, r.value])).toEqual([['WhatsApp', 1], ['Email', 3], ['Phone', 1], ['Unknown', 1]])
    const colours = screen.getAllByTestId('colour').map(e => e.textContent)
    expect(colours).toEqual(['#6b7280', '#b45309', '#15803d', '#15803d', '#2c2c82', '#b45309', '#7c3aed'])
  })

  it('sorts salespeople by hit rate and SBUs by volume', () => {
    renderPage()
    expect(screen.getAllByText(/^\d+%$/).map(e => e.textContent)).toEqual(['33%', '100%', '25%', '0%', '0%', '0%'])
    expect(screen.getAllByText(/^\d+ total$/).map(e => e.textContent)).toEqual(['4 total', '1 total', '1 total'])
    expect(screen.getByText('no activity')).toBeInTheDocument()
  })

  it('lists the first five inquiries with their status and owner', () => {
    renderPage()
    const rows = within(screen.getByRole('table')).getAllByRole('row').slice(1)
    expect(rows).toHaveLength(5)
    expect(within(rows[1]).getAllByRole('cell').map(c => c.textContent)).toEqual(['BrandixINQ-2 · Email', 'Text 2', 'Completed', 'sales-test', '2026-11-25 09:00'])
    expect(within(rows[4]).getAllByRole('cell')[3]).toHaveTextContent('EMP-99')
  })

  it('opens Command Center and Inquiry List', async () => {
    const { user, onGoTo } = renderPage()
    await user.click(screen.getByRole('button', { name: 'New Inquiry' }))
    await user.click(screen.getByRole('button', { name: 'View all' }))
    expect(onGoTo.mock.calls).toEqual([['chat'], ['inquiry-list']])
  })

  it('offers New Inquiry and View all only to those who may open where they lead', () => {
    renderPage(INQUIRIES, page => page !== 'chat' && page !== 'inquiry-list')
    expect(screen.queryByRole('button', { name: 'New Inquiry' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'View all' })).not.toBeInTheDocument()
  })

  it('shows zeros when there are no inquiries', () => {
    renderPage([])
    expect(valueOf('Total Inquiries')).toBe('0')
    expect(valueOf('Completion Rate')).toBe('0%')
    expect(rowsOf('bars')).toEqual([])
  })
})
