import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { I18nProvider } from 'react-aria-components'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { AssignmentRow } from '../../api'
import type { EmployeeRecord } from '../../types'
import CustomerOwnersModal from './CustomerOwnersModal'

const api = vi.hoisted(() => ({
  apiListAssignments: vi.fn(), apiAddAssignment: vi.fn(), apiEndAssignment: vi.fn(), apiGetEmployeesDb: vi.fn(),
}))
vi.mock('../../api', async (importOriginal) => ({ ...(await importOriginal<typeof import('../../api')>()), ...api }))

const row = (over: Partial<AssignmentRow>): AssignmentRow => ({
  assign_id: 1, cli_id: 7, emp_id: 11, name: 'Sam Seller', kind: 'sales', is_primary: true,
  valid_from: '2026-12-22T09:00:00Z', valid_to: null, assigned_by: 10, reason: null, ...over,
})

const OWNERS: AssignmentRow[] = [
  row({}),
  row({ assign_id: 2, emp_id: 12, name: 'Ravi Perera', is_primary: false, valid_from: '2026-12-03T09:00:00Z' }),
  row({ assign_id: 3, emp_id: 31, name: 'Nila Fernando', kind: 'cs', is_primary: false, valid_to: '2099-01-31T00:00:00Z' }),
  row({ assign_id: 4, emp_id: 13, name: 'Old Owner', is_primary: true, valid_to: '2026-01-01T00:00:00Z' }),
]

const STAFF: EmployeeRecord[] = [
  { emp_id: 11, name: 'Sam Seller', desig: 'Sales Executive', dept: 'sales' },
  { emp_id: 14, name: 'Tara Sales', desig: 'Sales Executive', dept: 'Sales' },
  { emp_id: 31, name: 'Nila Fernando', desig: 'CS Executive', dept: 'cs' },
  { emp_id: 32, name: 'Kumar CS', desig: 'CS Executive', dept: 'cs' },
  { emp_id: 51, name: 'Priya Proc', desig: 'Procurement', dept: 'procurement' },
]

function open(rights: { sales?: boolean; cs?: boolean } = { sales: true, cs: true }) {
  const onClose = vi.fn()
  const onFlash = vi.fn()
  render(
    <I18nProvider locale="en-GB">
      <CustomerOwnersModal cliId={7} customerName="Acme Ltd" canAssignSales={!!rights.sales} canAssignCs={!!rights.cs}
        onClose={onClose} onFlash={onFlash} />
    </I18nProvider>,
  )
  return { user: userEvent.setup({ delay: null }), onClose, onFlash }
}

const dialog = () => screen.getByRole('dialog', { name: 'Owners · Acme Ltd' })
const section = (name: 'Sales' | 'CS') => within(dialog()).getByRole('region', { name })

beforeEach(() => {
  vi.clearAllMocks()
  api.apiListAssignments.mockResolvedValue(OWNERS)
  api.apiGetEmployeesDb.mockResolvedValue(STAFF)
})

describe('CustomerOwnersModal', () => {
  it('lists the current owners by kind, marks the primary and keeps past owners collapsed', async () => {
    const { user } = open()
    await screen.findByText('Ravi Perera')
    expect(api.apiListAssignments).toHaveBeenCalledWith(7)
    const sales = section('Sales')
    expect(within(sales).getByText('Sam Seller')).toBeInTheDocument()
    expect(within(sales).getByText('Primary')).toBeInTheDocument()
    expect(within(section('CS')).getByText('Nila Fernando')).toBeInTheDocument()
    expect(within(section('CS')).getByText(/cover until 31 Jan 2099/)).toBeInTheDocument()
    expect(screen.queryByText('Old Owner')).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Past owners (1)' }))
    expect(screen.getByText('Old Owner')).toBeInTheDocument()
  })

  it('hides Add and End without the right for that kind', async () => {
    open({ cs: true })
    await screen.findByText('Ravi Perera')
    expect(within(section('Sales')).queryByRole('button', { name: /add/i })).not.toBeInTheDocument()
    expect(within(section('Sales')).queryByRole('button', { name: /^end/i })).not.toBeInTheDocument()
    expect(within(section('CS')).getByRole('button', { name: 'Add CS owner' })).toBeInTheDocument()
    expect(within(section('CS')).getByRole('button', { name: 'End Nila Fernando' })).toBeInTheDocument()
  })

  it('shows a read-only list to someone with no assignment rights', async () => {
    open({})
    await screen.findByText('Ravi Perera')
    expect(within(dialog()).queryByRole('button', { name: /add|^end/i })).not.toBeInTheDocument()
    expect(api.apiGetEmployeesDb).not.toHaveBeenCalled()
  })

  it('offers only staff of the matching department who are not already owners', async () => {
    const { user } = open()
    await screen.findByText('Ravi Perera')
    await user.click(screen.getByRole('button', { name: 'Add sales owner' }))
    await user.click(await screen.findByRole('button', { name: /person/i }))
    const options = screen.getAllByRole('option').map(o => o.textContent)
    expect(options).toEqual(['Tara Sales'])
  })

  it('adds an owner, then reloads the list and says so', async () => {
    const { user, onFlash } = open()
    await screen.findByText('Ravi Perera')
    api.apiAddAssignment.mockResolvedValue(row({ assign_id: 9, emp_id: 14, name: 'Tara Sales' }))
    api.apiListAssignments.mockResolvedValue([...OWNERS, row({ assign_id: 9, emp_id: 14, name: 'Tara Sales', is_primary: false })])
    await user.click(screen.getByRole('button', { name: 'Add sales owner' }))
    await user.click(await screen.findByRole('button', { name: /person/i }))
    await user.click(screen.getByRole('option', { name: 'Tara Sales' }))
    await user.click(screen.getByRole('checkbox', { name: /make primary/i }))
    await user.type(screen.getByRole('textbox', { name: 'Reason' }), 'account handover')
    await user.click(screen.getByRole('button', { name: 'Add owner' }))
    await waitFor(() => expect(api.apiAddAssignment).toHaveBeenCalledWith(7, {
      emp_id: 14, kind: 'sales', is_primary: true, reason: 'account handover',
    }))
    expect(await within(section('Sales')).findByText('Tara Sales')).toBeInTheDocument()
    expect(api.apiListAssignments).toHaveBeenCalledTimes(2)
    expect(onFlash).toHaveBeenCalledWith('Tara Sales is now a sales owner of Acme Ltd')
    expect(screen.queryByRole('button', { name: 'Add owner' })).not.toBeInTheDocument()
  })

  it("shows the server's message when the add is refused", async () => {
    const { user } = open()
    await screen.findByText('Ravi Perera')
    api.apiAddAssignment.mockRejectedValue(Object.assign(new Error('Employee 14 is not an active member of SALES'), { status: 422 }))
    await user.click(screen.getByRole('button', { name: 'Add sales owner' }))
    await user.click(await screen.findByRole('button', { name: /person/i }))
    await user.click(screen.getByRole('option', { name: 'Tara Sales' }))
    await user.click(screen.getByRole('button', { name: 'Add owner' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Employee 14 is not an active member of SALES')
    expect(screen.getByRole('button', { name: 'Add owner' })).toBeInTheDocument()
  })

  it('ends an owner and reloads the list', async () => {
    const { user, onFlash } = open()
    await screen.findByText('Ravi Perera')
    api.apiEndAssignment.mockResolvedValue(row({ assign_id: 2, valid_to: '2026-12-22T10:00:00Z' }))
    api.apiListAssignments.mockResolvedValue(OWNERS.filter(o => o.assign_id !== 2))
    await user.click(screen.getByRole('button', { name: 'End Ravi Perera' }))
    await waitFor(() => expect(api.apiEndAssignment).toHaveBeenCalledWith(7, 2))
    await waitFor(() => expect(screen.queryByText('Ravi Perera')).not.toBeInTheDocument())
    expect(onFlash).toHaveBeenCalledWith('Ravi Perera is no longer a sales owner of Acme Ltd')
  })
})
