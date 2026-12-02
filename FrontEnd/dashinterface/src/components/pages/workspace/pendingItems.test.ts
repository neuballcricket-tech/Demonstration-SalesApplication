import { describe, expect, it, vi } from 'vitest'
import type { Booking, CompletedRateRequest, Inquiry, LinerRecord } from '../../../types'
import type { AcceptedQuotationRow, KycPendingClient, KycRequestRecord, PendingConfirmationBooking, SentQuotationRow } from '../../../api'
import { buildPendingItems } from './pendingItems'

vi.mock('html2pdf.js', () => ({ default: vi.fn() }))

type Args = Parameters<typeof buildPendingItems>[0]

function build(over: Partial<Args> = {}) {
  return buildPendingItems({
    inquiries: [], bookings: [], pendingConfirmationBookings: [], linerList: [], quotes: [], customers: [], activityLog: [], kycPendingClients: [], kycRequests: [],
    activeRole: 'CS', completedRateRequests: [], sentQuotations: [], acceptedQuotations: [], findContext: () => null,
    ...over,
  }).pendingItems
}

const line = (containerType: string, quantity: number) => ({
  containerType, quantity, weight: '', commodityType: 'Tea', commodityName: '', destination: 'NLRTM',
  isFcl: true, zipCode: '', doorAgents: [], freeTime: '',
})

const inquiry = (over: Partial<Inquiry> = {}) => ({
  id: 'INQ-1', inq_id: 1, customer_name: 'TEST-AUDIT-FIX Client (delete me)', origin: 'LKCMB', destination: 'NLRTM',
  request: 'FCL', status: 'open', workflow_stage: 'rate-check', created_at: '2026-12-01',
  containers: [line('20GP', 2), line('40HC', 1)],
  ...over,
}) as unknown as Inquiry

const option = (option_id: number, container_type: string | null) =>
  ({ option_id, rate_type: 'tariff', rate_id: option_id, rate: container_type === null ? null : { container_type } }) as unknown as CompletedRateRequest['options'][number]

describe('buildPendingItems: inquiries', () => {
  it('builds one work item per multi-container inquiry, with every container in the label', () => {
    const items = build({ inquiries: [inquiry()] })
    expect(items).toHaveLength(1)
    expect(items[0].actionKind).toBe('check-rates')
    expect(items[0].title).toBe('Rate check: LKCMB → NLRTM · 2x 20GP, 1x 40HC')
    expect(items[0].subtitle).toContain('2x 20GP, 1x 40HC')
    expect(items[0].sourceData.container).toMatchObject({ containerType: '20GP', quantity: 2 })
    expect(items[0].sourceData.containerIdx).toBe(0)
  })

  it('leaves an empty request out of the subtitle instead of starting it with a separator', () => {
    const [item] = build({ inquiries: [inquiry({ request: undefined })] })
    expect(item.subtitle).toBe('LKCMB → NLRTM · 2x 20GP, 1x 40HC · Port-to-Port')
  })

  it('falls back to the inquiry container fields when the inquiry has no container lines', () => {
    const items = build({ inquiries: [inquiry({ containers: undefined, container_type: '40GP', container_qty: 3 })] })
    expect(items).toHaveLength(1)
    expect(items[0].title).toContain('3x 40GP')
  })

  it('keeps only rate options whose container type is on the inquiry, once per option', () => {
    const rr = {
      request_id: 7, inq_id: 1, remark: null, created_at: '2026-12-01',
      options: [option(1, '20 gp'), option(2, '45HC'), option(1, '20GP'), option(3, '40HC'), option(4, null)],
    } as CompletedRateRequest
    const items = build({ inquiries: [inquiry({ workflow_stage: 'quotation-prep' })], completedRateRequests: [rr] })
    expect(items).toHaveLength(1)
    expect(items[0].actionKind).toBe('prepare-quotation')
    expect(items[0].sourceData.rateRequest.options.map((o: { option_id: number }) => o.option_id)).toEqual([1, 3])
    expect(rr.options).toHaveLength(5) // the fetched request is not mutated
  })

  it('skips a quotation-sent inquiry that already has a sent quotation', () => {
    const sent = { quote_id: 5, inq_id: 1, option_id: null, client_name: 'X', origin: 'LKCMB', destination: 'NLRTM', qty: 1, container_type: '20GP', quote_date: '2026-12-01' } as unknown as SentQuotationRow
    const quoteSent = inquiry({ workflow_stage: 'quotation-sent' })
    expect(build({ inquiries: [quoteSent] }).map(i => i.actionKind)).toEqual(['send-to-customer'])
    expect(build({ inquiries: [quoteSent], sentQuotations: [sent] }).map(i => i.actionKind)).toEqual(['customer-response'])
  })
})

describe('buildPendingItems: quotations', () => {
  const sentRow = (quote_id: number, option_id: number | null) => ({
    quote_id, inq_id: 1, option_id, rate_id: 11, amt: 100, final_amt: 120, option_currency: 'USD', vessel: null, voyage: null,
    remark: null, margin: 20, is_percentage: false, rate_type: 'tariff', schedule_id: 3, vessel_name: 'MSC A',
    voyage_number: 'V1', vessel_etd: '2026-12-10', lin_id: 4, client_name: 'X', origin: 'LKCMB', destination: 'NLRTM',
    qty: 1, container_type: '20GP', quote_date: '2026-12-01',
  }) as unknown as SentQuotationRow

  it('passes the schedule and rate fields of each sent option to the customer-response item', () => {
    const [item] = build({ inquiries: [inquiry({ workflow_stage: 'customer-response' })], sentQuotations: [sentRow(5, 9)] })
    expect(item.actionKind).toBe('customer-response')
    expect(item.subtitle).toContain('2× 20GP, 1× 40HC')
    expect(item.sourceData.sentOptions).toEqual([expect.objectContaining({
      option_id: 9, rate_type: 'tariff', schedule_id: 3, vessel_name: 'MSC A', voyage_number: 'V1', vessel_etd: '2026-12-10', lin_id: 4,
    })])
    expect(item.sourceData.sentOptions[0]).not.toHaveProperty('client_name')
  })

  it('shows one customer-response item per inquiry when two sent quotations exist for it', () => {
    const items = build({ inquiries: [inquiry({ workflow_stage: 'customer-response' })], sentQuotations: [sentRow(5, 9), sentRow(6, 10)] })
    expect(items).toHaveLength(1)
    expect(items[0].sourceData.quoteId).toBe(5)
  })

  it('shows one booking-request item per inquiry when the backend returns several accepted rows', () => {
    const aq = (quote_id: number) => ({ quote_id, inq_id: 1, cli_id: 2, client_name: 'X', origin: 'LKCMB', destination: 'NLRTM', qty: 1, container_type: '20GP', delivery_type: 'port-to-port' }) as unknown as AcceptedQuotationRow
    const items = build({ inquiries: [inquiry({ workflow_stage: 'booking-request' })], acceptedQuotations: [aq(5), aq(6)] })
    expect(items).toHaveLength(1)
    expect(items[0].actionKind).toBe('booking-request')
    expect(items[0].sourceData.acceptedQuotation.quote_id).toBe(5)
    expect(items[0].title).toBe('Create booking for X · 2× 20GP, 1× 40HC')
  })

  it('labels an accepted quotation from its own row when the inquiry is not loaded', () => {
    const aq = { quote_id: 5, inq_id: 99, cli_id: 2, client_name: 'X', origin: 'LKCMB', destination: 'NLRTM', qty: 2, container_type: '40HC', delivery_type: null } as unknown as AcceptedQuotationRow
    const [item] = build({ acceptedQuotations: [aq] })
    expect(item.refId).toBe('INQ-99')
    expect(item.title).toBe('Create booking for X · 2x 40HC')
  })
})

describe('buildPendingItems: KYC queue', () => {
  const client = (cli_id: number) => ({ cli_id, name: `Client ${cli_id}`, addr_city: 'Colombo', addr_country: 'LK' }) as unknown as KycPendingClient
  const request = (cli_id: number, kyc_stage: string) => ({ kyc_id: cli_id * 10, cli_id, kyc_stage }) as unknown as KycRequestRecord

  it('leaves out clients whose KYC request is past kyc_uninitiated, and lists each client once', () => {
    const items = build({
      kycPendingClients: [client(1), client(2), client(2), client(3), client(4)],
      kycRequests: [request(1, 'kyc_pending'), request(3, 'kyc_completed'), request(4, 'kyc_uninitiated')],
    })
    expect(items.map(i => i.refId)).toEqual(['KYC-2', 'KYC-4'])
  })

  it('keys Finance review items by client when the backend sends no kyc_id, so each client keeps its item', () => {
    const noId = (cli_id: number) => ({ ...request(cli_id, 'kyc_pending'), kyc_id: null }) as KycRequestRecord
    const items = build({ activeRole: 'Finance', kycRequests: [noId(24), noId(25), request(26, 'documents_submitted')] })
    expect(items.map(i => i.refId).sort()).toEqual(['KYC-CLI-24', 'KYC-CLI-25', 'KYC-REQ-260'])
  })
})

describe('buildPendingItems: bookings', () => {
  const queueRow = (over: Partial<PendingConfirmationBooking> = {}): PendingConfirmationBooking => ({
    booking_id: 7, inq_id: 40, cli_id: 3, client_name: 'TEST-AUDIT-FIX Client (delete me)', lin_id: 1,
    origin: 'LKCMB', destination: 'DEHAM', vessel: 'MSC GULSUN', voyage: 'FA248W', vessel_etd: '2026-12-20',
    status: 'request_booking_success', stage: 'booking_request', inttra_reference_number: '2005123456',
    containers: [{ cont_id: 1, inq_id: 40, com_id: 5, container_type: "40'RF", qty: 2, destination: 'DEHAM', zip_code: null, is_fully_loaded: null, free_time: null, temperature: null, address: null }],
    commodities: [{ com_id: 5, inq_id: 40, name: 'Tea', com_type: null, description: null, weight: null, remark: null, hs_code: null }],
    ...over,
  })

  const booking = (id: string, over: Partial<Booking>) => ({
    id, customer_name: 'TEST-AUDIT-FIX Client (delete me)', quantity: 2, container_type: "40'RF", origin: 'LKCMB', destination: 'DEHAM',
    shipping_line: '', vessel_name: 'MSC GULSUN', voyage_number: '', is_urgent: false, procurement_notified: true, created_at: '2026-12-01',
    ...over,
  }) as unknown as Booking

  it('labels a booking with no liner as No liner in the Procurement items', () => {
    const items = build({
      activeRole: 'Procurement',
      bookings: [booking('B-1', { status: 'RA Assigned' })],
      pendingConfirmationBookings: [queueRow({ lin_id: null })],
    })
    expect(items.map(i => i.subtitle)).toEqual([
      "2x 40'RF · No liner · RA# pending",
      "LKCMB → DEHAM · 2x 40'RF (Tea) · No liner · MSC GULSUN / FA248W · INTTRA 2005123456",
    ])
  })

  it('maps the booking statuses to their steps: the bookings list no longer feeds Procurement\'s release-order queue, CS hands it over once received', () => {
    const bookings = [
      booking('B-1', { status: 'Booking Request Successful' }),
      booking('B-2', { status: 'Release Order Received', release_order_attached: true, released_by: null }),
      booking('B-3', { status: 'Release Order Received', release_order_attached: true, released_by: 0 }),
      booking('B-4', { status: 'Booking Request Successful', release_order_attached: true }),
    ]
    // Booking Request Successful alone is not an attach item: the pending-confirmation endpoint drives that queue
    expect(build({ activeRole: 'Procurement', bookings }).map(i => `${i.refId}:${i.actionKind}`)).toEqual([])
    const cs = build({ activeRole: 'CS', bookings }).map(i => `${i.refId}:${i.actionKind}`)
    // released_by 0 is a recorded handoff (== null check), so B-3 has no release item
    expect(cs.filter(k => k.endsWith('release-booking'))).toEqual(['B-2:release-booking'])
    // The cutoff step starts once a release order is received, not at Booking Request Successful
    expect(cs.filter(k => k.endsWith('record-cutoff'))).toEqual(['B-2:record-cutoff', 'B-3:record-cutoff'])
  })

  it('the SI reminder needs a received release order', () => {
    const bookings = [
      booking('B-1', { status: 'Booking Request Successful', bl_cutoff_date: '2026-12-20' }),
      booking('B-2', { status: 'Released', bl_cutoff_date: '2026-12-20' }),
    ]
    expect(build({ activeRole: 'CS', bookings }).filter(i => i.actionKind === 'request-si').map(i => i.refId)).toEqual(['B-2'])
  })
})

describe('buildPendingItems: new workflow stages', () => {
  it('an inquiry past booking-request (e.g. release-order-received) has no generic work item', () => {
    const stages = ['booking-confirmed', 'release-order-received', 'shipping-instructions-generated', 'hbl-drafted', 'mbl-drafted', 'pre-advice-sent', 'pre-alert-sent']
    const items = build({ inquiries: stages.map((workflow_stage, i) => inquiry({ id: `INQ-${i}`, inq_id: i + 1, workflow_stage } as Partial<Inquiry>)) })
    expect(items).toEqual([])
  })
})

describe('buildPendingItems: the pending-confirmation release-order queue', () => {
  const row = (over: Partial<PendingConfirmationBooking> = {}): PendingConfirmationBooking => ({
    booking_id: 7, inq_id: 40, cli_id: 3, client_name: 'TEST-AUDIT-FIX Client (delete me)', lin_id: 1,
    origin: 'LKCMB', destination: 'DEHAM', vessel: 'MSC GULSUN', voyage: 'FA248W', vessel_etd: '2026-12-20',
    status: 'request_booking_success', stage: 'booking_request', inttra_reference_number: null,
    containers: [
      { cont_id: 1, inq_id: 40, com_id: 5, container_type: '20GP', qty: 2, destination: 'DEHAM', zip_code: null, is_fully_loaded: null, free_time: null, temperature: null, address: null },
      { cont_id: 2, inq_id: 40, com_id: null, container_type: '40HC', qty: 1, destination: 'DEHAM', zip_code: null, is_fully_loaded: null, free_time: null, temperature: null, address: null },
    ],
    commodities: [{ com_id: 5, inq_id: 40, name: 'Tea', com_type: null, description: null, weight: null, remark: null, hs_code: null }],
    ...over,
  })
  const liners = [{ lin_id: 1, name: 'MSC' }] as LinerRecord[]

  it('lists each queue row as an Attach Release Order item for Procurement and Admin, with a booking built from the row', () => {
    for (const activeRole of ['Procurement', 'Admin'] as const) {
      const items = build({ activeRole, pendingConfirmationBookings: [row()], linerList: liners })
      expect(items).toHaveLength(1)
      expect(items[0]).toMatchObject({
        refId: 'BKG-7', actionKind: 'attach-release-order', actionLabel: 'Attach Release Order',
        title: 'Attach release order - TEST-AUDIT-FIX Client (delete me)',
        subtitle: 'LKCMB → DEHAM · 2x 20GP (Tea), 1x 40HC · MSC · MSC GULSUN / FA248W',
      })
      expect(items[0].sourceData.booking).toMatchObject({
        id: 'BKG-7', booking_id: 7, inq_id: 40, cli_id: 3, lin_id: 1, shipping_line: 'MSC', container_type: '20GP', quantity: 3,
        vessel_name: 'MSC GULSUN', voyage_number: 'FA248W', vessel_etd: '2026-12-20', status: 'Booking Request Successful', release_order_attached: false,
      })
    }
  })

  it('keeps the known booking\'s other fields, and shows an unknown liner by its id', () => {
    const known = { id: 'BKG-7', booking_id: 7, quote_id: 'Q-1', notes: 'urgent pickup', bl_type: 'OBL' } as unknown as Booking
    const items = build({ activeRole: 'Procurement', bookings: [known], pendingConfirmationBookings: [row({ lin_id: 9 })], linerList: liners })
    expect(items[0].sourceData.booking).toMatchObject({ quote_id: 'Q-1', notes: 'urgent pickup', bl_type: 'OBL', shipping_line: 'Liner #9' })
  })

  it('is not shown to CS or Sales, and skips rows not at request_booking_success / booking_request', () => {
    expect(build({ activeRole: 'CS', pendingConfirmationBookings: [row()] })).toEqual([])
    expect(build({ activeRole: 'Sales', pendingConfirmationBookings: [row()] })).toEqual([])
    const off = [row({ status: 'other' as 'request_booking_success' }), row({ stage: 'other' as 'booking_request' })]
    expect(build({ activeRole: 'Procurement', pendingConfirmationBookings: off })).toEqual([])
  })
})
