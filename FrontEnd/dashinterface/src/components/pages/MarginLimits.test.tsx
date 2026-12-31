import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { I18nProvider } from 'react-aria-components'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { MarginLimitRow, MarginLimitsView } from '../../api'
import { RoleContext, type RoleContextValue } from '../../RoleContext'
import type { Features } from '../../lib/access'
import { todayISO } from '../../lib/date'
import { grant } from '../../test/personas'
import MarginLimits from './MarginLimits'

const api = vi.hoisted(() => ({ apiMarginLimits: vi.fn(), apiSetMarginLimits: vi.fn() }))
vi.mock('../../api', async importOriginal => ({ ...(await importOriginal<typeof import('../../api')>()), ...api }))

const ROW: MarginLimitRow = {
  margin_id: 1, target_pct: '10.00', floor_pct: '5.00', effective_from: '2027-01-01', decision_ref: 'BC minutes TEST',
  recorded_by: 31, recorded_by_name: 'Finance Test', recorded_at: '2026-12-30T09:00:00Z',
}
const VIEW: MarginLimitsView = { current: ROW, history: [ROW] }
const FINANCE: Features = grant({ 'admin.margin_limits': 2 })
const MANAGEMENT: Features = grant({ 'admin.margin_limits': 1 })

function open(features: Features = FINANCE) {
  const onFlash = vi.fn()
  const role = { activeEmployee: { id: 31, name: 'Finance Test' }, features } as unknown as RoleContextValue
  render(
    <I18nProvider locale="en-GB">
      <RoleContext.Provider value={role}><MarginLimits onFlash={onFlash} /></RoleContext.Provider>
    </I18nProvider>,
  )
  return { onFlash, user: userEvent.setup({ delay: null }) }
}

beforeEach(() => {
  vi.clearAllMocks()
  api.apiMarginLimits.mockResolvedValue(VIEW)
})

describe('MarginLimits', () => {
  it('finance saves limits', async () => {
    api.apiSetMarginLimits.mockResolvedValue({ current: { ...ROW, margin_id: 2, target_pct: '12.00' }, history: [ROW] })
    const { user, onFlash } = open()
    const target = await screen.findByRole('spinbutton', { name: /Target margin %/ })
    expect(target).toHaveValue(10)
    await user.clear(target)
    await user.type(target, '12')
    await user.type(screen.getByRole('textbox', { name: /Decision reference/ }), 'BC minutes 2026-12-18')
    await user.click(screen.getByRole('button', { name: 'Save' }))
    expect(api.apiSetMarginLimits).toHaveBeenCalledWith({
      target_pct: 12, floor_pct: 5, effective_from: todayISO(), decision_ref: 'BC minutes 2026-12-18',
    })
    await waitFor(() => expect(onFlash).toHaveBeenCalledWith('Margin limits saved'))
  })

  it("floor above target shows an error and doesn't save", async () => {
    const { user } = open()
    const floor = await screen.findByRole('spinbutton', { name: /Floor %/ })
    await user.clear(floor)
    await user.type(floor, '11')
    await user.type(screen.getByRole('textbox', { name: /Decision reference/ }), 'BC')
    await user.click(screen.getByRole('button', { name: 'Save' }))
    expect(screen.getByText("The floor can't be above the target.")).toBeInTheDocument()
    expect(api.apiSetMarginLimits).not.toHaveBeenCalled()
  })

  it('needs a decision reference', async () => {
    const { user } = open()
    await user.click(await screen.findByRole('button', { name: 'Save' }))
    expect(screen.getByText('Say which decision set these limits.')).toBeInTheDocument()
    expect(api.apiSetMarginLimits).not.toHaveBeenCalled()
  })

  it('shows a refusal from the server', async () => {
    api.apiSetMarginLimits.mockRejectedValue(Object.assign(new Error("You don't have access to this."), { status: 403 }))
    const { user } = open()
    await user.type(await screen.findByRole('textbox', { name: /Decision reference/ }), 'BC')
    await user.click(screen.getByRole('button', { name: 'Save' }))
    expect(await screen.findByRole('alert')).toHaveTextContent("You don't have access to this.")
  })

  it('management sees history without the form', async () => {
    open(MANAGEMENT)
    const row = await screen.findByRole('row', { name: /BC minutes TEST/ })
    expect(within(row).getByText('01 Jan 2027')).toBeInTheDocument()
    expect(within(row).getByText('10%')).toBeInTheDocument()
    expect(within(row).getByText('5%')).toBeInTheDocument()
    expect(within(row).getByText('Finance Test')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Save' })).toBeNull()
    expect(screen.getByText('Zero or negative margin always needs the Sales Head. Until limits are saved, only that rule applies.')).toBeInTheDocument()
  })

  it('says when no limits are set yet', async () => {
    api.apiMarginLimits.mockResolvedValue({ current: null, history: [] })
    open(MANAGEMENT)
    expect(await screen.findByText('No limits saved yet.')).toBeInTheDocument()
  })
})
