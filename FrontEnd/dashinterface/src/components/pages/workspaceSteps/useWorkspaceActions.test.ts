import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Booking } from '../../../types'
import { apiCreateQuotation, apiSubmitInttraBooking, apiValidateInttraBooking } from '../../../api'
// useWorkspaceActions is a plain factory (no hooks inside), so the test calls it outside a component
import { useWorkspaceActions as createWorkspaceActions, type UseWorkspaceActionsParams } from './useWorkspaceActions'
import type { WorkspaceItem } from './types'

vi.mock('html2pdf.js', () => ({ default: vi.fn() }))
vi.mock('../../../api', async importOriginal => ({
  ...(await importOriginal<typeof import('../../../api')>()),
  apiValidateInttraBooking: vi.fn(),
  apiSubmitInttraBooking: vi.fn(),
  apiCreateQuotation: vi.fn(),
}))

const booking = {
  id: 'BKG-1', inq_id: 42, customer_name: 'TEST-AUDIT-FIX (delete me)', origin: 'LKCMB', destination: 'NLRTM',
  shipping_line: 'Maersk', vessel_name: 'V1', voyage_number: 'RA1', container_type: "20'GP", quantity: 1,
  commodity: 'Tea', cargo_ready_date: '2026-12-20', contract_no: 'C-1', agreed_rate: 1200, rate_remark: 'All in',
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
    selectedRateOptionIds: new Set(), optionOverrides: {}, bestRateOptionId: null,
    ...over,
  }
  const p = new Proxy(values, {
    get: (target, key: string) => key in target ? target[key as keyof typeof target] : (fns[key] ??= vi.fn()),
  }) as UseWorkspaceActionsParams
  return { ...createWorkspaceActions(p), fns }
}

beforeEach(() => vi.clearAllMocks())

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
    expect(fns.onConfirmBooking).toHaveBeenCalledWith('BKG-1', 'V1', 'RA1')
    expect(fns.onLogActivity).toHaveBeenCalledWith(expect.objectContaining({ ref_id: 'BKG-1', pushed_to: 'CS' }))
    expect(fns.onFlash).toHaveBeenCalledWith('INTTRA booking submitted - TEST-AUDIT-FIX (delete me)', undefined)
    expect(fns.setActionModal).toHaveBeenCalledWith(null)
  })

  it('the manual tab still confirms without calling INTTRA', async () => {
    const { handleModalSubmit, fns } = setup({ actionModal: modal, linerBooked: 'yes' })
    await handleModalSubmit()
    expect(apiValidateInttraBooking).not.toHaveBeenCalled()
    expect(fns.onConfirmBooking).toHaveBeenCalledWith('BKG-1', 'V1', 'RA1')
    expect(fns.setActionModal).toHaveBeenCalledWith(null)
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
})
