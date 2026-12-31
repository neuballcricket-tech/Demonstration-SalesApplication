import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { I18nProvider } from 'react-aria-components'
import { useState, type ComponentProps } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { RoleContext, type RoleContextValue } from '../../RoleContext'
import { can, type Features, type Level } from '../../lib/access'
import { ALL_FEATURES, grant } from '../../test/personas'
import type { AggregateRate, AggregateScheduleRatesResponse, Inquiry, LinerRecord } from '../../types'
import RateCheck, { SelectablePivotRateTable } from './RateCheck'

const api = vi.hoisted(() => ({
  apiFetchAllRates: vi.fn(), apiGetCombinedRates: vi.fn(), apiGetAuthEmployees: vi.fn(),
  apiGetTradeLanes: vi.fn(), apiGetEmployeesDb: vi.fn(), apiValidatePort: vi.fn(),
  apiGetIncomingRateRequests: vi.fn(), apiGetAggregateScheduleRates: vi.fn(),
  apiCreateRateRequest: vi.fn(), apiAddRateRequestOption: vi.fn(), apiPatchRateRequestProc: vi.fn(),
  apiCreateVesselRate: vi.fn(), apiCreateFakRate: vi.fn(), apiCreateSpecialRate: vi.fn(),
}))
vi.mock('../../api', async (importOriginal) => ({ ...(await importOriginal<typeof import('../../api')>()), ...api }))

// ---- Fixtures ----

type Pivot = ComponentProps<typeof SelectablePivotRateTable>['pivot']
type Row = Pivot['rows'][number]

const cell = (rateId: number, rateTypeKey: string, rate: number) => ({ rateId, rateTypeKey, rate, currency: 'USD', note: null, validFrom: '2026-12-01', validTo: '2026-12-31', freeTime: null, transit: null })
const pivotRow = (scheduleId: number, linerName: string, vesselName: string, originCity: string, rates: Row['rates']): Row => ({
  scheduleId, linerName, vesselName, voyageNumber: '610W', origin: 'LKCMB', destination: 'DEHAM', originCity, destinationCity: 'Hamburg',
  etd: '2026-12-05', eta: '2026-12-29', bkCutoff: null, totalDuration: 24, scheduleType: 'Direct', rates,
})
const PIVOT: Pivot = {
  rows: [
    pivotRow(9101, 'Maersk', 'Vessel A', 'Colombo', { Tariff: { '20GP': [cell(501, 'tariff_rates', 1450)], '40GP': [cell(502, 'tariff_rates', 2350)] } }),
    pivotRow(9102, 'MSC', 'Vessel B', 'Galle', { Tariff: { '20GP': [cell(511, 'tariff_rates', 1500)] } }),
  ],
  rateTypes: ['Tariff'],
  containerTypes: ['20GP', '40GP'],
}

type TableProps = ComponentProps<typeof SelectablePivotRateTable>
const renderTable = (props: Partial<TableProps> = {}) => {
  const handlers = { onToggleGroup: vi.fn(), onToggleRow: vi.fn(), onToggleSchedule: vi.fn() }
  const { unmount } = render(<SelectablePivotRateTable pivot={PIVOT} selectedIds={new Set()} selectedScheduleIds={new Set()} {...handlers} {...props} />)
  return { ...handlers, unmount, user: userEvent.setup() }
}

const rate = (rate_id: number, container_type: string, value: number): AggregateRate => ({
  rate_id, lin_id: 1, origin: 'LKCMB', destination: 'DEHAM', container_type, rate: value, currency: 'USD',
  valid_from: '2026-12-01', valid_to: '2026-12-31', transit: '24', free_time: null, max_weight: null, note: null, special_remark: null,
})
const schedule = (schedule_id: number, liner_name: string, vessel_name: string) => ({
  schedule_id, scac: 'TEST', lin_id: 1, liner_name, vessel_name, voyage_number: '610W', origin_unloc: 'LKCMB', destination_unloc: 'DEHAM',
  origin_departure_date: '2026-12-05T00:00:00', destination_arrival_date: '2026-12-29T00:00:00', total_duration: 24, schedule_type: 'Direct',
})
// Keyed by schedule id here; the backend keys by position (see the brief test with BY_POSITION)
const AGGREGATE: AggregateScheduleRatesResponse = {
  9101: { schedule: schedule(9101, 'Maersk', 'TEST-AUDIT-FIX Vessel A'), tariff_rates: [rate(501, '20GP', 1450), rate(502, '40GP', 2350)], fak_rates: [rate(601, '40HC', 2200)], special_rate: [], vessel_by_vessel_rate: [], nac: [], contracted_rates: [] },
  9102: { schedule: schedule(9102, 'MSC', 'TEST-AUDIT-FIX Vessel B'), tariff_rates: [rate(511, '20GP', 1500)], fak_rates: [], special_rate: [], vessel_by_vessel_rate: [], nac: [], contracted_rates: [] },
}
// Combined-rates response shape (array-based) — converted to AGGREGATE shape by combinedToAggregateResponse
const COMBINED = {
  schedules: [
    { schedule: schedule(9101, 'Maersk', 'TEST-AUDIT-FIX Vessel A'), tariff_rates: [rate(501, '20GP', 1450), rate(502, '40GP', 2350)], fak_rates: [rate(601, '40HC', 2200)], special_rate: [], vessel_by_vessel_rate: [], nac: [], contracted_rates: [], adhoc_rates: [] },
    { schedule: schedule(9102, 'MSC', 'TEST-AUDIT-FIX Vessel B'), tariff_rates: [rate(511, '20GP', 1500)], fak_rates: [], special_rate: [], vessel_by_vessel_rate: [], nac: [], contracted_rates: [], adhoc_rates: [] },
  ],
  route_rates: { tariff_rates: [], fak_rates: [], special_rate: [], vessel_by_vessel_rate: [], nac: [], contracted_rates: [], adhoc_rates: [] },
}

const inquiry = {
  id: 'INQ-4', inq_id: 4, cli_id: 3, customer_name: 'TEST-AUDIT-FIX Client (delete me)', origin: 'LKCMB', destination: 'DEHAM',
  containers: [{ cont_id: 10, containerType: '20GP', quantity: 5, destination: 'DEHAM' },
    { cont_id: 11, containerType: '40HC', quantity: 1, destination: 'DEHAM' },
    { cont_id: 12, containerType: '40GP', quantity: 1, destination: 'DEHAM' }],
  container_type: '20GP', container_qty: 5, request: 'Port-to-Port', channel: 'Email',
} as unknown as Inquiry

const roleWith = (features: Features) => ({
  activeEmployee: { id: 9, name: 'IT-AD', role: 'Admin' },
  activeRole: 'Admin',
  features,
  can: (feature: string, level: Level) => can(features, feature, level),
  hasPermission: () => true,
  canAccessPage: () => true,
} as unknown as RoleContextValue)
const role = roleWith(ALL_FEATURES)

function renderRateCheck(variant: 'procurement' | 'cs-sales', inq: Inquiry = inquiry, liners: LinerRecord[] = [], who: RoleContextValue = role) {
  const props = { onAdvanceWorkflow: vi.fn(), onLogActivity: vi.fn(), onFlash: vi.fn(), onGoBack: vi.fn(), onGoToQuotations: vi.fn() }
  render(<RoleContext.Provider value={who}><RateCheck inquiry={inq} customers={[]} variant={variant} linerList={liners} {...props} /></RoleContext.Provider>)
  return { ...props, user: userEvent.setup() }
}

beforeEach(() => {
  vi.spyOn(console, 'log').mockImplementation(() => {})
  for (const fn of Object.values(api)) fn.mockReset()
  api.apiFetchAllRates.mockResolvedValue([])
  api.apiGetAuthEmployees.mockResolvedValue([])
  api.apiGetCombinedRates.mockResolvedValue(COMBINED)
  api.apiValidatePort.mockImplementation(async (q: string) => ({
    status: 'valid', port: { port_code: q.toUpperCase(), port_name: q.toUpperCase(), country: '', country_code: '' },
  }))
  api.apiGetTradeLanes.mockResolvedValue([])
  api.apiGetEmployeesDb.mockResolvedValue([])
  api.apiGetIncomingRateRequests.mockResolvedValue([
    { request_id: 951, inq_id: 4, emp_id_requested: 6, emp_id_requester: 6, is_given: false, remark: null, schedules: [9101, 9102], created_at: '2026-11-27T08:00:00', schedule_details: [] },
  ])
  api.apiGetAggregateScheduleRates.mockResolvedValue(AGGREGATE)
  api.apiCreateRateRequest.mockResolvedValue({ request_id: 77 })
  api.apiAddRateRequestOption.mockResolvedValue({})
  api.apiPatchRateRequestProc.mockResolvedValue({})
  api.apiCreateVesselRate.mockResolvedValue({ srid: 7001 })
  api.apiCreateFakRate.mockResolvedValue({ fak_id: 7002 })
  api.apiCreateSpecialRate.mockResolvedValue({ sprid: 7003 })
})

/** A promise the test settles by hand, to hold a request in flight. */
function deferred<T>() {
  let resolve!: (v: T) => void
  const promise = new Promise<T>(r => { resolve = r })
  return { promise, resolve }
}

const clickBox = async (user: ReturnType<typeof userEvent.setup>, name: string) => user.click(await screen.findByRole('checkbox', { name }))

// ---- SelectablePivotRateTable ----

describe('SelectablePivotRateTable', () => {
  it('shows the empty message, or the default one, when there are no rows', () => {
    const empty = { rows: [], rateTypes: [], containerTypes: [] }
    const { unmount } = render(<SelectablePivotRateTable pivot={empty} selectedIds={new Set()} selectedScheduleIds={new Set()} onToggleGroup={vi.fn()} onToggleRow={vi.fn()} onToggleSchedule={vi.fn()} emptyMessage="Nothing for this lane." />)
    expect(screen.getByText('Nothing for this lane.')).toBeInTheDocument()
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
    unmount()
    render(<SelectablePivotRateTable pivot={empty} selectedIds={new Set()} selectedScheduleIds={new Set()} onToggleGroup={vi.fn()} onToggleRow={vi.fn()} onToggleSchedule={vi.fn()} />)
    expect(screen.getByText('No schedule rates available.')).toBeInTheDocument()
  })

  it('shows the cheapest rate of a cell in its most common currency, never a cheaper-looking rate in another currency', () => {
    const mixed: Pivot = {
      rows: [pivotRow(9101, 'Maersk', 'Vessel A', 'Colombo', { Tariff: { '20GP': [
        cell(501, 'tariff_rates', 1500), { ...cell(502, 'tariff_rates', 900), currency: 'EUR' }, cell(503, 'tariff_rates', 1400),
      ] } })],
      rateTypes: ['Tariff'],
      containerTypes: ['20GP'],
    }
    renderTable({ pivot: mixed })
    const shown = screen.getByText('USD 1,400.00')
    expect(shown.closest('td')).toHaveTextContent('+2 more')
    expect(shown.closest('td')).toHaveAttribute('title', expect.stringContaining('USD 1,400.00'))
    expect(screen.queryByText('EUR 900.00')).not.toBeInTheDocument()
  })

  it('marks a group checked, partial (indeterminate) or clear from the selected keys', () => {
    renderTable({ selectedIds: new Set(['9101:tariff_rates:501', '9102:tariff_rates:511']) })
    const maersk = screen.getByRole('checkbox', { name: 'Select Tariff rates for Maersk Vessel A / 610W' })
    const msc = screen.getByRole('checkbox', { name: 'Select Tariff rates for MSC Vessel B / 610W' })
    expect(maersk).toBePartiallyChecked()
    expect(maersk).not.toBeChecked()
    expect(msc).toBeChecked()
    expect(msc).not.toBePartiallyChecked()
  })

  it('passes the row and rate type to onToggleGroup, and the schedule id to onToggleSchedule, from click or Space', async () => {
    const { onToggleGroup, onToggleSchedule, user } = renderTable()
    await user.click(screen.getByRole('checkbox', { name: 'Select Tariff rates for MSC Vessel B / 610W' }))
    expect(onToggleGroup).toHaveBeenCalledTimes(1)
    expect(onToggleGroup.mock.calls[0][0].scheduleId).toBe(9102)
    expect(onToggleGroup.mock.calls[0][1]).toBe('Tariff')

    screen.getByRole('checkbox', { name: 'Select schedule Maersk Vessel A / 610W' }).focus()
    await user.keyboard(' ')
    expect(onToggleSchedule).toHaveBeenCalledWith(9101)
  })

  it('only shows the attach column when onAttachManualRate is given, and calls it with the row', async () => {
    const { unmount } = renderTable()
    expect(screen.queryByRole('button', { name: 'Attach manual rate to this schedule' })).not.toBeInTheDocument()
    unmount()

    const onAttachManualRate = vi.fn()
    const { user } = renderTable({ onAttachManualRate })
    const buttons = screen.getAllByRole('button', { name: 'Attach manual rate to this schedule' })
    expect(buttons).toHaveLength(2)
    buttons[1].focus()
    await user.keyboard('{Enter}')
    expect(onAttachManualRate).toHaveBeenCalledTimes(1)
    expect(onAttachManualRate.mock.calls[0][0].scheduleId).toBe(9102)
  })

  it('filters rows by carrier and clears the filter', async () => {
    const { user } = renderTable()
    expect(screen.getByText('2 schedules')).toBeInTheDocument()
    const carrier = screen.getByRole('button', { name: 'Carrier' })
    expect(carrier).toHaveAttribute('aria-expanded', 'false')
    await user.click(carrier)
    expect(carrier).toHaveAttribute('aria-expanded', 'true')
    await user.click(screen.getByRole('checkbox', { name: /^MSC/ }))
    expect(screen.getByText('1 of 2 (filtered)')).toBeInTheDocument()
    const body = screen.getAllByRole('rowgroup')[1]
    expect(within(body).getByText('MSC')).toBeInTheDocument()
    expect(within(body).queryByText('Maersk')).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Clear filters' }))
    expect(screen.getByText('2 schedules')).toBeInTheDocument()
  })

  it('works with the real group toggle semantics when the parent keeps a Set', async () => {
    function Parent() {
      const [sel, setSel] = useState(new Set(['9101:tariff_rates:501']))
      return (
        <SelectablePivotRateTable pivot={PIVOT} selectedIds={sel} selectedScheduleIds={new Set()} onToggleRow={vi.fn()} onToggleSchedule={vi.fn()}
          onToggleGroup={(row, rt) => setSel(prev => {
            const keys = Object.values(row.rates[rt]).flat().map(c => `${row.scheduleId}:${c.rateTypeKey}:${c.rateId}`)
            const next = new Set(prev)
            const all = keys.every(k => next.has(k))
            for (const k of keys) { if (all) next.delete(k); else next.add(k) }
            return next
          })} />
      )
    }
    render(<Parent />)
    const user = userEvent.setup()
    const maersk = screen.getByRole('checkbox', { name: 'Select Tariff rates for Maersk Vessel A / 610W' })
    expect(maersk).toBePartiallyChecked()
    await user.click(maersk)
    expect(maersk).toBeChecked()
    await user.click(maersk)
    expect(maersk).not.toBeChecked()
    expect(maersk).not.toBePartiallyChecked()
  })
})

// ---- RateCheck with the table ----

describe('RateCheck rate selection', () => {
  it('a group toggle selects every rate key in the group and auto-selects its schedule; toggling again clears the keys only', async () => {
    const { user } = renderRateCheck('cs-sales')
    const group = await screen.findByRole('checkbox', { name: 'Select Tariff rates for Maersk TEST-AUDIT-FIX Vessel A / 610W' })
    const sched = screen.getByRole('checkbox', { name: 'Select schedule Maersk TEST-AUDIT-FIX Vessel A / 610W' })
    expect(sched).not.toBeChecked()

    await user.click(group)
    expect(group).toBeChecked()
    expect(sched).toBeChecked()
    expect(screen.getByText('2 selected')).toBeInTheDocument()

    await user.click(screen.getByRole('checkbox', { name: 'Select FAK rates for Maersk TEST-AUDIT-FIX Vessel A / 610W' }))
    expect(screen.getByText('3 selected')).toBeInTheDocument()

    await user.click(group)
    expect(group).not.toBeChecked()
    expect(screen.getByText('1 selected')).toBeInTheDocument()
    expect(sched).toBeChecked()
  })

  it('groups matching container sizes across carriers and excludes unselected rates', async () => {
    const { user } = renderRateCheck('cs-sales')
    await user.click(await screen.findByRole('checkbox', { name: /Select Tariff rates for Maersk/ }))
    await user.click(screen.getByRole('checkbox', { name: /Select Tariff rates for MSC/ }))
    await user.click(screen.getByRole('button', { name: /Review & Send/ }))
    const table = within(screen.getByRole('table', { name: 'Rate comparison' }))
    const rows = table.getAllByRole('row').slice(1)
    expect(rows).toHaveLength(3)
    expect(rows[0]).toHaveTextContent(/Maersk.*20GP.*USD 1,450.00/)
    expect(rows[1]).toHaveTextContent(/MSC.*20GP.*USD 1,500.00/)
    expect(rows[2]).toHaveTextContent(/Maersk.*40GP.*USD 2,350.00/)
    expect(table.queryByText('40HC')).not.toBeInTheDocument()
  })

  it('the selected keys feed the rate request and its options on submit', async () => {
    const { user } = renderRateCheck('cs-sales')
    await user.click(await screen.findByRole('checkbox', { name: 'Select Tariff rates for MSC TEST-AUDIT-FIX Vessel B / 610W' }))
    await user.click(screen.getByRole('button', { name: /Review & Send/ }))
    const table = within(screen.getByRole('table', { name: 'Rate comparison' }))
    expect(table.getAllByRole('row')).toHaveLength(2)
    expect(table.getByRole('rowheader', { name: 'MSC Tariff' })).toBeInTheDocument()
    expect(table.getByRole('cell', { name: 'USD 1,500.00' })).toBeInTheDocument()
    expect(table.getByRole('cell', { name: '20GP' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /Go to Quotation \(1 rate\)/ }))
    await waitFor(() => expect(api.apiAddRateRequestOption).toHaveBeenCalledTimes(1))
    expect(api.apiCreateRateRequest).toHaveBeenCalledTimes(1)
    expect(api.apiCreateRateRequest.mock.calls[0][0].selected_schedules.map((s: { vessel_name: string }) => s.vessel_name)).toEqual(['TEST-AUDIT-FIX Vessel B'])
    expect(api.apiAddRateRequestOption).toHaveBeenCalledWith(77, { request_id: 77, cont_id: 10, rate_type: 'tariff_rates', rate_id: 511, schedule_id: 9102 })
  })

  it('the brief finds the selected schedule rates by schedule id when the response is keyed by position', async () => {
    // Combined-rates adapter always keys by position (0, 1, …) — test with reversed order
    const REVERSED = { schedules: [COMBINED.schedules[1], COMBINED.schedules[0]], route_rates: COMBINED.route_rates }
    api.apiGetCombinedRates.mockResolvedValue(REVERSED)
    const { user } = renderRateCheck('cs-sales')
    await user.click(await screen.findByRole('checkbox', { name: 'Select Tariff rates for MSC TEST-AUDIT-FIX Vessel B / 610W' }))
    await user.click(screen.getByRole('button', { name: /Review & Send/ }))
    const table = within(screen.getByRole('table', { name: 'Rate comparison' }))
    expect(table.getAllByRole('rowheader')).toHaveLength(1)
    expect(table.getByRole('rowheader', { name: 'MSC Tariff' })).toBeInTheDocument()
    expect(table.queryByText('Maersk')).not.toBeInTheDocument()
  })

  it('a multi-container inquiry lists every line, and the manual entry starts from the first line', async () => {
    // Ruling (Task 5): Rate Check gets the first container line as `container` (master behaviour); only
    // the header lists the other lines. The DB rate list it filters is not shown on this page.
    const multi = {
      ...manualInquiry,
      containers: [
        { cont_id: 11, quantity: 2, containerType: '40HC', destination: 'DEHAM', commodityType: '', commodityName: '' },
        { cont_id: 10, quantity: 1, containerType: '20GP', destination: 'DEHAM', commodityType: '', commodityName: '' },
      ],
    } as unknown as Inquiry
    const props = { onAdvanceWorkflow: vi.fn(), onLogActivity: vi.fn(), onFlash: vi.fn(), onGoBack: vi.fn(), onGoToQuotations: vi.fn() }
    render(
      <I18nProvider locale="en-GB">
        <RoleContext.Provider value={role}>
          <RateCheck inquiry={multi} container={multi.containers![0]} customers={[]} variant="procurement" linerList={LINERS} {...props} />
        </RoleContext.Provider>
      </I18nProvider>,
    )
    expect(screen.getAllByText(/2x 40HC, 1x 20GP/).length).toBeGreaterThan(0)
    const user = userEvent.setup({ delay: null })
    await user.click(await screen.findByRole('button', { name: 'Enter Rates Manually' }))
    expect(screen.getByRole('button', { name: /Container type, row 1/ })).toHaveTextContent('40 HC')
  })

  it('attaching a manual rate to a schedule opens the linked manual entry form', async () => {
    const { user } = renderRateCheck('procurement')
    const attach = await screen.findAllByRole('button', { name: 'Attach manual rate to this schedule' })
    await user.click(attach[0])
    expect(screen.getByText('Attach Rate to Schedule')).toBeInTheDocument()
    expect(screen.getByDisplayValue('TEST-AUDIT-FIX Vessel A')).toBeInTheDocument()
  })
})

// ---- Submit and escalate (main view and review) ----

describe('RateCheck submit and escalation', () => {
  it('a double click on Go to Quotation sends one rate request, with a busy button while it runs', async () => {
    const pending = deferred<{ request_id: number }>()
    api.apiCreateRateRequest.mockReturnValue(pending.promise)
    const { user, onAdvanceWorkflow, onGoToQuotations } = renderRateCheck('cs-sales')
    await user.click(await screen.findByRole('checkbox', { name: 'Select Tariff rates for MSC TEST-AUDIT-FIX Vessel B / 610W' }))
    await user.click(screen.getByRole('button', { name: /Review & Send/ }))
    const go = screen.getByRole('button', { name: /Go to Quotation \(1 rate\)/ })
    await user.dblClick(go)
    expect(api.apiCreateRateRequest).toHaveBeenCalledTimes(1)
    expect(go).toBeDisabled()
    expect(go).toHaveAttribute('aria-busy', 'true')

    pending.resolve({ request_id: 77 })
    await waitFor(() => expect(onGoToQuotations).toHaveBeenCalledTimes(1))
    expect(api.apiCreateRateRequest).toHaveBeenCalledTimes(1)
    expect(api.apiAddRateRequestOption).toHaveBeenCalledTimes(1)
    expect(onAdvanceWorkflow).toHaveBeenCalledWith('INQ-4', 'quotation-prep')
    expect(go).not.toBeDisabled()
  })

  it('Request Rates escalates the selected schedules once, with the note, and goes back', async () => {
    const pending = deferred<{ request_id: number }>()
    api.apiCreateRateRequest.mockReturnValue(pending.promise)
    const { user, onAdvanceWorkflow, onGoBack, onFlash } = renderRateCheck('cs-sales')
    await clickBox(user, 'Select schedule MSC TEST-AUDIT-FIX Vessel B / 610W')
    await user.type(screen.getByRole('textbox', { name: 'Notes (optional)' }), 'Need spot')
    const escalate = screen.getByRole('button', { name: 'Request Rates (1 schedule)' })
    await user.dblClick(escalate)
    expect(escalate).toHaveAttribute('aria-busy', 'true')
    pending.resolve({ request_id: 78 })
    await waitFor(() => expect(onGoBack).toHaveBeenCalledTimes(1))

    expect(api.apiCreateRateRequest).toHaveBeenCalledTimes(1)
    const body = api.apiCreateRateRequest.mock.calls[0][0]
    expect(body).toMatchObject({ inq_id: 4, is_given: false })
    expect(body.remark).toBe('Escalated to Procurement with 1 selected schedule(s) for rate sourcing. 4: LKCMB → DEHAM. Customer: TEST-AUDIT-FIX Client (delete me). Need spot')
    expect(body.selected_schedules.map((s: { vessel_name: string }) => s.vessel_name)).toEqual(['TEST-AUDIT-FIX Vessel B'])
    expect(onAdvanceWorkflow).toHaveBeenCalledWith('INQ-4', 'procurement-request')
    expect(onFlash).toHaveBeenCalledWith('INQ-4 → Escalated to Procurement (1 schedules)')
  })

  it('asks the rate lists only for the rate types the person holds', async () => {
    renderRateCheck('cs-sales', inquiry, [], roleWith(grant({ 'rate.fak': 1, 'rate.nac': 1 })))
    await waitFor(() => expect(api.apiFetchAllRates).toHaveBeenCalledWith(['FAK', 'NAC']))
    expect(api.apiGetCombinedRates).toHaveBeenCalled()
  })

  it('with no rate types, tells the person to ask for them, asks the server for no rates, and can still escalate', async () => {
    const { user } = renderRateCheck('cs-sales', inquiry, [], roleWith(grant({ 'inquiry.capture': 2, 'rate.spot': 1 })))
    expect(await screen.findByText('No rate types yet')).toBeInTheDocument()
    expect(screen.getByText('Ask your manager to give you access on the Rate Access page.')).toBeInTheDocument()
    expect(screen.queryByText('No rates found')).not.toBeInTheDocument()
    expect(api.apiGetCombinedRates).not.toHaveBeenCalled()
    expect(api.apiFetchAllRates).not.toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: /Review & Send/ }))
    expect(screen.getByRole('button', { name: 'Escalate to Procurement' })).toBeInTheDocument()
  })

  it('in the procurement view with no rate types, asks for no aggregate rates and says how to get them', async () => {
    renderRateCheck('procurement', inquiry, [], roleWith(grant({ 'rate.spot': 1, 'inquiry.view': 1 })))
    expect(await screen.findByText('No rate types yet')).toBeInTheDocument()
    await waitFor(() => expect(api.apiGetIncomingRateRequests).toHaveBeenCalled())
    expect(api.apiGetAggregateScheduleRates).not.toHaveBeenCalled()
  })

  it('in the procurement view, a refused aggregate lookup (403) says the same', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    api.apiGetAggregateScheduleRates.mockRejectedValue(Object.assign(new Error('No access'), { status: 403 }))
    renderRateCheck('procurement')
    expect(await screen.findByText('No rate types yet')).toBeInTheDocument()
  })

  it('when the server refuses the rates (403), says the same as having no rate types', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    api.apiGetCombinedRates.mockRejectedValue(Object.assign(new Error('No access'), { status: 403 }))
    renderRateCheck('cs-sales')
    expect(await screen.findByText('No rate types yet')).toBeInTheDocument()
  })

  it('with no rates found, the review escalates to Procurement from its footer button', async () => {
    api.apiGetCombinedRates.mockResolvedValue({ schedules: [], route_rates: { tariff_rates: [], fak_rates: [], special_rate: [], vessel_by_vessel_rate: [], nac: [], contracted_rates: [], adhoc_rates: [] } })
    const pending = deferred<{ request_id: number }>()
    api.apiCreateRateRequest.mockReturnValue(pending.promise)
    const { user, onAdvanceWorkflow, onGoBack } = renderRateCheck('cs-sales')
    expect(await screen.findByText('No rates found')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /Review & Send/ }))
    expect(screen.getByText(/will be escalated to the Procurement team to source rates for LKCMB → DEHAM/)).toBeInTheDocument()
    await user.dblClick(screen.getByRole('button', { name: 'Escalate to Procurement' }))
    pending.resolve({ request_id: 79 })
    await waitFor(() => expect(onGoBack).toHaveBeenCalledTimes(1))
    expect(api.apiCreateRateRequest).toHaveBeenCalledTimes(1)
    expect(api.apiCreateRateRequest.mock.calls[0][0]).toMatchObject({ is_given: false, remark: 'No suitable rates found. Escalating to Procurement for rate sourcing. 4: LKCMB → DEHAM.' })
    expect(onAdvanceWorkflow).toHaveBeenCalledWith('INQ-4', 'procurement-request')
  })

  it('a failed escalation keeps the page and re-enables the button', async () => {
    api.apiCreateRateRequest.mockRejectedValue(new Error('Network down'))
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {})
    const { user, onGoBack, onFlash } = renderRateCheck('cs-sales')
    await screen.findByRole('checkbox', { name: 'Select schedule MSC TEST-AUDIT-FIX Vessel B / 610W' })
    await user.click(screen.getByRole('button', { name: 'Escalate to Procurement' }))
    await waitFor(() => expect(onFlash).toHaveBeenCalledWith('Could not escalate to Procurement: Network down'))
    expect(onGoBack).not.toHaveBeenCalled()
    expect(screen.getByRole('button', { name: 'Escalate to Procurement' })).not.toBeDisabled()
    consoleError.mockRestore()
  })

  it('a double click on Push to Sales sends one PATCH of the incoming request, carrying the selected rates', async () => {
    const pending = deferred<object>()
    api.apiPatchRateRequestProc.mockReturnValue(pending.promise)
    const { user, onGoToQuotations } = renderRateCheck('procurement')
    await clickBox(user, 'Select Tariff rates for MSC TEST-AUDIT-FIX Vessel B / 610W')
    await user.click(screen.getByRole('button', { name: /Review & Send/ }))
    await user.dblClick(screen.getByRole('button', { name: 'Push to Sales (1 rate)' }))
    expect(api.apiPatchRateRequestProc).toHaveBeenCalledTimes(1)
    pending.resolve({})
    await waitFor(() => expect(onGoToQuotations).toHaveBeenCalledTimes(1))
    expect(api.apiPatchRateRequestProc).toHaveBeenCalledTimes(1)
    const [requestId, body] = api.apiPatchRateRequestProc.mock.calls[0]
    expect(requestId).toBe(951)
    expect(body).toMatchObject({ is_given: true, options: [{ rate_type: 'tariff_rates', rate_id: 511, schedule_id: 9102 }] })
    // The PATCH replaces the request's options, so none are POSTed separately
    expect(api.apiAddRateRequestOption).not.toHaveBeenCalled()
  })
  it('with no schedules from CS, Procurement still gets the route rates and sends one without a schedule_id', async () => {
    api.apiGetIncomingRateRequests.mockResolvedValue([
      { request_id: 951, inq_id: 4, emp_id_requested: 6, emp_id_requester: 6, is_given: false, remark: null, schedules: [], created_at: '2026-11-27T08:00:00', schedule_details: [] },
    ])
    api.apiGetAggregateScheduleRates.mockResolvedValue({
      route_rates: { tariff_rates: [rate(700, '20GP', 1300)], fak_rates: [], special_rate: [], vessel_by_vessel_rate: [], nac: [], contracted_rates: [] },
    } as unknown as AggregateScheduleRatesResponse)
    const { user } = renderRateCheck('procurement', inquiry, [{ lin_id: 1, name: 'MSC', is_on_intra: false, has_portal: false }])
    await clickBox(user, 'Select Tariff rates for MSC -')
    expect(api.apiGetAggregateScheduleRates).toHaveBeenCalledWith({ cli_id: 3, schedule_ids: [], request_id: 951 })
    // Not counted as a schedule
    expect(screen.getByText('1 rate(s) - select rates to include in brief')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /Review & Send/ }))
    expect(screen.getByRole('rowheader', { name: 'MSC Tariff' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Push to Sales (1 rate)' }))
    await waitFor(() => expect(api.apiPatchRateRequestProc).toHaveBeenCalledTimes(1))
    expect(api.apiPatchRateRequestProc.mock.calls[0][1].options).toEqual([{ cont_id: 10, rate_type: 'tariff_rates', rate_id: 700 }])
  })
})

// ---- Manual rate entry (procurement) ----

const manualInquiry = { ...inquiry, preferred_liners: ['Maersk', 'MSC'], com_ids: [12] } as unknown as Inquiry

const LINERS = [
  { lin_id: 3, name: 'Maersk', scac: 'MAEU', is_on_intra: true, has_portal: false },
  { lin_id: 5, name: 'MSC', scac: 'MSCU', is_on_intra: true, has_portal: false },
  { lin_id: 9, name: 'CMA CGM', scac: null, is_on_intra: false, has_portal: false },
] as LinerRecord[]

async function openManualEntry(inq: Inquiry = manualInquiry, { pickLane = true, lanesFail = false, hasSchedules = true } = {}) {
  if (lanesFail) api.apiGetTradeLanes.mockRejectedValue(new Error('down'))
  else api.apiGetTradeLanes.mockResolvedValue([{ trln_id: 1, trln_name: 'Asia - North Europe' }, { trln_id: 2, trln_name: 'Asia - Mediterranean' }])
  api.apiGetEmployeesDb.mockResolvedValue([{ emp_id: 1, name: 'Alice Sales', desig: null, dept: 'sales' }])
  const props = { onAdvanceWorkflow: vi.fn(), onLogActivity: vi.fn(), onFlash: vi.fn(), onGoBack: vi.fn(), onGoToQuotations: vi.fn() }
  render(
    <I18nProvider locale="en-GB">
      <RoleContext.Provider value={role}><RateCheck inquiry={inq} customers={[]} variant="procurement" linerList={LINERS} {...props} /></RoleContext.Provider>
    </I18nProvider>,
  )
  const user = userEvent.setup({ delay: null })
  if (hasSchedules) await screen.findAllByRole('button', { name: 'Attach manual rate to this schedule' })
  await user.click(await screen.findByRole('button', { name: 'Enter Rates Manually' }))
  if (pickLane) {
    // Reference data has loaded once the trade lane list has options
    await user.click(screen.getByRole('button', { name: /Trade Lane/ }))
    await user.click(await screen.findByRole('option', { name: 'Asia - North Europe' }))
  }
  return { ...props, user }
}

type User = ReturnType<typeof userEvent.setup>
const pick = async (user: User, trigger: RegExp | string, option: string) => {
  await user.click(screen.getByRole('button', { name: trigger }))
  await user.click(screen.getByRole('option', { name: option }))
}
const typeDate = async (user: User, group: string, ddmmyyyy: string) => {
  await user.click(within(screen.getByRole('group', { name: group })).getAllByRole('spinbutton')[0])
  await user.keyboard(ddmmyyyy)
}
const typeTime = async (user: User, group: string, hhmm: string) => {
  await user.click(within(screen.getByRole('group', { name: group })).getAllByRole('spinbutton')[0])
  await user.keyboard(hhmm)
}
/** The manual entry section under the given heading, to keep queries away from the pivot table. */
const section = (title: string) => screen.getByText(title, { selector: 'div' }).closest('section') as HTMLElement
/** The vessel fields and a rate: what Add to brief needs on the Spot Rate tab once a liner is picked. */
const fillVesselMinimum = async (user: User) => {
  const vessel = within(section('Vessel'))
  await user.type(vessel.getByRole('textbox', { name: 'Vessel Name' }), 'V')
  await user.type(vessel.getByRole('textbox', { name: 'Voyage' }), 'V1')
  await typeDate(user, 'Vessel ETD', '05122026')
  await typeDate(user, 'Vessel ETA', '29122026')
  await typeDate(user, 'FCL Opening', '01122026')
  await typeDate(user, 'FCL Cutoff', '03122026')
  await user.type(screen.getByRole('spinbutton', { name: 'Rate, row 1' }), '1')
}

describe('RateCheck manual rate entry', () => {
  it('switches rate type with navy pressed toggles and shows the matching sections', async () => {
    const { user } = await openManualEntry()
    const tabs = within(screen.getByRole('group', { name: 'Rate type' }))
    expect(tabs.getByRole('button', { name: 'Spot Rate' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('textbox', { name: 'Vessel Name' })).toBeInTheDocument()
    expect(screen.queryByRole('combobox', { name: 'Commodity Type' })).not.toBeInTheDocument()
    expect(screen.getByText('Valid From', { selector: 'label' })).not.toHaveTextContent('*')

    await user.click(tabs.getByRole('button', { name: 'FAK' }))
    expect(tabs.getByRole('button', { name: 'FAK' })).toHaveAttribute('aria-pressed', 'true')
    expect(tabs.getByRole('button', { name: 'Spot Rate' })).toHaveAttribute('aria-pressed', 'false')
    expect(screen.queryByRole('textbox', { name: 'Vessel Name' })).not.toBeInTheDocument()
    expect(screen.getByText('Valid From', { selector: 'label' })).toHaveTextContent('*')

    await user.click(tabs.getByRole('button', { name: 'Special Rate' }))
    expect(screen.getByRole('combobox', { name: 'Commodity Type' })).toBeInTheDocument()
  })

  // The vessel rate form, split in three so each test stays short. Every test fills the minimum that
  // enables Add to brief (fillVesselMinimum) and checks its own part of the payload.
  it('carrier and route: the liner toggle, Sales Contact, Service Lane and Origin reach the vessel rate payload', async () => {
    const { user } = await openManualEntry()
    const carrier = within(section('Carrier & service'))
    const route = within(section('Route & free time'))
    const add = screen.getByRole('button', { name: 'Add to brief' })
    expect(add).toBeDisabled()

    await user.click(carrier.getByRole('button', { name: 'Maersk' }))
    expect(carrier.getByRole('button', { name: 'Maersk' })).toHaveAttribute('aria-pressed', 'true')
    expect(carrier.getByRole('button', { name: / Liner$/ })).toHaveTextContent('Maersk – MAEU')
    await pick(user, /Sales Contact/, 'Alice Sales')
    expect(carrier.getByRole('button', { name: /Sales Contact/ })).toHaveTextContent('Alice Sales')

    const service = screen.getByRole('combobox', { name: 'Service Lane' })
    await user.type(service, 'Medit')
    await user.click(screen.getByRole('option', { name: 'Asia - Mediterranean' }))
    expect(service).toHaveValue('Asia - Mediterranean')
    // Origin is the validated port picker: a picked port is checked with the backend, then committed
    const origin = route.getByRole('combobox', { name: 'Origin' })
    await user.clear(origin)
    await user.type(origin, 'Singap')
    await user.click(screen.getByRole('option', { name: 'SGSIN' }))
    await waitFor(() => expect(origin).toHaveValue('SGSIN'))
    expect(api.apiValidatePort).toHaveBeenCalledWith('SGSIN')
    await user.type(route.getByRole('textbox', { name: 'Free Days' }), '14')

    await fillVesselMinimum(user)
    expect(add).toBeEnabled()
    await user.click(add)
    await waitFor(() => expect(api.apiCreateVesselRate).toHaveBeenCalledTimes(1))
    expect(api.apiCreateVesselRate.mock.calls[0][0]).toMatchObject({
      inq_id: 4, lin_id: 3, origin: 'SGSIN', destination: 'DEHAM', tr_ln_id: 1, free_days: '14',
    })
    // The rate fields reset; carrier and route stay
    expect(screen.getByRole('textbox', { name: 'Vessel Name' })).toHaveValue('')
    expect(origin).toHaveValue('SGSIN')
  })

  it('vessel: the DatePicker and TimeField values reach the vessel rate payload', async () => {
    const { user } = await openManualEntry()
    const vessel = within(section('Vessel'))
    await user.click(screen.getByRole('button', { name: 'Maersk' }))
    await user.type(vessel.getByRole('textbox', { name: 'Vessel Name' }), 'Spot Vessel')
    await user.type(vessel.getByRole('textbox', { name: 'Voyage' }), '2607E')
    await typeDate(user, 'Vessel ETD', '05122026')
    await typeDate(user, 'Vessel ETA', '29122026')
    await typeDate(user, 'FCL Opening', '01122026')
    await typeTime(user, 'FCL opening time', '0800')
    await typeDate(user, 'FCL Cutoff', '03122026')
    await typeTime(user, 'FCL cutoff time', '1830')
    expect(within(vessel.getByRole('group', { name: 'Vessel ETD' })).getByRole('spinbutton', { name: /day/ })).toHaveTextContent('05')
    await user.type(screen.getByRole('spinbutton', { name: 'Rate, row 1' }), '1650')

    await user.click(screen.getByRole('button', { name: 'Add to brief' }))
    await waitFor(() => expect(api.apiCreateVesselRate).toHaveBeenCalledTimes(1))
    expect(api.apiCreateVesselRate.mock.calls[0][0]).toMatchObject({
      voyage: '2607E', vessel_name: 'Spot Vessel', eta: '2026-12-29', etd: '2026-12-05',
      fcl_opening: '2026-12-01T08:00:00', fcl_cutoff: '2026-12-03T18:30:00',
    })
  })

  it('containers, surcharges and cancellation: the exact vessel rate payload and the brief entry', async () => {
    const { user } = await openManualEntry()
    const containers = within(section('Container rates'))
    await user.click(screen.getByRole('button', { name: 'Maersk' }))
    await fillVesselMinimum(user)

    await user.type(containers.getByRole('textbox', { name: 'TUs, row 1' }), '10')
    await user.clear(containers.getByRole('spinbutton', { name: 'Rate, row 1' }))
    await user.type(containers.getByRole('spinbutton', { name: 'Rate, row 1' }), '1650')
    await pick(user, /Currency, row 1/, 'EUR')
    await user.click(screen.getByRole('button', { name: 'Add' }))
    await user.type(screen.getByRole('combobox', { name: 'Surcharge type, row 1' }), 'BA')
    await user.click(screen.getByRole('option', { name: 'BAF' }))
    await user.type(screen.getByRole('spinbutton', { name: 'Surcharge amount, row 1' }), '50')
    await user.click(screen.getByRole('checkbox', { name: 'Mark as cancelled' }))
    await user.type(screen.getByRole('textbox', { name: 'Cancellation Reason' }), 'Rolled')
    await user.type(screen.getByRole('spinbutton', { name: 'Cancellation Charge' }), '200')

    await user.click(screen.getByRole('button', { name: 'Add to brief' }))
    await waitFor(() => expect(api.apiCreateVesselRate).toHaveBeenCalledTimes(1))
    expect(api.apiCreateVesselRate).toHaveBeenCalledWith({
      inq_id: 4, lin_id: 3, voyage: 'V1', vessel_name: 'V', eta: '2026-12-29', etd: '2026-12-05',
      rate: 1650, currency: 'EUR', fcl_opening: '2026-12-01T00:00:00', fcl_cutoff: '2026-12-03T00:00:00',
      origin: 'LKCMB', destination: 'DEHAM', tr_ln_id: 1, container_type: '20GP', volume: 10,
      free_days: undefined, max_weight: undefined, note: undefined, special_remark: undefined, issold: undefined,
      iscancelled: true, cancellationreason: 'Rolled', cancellationfee: 200,
      surcharges: [{ rate_id: 0, type: 'BAF', amt: 50, currency: 'USD' }], schedule_id: undefined,
    })

    // The entry lands in the sidebar and the rate fields reset
    expect(screen.getByText('Added Manual Rates (1)')).toBeInTheDocument()
    // The USD surcharge is listed beside the EUR rate, never added into it
    expect(screen.getByText('Added Manual Rates (1)').parentElement).toHaveTextContent('20GP: EUR 1,650.00 + USD 50.00')
    expect(screen.getByRole('checkbox', { name: 'Mark as cancelled' })).not.toBeChecked()
  })

  it('adds an FAK rate and a Special rate with their own payload shapes', async () => {
    const { user } = await openManualEntry()
    const tabs = within(screen.getByRole('group', { name: 'Rate type' }))
    await user.click(tabs.getByRole('button', { name: 'FAK' }))
    await pick(user, / Liner$/, 'MSC – MSCU')
    await typeDate(user, 'Valid From', '01122026')
    await typeDate(user, 'Valid To', '31122026')
    await pick(user, /Container type, row 1/, '40 HC')
    await user.type(screen.getByRole('spinbutton', { name: 'Rate, row 1' }), '1500')
    await user.click(screen.getByRole('checkbox', { name: 'Mark as sold' }))
    await user.click(screen.getByRole('button', { name: 'Add to brief' }))
    await waitFor(() => expect(api.apiCreateFakRate).toHaveBeenCalledTimes(1))
    expect(api.apiCreateFakRate).toHaveBeenCalledWith(expect.objectContaining({
      lin_id: 5, tr_ln_id: 1, inq_id: 4, valid_from: '2026-12-01T00:00:00', valid_to: '2026-12-31T00:00:00',
      container_type: '40HC', rate: 1500, currency: 'USD', volume: 1, issold: true, origin: 'LKCMB', destination: 'DEHAM',
    }))

    await user.click(tabs.getByRole('button', { name: 'Special Rate' }))
    const commodity = screen.getByRole('combobox', { name: 'Commodity Type' })
    await user.clear(commodity)
    await user.type(commodity, 'Textiles')
    await user.tab()
    expect(commodity).toHaveValue('Textiles')
    await typeDate(user, 'Valid From', '01122026')
    await typeDate(user, 'Valid To', '31122026')
    await user.type(screen.getByRole('spinbutton', { name: 'Rate, row 1' }), '1800')
    await user.click(screen.getByRole('button', { name: 'Add to brief' }))
    await waitFor(() => expect(api.apiCreateSpecialRate).toHaveBeenCalledTimes(1))
    expect(api.apiCreateSpecialRate).toHaveBeenCalledWith(expect.objectContaining({ lin_id: 5, com_id: 12, rate: 1800, container_type: '20GP' }))
    expect(screen.getByText('Added Manual Rates (2)')).toBeInTheDocument()
  })

  it('does not offer a trade lane without an id', async () => {
    api.apiGetTradeLanes.mockResolvedValue([{ trln_id: null, trln_name: 'No id' }, { trln_id: 1, trln_name: 'Asia - North Europe' }])
    const props = { onAdvanceWorkflow: vi.fn(), onLogActivity: vi.fn(), onFlash: vi.fn(), onGoBack: vi.fn(), onGoToQuotations: vi.fn() }
    render(
      <I18nProvider locale="en-GB">
        <RoleContext.Provider value={role}><RateCheck inquiry={manualInquiry} customers={[]} variant="procurement" linerList={LINERS} {...props} /></RoleContext.Provider>
      </I18nProvider>,
    )
    const user = userEvent.setup({ delay: null })
    await user.click(await screen.findByRole('button', { name: 'Enter Rates Manually' }))
    await user.click(screen.getByRole('button', { name: / Trade Lane$/ }))
    expect((await screen.findAllByRole('option')).map(o => o.textContent)).toEqual(['Asia - North Europe'])
  })

  it('needs a trade lane, and says when the lanes could not be loaded', async () => {
    const { user } = await openManualEntry(manualInquiry, { pickLane: false, lanesFail: true })
    const lane = screen.getByRole('button', { name: / Trade Lane$/ })
    await waitFor(() => expect(lane).toHaveTextContent('Could not load trade lanes'))
    expect(lane).toHaveAccessibleDescription('Required')

    await user.click(within(screen.getByRole('group', { name: 'Rate type' })).getByRole('button', { name: 'FAK' }))
    await pick(user, / Liner$/, 'MSC – MSCU')
    await typeDate(user, 'Valid From', '01122026')
    await typeDate(user, 'Valid To', '31122026')
    await user.type(screen.getByRole('spinbutton', { name: 'Rate, row 1' }), '1500')
    expect(screen.getByRole('button', { name: 'Add to brief' })).toBeDisabled()
  })

  it('matches a typed liner by name or SCAC ignoring case, and refuses an unknown liner', async () => {
    const { user, onFlash } = await openManualEntry()
    const tabs = within(screen.getByRole('group', { name: 'Rate type' }))
    await user.click(tabs.getByRole('button', { name: 'FAK' }))
    await pick(user, / Liner$/, 'Other')
    await user.type(screen.getByRole('combobox', { name: 'Liner' }), 'mscu')
    await user.keyboard('{Escape}')
    await typeDate(user, 'Valid From', '01122026')
    await typeDate(user, 'Valid To', '31122026')
    await user.type(screen.getByRole('spinbutton', { name: 'Rate, row 1' }), '1500')
    await user.click(screen.getByRole('button', { name: 'Add to brief' }))
    await waitFor(() => expect(api.apiCreateFakRate).toHaveBeenCalledTimes(1))
    expect(api.apiCreateFakRate.mock.calls[0][0]).toMatchObject({ lin_id: 5 })

    // A spot rate takes any liner text, but cannot be saved without a known liner
    await user.click(tabs.getByRole('button', { name: 'Spot Rate' }))
    const liner = screen.getByRole('combobox', { name: 'Liner' })
    await user.clear(liner)
    await user.type(liner, 'Unknown Line')
    await user.keyboard('{Escape}')
    await fillVesselMinimum(user)
    await user.click(screen.getByRole('button', { name: 'Add to brief' }))
    expect(onFlash).toHaveBeenCalledWith('Liner "Unknown Line" not found in liner list - cannot save rate')
    expect(api.apiCreateVesselRate).not.toHaveBeenCalled()
    expect(screen.getByText('Added Manual Rates (1)')).toBeInTheDocument()
  })

  it('sends the saved manual rate ids (sr_id for a spot rate) with the brief in one PATCH', async () => {
    api.apiCreateVesselRate.mockResolvedValue({ sr_id: 7001 })
    const { user, onGoToQuotations } = await openManualEntry()
    await user.click(screen.getByRole('button', { name: 'Maersk' }))
    await fillVesselMinimum(user)
    await user.click(screen.getByRole('button', { name: 'Add to brief' }))
    await waitFor(() => expect(api.apiCreateVesselRate).toHaveBeenCalledTimes(1))
    await user.click(screen.getByRole('button', { name: /Review/ }))
    await user.click(screen.getByRole('button', { name: 'Push to Sales (1 rate)' }))
    await waitFor(() => expect(onGoToQuotations).toHaveBeenCalledTimes(1))
    expect(api.apiPatchRateRequestProc).toHaveBeenCalledTimes(1)
    expect(api.apiPatchRateRequestProc.mock.calls[0][0]).toBe(951)
    expect(api.apiPatchRateRequestProc.mock.calls[0][1].options).toEqual([{ cont_id: 10, rate_type: 'vessel_by_vessel_rate', rate_id: 7001 }])
    expect(api.apiAddRateRequestOption).not.toHaveBeenCalled()
  })

  it('adds a surcharge in the rate currency into the all-in amount and lists one in another currency beside it, in the sidebar, the brief and the remark', async () => {
    const { user } = await openManualEntry()
    await user.click(screen.getByRole('button', { name: 'Maersk' }))
    await fillVesselMinimum(user)
    const rateBox = screen.getByRole('spinbutton', { name: 'Rate, row 1' })
    await user.clear(rateBox)
    await user.type(rateBox, '1650')
    await pick(user, /Currency, row 1/, 'EUR')
    for (const [row, type, amount, currency] of [[1, 'BAF', '50', 'EUR'], [2, 'THC', '30', 'USD']] as const) {
      await user.click(screen.getByRole('button', { name: 'Add' }))
      await user.type(screen.getByRole('combobox', { name: `Surcharge type, row ${row}` }), type)
      await user.click(screen.getByRole('option', { name: type }))
      await user.type(screen.getByRole('spinbutton', { name: `Surcharge amount, row ${row}` }), amount)
      if (currency !== 'USD') await pick(user, new RegExp(`Surcharge currency, row ${row}`), currency)
    }
    await user.click(screen.getByRole('button', { name: 'Add to brief' }))
    await waitFor(() => expect(api.apiCreateVesselRate).toHaveBeenCalledTimes(1))
    // The payload is unchanged: the rate and each surcharge keep their own currency
    expect(api.apiCreateVesselRate.mock.calls[0][0]).toMatchObject({
      rate: 1650, currency: 'EUR',
      surcharges: [{ rate_id: 0, type: 'BAF', amt: 50, currency: 'EUR' }, { rate_id: 0, type: 'THC', amt: 30, currency: 'USD' }],
    })
    const sidebar = screen.getByText('Added Manual Rates (1)').parentElement!
    expect(sidebar).toHaveTextContent('20GP: EUR 1,700.00 + USD 30.00')
    // Each amount stays on one line
    expect(within(sidebar).getByText('EUR 1,700.00')).toHaveClass('whitespace-nowrap')

    await user.click(screen.getByRole('button', { name: /Review/ }))
    const table = within(screen.getByRole('table', { name: 'Rate comparison' }))
    expect(table.getByRole('cell', { name: 'EUR 1,700.00 + USD 30.00' })).toBeInTheDocument()
    expect(table.getByRole('cell', { name: '20GP' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Push to Sales (1 rate)' }))
    await waitFor(() => expect(api.apiPatchRateRequestProc).toHaveBeenCalledTimes(1))
    expect(api.apiPatchRateRequestProc.mock.calls[0][1].remark).toContain('containers=[20GP: EUR 1,700.00 + USD 30.00]')
  })

  it('with no incoming request, the brief creates one, and a retry after a failed PATCH reuses it', async () => {
    api.apiGetIncomingRateRequests.mockResolvedValue([])
    api.apiCreateRateRequest.mockResolvedValue({ request_id: 88 })
    api.apiPatchRateRequestProc.mockRejectedValueOnce(new Error('Server busy'))
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {})
    const { user, onFlash, onGoToQuotations } = await openManualEntry(manualInquiry, { hasSchedules: false })
    await user.click(screen.getByRole('button', { name: 'Maersk' }))
    await fillVesselMinimum(user)
    await user.click(screen.getByRole('button', { name: 'Add to brief' }))
    await waitFor(() => expect(api.apiCreateVesselRate).toHaveBeenCalledTimes(1))
    await user.click(screen.getByRole('button', { name: /Review/ }))
    const push = screen.getByRole('button', { name: 'Push to Sales (1 rate)' })
    await user.click(push)
    await waitFor(() => expect(onFlash).toHaveBeenCalledWith('Could not send the rate brief: Server busy'))
    expect(api.apiCreateRateRequest).toHaveBeenCalledTimes(1)
    expect(api.apiCreateRateRequest.mock.calls[0][0]).toMatchObject({ inq_id: 4, is_given: false, selected_schedules: [] })
    expect(onGoToQuotations).not.toHaveBeenCalled()

    await user.click(push)
    await waitFor(() => expect(onGoToQuotations).toHaveBeenCalledTimes(1))
    expect(api.apiCreateRateRequest).toHaveBeenCalledTimes(1)
    expect(api.apiPatchRateRequestProc.mock.calls.map(c => c[0])).toEqual([88, 88])
    expect(api.apiPatchRateRequestProc.mock.calls[1][1].options).toEqual([{ cont_id: 10, rate_type: 'vessel_by_vessel_rate', rate_id: 7001 }])
    consoleError.mockRestore()
  })

  // Open decisions #4 (3 Dec): show what failed and do not send. Undoing the saved rows waits for backend transactions.
  it('names the container that failed to save and will not send the brief', async () => {
    api.apiCreateFakRate.mockImplementation((payload: { container_type: string }) =>
      payload.container_type === '40HC' ? Promise.reject(new Error('Rate exists')) : Promise.resolve({ fak_id: 801 }))
    const { user, onFlash, onGoToQuotations } = await openManualEntry()
    await user.click(within(screen.getByRole('group', { name: 'Rate type' })).getByRole('button', { name: 'FAK' }))
    await pick(user, / Liner$/, 'MSC – MSCU')
    await typeDate(user, 'Valid From', '01122026')
    await typeDate(user, 'Valid To', '31122026')
    await user.type(screen.getByRole('spinbutton', { name: 'Rate, row 1' }), '1500')
    await user.click(screen.getByRole('button', { name: 'Add container' }))
    await pick(user, /Container type, row 2/, '40 HC')
    await user.type(screen.getByRole('spinbutton', { name: 'Rate, row 2' }), '1700')
    await user.click(screen.getByRole('button', { name: 'Add to brief' }))
    await waitFor(() => expect(api.apiCreateFakRate).toHaveBeenCalledTimes(2))
    await waitFor(() => expect(onFlash).toHaveBeenCalledWith('ERROR saving FAK 40HC rate: Rate exists'))
    expect(onFlash).not.toHaveBeenCalledWith(expect.stringContaining('FAK 20GP'))
    await user.click(screen.getByRole('button', { name: /Review/ }))
    await user.click(screen.getByRole('button', { name: 'Push to Sales (1 rate)' }))
    await waitFor(() => expect(onFlash).toHaveBeenCalledWith('Not sent. These manual rates could not be saved: FAK 40HC. Remove the affected entry and add it again before sending.'))
    expect(api.apiPatchRateRequestProc).not.toHaveBeenCalled()
    expect(onGoToQuotations).not.toHaveBeenCalled()
  })

  it('switches the liner to a free-text search with Other and back to the preferred list', async () => {
    const { user } = await openManualEntry()
    await user.click(screen.getByRole('button', { name: 'Other' }))
    const liner = screen.getByRole('combobox', { name: 'Liner' })
    await user.type(liner, 'CMA')
    await user.click(screen.getByRole('option', { name: /CMA CGM/ }))
    expect(liner).toHaveValue('CMA CGM')
    await user.click(screen.getByRole('button', { name: 'Back to preferred liners' }))
    expect(screen.getByRole('button', { name: / Liner$/ })).toHaveTextContent('Select preferred liner')
    await pick(user, / Liner$/, 'Other')
    expect(screen.getByRole('combobox', { name: 'Liner' })).toHaveValue('')
  })

  it('keeps one container row: its remove button is disabled until a second row exists', async () => {
    const { user } = await openManualEntry()
    expect(screen.getByRole('button', { name: 'Remove container row 1' })).toBeDisabled()
    await user.click(screen.getByRole('button', { name: 'Add container' }))
    expect(screen.getByRole('spinbutton', { name: 'Rate, row 2' })).toBeRequired()
    expect(screen.getByRole('textbox', { name: 'TUs, row 2' })).not.toBeRequired()
    await user.click(screen.getByRole('button', { name: 'Remove container row 2' }))
    expect(screen.queryByRole('spinbutton', { name: 'Rate, row 2' })).not.toBeInTheDocument()
  })

  it('collapses and re-opens the brief sidebar', async () => {
    const { user } = await openManualEntry()
    await user.click(within(screen.getByText('Rate Brief').parentElement!).getByRole('button', { name: 'Collapse sidebar' }))
    expect(screen.queryByText('Rate Brief')).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Show brief' }))
    expect(screen.getByText('Rate Brief')).toBeInTheDocument()
  })
})

