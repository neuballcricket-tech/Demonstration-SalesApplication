import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { I18nProvider } from 'react-aria-components'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { AggregateScheduleRatesResponse, LinerRecord, OceanSchedule } from '../../types'
import { todayISO } from '../ui'
import Schedules from './Schedules'

const api = vi.hoisted(() => ({
  apiGetEnrichedScheduleRates: vi.fn(), apiSearchSchedulesBulk: vi.fn(), apiValidatePort: vi.fn(),
  apiCheckAdhocRates: vi.fn(), apiSaveSchedules: vi.fn(), apiCreateAdhocRate: vi.fn(), apiPatchAdhocRate: vi.fn(), apiDeleteAdhocRate: vi.fn(),
}))
vi.mock('../../api', async (importOriginal) => ({ ...(await importOriginal<typeof import('../../api')>()), ...api }))

type User = ReturnType<typeof userEvent.setup>

const rate = (container_type: string, value: number) => ({
  rate_id: value, lin_id: 1, origin: 'LKCMB', destination: 'SGSIN', container_type, rate: value, currency: 'USD',
  valid_from: '2026-11-01', valid_to: '2026-12-31', transit: null, free_time: null, max_weight: null, note: null, special_remark: null,
})

const entry = (id: number, liner: string, dest: string, city: string | null, fak: ReturnType<typeof rate>[] = []) => ({
  schedule: {
    schedule_id: id, liner_name: liner, vessel_name: `${liner} VESSEL ${id}`, voyage_number: `V${id}`,
    origin_unloc: 'LKCMB', origin_city_name: 'Colombo', destination_unloc: dest, destination_city_name: city,
    origin_departure_date: '2026-12-12T10:00:00', destination_arrival_date: '2026-12-30T10:00:00', bk_cutoff: null,
    total_duration: 18, schedule_type: 'direct',
  },
  tariff_rates: [], fak_rates: fak, special_rate: [], vessel_by_vessel_rate: [], nac: [],
})

const ENRICHED = {
  1: entry(1, 'CMA CGM', 'SGSIN', null, [rate('20GP', 825), rate('40GP', 1050)]),
  2: entry(2, 'MSC', 'CNNGB', 'Ningbo'),
  3: entry(3, 'MSC', 'CNNGB', 'Ningbo'),
} as unknown as AggregateScheduleRatesResponse

const SCHEDULES: OceanSchedule[] = [
  { scac: 'MSCU', carrierName: 'MSC', serviceName: 'Himalaya Express', vesselName: 'MSC GULSUN', voyageNumber: 'FA248W', originUnloc: 'LKCMB', originCityName: 'Colombo', destinationUnloc: 'DEHAM', destinationCityName: 'Hamburg', originDepartureDate: '2026-12-14T10:00:00', destinationArrivalDate: '2027-01-05T08:00:00', bkCutoff: '2026-12-10T12:00:00', totalDuration: 22, scheduleType: 'direct' },
  { scac: 'CMDU', carrierName: 'CMA CGM', serviceName: null, vesselName: 'JULES VERNE', voyageNumber: '0FL5', originUnloc: 'LKCMB', originCityName: 'Colombo', destinationUnloc: 'DEHAM', destinationCityName: 'Hamburg', originDepartureDate: '2026-12-12T06:00:00', destinationArrivalDate: '2027-01-08T08:00:00', bkCutoff: null, totalDuration: 27, scheduleType: 'transshipment' },
] as unknown as OceanSchedule[]

const LINERS: LinerRecord[] = [
  { lin_id: 1, name: 'CMA CGM', scac: 'CMDU', is_on_intra: true, has_portal: false },
  { lin_id: 2, name: 'MSC', scac: 'MSCU', is_on_intra: true, has_portal: false },
]

/** The liner list comes from App: `linersLoaded` stays false until App's fetch succeeds. */
function renderPage({ linerList = LINERS, linersLoaded = true, canSave = true, canEditRates = true }: { linerList?: LinerRecord[]; linersLoaded?: boolean; canSave?: boolean; canEditRates?: boolean } = {}) {
  const onFlash = vi.fn()
  const page = (liners: LinerRecord[], loaded: boolean) =>
    <I18nProvider locale="en-GB"><Schedules onFlash={onFlash} linerList={liners} linersLoaded={loaded} canSaveSchedules={canSave} canEditAdhocRates={canEditRates} /></I18nProvider>
  const { rerender } = render(page(linerList, linersLoaded))
  return { onFlash, user: userEvent.setup({ delay: null }), rerenderLiners: (liners: LinerRecord[]) => rerender(page(liners, true)) }
}

/** Visible (active tab) elements only: both tabs stay mounted. */
const visible = <T extends HTMLElement>(els: T[]) => els.filter(e => !e.closest('.hidden'))
const port = (name: 'Origin' | 'Destination', i = 0) => visible(screen.getAllByRole('combobox', { name: `${name}, row ${i + 1}` }))[0]
const typePort = async (user: User, name: 'Origin' | 'Destination', code: string, i = 0) => {
  // Enter checks the port with the backend (mocked below), which commits it
  await user.type(port(name, i), `${code}{Enter}`)
  await user.keyboard('{Escape}')
}
const count = () => screen.getByText(/^\d+ schedules?$|^\d+ of \d+ \(filtered\)$/).textContent

beforeEach(() => {
  for (const fn of Object.values(api)) fn.mockReset()
  api.apiGetEnrichedScheduleRates.mockResolvedValue(ENRICHED)
  api.apiSearchSchedulesBulk.mockResolvedValue(SCHEDULES)
  api.apiValidatePort.mockImplementation(async (q: string) => ({
    status: 'valid', port: { port_code: q.toUpperCase(), port_name: q.toUpperCase(), country: '', country_code: '' },
  }))
  api.apiSaveSchedules.mockResolvedValue([501, 502])
  api.apiCheckAdhocRates.mockResolvedValue([])
  api.apiCreateAdhocRate.mockResolvedValue({ adhoc_id: 77, schedule_id: 601 })
  api.apiPatchAdhocRate.mockResolvedValue({})
  api.apiDeleteAdhocRate.mockResolvedValue(undefined)
})

const pickOption = async (user: User, trigger: HTMLElement, name: string) => {
  await user.click(trigger)
  await user.click(await screen.findByRole('option', { name }))
}

describe('port pair names', () => {
  it('names each port field by its column and row, and keeps the placeholder', async () => {
    const { user } = renderPage()
    await user.click(visible(screen.getAllByRole('button', { name: 'Add port pair' }))[0])
    const names = visible(screen.getAllByRole('combobox')).map(c => c.getAttribute('aria-label')).filter(n => /row/.test(n ?? ''))
    expect(names).toEqual(['Origin, row 1', 'Destination, row 1', 'Origin, row 2', 'Destination, row 2'])
    expect(port('Origin', 1)).toHaveAttribute('placeholder', 'Origin port')
    expect(port('Destination', 1)).toHaveAttribute('placeholder', 'Destination port')
  })
})

describe('Schedules tab', () => {
  it('leaves out the ad hoc rate buttons for those who may not make rates, but still shows the rates', async () => {
    const { user } = renderPage({ canEditRates: false })
    await typePort(user, 'Origin', 'LKCMB')
    await typePort(user, 'Destination', 'SGSIN')
    await user.click(screen.getByRole('button', { name: 'Search Rates' }))
    expect((await screen.findAllByText(/VESSEL 1\b/)).length).toBeGreaterThan(0)
    expect(screen.queryByRole('button', { name: /^Input Rate for/ })).not.toBeInTheDocument()
  })

  it('checks and saves ad hoc rates for the selected database schedule', async () => {
    const schedule = { ...ENRICHED[1].schedule, lin_id: 42, scac: 'CMDU' }
    api.apiGetEnrichedScheduleRates.mockResolvedValueOnce({ ...ENRICHED, 1: { ...ENRICHED[1], schedule } })
    api.apiCheckAdhocRates.mockResolvedValueOnce([{ adhoc_id: 5, rate: '850', container_type: '40GP' }])
    const { user } = renderPage()
    await typePort(user, 'Origin', 'LKCMB')
    await typePort(user, 'Destination', 'SGSIN')
    await user.click(screen.getByRole('button', { name: 'Search Rates' }))
    await user.click(await screen.findByRole('button', { name: /Input Rate for CMA CGM VESSEL|Input Rate for CMA CGM CMA CGM VESSEL 1/ }))
    const expected = expect.objectContaining({
      sch_id: 1, linId: 42, scac: 'CMDU', vesselName: schedule.vessel_name,
      originUnloc: 'LKCMB', destinationUnloc: 'SGSIN', originDepartureDate: schedule.origin_departure_date,
    })
    expect(api.apiCheckAdhocRates).toHaveBeenCalledWith(expected)
    await user.click(await screen.findByRole('button', { name: 'Proceed Anyway' }))
    const dialog = await screen.findByRole('dialog', { name: 'Input Adhoc Rates' })
    await user.click(within(dialog).getByRole('button', { name: /Container Type/ }))
    await user.click(await screen.findByRole('option', { name: '20 GP' }))
    await user.type(within(dialog).getByRole('spinbutton', { name: /Rate \(USD\)/ }), '1200')
    await user.click(within(within(dialog).getByRole('group', { name: /Valid From/ })).getAllByRole('spinbutton')[0])
    await user.keyboard('20122026')
    await user.click(within(within(dialog).getByRole('group', { name: /Valid To/ })).getAllByRole('spinbutton')[0])
    await user.keyboard('30122026')
    await user.click(within(dialog).getByRole('button', { name: 'Save Rates' }))
    expect(api.apiCreateAdhocRate).toHaveBeenCalledWith(expected, expect.objectContaining({ rate: 1200 }))
    expect(await screen.findByRole('button', { name: /Edit Rates for CMA CGM/ })).toBeVisible()
    expect(screen.getByText(/20GP: .*1,200/)).toBeVisible()
  })

  it('searches the valid port pairs with the default filters, shows a busy button, the chips narrow the rows, and the liner filter is sent as a SCAC', async () => {
    let resolve!: (v: AggregateScheduleRatesResponse) => void
    api.apiGetEnrichedScheduleRates.mockImplementationOnce(() => new Promise(r => { resolve = r }))
    const { user } = renderPage()
    const search = screen.getByRole('button', { name: 'Search Rates' })
    expect(search).toBeDisabled()

    await typePort(user, 'Origin', 'LKCMB')
    await typePort(user, 'Destination', 'SGSIN')
    await user.click(visible(screen.getAllByRole('button', { name: 'Add port pair' }))[0])
    await typePort(user, 'Origin', 'CNSHA', 1)
    await typePort(user, 'Destination', 'DEHAM', 1)
    // A third, incomplete pair is left out of the query
    await user.click(visible(screen.getAllByRole('button', { name: 'Add port pair' }))[0])
    await typePort(user, 'Origin', 'LKCMB', 2)
    await user.click(screen.getByRole('button', { name: 'Remove port pair 2' }))
    expect(visible(screen.getAllByRole('combobox', { name: /^Origin, row/ })).map(i => (i as HTMLInputElement).value)).toEqual(['LKCMB', 'LKCMB'])
    await user.clear(port('Origin', 1))
    await user.keyboard('{Escape}')
    await typePort(user, 'Origin', 'CNSHA', 1)
    await typePort(user, 'Destination', 'DEHAM', 1)

    await user.dblClick(search)
    expect(api.apiGetEnrichedScheduleRates).toHaveBeenCalledTimes(1)
    expect(api.apiGetEnrichedScheduleRates.mock.calls[0][0]).toStrictEqual({
      port_pair: 'LKCMB:SGSIN,CNSHA:DEHAM', cargo_ready_date: todayISO(), weeks_out: 4, direct_only: undefined, scac: undefined,
    })
    expect(search).toHaveAttribute('aria-busy', 'true')
    // Port fields have their own status regions too
    expect(screen.getAllByRole('status').some(s => s.textContent?.includes('Searching schedule rates...'))).toBe(true)
    resolve(ENRICHED)

    expect(await screen.findByText('3 schedules')).toBeInTheDocument()
    expect(screen.getByRole('columnheader', { name: 'FAK' })).toBeInTheDocument()
    expect(screen.getByText('USD 825.00')).toBeInTheDocument()

    // Carrier chip (keyboard): Space opens, Space toggles
    const carrier = screen.getByRole('button', { name: 'Carrier' })
    carrier.focus()
    await user.keyboard(' ')
    expect(carrier).toHaveAttribute('aria-expanded', 'true')
    const msc = screen.getByRole('checkbox', { name: /^MSC/ })
    msc.focus()
    await user.keyboard(' ')
    expect(count()).toBe('2 of 3 (filtered)')
    await user.click(screen.getByRole('checkbox', { name: /^CMA CGM/ }))
    expect(count()).toBe('3 schedules')
    await user.click(screen.getByRole('button', { name: 'Clear' }))
    await user.click(screen.getByRole('checkbox', { name: /^CMA CGM/ }))
    expect(count()).toBe('1 of 3 (filtered)')

    // Destination chip: CMA CGM + Ningbo matches nothing
    await user.click(screen.getByRole('button', { name: 'Destination' }))
    await user.click(screen.getByRole('checkbox', { name: /^Ningbo/ }))
    expect(count()).toBe('0 of 3 (filtered)')
    expect(screen.getByText('No schedules match the active filters.')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Clear filters' }))
    expect(count()).toBe('3 schedules')

    // Liner filter: the backend filters by SCAC, the page shows what it returns
    api.apiGetEnrichedScheduleRates.mockResolvedValueOnce({ 2: ENRICHED[2], 3: ENRICHED[3] })
    await pickOption(user, screen.getByRole('button', { name: /Filter by Liner/ }), 'MSC – MSCU')
    await user.click(search)
    expect(api.apiGetEnrichedScheduleRates).toHaveBeenLastCalledWith(expect.objectContaining({ scac: 'MSCU' }))
    await waitFor(() => expect(count()).toBe('2 schedules'))
  }, 20000)

  it('shows the cheapest rate of a cell in its most common currency, never a cheaper-looking rate in another currency', async () => {
    api.apiGetEnrichedScheduleRates.mockResolvedValue({
      1: entry(1, 'CMA CGM', 'SGSIN', null, [rate('20GP', 900), { ...rate('20GP', 500), currency: 'EUR' }, rate('20GP', 800)]),
    } as unknown as AggregateScheduleRatesResponse)
    const { user } = renderPage()
    await typePort(user, 'Origin', 'LKCMB')
    await typePort(user, 'Destination', 'SGSIN')
    await user.click(screen.getByRole('button', { name: 'Search Rates' }))
    const shown = await screen.findByText('USD 800.00')
    expect(shown.closest('td')).toHaveAttribute('title', expect.stringContaining('USD 800.00'))
    expect(screen.queryByText('EUR 500.00')).not.toBeInTheDocument()
    expect(screen.queryByText('USD 900.00')).not.toBeInTheDocument()
  })

  it('sends the cargo ready date, weeks out and direct only filters', async () => {
    const { user } = renderPage()
    await typePort(user, 'Origin', 'LKCMB')
    await typePort(user, 'Destination', 'SGSIN')
    const date = screen.getByRole('group', { name: /Cargo Ready Date/ })
    await user.click(within(date).getAllByRole('spinbutton')[0])
    await user.keyboard('05012027')
    const weeks = visible(screen.getAllByRole('spinbutton', { name: 'Weeks Out' }))[0]
    await user.clear(weeks)
    await user.type(weeks, '8')
    await user.click(visible(screen.getAllByRole('checkbox', { name: 'Direct only' }))[0])
    await pickOption(user, screen.getByRole('button', { name: /Filter by Liner/ }), 'CMA CGM – CMDU')
    await user.click(screen.getByRole('button', { name: 'Search Rates' }))
    expect(api.apiGetEnrichedScheduleRates.mock.calls[0][0]).toStrictEqual({
      port_pair: 'LKCMB:SGSIN', cargo_ready_date: '2027-01-05', weeks_out: 8, direct_only: true, scac: 'CMDU',
    })

    // Back to all liners, empty weeks: both left out
    await pickOption(user, screen.getByRole('button', { name: /Filter by Liner/ }), 'All liners')
    await user.clear(weeks)
    await user.click(screen.getByRole('button', { name: 'Search Rates' }))
    expect(api.apiGetEnrichedScheduleRates).toHaveBeenLastCalledWith(expect.objectContaining({ weeks_out: undefined, scac: undefined }))
  })

  it('fills missing liner SCACs from the common list, and offers the whole list when no liner has one', async () => {
    const { user } = renderPage({ linerList: [
      { lin_id: 1, name: 'CMA CGM', scac: 'cmdu ', is_on_intra: true, has_portal: false },
      { lin_id: 3, name: ' Maersk', scac: null, is_on_intra: true, has_portal: false },
      { lin_id: 4, name: 'Local Liner', scac: null, is_on_intra: false, has_portal: false },
    ] })
    await user.click(screen.getByRole('button', { name: /Filter by Liner/ }))
    expect((await screen.findAllByRole('option')).map(o => o.textContent)).toEqual(['All liners', 'CMA CGM – CMDU', ' Maersk – MAEU'])
    await user.keyboard('{Escape}')
  })

  it('falls back to the common liners when the liner list is empty', async () => {
    const { user } = renderPage({ linerList: [] })
    await user.click(screen.getByRole('button', { name: /Filter by Liner/ }))
    expect((await screen.findAllByRole('option')).map(o => o.textContent)).toEqual([
      'All liners', 'Maersk – MAEU', 'MSC – MSCU', 'CMA CGM – CMDU', 'Hapag-Lloyd – HLCU', 'ONE – ONEY', 'Evergreen – EGLV',
    ])
    await user.keyboard('{Escape}')
  })

  it('names the searched liner in the empty message, and flashes a failed search', async () => {
    api.apiGetEnrichedScheduleRates.mockResolvedValueOnce({})
    const { user, onFlash } = renderPage()
    await typePort(user, 'Origin', 'LKCMB')
    await typePort(user, 'Destination', 'SGSIN')
    await pickOption(user, screen.getByRole('button', { name: /Filter by Liner/ }), 'MSC – MSCU')
    await user.click(screen.getByRole('button', { name: 'Search Rates' }))
    expect(await screen.findByText('No schedule rates found for the selected port pairs and MSC – MSCU.')).toBeInTheDocument()

    api.apiGetEnrichedScheduleRates.mockRejectedValueOnce(new Error('down'))
    await user.click(screen.getByRole('button', { name: 'Search Rates' }))
    await waitFor(() => expect(onFlash).toHaveBeenCalledWith('Failed to load schedule rates'))
  })
})

describe('Search Schedules tab', () => {
  it('sends the same bulk payload from the DatePicker, NumberInput and Checkbox, and a double click searches once', async () => {
    let resolve!: (v: OceanSchedule[]) => void
    api.apiSearchSchedulesBulk.mockImplementationOnce(() => new Promise(r => { resolve = r }))
    const { user } = renderPage()
    const tab = screen.getAllByRole('button', { name: 'Search Schedules' })[0]
    tab.focus()
    await user.keyboard('{Enter}')
    expect(tab).toHaveAttribute('aria-pressed', 'true')

    const date = screen.getByRole('group', { name: /Departure Date/ })
    const [d, m, y] = todayISO().split('-').reverse()
    expect(date).toHaveTextContent(`${d}/${m}/${y}`)

    await typePort(user, 'Origin', 'LKCMB')
    await typePort(user, 'Destination', 'DEHAM')
    const carriers = screen.getByRole('combobox', { name: /Carriers/ })
    await user.type(carriers, 'MSC')
    await user.click(await screen.findByRole('option', { name: 'MSC – MSCU' }))
    await user.type(carriers, 'CMDU{Enter}')

    await user.click(within(date).getAllByRole('spinbutton')[0])
    await user.keyboard('10122026')
    const weeks = visible(screen.getAllByRole('spinbutton', { name: 'Weeks Out' }))[0]
    await user.clear(weeks)
    await user.type(weeks, '6')
    const direct = visible(screen.getAllByRole('checkbox', { name: 'Direct only' }))[0]
    await user.click(direct)

    const search = visible(screen.getAllByRole('button', { name: 'Search Schedules' })).at(-1)!
    await user.dblClick(search)
    expect(api.apiSearchSchedulesBulk).toHaveBeenCalledTimes(1)
    expect(api.apiSearchSchedulesBulk).toHaveBeenCalledWith({
      scacs: 'MSCU,CMDU',
      portPairs: [{ originPort: 'LKCMB', destinationPort: 'DEHAM' }],
      searchDate: '2026-12-10',
      weeksOut: 6,
      directOnly: true,
    })
    expect(search).toHaveAttribute('aria-busy', 'true')
    resolve(SCHEDULES)
    expect(await screen.findByText('2 schedules found')).toBeInTheDocument()

    // Empty weeks falls back to 4; Direct only off is left undefined
    await user.clear(weeks)
    await user.click(direct)
    await user.click(search)
    expect(api.apiSearchSchedulesBulk).toHaveBeenLastCalledWith(expect.objectContaining({ weeksOut: 4, directOnly: undefined }))
  }, 20000)

  it('lists the chosen SCACs in the carrier hint, under the new placeholder', async () => {
    const { user } = renderPage()
    await user.click(screen.getAllByRole('button', { name: 'Search Schedules' })[0])
    const carriers = screen.getByRole('combobox', { name: /Carriers/ })
    await waitFor(() => expect(carriers).toHaveAccessibleDescription('Select one or more carriers to search their schedules.'))
    expect(carriers).toHaveAttribute('placeholder', 'Type carrier name or SCAC...')
    await user.type(carriers, 'MSCU{Enter}CMDU{Enter}{Escape}')
    expect(carriers).toHaveAccessibleDescription('Select one or more carriers to search their schedules. SCACs: MSCU, CMDU')
  })

  it('warns when no liner has a SCAC code, only once the liners have loaded, and without marking the field invalid', async () => {
    const { user, rerenderLiners } = renderPage({ linerList: [], linersLoaded: false })
    await user.click(screen.getAllByRole('button', { name: 'Search Schedules' })[0])
    const carriers = screen.getByRole('combobox', { name: /Carriers/ })
    expect(carriers).not.toHaveAccessibleDescription()
    expect(screen.queryByText(/No liners with SCAC codes/)).not.toBeInTheDocument()

    rerenderLiners([{ lin_id: 3, name: 'Maersk', scac: null, is_on_intra: true, has_portal: false }])
    await waitFor(() => expect(carriers)
      .toHaveAccessibleDescription('No liners with SCAC codes found. Populate SCAC codes in the liners table.'))
    expect(carriers).not.toBeInvalid()
  })

  it('does not warn about missing SCAC codes when loading the liners fails', async () => {
    // App leaves linersLoaded false when GET /liners fails
    const { user } = renderPage({ linerList: [], linersLoaded: false })
    await user.click(screen.getAllByRole('button', { name: 'Search Schedules' })[0])
    expect(screen.getByRole('combobox', { name: /Carriers/ })).not.toHaveAccessibleDescription()
    expect(screen.queryByText(/No liners with SCAC codes/)).not.toBeInTheDocument()
  })
})

describe('Search Schedules results', () => {
  async function searchResults(rights: { canSave?: boolean; canEditRates?: boolean } = {}) {
    const page = renderPage(rights)
    const { user } = page
    await user.click(screen.getAllByRole('button', { name: 'Search Schedules' })[0])
    await typePort(user, 'Origin', 'LKCMB')
    await typePort(user, 'Destination', 'DEHAM')
    await user.type(screen.getByRole('combobox', { name: /Carriers/ }), 'CMDU{Enter}{Escape}')
    await user.click(visible(screen.getAllByRole('button', { name: 'Search Schedules' })).at(-1)!)
    await screen.findByText('2 schedules found')
    return page
  }
  // Sorted by departure: CMA CGM (12 Dec) first, then MSC (14 Dec)
  const CMA = 'CMA CGM JULES VERNE / 0FL5'

  it('offers saving and adhoc rates only to those who may make them', async () => {
    await searchResults({ canSave: false, canEditRates: false })
    expect(screen.queryByRole('button', { name: /Selected$/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('checkbox', { name: `Select ${CMA}` })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: `Input Rate for ${CMA}` })).not.toBeInTheDocument()
    expect(screen.getByText(CMA.split(' ')[0] + ' ' + CMA.split(' ')[1])).toBeInTheDocument()
  })
  const MSC = 'MSC MSC GULSUN / FA248W'
  const row = (name: string) => screen.getByRole('checkbox', { name: `Select ${name}` }).closest('tr')!

  it('selects rows (select all is mixed for some) and saves them with the liner id looked up by SCAC', async () => {
    const { user, onFlash } = await searchResults()
    const save = screen.getByRole('button', { name: 'Save Selected' })
    expect(save).toBeDisabled()
    const all = screen.getByRole('checkbox', { name: 'Select all schedules' })

    await user.click(screen.getByRole('checkbox', { name: `Select ${MSC}` }))
    expect(screen.getByText(/1 selected/)).toBeInTheDocument()
    expect(all).toBePartiallyChecked()
    await user.click(all)
    expect(all).toBeChecked()
    expect(screen.getByRole('checkbox', { name: `Select ${CMA}` })).toBeChecked()
    await user.click(screen.getByRole('button', { name: 'Save 2 Selected' }))

    expect(api.apiSaveSchedules).toHaveBeenCalledTimes(1)
    const saved = api.apiSaveSchedules.mock.calls[0][0] as OceanSchedule[]
    expect(saved.map(s => [s.vesselName, s.linId])).toEqual([['JULES VERNE', 1], ['MSC GULSUN', 2]])
    await waitFor(() => expect(onFlash).toHaveBeenCalledWith('Saved 2 schedules to database'))
    expect(screen.getByRole('checkbox', { name: `Select ${CMA}` })).not.toBeChecked()
    expect(screen.getByRole('button', { name: 'Save Selected' })).toBeDisabled()

    api.apiSaveSchedules.mockRejectedValueOnce(new Error('down'))
    await user.click(screen.getByRole('checkbox', { name: `Select ${CMA}` }))
    await user.click(screen.getByRole('button', { name: 'Save 1 Selected' }))
    await waitFor(() => expect(onFlash).toHaveBeenCalledWith('Failed to save schedules'))
    expect(screen.getByRole('checkbox', { name: `Select ${CMA}` })).toBeChecked()
  })

  it('inputs, edits and deletes an adhoc rate for a row', async () => {
    const { user, onFlash } = await searchResults()
    expect(within(row(CMA)).queryByRole('button', { name: `Delete rates for ${CMA}` })).not.toBeInTheDocument()

    // Input from the keyboard; the dialog describes the schedule
    const input = within(row(CMA)).getByRole('button', { name: `Input Rate for ${CMA}` })
    input.focus()
    await user.keyboard('{Enter}')
    const dialog = await screen.findByRole('dialog', { name: 'Input Adhoc Rates' })
    expect(dialog).toHaveTextContent('CMA CGM - JULES VERNE / 0FL5')
    expect(dialog).toHaveTextContent('Colombo → Hamburg · ETD 12 Dec')
    const saveRate = within(dialog).getByRole('button', { name: 'Save Rates' })
    expect(saveRate).toBeDisabled()

    // Select container type, then fill rate + dates
    await user.click(within(dialog).getByRole('button', { name: /Container Type/ }))
    await user.click(await screen.findByRole('option', { name: '20 GP' }))
    await user.type(within(dialog).getByRole('spinbutton', { name: /Rate \(USD\)/ }), '1200')
    await user.click(within(within(dialog).getByRole('group', { name: /Valid From/ })).getAllByRole('spinbutton')[0])
    await user.keyboard('20122026')
    await user.click(within(within(dialog).getByRole('group', { name: /Valid To/ })).getAllByRole('spinbutton')[0])
    await user.keyboard('10122026')
    expect(saveRate).toBeEnabled()

    // Valid To before Valid From is refused
    await user.click(saveRate)
    expect(onFlash).toHaveBeenCalledWith('Valid To must be on or after Valid From')
    expect(api.apiCreateAdhocRate).not.toHaveBeenCalled()

    await user.click(within(within(dialog).getByRole('group', { name: /Valid To/ })).getAllByRole('spinbutton')[0])
    await user.keyboard('31122026')
    await user.type(within(dialog).getByRole('spinbutton', { name: /TEUs/ }), '10')
    await user.type(within(dialog).getByRole('textbox', { name: /Remark/ }), '  Peak season  ')
    await user.click(saveRate)
    expect(api.apiCreateAdhocRate).toHaveBeenCalledTimes(1)
    const [schedule, fields] = api.apiCreateAdhocRate.mock.calls[0]
    expect(schedule).toMatchObject({ vesselName: 'JULES VERNE', scac: 'CMDU', linId: 1 })
    expect(fields).toStrictEqual({ rate: 1200, valid_from: '2026-12-20', valid_to: '2026-12-31', teus: 10, remark: 'Peak season', container_type: '20GP' })
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(onFlash).toHaveBeenCalledWith('Adhoc rates saved')
    expect(within(row(CMA)).getByText(/20GP.*USD 1,200\.00/)).toBeInTheDocument()
    expect(within(row(MSC)).queryByText(/USD/)).not.toBeInTheDocument()

    // Edit: the form is pre-filled and saves with PATCH
    await user.click(within(row(CMA)).getByRole('button', { name: `Edit Rates for ${CMA}` }))
    const edit = await screen.findByRole('dialog', { name: 'Edit Adhoc Rates' })
    const rateInput = within(edit).getByRole('spinbutton', { name: /Rate \(USD\)/ })
    expect(rateInput).toHaveValue(1200)
    expect(within(edit).getByRole('textbox', { name: /Remark/ })).toHaveValue('Peak season')
    await user.clear(rateInput)
    await user.type(rateInput, '1150.5')
    await user.clear(within(edit).getByRole('spinbutton', { name: /TEUs/ }))
    await user.click(within(edit).getByRole('button', { name: 'Save Rates' }))
    expect(api.apiPatchAdhocRate).toHaveBeenCalledWith(77, { rate: 1150.5, valid_from: '2026-12-20', valid_to: '2026-12-31', remark: 'Peak season', container_type: '20GP' })
    expect(api.apiCreateAdhocRate).toHaveBeenCalledTimes(1)
    await waitFor(() => expect(onFlash).toHaveBeenCalledWith('Adhoc rates updated'))
    expect(within(row(CMA)).getByText(/USD 1,150\.50/)).toBeInTheDocument()

    // A failed delete keeps the rate; a successful one clears it
    api.apiDeleteAdhocRate.mockRejectedValueOnce(new Error('down'))
    const del = () => within(row(CMA)).getByRole('button', { name: `Delete rates for ${CMA}` })
    await user.click(del())
    expect(api.apiDeleteAdhocRate).not.toHaveBeenCalled()
    await user.click(within(row(CMA)).getByRole('button', { name: 'Confirm delete' }))
    await waitFor(() => expect(onFlash).toHaveBeenCalledWith('Failed to delete adhoc rates'))
    expect(within(row(CMA)).getByText(/USD 1,150\.50/)).toBeInTheDocument()
    await waitFor(() => expect(del()).toHaveFocus())
    await user.click(del())
    await user.click(within(row(CMA)).getByRole('button', { name: 'Confirm delete' }))
    expect(api.apiDeleteAdhocRate).toHaveBeenCalledTimes(2)
    expect(api.apiDeleteAdhocRate).toHaveBeenLastCalledWith(77)
    await waitFor(() => expect(onFlash).toHaveBeenCalledWith('Adhoc rates deleted'))
    const inputRate = within(row(CMA)).getByRole('button', { name: `Input Rate for ${CMA}` })
    expect(inputRate).toBeInTheDocument()
    // The Delete button is gone, so focus moves to the row's Input Rate button
    expect(inputRate).toHaveFocus()
    expect(within(row(CMA)).queryByRole('button', { name: `Delete rates for ${CMA}` })).not.toBeInTheDocument()
  }, 20000)

  it('asks before deleting an adhoc rate: cancel and Escape return to the Delete button without calling the API', async () => {
    const { user } = await searchResults()
    await user.click(within(row(CMA)).getByRole('button', { name: `Input Rate for ${CMA}` }))
    const dialog = await screen.findByRole('dialog', { name: 'Input Adhoc Rates' })
    await user.click(within(dialog).getByRole('button', { name: /Container Type/ }))
    await user.click(await screen.findByRole('option', { name: '20 GP' }))
    await user.type(within(dialog).getByRole('spinbutton', { name: /Rate \(USD\)/ }), '800')
    await user.click(within(within(dialog).getByRole('group', { name: /Valid From/ })).getAllByRole('spinbutton')[0])
    await user.keyboard('01122026')
    await user.click(within(within(dialog).getByRole('group', { name: /Valid To/ })).getAllByRole('spinbutton')[0])
    await user.keyboard('31122026')
    await user.click(within(dialog).getByRole('button', { name: 'Save Rates' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())

    const del = () => within(row(CMA)).getByRole('button', { name: `Delete rates for ${CMA}` })
    await user.click(del())
    expect(within(row(CMA)).getByText('Delete?')).toBeInTheDocument()
    expect(within(row(CMA)).queryByRole('button', { name: `Delete rates for ${CMA}` })).not.toBeInTheDocument()
    await user.click(within(row(CMA)).getByRole('button', { name: 'Cancel' }))
    expect(del()).toHaveFocus()

    await user.click(del())
    await user.keyboard('{Escape}')
    expect(del()).toHaveFocus()
    expect(within(row(CMA)).queryByText('Delete?')).not.toBeInTheDocument()
    expect(api.apiDeleteAdhocRate).not.toHaveBeenCalled()
  }, 20000)

  it('creates the adhoc rate once when Save Rates is pressed twice quickly', async () => {
    let finish!: (v: { adhoc_id: number; schedule_id: number }) => void
    api.apiCreateAdhocRate.mockReturnValueOnce(new Promise(resolve => { finish = resolve }))
    const { user } = await searchResults()
    await user.click(within(row(MSC)).getByRole('button', { name: `Input Rate for ${MSC}` }))
    const dialog = await screen.findByRole('dialog', { name: 'Input Adhoc Rates' })
    await user.click(within(dialog).getByRole('button', { name: /Container Type/ }))
    await user.click(await screen.findByRole('option', { name: '20 GP' }))
    await user.type(within(dialog).getByRole('spinbutton', { name: /Rate \(USD\)/ }), '900')
    await user.click(within(within(dialog).getByRole('group', { name: /Valid From/ })).getAllByRole('spinbutton')[0])
    await user.keyboard('01122026')
    await user.click(within(within(dialog).getByRole('group', { name: /Valid To/ })).getAllByRole('spinbutton')[0])
    await user.keyboard('31122026')
    const saveRate = within(dialog).getByRole('button', { name: 'Save Rates' })
    await user.dblClick(saveRate)
    expect(api.apiCreateAdhocRate).toHaveBeenCalledTimes(1)
    finish({ adhoc_id: 5, schedule_id: 601 })
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(api.apiCreateAdhocRate).toHaveBeenCalledTimes(1)
  }, 20000)

  it('keeps the dialog open and flashes when saving the adhoc rate fails, and Escape returns focus to the row', async () => {
    api.apiCreateAdhocRate.mockRejectedValueOnce(new Error('down'))
    const { user, onFlash } = await searchResults()
    const input = within(row(MSC)).getByRole('button', { name: `Input Rate for ${MSC}` })
    await user.click(input)
    const dialog = await screen.findByRole('dialog', { name: 'Input Adhoc Rates' })
    await user.click(within(dialog).getByRole('button', { name: /Container Type/ }))
    await user.click(await screen.findByRole('option', { name: '20 GP' }))
    await user.type(within(dialog).getByRole('spinbutton', { name: /Rate \(USD\)/ }), '900')
    await user.click(within(within(dialog).getByRole('group', { name: /Valid From/ })).getAllByRole('spinbutton')[0])
    await user.keyboard('01122026')
    await user.click(within(within(dialog).getByRole('group', { name: /Valid To/ })).getAllByRole('spinbutton')[0])
    await user.keyboard('31122026')
    await user.click(within(dialog).getByRole('button', { name: 'Save Rates' }))
    await waitFor(() => expect(onFlash).toHaveBeenCalledWith('Failed to save adhoc rates'))
    expect(api.apiCreateAdhocRate.mock.calls[0][1]).toStrictEqual({ rate: 900, valid_from: '2026-12-01', valid_to: '2026-12-31', container_type: '20GP' })
    expect(screen.getByRole('dialog', { name: 'Input Adhoc Rates' })).toBeInTheDocument()

    await user.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    await waitFor(() => expect(input).toHaveFocus())
    expect(within(row(MSC)).getByText('-', { selector: 'span' })).toBeInTheDocument()
  })

  it('flashes a failed search and shows the empty message', async () => {
    const { user, onFlash } = await searchResults()
    api.apiSearchSchedulesBulk.mockRejectedValueOnce(new Error('down'))
    await user.click(visible(screen.getAllByRole('button', { name: 'Search Schedules' })).at(-1)!)
    await waitFor(() => expect(onFlash).toHaveBeenCalledWith('Failed to search schedules'))
    expect(await screen.findByText('No schedules found for the selected port pairs and carriers.')).toBeInTheDocument()
  })
})
