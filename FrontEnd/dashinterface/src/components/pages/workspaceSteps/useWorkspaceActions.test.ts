import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Booking } from '../../../types'
import { apiCreateQuotation, apiSubmitInttraBooking, apiUpdateKycStage, apiValidateInttraBooking, type KycRequestRecord } from '../../../api'
// useWorkspaceActions is a plain factory (no hooks inside), so the test calls it outside a component
import { useWorkspaceActions as createWorkspaceActions, type UseWorkspaceActionsParams } from './useWorkspaceActions'
import type { WorkspaceItem } from './types'

vi.mock('html2pdf.js', () => ({ default: vi.fn() }))
vi.mock('../../../api', async importOriginal => ({
  ...(await importOriginal<typeof import('../../../api')>()),
  apiValidateInttraBooking: vi.fn(),
  apiSubmitInttraBooking: vi.fn(),
  apiCreateQuotation: vi.fn(),
  apiUpdateKycStage: vi.fn(),
}))

const booking = {
  id: 'BKG-1', inq_id: 42, customer_name: 'TEST-AUDIT-FIX (delete me)', origin: 'LKCMB', destination: 'NLRTM',
  shipping_line: 'Maersk', vessel_name: 'V1', voyage_number: 'RA1', container_type: "20'GP", quantity: 1,
  commodity: 'Tea', cargo_ready_date: '2026-12-20', contract_no: 'C-1', agreed_rate: '1200', rate_remark: 'All in',
  delivery_term: 'FOB', hs_code: '0902', bl_type: 'OBL', booking_type: 'FAK', reefer_temp: '', delivery_agent: 'Agent X',
  specific_routing: 'Direct', ra_number: 'RA-9', vessel_etd: '2026-12-10', notes: 'Commodity: Old | Vessel: Old',
} as unknown as Booking

const item = (actionKind: string, sourceData: Record<string, unknown> = { booking }): WorkspaceItem => ({
  type: 'booking', refId: 'BKG-1', customerName: booking.customer_name, title: '', subtitle: '', urgentFlag: false,
  createdAt: '', previousContext: null, actionLabel: '', actionKind, sourceData,
})

// Values the cases under test read; every setter and callback is a spy.
function setup(over: Partial<UseWorkspaceActionsParams> = {}) {
  const fns: Record<string, ReturnType<typeof vi.fn>> = {}
  const values: Partial<UseWorkspaceActionsParams> = {
    customers: [], inquiries: [], linerList: [{ lin_id: 1, name: 'Maersk', scac: 'MAEU', is_on_intra: true, has_portal: false }],
    clientList: [], activeRole: 'Procurement', activeEmployee: { id: 1, name: 'Tester' }, roleSteps: [],
    selectedItem: null, actionModal: null, formNote: '', linerBooked: '', procBookingTab: 'manual', inttraField: () => '',
    selectedRateOptionIds: new Set(), optionOverrides: {}, bestRateOptionId: null, globalAdditionalCharges: [],
    ...over,
  }
  const p = new Proxy(values, {
    get: (target, key: string) => key in target ? target[key as keyof typeof target] : (fns[key] ??= vi.fn()),
  }) as UseWorkspaceActionsParams
  return { ...createWorkspaceActions(p), fns }
}

beforeEach(() => vi.clearAllMocks())

// setActionModal gets an updater that clears only the submitted item
function expectClosed(setActionModal: ReturnType<typeof vi.fn>, submitted: WorkspaceItem | null) {
  const update = setActionModal.mock.calls.at(-1)![0] as (current: WorkspaceItem | null) => WorkspaceItem | null
  expect(update(submitted)).toBeNull()
  const other = item('send-kyc')
  expect(update(other)).toBe(other)
}

describe('handleAction prefills', () => {
  it('review-booking-request fills the form from the booking record, not its notes', () => {
    const { handleAction, fns } = setup()
    handleAction(item('review-booking-request'))
    expect(fns.setBkCommodity).toHaveBeenCalledWith('Tea')
    expect(fns.setBkVessel).toHaveBeenCalledWith('V1')
    expect(fns.setBkVoyage).toHaveBeenCalledWith('RA1')
    expect(fns.setBkAgreedRate).toHaveBeenCalledWith('1200')
    expect(fns.setBkRateRemark).toHaveBeenCalledWith('All in')
    expect(fns.setBkBookingType).toHaveBeenCalledWith('FAK')
    expect(fns.setBkRaNumber).toHaveBeenCalledWith('RA-9')
    expect(fns.setBkContainers).toHaveBeenCalledWith([{ type: "20'GP", qty: 1 }])
    expect(fns.setActionModal).toHaveBeenCalled()
  })

  it('confirm-liner-booking prefills the INTTRA form and clears the last INTTRA error', () => {
    const { handleAction, fns } = setup()
    handleAction(item('confirm-liner-booking'))
    const form = fns.setInttraForm.mock.calls[0][0] as Record<string, string>
    expect(form).toMatchObject({ contactName: 'Tester', leg_0_scac: 'MAEU', ref_0_value: 'C-1', pkg_0_goodsDesc: 'Tea' })
    expect(fns.setInttraError).toHaveBeenCalledWith(null)
    expect(fns.setLinerBooked).toHaveBeenCalledWith('')
  })

  it('confirm-liner-booking drops the previous booking backend validation before opening', () => {
    const { handleAction, fns } = setup()
    handleAction(item('confirm-liner-booking'))
    expect(fns.setBackendValidation).toHaveBeenCalledWith(null)
    expect(fns.setBackendValidation.mock.invocationCallOrder[0]).toBeLessThan(fns.setActionModal.mock.invocationCallOrder[0])
  })
})

describe('handleModalSubmit confirm-liner-booking, INTTRA tab', () => {
  const modal = item('confirm-liner-booking')
  const inttra = { procBookingTab: 'inttra' as const, actionModal: modal, inttraField: (k: string) => ({ moveType: 'PortToPort', placeOfReceipt: 'LKCMB' } as Record<string, string>)[k] ?? '' }

  it('a validation result that cannot be submitted keeps the form open with the issues', async () => {
    vi.mocked(apiValidateInttraBooking).mockResolvedValue({
      can_submit: false,
      errors: [{ severity: 'error', code: 'X', field: 'moveType', message: 'Bad move', source: 'INTTRA_GUIDE' }],
      warnings: [],
    })
    const { handleModalSubmit, fns } = setup(inttra)
    await handleModalSubmit()
    expect(apiValidateInttraBooking).toHaveBeenCalledWith(42, expect.objectContaining({ moveType: 'PortToPort', bookingState: 'REQUEST' }))
    expect(apiSubmitInttraBooking).not.toHaveBeenCalled()
    const error = fns.setInttraError.mock.calls.at(-1)![0] as string
    expect(error).toMatch(/^POST validate failed: 422 - /)
    expect(error).not.toMatch(/\u2014/)
    expect(fns.setActionModal).not.toHaveBeenCalled()
    expect(fns.setInttraLoading).toHaveBeenLastCalledWith(false)
  })

  it('a submit error keeps the form open with the message', async () => {
    vi.mocked(apiValidateInttraBooking).mockResolvedValue(null)
    vi.mocked(apiSubmitInttraBooking).mockRejectedValue(new Error('Carrier party is invalid'))
    const { handleModalSubmit, fns } = setup(inttra)
    await handleModalSubmit()
    expect(fns.setInttraError).toHaveBeenLastCalledWith('Carrier party is invalid')
    expect(fns.onConfirmBooking).not.toHaveBeenCalled()
    expect(fns.setActionModal).not.toHaveBeenCalled()
    expect(fns.setInttraLoading).toHaveBeenLastCalledWith(false)
  })

  it('a valid booking is submitted, confirmed and logged, and the form closes', async () => {
    vi.mocked(apiValidateInttraBooking).mockResolvedValue({ can_submit: true, errors: [], warnings: [] })
    vi.mocked(apiSubmitInttraBooking).mockResolvedValue({})
    const { handleModalSubmit, fns } = setup(inttra)
    await handleModalSubmit()
    expect(apiSubmitInttraBooking).toHaveBeenCalledWith(42, expect.objectContaining({ moveType: 'PortToPort' }))
    // skipApi: the INTTRA submit already confirmed the booking on the backend
    expect(fns.onConfirmBooking).toHaveBeenCalledWith('BKG-1', 'V1', 'RA1', true)
    expect(fns.onLogActivity).toHaveBeenCalledWith(expect.objectContaining({ ref_id: 'BKG-1', pushed_to: 'CS' }))
    expect(fns.onFlash).toHaveBeenCalledWith('INTTRA booking submitted - TEST-AUDIT-FIX (delete me)', undefined)
    expectClosed(fns.setActionModal, modal)
  })

  it('the manual tab still confirms without calling INTTRA', async () => {
    const { handleModalSubmit, fns } = setup({ actionModal: modal, linerBooked: 'yes' })
    await handleModalSubmit()
    expect(apiValidateInttraBooking).not.toHaveBeenCalled()
    expect(fns.onConfirmBooking).toHaveBeenCalledWith('BKG-1', 'V1', 'RA1')
    expectClosed(fns.setActionModal, modal)
  })

  it('the INTTRA path keeps the form open when the booking cannot be confirmed locally', async () => {
    vi.mocked(apiValidateInttraBooking).mockResolvedValue(null)
    vi.mocked(apiSubmitInttraBooking).mockResolvedValue({})
    const { handleModalSubmit, fns } = setup({ ...inttra, onConfirmBooking: vi.fn().mockRejectedValue(new Error('Booking has not been saved')) })
    await handleModalSubmit()
    expect(fns.setInttraError).toHaveBeenLastCalledWith('Booking has not been saved')
    expect(fns.onLogActivity).not.toHaveBeenCalled()
    expect(fns.setActionModal).not.toHaveBeenCalled()
  })
})

describe('handleModalSubmit booking saves App awaits', () => {
  const inquiry = { id: '40', inq_id: 40, cli_id: 3, customer_name: 'TEST-AUDIT-FIX (delete me)', origin: 'LKCMB', destination: 'DEHAM', request: '' }
  const bookingFields = {
    bkShippingLine: 'Maersk', bkContainerType: "20'GP", bkContainers: [{ type: "20'GP", qty: 2 }], bkPod: '', bkRaNumber: 'RA-9',
    bkVessel: 'V1', bkVoyage: '7W', bkAgreedRate: '', bkBlType: 'Seaway Bill',
  }

  it('booking-request: logs the id the backend gave and keeps the inquiry at booking-request (the POST moved it)', async () => {
    const modal = item('booking-request', { inquiry })
    const onCreateBooking = vi.fn().mockResolvedValue('BKG-77')
    const { handleModalSubmit, fns } = setup({ ...bookingFields, actionModal: modal, onCreateBooking } as Partial<UseWorkspaceActionsParams>)
    await handleModalSubmit()
    expect(onCreateBooking).toHaveBeenCalledWith(expect.objectContaining({ inq_id: 40, cli_id: 3, lin_id: 1, quantity: 2, bl_type: 'Seaway Bill' }))
    expect(fns.onAdvanceWorkflow).toHaveBeenCalledWith('40', 'booking-request', true)
    expect(fns.onLogActivity).toHaveBeenCalledWith(expect.objectContaining({ action: 'Booking request BKG-77 created and sent to Procurement.' }))
    expectClosed(fns.setActionModal, modal)
  })

  it('booking-request: a failed save rejects (Workspace shows it) and changes nothing', async () => {
    const onCreateBooking = vi.fn().mockRejectedValue(new Error('Select a carrier and a saved inquiry before creating the booking'))
    const { handleModalSubmit, fns } = setup({ ...bookingFields, actionModal: item('booking-request', { inquiry }), onCreateBooking } as Partial<UseWorkspaceActionsParams>)
    await expect(handleModalSubmit()).rejects.toThrow('Select a carrier and a saved inquiry before creating the booking')
    expect(fns.onAdvanceWorkflow).not.toHaveBeenCalled()
    expect(fns.onLogActivity).not.toHaveBeenCalled()
    expect(fns.setActionModal).not.toHaveBeenCalled()
  })

  it('review-booking-request: logs only after the RA number is saved', async () => {
    let saved = false
    const onMarkRaAssigned = vi.fn(async () => { saved = true })
    const onLogActivity = vi.fn(() => expect(saved).toBe(true))
    const modal = item('review-booking-request')
    const { handleModalSubmit, fns } = setup({ ...bookingFields, actionModal: modal, onMarkRaAssigned, onLogActivity } as Partial<UseWorkspaceActionsParams>)
    await handleModalSubmit()
    expect(onMarkRaAssigned).toHaveBeenCalledWith('BKG-1', 'RA-9', 'V1 / 7W', 'Maersk')
    expect(onLogActivity).toHaveBeenCalledTimes(1)
    expectClosed(fns.setActionModal, modal)
  })

  it('confirm-booking: awaits the confirmation with the typed vessel and voyage', async () => {
    const onConfirmBooking = vi.fn().mockResolvedValue(undefined)
    const modal = item('confirm-booking')
    const { handleModalSubmit, fns } = setup({ actionModal: modal, formVessel: 'EVER ACE', formVoyage: '12E', onConfirmBooking })
    await handleModalSubmit()
    expect(onConfirmBooking).toHaveBeenCalledWith('BKG-1', 'EVER ACE', '12E')
    expect(fns.onLogActivity).toHaveBeenCalledWith(expect.objectContaining({ action: 'Liner confirmed. Vessel: EVER ACE, Voyage: 12E.' }))
    expectClosed(fns.setActionModal, modal)
  })

  it('attach-release-order: a failed save flashes and keeps the form open; a saved one logs and closes', async () => {
    const roItem = item('attach-release-order')
    const failing = setup({ selectedItem: roItem, onAttachReleaseOrder: vi.fn().mockRejectedValue(new Error('Booking has not been saved')), roFields: { reference_nbr: 'R1' } } as unknown as Partial<UseWorkspaceActionsParams>)
    await failing.handleModalSubmit(null)
    expect(failing.fns.onFlash).toHaveBeenCalledWith('Could not save release order: Booking has not been saved')
    expect(failing.fns.onLogActivity).not.toHaveBeenCalled()
    expect(failing.fns.setActionModal).not.toHaveBeenCalled()

    const onAttachReleaseOrder = vi.fn().mockResolvedValue(undefined)
    const ok = setup({ selectedItem: roItem, onAttachReleaseOrder, roFields: { reference_nbr: 'R1' } } as unknown as Partial<UseWorkspaceActionsParams>)
    await ok.handleModalSubmit(null)
    expect(onAttachReleaseOrder).toHaveBeenCalledWith(booking, { reference_nbr: 'R1' })
    expect(ok.fns.onFlash).toHaveBeenCalledWith('Release order sent to CS - TEST-AUDIT-FIX (delete me)', undefined)
  })

  it('release-booking: a refused handoff flashes and keeps the form open', async () => {
    const onReleaseBooking = vi.fn().mockRejectedValue(new Error('A received release order is required'))
    const { handleModalSubmit, fns } = setup({ actionModal: item('release-booking'), onReleaseBooking, sendMethod: 'email' } as Partial<UseWorkspaceActionsParams>)
    await handleModalSubmit()
    expect(fns.onFlash).toHaveBeenCalledWith('Could not record customer handoff: A received release order is required')
    expect(fns.onLogActivity).not.toHaveBeenCalled()
    expect(fns.setActionModal).not.toHaveBeenCalled()
  })
})

describe('handleModalSubmit with a stale actionModal (another item opened earlier)', () => {
  it('the inline panel submits its own item: attach-release-order is saved, not the stale quotation', async () => {
    const stale = item('prepare-quotation', { inquiry: { id: 'INQ-1', inq_id: 7 }, rateRequest: { options: [] } })
    const onAttachReleaseOrder = vi.fn().mockResolvedValue(undefined)
    const { handleModalSubmit, fns } = setup({ actionModal: stale, selectedItem: item('attach-release-order'), onAttachReleaseOrder, roFields: {} } as unknown as Partial<UseWorkspaceActionsParams>)
    await handleModalSubmit(null)
    expect(onAttachReleaseOrder).toHaveBeenCalledWith(booking, {})
    expect(apiCreateQuotation).not.toHaveBeenCalled()
    expect(fns.onFlash).not.toHaveBeenCalledWith('Select a matching rate before saving the quotation')
    // The stale item is left as it is
    const update = fns.setActionModal.mock.calls.at(-1)![0] as (current: WorkspaceItem | null) => WorkspaceItem | null
    expect(update(stale)).toBe(stale)
  })
})

describe('handleModalSubmit prepare-quotation', () => {
  it('without a selected option that has a rate it flashes and keeps the form open', async () => {
    const inquiry = { id: 'INQ-1', inq_id: 7, customer_name: 'TEST-AUDIT-FIX (delete me)' }
    const rateRequest = { options: [{ option_id: 1, rate: null }, { option_id: 2, rate: { rate: 100 } }] }
    const { handleModalSubmit, fns } = setup({
      actionModal: item('prepare-quotation', { inquiry, rateRequest }),
      selectedRateOptionIds: new Set([1]),
    })
    await handleModalSubmit()
    expect(fns.onFlash).toHaveBeenCalledWith('Select a matching rate before saving the quotation')
    expect(apiCreateQuotation).not.toHaveBeenCalled()
    expect(fns.setActionModal).not.toHaveBeenCalled()
  })

  it('rounds each final amount to the minor unit of its own currency', async () => {
    vi.mocked(apiCreateQuotation).mockResolvedValue({} as never)
    const inquiry = { id: 'INQ-1', inq_id: 7, customer_name: 'TEST-AUDIT-FIX (delete me)', origin: 'LKCMB', destination: 'DEHAM' }
    const rateRequest = { options: [
      { option_id: 1, cont_id: 10, rate_id: 11, rate_type: 'fak_rates', rate: { rate: 1000, currency: 'USD' } },
      { option_id: 2, cont_id: 11, rate_id: 12, rate_type: 'fak_rates', rate: { rate: 1234, currency: 'JPY' } },
    ] }
    const { handleModalSubmit } = setup({
      actionModal: item('prepare-quotation', { inquiry, rateRequest }),
      selectedRateOptionIds: new Set([1, 2]),
      optionOverrides: { 1: { margin: 0.1 + 0.2, isPercentage: false, remark: '', enabledSurchargeIds: [], additionalCharges: [] }, 2: { margin: 7.5, isPercentage: true, remark: '', enabledSurchargeIds: [], additionalCharges: [] } },
    })
    await handleModalSubmit()
    const options = vi.mocked(apiCreateQuotation).mock.calls[0][0].options!
    // USD 1,000 + 0.30 flat; JPY 1,234 + 7.5% = 1,326.55, and the yen has no minor unit
    expect(options.map(o => [o.currency, o.amt, o.final_amt])).toEqual([['USD', 1000, 1000.3], ['JPY', 1234, 1327]])
  })
})

describe('handleModalSubmit verify-kyc', () => {
  const request = (cli_id: number, kyc_id: number | null) => ({ kyc_id, cli_id, name: `Client ${cli_id}`, kyc_stage: 'kyc_pending' }) as KycRequestRecord

  it.each([['approve', 'kyc_approved'], ['reject', 'kyc_rejected']])(
    '%s takes only that client off the review queue when the backend sends no kyc_id', async (decision, stage) => {
      const submitted = request(24, null)
      const { handleModalSubmit, fns } = setup({
        activeRole: 'Finance', formDecision: decision, actionModal: item('verify-kyc', { kycRequest: submitted }),
      } as Partial<UseWorkspaceActionsParams>)
      await handleModalSubmit()
      expect(apiUpdateKycStage).toHaveBeenCalledWith(24, stage)
      const update = fns.onSetKycRequests.mock.calls[0][0] as (prev: KycRequestRecord[]) => KycRequestRecord[]
      expect(update([submitted, request(25, null), request(26, 260)]).map(r => r.cli_id)).toEqual([25, 26])
    })
})
