import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { I18nProvider } from 'react-aria-components'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { RoleContext, type RoleContextValue } from '../../RoleContext'
import { can, type Features, type Level } from '../../lib/access'
import { ALL_FEATURES, CS_LIKE, FIN_LIKE, PR_LIKE, grant } from '../../test/personas'
import type { LinerRecord, UnifiedRate } from '../../types'
import RateList from './RateList'

const api = vi.hoisted(() => ({ apiFetchAllRates: vi.fn(), apiUpdateRate: vi.fn(), apiGetTradeLanes: vi.fn() }))
vi.mock('../../api', async (importOriginal) => ({ ...(await importOriginal<typeof import('../../api')>()), ...api }))

type User = ReturnType<typeof userEvent.setup>

const rate = (over: Partial<UnifiedRate>): UnifiedRate => ({
  id: 'fak:1', source_type: 'FAK', liner_name: 'MSC', trade_lane: 'Asia - North Europe', origin: 'LKCMB', destination: 'SGSIN',
  container_type: '40GP', rate: 825, currency: 'USD', valid_from: '2026-01-01', valid_to: '2026-12-31', is_sold: null,
  service_scope: null, remark: null, vessel_name: null, departure_date: null, client_name: null, employee_name: null,
  commodity_name: null, commodity_type: null,
  ...over,
} as UnifiedRate)

const RATES: UnifiedRate[] = [
  rate({ id: 'nac:902', source_type: 'NAC', liner_name: 'MSC', origin: 'CNSHA', destination: 'USLAX', container_type: '20GP', rate: 1800, valid_from: '2026-11-01', valid_to: '2027-01-31', service_scope: 'Import', client_name: 'Acme' }),
  rate({ id: 'vessel:901', source_type: 'Spot', liner_name: null, trade_lane: null, origin: 'LKCMB', destination: 'DEHAM', container_type: '40HC', rate: 2450, valid_from: '2026-12-01', valid_to: '2026-12-08', is_sold: false, service_scope: 'Export', vessel_name: 'TEST VESSEL', departure_date: '2026-12-10', remark: 'Existing vessel note' }),
  rate({ id: 'fak:4', liner_name: 'Hapag-Lloyd', rate: 875, trade_lane: 'Asia - Mediterranean' }),
]

const roleFor = (activeRole: string, features: Features = ALL_FEATURES) => ({
  activeEmployee: { id: 9, name: 'IT-AD', role: activeRole },
  activeRole,
  features,
  can: (feature: string, level: Level) => can(features, feature, level),
  hasPermission: () => true,
  canAccessPage: () => true,
} as unknown as RoleContextValue)

// The backend repeats liner names; each value must be listed once
const LINERS = [
  { lin_id: 2, name: 'MSC', scac: 'MSCU', is_on_intra: true, has_portal: false },
  { lin_id: 7, name: 'MSC', scac: 'MSCU', is_on_intra: true, has_portal: false },
  { lin_id: 4, name: 'Hapag-Lloyd', scac: null, is_on_intra: true, has_portal: false },
] as LinerRecord[]

function renderList(activeRole = 'Admin', features: Features = ALL_FEATURES) {
  const onFlash = vi.fn()
  render(
    <I18nProvider locale="en-GB">
      <RoleContext.Provider value={roleFor(activeRole, features)}><RateList onFlash={onFlash} linerList={LINERS} /></RoleContext.Provider>
    </I18nProvider>,
  )
  return { onFlash, user: userEvent.setup({ delay: null }) }
}

const ids = () => screen.getAllByRole('row').slice(1).map(r => within(r).getAllByRole('cell')[0].textContent)
const pick = async (user: User, trigger: RegExp, option: string) => {
  await user.click(screen.getByRole('button', { name: trigger }))
  await user.click(screen.getByRole('option', { name: option }))
}
const typeDate = async (user: User, group: string, ddmmyyyy: string) => {
  const g = within(screen.getByRole('group', { name: group }))
  await user.click(g.getAllByRole('spinbutton')[0])
  await user.keyboard('{Backspace}{Backspace}{Backspace}{Backspace}{Backspace}{Backspace}')
  await user.click(g.getAllByRole('spinbutton')[0])
  await user.keyboard(ddmmyyyy)
}

beforeEach(() => {
  // jsdom has no scrollIntoView (the note shortcut scrolls the note into view)
  Element.prototype.scrollIntoView = vi.fn()
  for (const fn of Object.values(api)) fn.mockReset()
  api.apiFetchAllRates.mockResolvedValue(RATES)
  api.apiUpdateRate.mockResolvedValue({ success: true })
  api.apiGetTradeLanes.mockResolvedValue([{ trln_id: 1, trln_name: 'Asia - North Europe' }, { trln_id: 2, trln_name: 'Asia - Mediterranean' }])
})

describe('RateList filters', () => {
  it('filters with the shared Selects and Inputs, swaps the columns per rate type, and "All" can be picked again', async () => {
    const { user } = renderList()
    expect(await screen.findByText('Showing 3 of 3')).toBeInTheDocument()

    await pick(user, /By Rate Type$/, 'Spot')
    expect(ids()).toEqual(['901'])
    expect(screen.getByRole('columnheader', { name: 'Vessel' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Spot Rates' })).toBeInTheDocument()
    await pick(user, /By Rate Type$/, 'All my rate types')
    expect(screen.queryByRole('columnheader', { name: 'Vessel' })).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /By Liner$/ }))
    expect(screen.getAllByRole('option', { name: /^MSC/ })).toHaveLength(1)
    await user.click(screen.getByRole('option', { name: 'MSC – MSCU' }))
    expect(ids()).toEqual(['902'])
    await pick(user, /By Liner$/, 'All')

    await pick(user, /By Trade Lane$/, 'Asia - Mediterranean')
    expect(ids()).toEqual(['4'])
    await pick(user, /By Trade Lane$/, 'All')

    await user.type(screen.getByRole('textbox', { name: 'Destination' }), 'deh')
    expect(ids()).toEqual(['901'])
    await user.clear(screen.getByRole('textbox', { name: 'Destination' }))
    await user.type(screen.getByRole('textbox', { name: 'Container Type' }), 'zz')
    expect(screen.getByText('No rates match these filters.')).toBeInTheDocument()
  })

  it('lists a rate the backend repeats only once', async () => {
    api.apiFetchAllRates.mockResolvedValue([...RATES, RATES[2], RATES[0]])
    renderList()
    expect(await screen.findByText('Showing 3 of 3')).toBeInTheDocument()
    expect(ids()).toEqual(['902', '901', '4'])
  })

  it('shows each rate in its own currency, with no dollar sign on other currencies', async () => {
    api.apiFetchAllRates.mockResolvedValue([
      rate({ id: 'fak:5', rate: 2100, currency: 'EUR' }),
      rate({ id: 'fak:6', rate: 450000, currency: 'LKR' }),
      rate({ id: 'fak:7', rate: 98000, currency: 'JPY' }),
    ])
    const { user } = renderList()
    expect(await screen.findByText('EUR 2,100.00')).toBeInTheDocument()
    expect(screen.getByText('LKR 450,000.00')).toBeInTheDocument()
    expect(screen.getByText('JPY 98,000')).toBeInTheDocument()
    expect(screen.queryByText(/\$/)).not.toBeInTheDocument()

    await user.click(within(screen.getByRole('row', { name: /EUR 2,100\.00/ })).getByRole('button', { name: 'View Details' }))
    const dialog = await screen.findByRole('dialog', { name: 'EUR 2,100.00' })
    expect(within(dialog).getAllByText('EUR 2,100.00').length).toBeGreaterThan(0)
  })

  it('asks only for the rate types the person holds, with no extra hiding by role, and no edit action', async () => {
    api.apiFetchAllRates.mockResolvedValue([RATES[0], RATES[2]])
    const { user } = renderList('CS', { ...CS_LIKE, ...grant({ 'rate.fak': 1, 'rate.nac': 1 }) })
    expect(await screen.findByText('Showing 2 of 2')).toBeInTheDocument()
    expect(api.apiFetchAllRates).toHaveBeenCalledWith(['FAK', 'NAC'])
    expect(ids()).toEqual(['902', '4'])
    expect(screen.queryByRole('button', { name: 'Edit Rate' })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /By Rate Type$/ }))
    expect(screen.getAllByRole('option').map(o => o.textContent)).toEqual(['All my rate types', 'FAK', 'NAC'])
  })

  it('says the same when the server refuses the rate types the person had (403)', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    api.apiFetchAllRates.mockRejectedValue(Object.assign(new Error('No access'), { status: 403 }))
    renderList('CS', { ...CS_LIKE, ...grant({ 'rate.fak': 1 }) })
    expect(await screen.findByText('No rate types yet')).toBeInTheDocument()
  })

  it('tells a person with no rate types to ask for them, without asking the server', async () => {
    renderList('CS', CS_LIKE)
    expect(await screen.findByText('No rate types yet')).toBeInTheDocument()
    expect(screen.getByText('Ask your manager to give you access on the Rate Access page.')).toBeInTheDocument()
    expect(api.apiFetchAllRates).not.toHaveBeenCalled()
  })
})

describe('RateList dialogs', () => {
  it('opens the details from the keyboard and returns focus on Escape', async () => {
    const { user } = renderList()
    const row = await screen.findByRole('row', { name: /901/ })
    const view = within(row).getByRole('button', { name: 'View Details' })
    act(() => view.focus())
    await user.keyboard('{Enter}')
    const dialog = await screen.findByRole('dialog', { name: 'USD 2,450.00' })
    expect(within(dialog).getByText('Existing vessel note', { selector: 'div' })).toBeInTheDocument()
    await waitFor(() => expect(dialog).toContainElement(document.activeElement as HTMLElement))
    await user.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    await waitFor(() => expect(view).toHaveFocus())
  })

  it('saves a note once on a double click from the Add Note shortcut', async () => {
    let resolve!: (v: { success: boolean }) => void
    api.apiUpdateRate.mockImplementation(() => new Promise(r => { resolve = r }))
    const { user } = renderList()
    const row = await screen.findByRole('row', { name: /902/ })
    await user.click(within(row).getByRole('button', { name: 'Add Note' }))
    const note = await screen.findByRole('textbox', { name: 'Add Note' })
    await waitFor(() => expect(note).toHaveFocus())
    const save = screen.getByRole('button', { name: 'Save Note' })
    expect(save).toBeDisabled() // unchanged note
    await user.keyboard('Call before booking')
    await user.dblClick(save)
    expect(api.apiUpdateRate).toHaveBeenCalledTimes(1)
    expect(api.apiUpdateRate).toHaveBeenCalledWith('nac:902', { remark: 'Call before booking' })
    expect(save).toHaveAttribute('aria-busy', 'true')
    await act(async () => resolve({ success: true }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(api.apiFetchAllRates).toHaveBeenCalledTimes(2)
  })

  it('cannot be dismissed while a note is saving, so a late save cannot close another rate', async () => {
    let settle!: { resolve: (v: { success: boolean }) => void; reject: (e: Error) => void }
    api.apiUpdateRate.mockImplementation(() => new Promise((resolve, reject) => { settle = { resolve, reject } }))
    const { user, onFlash } = renderList()
    const row = await screen.findByRole('row', { name: /902/ })
    await user.click(within(row).getByRole('button', { name: 'Add Note' }))
    const note = await screen.findByRole('textbox', { name: 'Add Note' })
    await user.type(note, 'Call first')
    await user.click(screen.getByRole('button', { name: 'Save Note' }))

    const dialog = screen.getByRole('dialog', { name: 'USD 1,800.00' })
    expect(within(dialog).queryByRole('button', { name: 'Close' })).not.toBeInTheDocument()
    await user.keyboard('{Escape}')
    await user.click(document.body)
    expect(screen.getByRole('dialog', { name: 'USD 1,800.00' })).toBeInTheDocument()

    // After a failure it stays open with its text and can be dismissed again
    await act(async () => settle.reject(new Error('boom')))
    expect(onFlash).toHaveBeenCalledWith('Failed to save remark')
    expect(note).toHaveValue('Call first')
    expect(within(dialog).getByRole('button', { name: 'Close' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Save Note' }))
    await act(async () => settle.resolve({ success: true }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(api.apiUpdateRate.mock.calls).toEqual([['nac:902', { remark: 'Call first' }], ['nac:902', { remark: 'Call first' }]])
  })

  it('sends the exact Spot payload, saves once on a double click and cannot be dismissed while saving', async () => {
    let resolve!: (v: { success: boolean }) => void
    api.apiUpdateRate.mockImplementation(() => new Promise(r => { resolve = r }))
    const { user } = renderList()
    const row = await screen.findByRole('row', { name: /901/ })
    await user.click(within(row).getByRole('button', { name: 'Edit Rate' }))
    const dialog = screen.getByRole('dialog', { name: 'Edit Rate' })
    const d = within(dialog)

    await user.clear(d.getByRole('spinbutton', { name: 'Rate' }))
    await user.type(d.getByRole('spinbutton', { name: 'Rate' }), '2500')
    await user.clear(d.getByRole('textbox', { name: 'Currency' }))
    await user.type(d.getByRole('textbox', { name: 'Currency' }), 'EUR')
    await user.clear(d.getByRole('textbox', { name: 'Container Type' }))
    await user.type(d.getByRole('textbox', { name: 'Container Type' }), '40GP')
    await user.click(d.getByRole('checkbox', { name: 'Sold' }))
    await typeDate(user, 'Departure Date', '12122026')
    await typeDate(user, 'Valid From', '02122026')
    await typeDate(user, 'Valid To', '09122026')
    await user.clear(d.getByRole('textbox', { name: 'Remark' }))
    await user.type(d.getByRole('textbox', { name: 'Remark' }), 'Spot remark')

    const save = d.getByRole('button', { name: 'Save' })
    await user.dblClick(save)
    await user.keyboard('{Enter}')
    expect(api.apiUpdateRate).toHaveBeenCalledTimes(1)
    expect(api.apiUpdateRate).toHaveBeenCalledWith('vessel:901', {
      rate: 2500, currency: 'EUR', valid_from: '2026-12-02', valid_to: '2026-12-09', remark: 'Spot remark',
      container_type: '40GP', is_sold: true, departure_date: '2026-12-12',
    })
    expect(save).toHaveAttribute('aria-busy', 'true')
    expect(save).toHaveFocus()
    expect(d.getByRole('button', { name: 'Cancel' })).toBeDisabled()
    expect(d.queryByRole('button', { name: 'Close' })).not.toBeInTheDocument()
    await user.keyboard('{Escape}')
    expect(screen.getByRole('dialog', { name: 'Edit Rate' })).toBeInTheDocument()

    await act(async () => resolve({ success: true }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(api.apiUpdateRate).toHaveBeenCalledTimes(1)
  })

  it('flashes the error and stays open (and dismissable) after a failed save', async () => {
    api.apiUpdateRate.mockRejectedValue(new Error('boom'))
    const { user, onFlash } = renderList()
    const row = await screen.findByRole('row', { name: /902/ })
    await user.click(within(row).getByRole('button', { name: 'Edit Rate' }))
    const dialog = screen.getByRole('dialog', { name: 'Edit Rate' })
    await user.clear(within(dialog).getByRole('textbox', { name: 'Origin' }))
    await user.type(within(dialog).getByRole('textbox', { name: 'Origin' }), 'CNNGB')
    await user.click(within(dialog).getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(onFlash).toHaveBeenCalledWith('Failed to update rate'))
    expect(api.apiUpdateRate).toHaveBeenCalledWith('nac:902', {
      rate: 1800, currency: 'USD', valid_from: '2026-11-01', valid_to: '2027-01-31', remark: null, origin: 'CNNGB', destination: 'USLAX',
    })
    await waitFor(() => expect(within(dialog).getByRole('button', { name: 'Close' })).toBeInTheDocument())
    await user.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })
})

describe('RateList changes', () => {
  const rowOf = (id: string) => screen.getByRole('row', { name: new RegExp(id) })

  it('offers Add Note and Edit Rate only to those who may change rates', async () => {
    renderList('Finance', { ...FIN_LIKE, ...grant({ 'rate.fak': 1, 'rate.nac': 1, 'rate.vbv': 1 }) })
    await screen.findAllByRole('button', { name: 'View Details' })
    expect(screen.queryByRole('button', { name: 'Add Note' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Edit Rate' })).not.toBeInTheDocument()
    // the details dialog shows the rate but offers no note to save
    await userEvent.setup({ delay: null }).click(screen.getAllByRole('button', { name: 'View Details' })[0])
    expect(await screen.findByRole('dialog')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Save Note' })).not.toBeInTheDocument()
  })

  it('offers Procurement changes on its own rates but not on NAC rates, which need the NAC right', async () => {
    renderList('Procurement', PR_LIKE)
    await screen.findAllByRole('button', { name: 'View Details' })
    expect(within(rowOf('901')).getByRole('button', { name: 'Edit Rate' })).toBeInTheDocument()
    expect(within(rowOf('901')).getByRole('button', { name: 'Add Note' })).toBeInTheDocument()
    expect(within(rowOf('902')).queryByRole('button', { name: 'Edit Rate' })).not.toBeInTheDocument()
    expect(within(rowOf('902')).queryByRole('button', { name: 'Add Note' })).not.toBeInTheDocument()
  })
})
