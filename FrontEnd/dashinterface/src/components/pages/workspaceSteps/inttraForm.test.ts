import { describe, expect, it, vi } from 'vitest'
import type { Booking, Inquiry, LinerRecord } from '../../../types'
import {
  INTTRA_CLS_COMPANY, INTTRA_LEGS, INTTRA_PARTIES, addInttraRow, buildInttraPrefill, findBookingLiner, inttraCharges,
  inttraMissingFields, removeInttraRow, setInttraPartyCarrier, setInttraPartyRole,
} from './inttraForm'
import { parseBackendErrors } from './inttraValidation'

// A mutable form: get reads the current values, set writes them (like setInttraField's functional update).
function form(initial: Record<string, string> = {}) {
  const values: Record<string, string> = { ...initial }
  return { values, get: (k: string) => values[k] ?? '', set: (k: string, v: string) => { values[k] = v } }
}

const booking = (over: Partial<Booking> = {}): Booking => ({
  id: 'BKG-1', quote_id: '', customer_name: 'TEST-AUDIT-FIX (delete me)', origin: 'LKCMB', destination: 'NLRTM',
  shipping_line: 'Maersk', vessel_name: 'A VERY LONG VESSEL NAME THAT GOES PAST THIRTY FIVE CHARACTERS', voyage_number: 'V001',
  container_type: "40'HC", quantity: 2, status: 'RA Assigned', is_urgent: false, booked_by: 1, confirmed_by: null,
  released_by: null, created_at: '', confirmed_at: null, released_at: null, procurement_notified: false, notes: '',
  ...over,
} as Booking)

describe('buildInttraPrefill', () => {
  const inq = { inq_id: 7, incoterm: 'FOB', is_fcl: true, cargo_weight: 15000, cargo_ready_date: '2026-12-20', containers: [{ commodityName: 'Tea', hs_code: '0902' }] } as unknown as Inquiry
  const liner = { lin_id: 1, name: 'Maersk', scac: 'MAEU' } as LinerRecord

  it('maps the booking, inquiry and liner into the form', () => {
    const f = buildInttraPrefill(booking({ delivery_type: 'door-to-door', contract_no: 'C-1', vessel_etd: '2026-12-10' }), inq, liner, 'Tester')
    expect(f.contactName).toBe('Tester')
    expect(f.moveType).toBe('DoorToDoor')
    expect(f.eq_0_haulage).toBe('CarrierCarrier')
    expect(f.eq_0_sizeCode).toBe('45G1')
    expect(f.eq_0_count).toBe('2')
    expect(f.incoterm).toBe('FOB')
    expect(f.serviceType).toBe('FCL')
    expect(f.earliestDepartureDate).toBe('2026-12-10')
    expect(f.ref_0_value).toBe('C-1')
    expect(f.pkg_0_goodsDesc).toBe('Tea')
    expect(f.pkg_0_hsCode).toBe('0902')
    expect(f.pkg_0_weight).toBe('15000')
    expect(f.leg_0_scac).toBe('MAEU')
    expect(f.leg_0_vessel).toHaveLength(35)
    expect(f.party_0_name).toBe('Maersk')
    expect(f.party_2_name).toBe('TEST-AUDIT-FIX (delete me)')
    expect(f.party_2_charge_0_type).toBe('OceanFreight')
    expect(f.cargoControlledEnvironment).toBe('false')
  })

  it('falls back to port-to-port, a 20GP, the RA number and the cargo ready date; flags reefers', () => {
    const f = buildInttraPrefill(booking({ container_type: '40 REEFER', ra_number: 'RA-9' }), { ...inq, is_fcl: false }, undefined, 'Tester')
    expect(f.moveType).toBe('PortToPort')
    expect(f.eq_0_haulage).toBe('MerchantMerchant')
    expect(f.eq_0_sizeCode).toBe('42R1')
    expect(f.cargoControlledEnvironment).toBe('true')
    expect(f.serviceType).toBe('LCL')
    expect(f.ref_0_value).toBe('RA-9')
    expect(f.earliestDepartureDate).toBe('2026-12-20')
    expect(f.leg_0_scac).toBe('')
    expect(buildInttraPrefill(booking({ container_type: 'odd' }), undefined, undefined, 'x').eq_0_sizeCode).toBe('22G1')
  })

  it('reads our company (Booker and Forwarder) from the build env (VITE_INTTRA_FORWARDER_NAME / _COMPANY_ID)', async () => {
    vi.stubEnv('VITE_INTTRA_FORWARDER_NAME', 'TEST-AUDIT-FIX Forwarder')
    vi.stubEnv('VITE_INTTRA_FORWARDER_COMPANY_ID', '000001')
    vi.resetModules()
    try {
      const fresh = await import('./inttraForm')
      expect(fresh.INTTRA_CLS_COMPANY).toEqual({ name: 'TEST-AUDIT-FIX Forwarder', companyId: '000001' })
    } finally {
      vi.unstubAllEnvs()
    }
  })

  it('fills the Booker and Forwarder parties with our company', () => {
    const f = buildInttraPrefill(booking(), inq, liner, 'Tester')
    expect(f).toMatchObject({ party_1_role: 'Booker', party_1_name: INTTRA_CLS_COMPANY.name, party_1_inttraId: INTTRA_CLS_COMPANY.companyId })
    expect(f).toMatchObject({ party_4_role: 'Forwarder', party_4_name: INTTRA_CLS_COMPANY.name, party_4_inttraId: INTTRA_CLS_COMPANY.companyId })
  })

  it('pre-fills multiple equipment rows from inquiry containers', () => {
    const multiInq = {
      ...inq,
      containers: [
        { containerType: '20GP', quantity: 3, weight: 10000, commodityType: 'General', commodityName: 'Tea', destination: '', isFcl: true, zipCode: '', doorAgents: [], freeTime: '' },
        { containerType: '40RF', quantity: 1, weight: 5000, commodityType: 'Perishables', commodityName: 'Fish', destination: '', isFcl: true, zipCode: '', doorAgents: [], freeTime: '', temperature: -18 },
      ],
    } as unknown as Inquiry
    const f = buildInttraPrefill(booking(), multiInq, liner, 'Tester')
    expect(f.eqCount).toBe('2')
    expect(f.eq_0_count).toBe('3')
    expect(f.eq_0_sizeCode).toBe('22G1')
    expect(f.eq_0_reeferTemp).toBe('')
    expect(f.eq_1_count).toBe('1')
    expect(f.eq_1_sizeCode).toBe('42R1')
    expect(f.eq_1_reeferTemp).toBe('-18')
    expect(f.cargoControlledEnvironment).toBe('true')
  })

  it("takes the carrier by the booking's lin_id before its name, with the SCAC trimmed and upper-case on the alias and the leg", () => {
    const liners = [liner, { lin_id: 2, name: 'MSC', scac: ' mscu ' } as LinerRecord]
    const byId = findBookingLiner(booking({ lin_id: 2, shipping_line: 'Maersk' }), liners)
    expect(byId?.name).toBe('MSC')
    expect(findBookingLiner(booking({ shipping_line: 'maersk' }), liners)?.lin_id).toBe(1)
    const f = buildInttraPrefill(booking({ lin_id: 2, shipping_line: 'Maersk' }), inq, byId, 'Tester')
    expect(f).toMatchObject({ party_0_role: 'Carrier', party_0_name: 'MSC', party_0_alias: 'MSCU', leg_0_scac: 'MSCU' })
    // No liner found: the booking's shipping line, no alias
    expect(buildInttraPrefill(booking({ shipping_line: 'Unknown Line' }), inq, undefined, 'Tester'))
      .toMatchObject({ party_0_name: 'Unknown Line', party_0_alias: '', leg_0_scac: '' })
  })
})

describe('INTTRA party pickers', () => {
  it('picking the Forwarder or Booker role fills our company name and INTTRA company ID; other roles change only the role', () => {
    const fm = form({ party_3_name: 'Someone' })
    setInttraPartyRole(fm.set, 3, 'Consignee')
    expect(fm.values).toEqual({ party_3_name: 'Someone', party_3_role: 'Consignee' })
    setInttraPartyRole(fm.set, 3, 'Forwarder')
    expect(fm.values).toMatchObject({ party_3_role: 'Forwarder', party_3_name: INTTRA_CLS_COMPANY.name, party_3_inttraId: INTTRA_CLS_COMPANY.companyId })
    const booker = form({ party_1_name: 'Someone' })
    setInttraPartyRole(booker.set, 1, 'Booker')
    expect(booker.values).toEqual({ party_1_role: 'Booker', party_1_name: INTTRA_CLS_COMPANY.name, party_1_inttraId: INTTRA_CLS_COMPANY.companyId })
  })

  it('picking a carrier sets its name, its SCAC as alias and on the first main-carriage leg only', () => {
    const fm = form({ legCount: '3', leg_0_stage: 'PreCarriage', leg_1_stage: 'MainCarriage', leg_2_stage: 'MainCarriage', leg_2_scac: 'OLD' })
    setInttraPartyCarrier(fm.get, fm.set, 0, { lin_id: 2, name: 'MSC', scac: 'mscu ' } as LinerRecord)
    expect(fm.values).toMatchObject({ party_0_name: 'MSC', party_0_alias: 'MSCU', leg_1_scac: 'MSCU', leg_2_scac: 'OLD' })
    expect(fm.values.leg_0_scac).toBeUndefined()
    setInttraPartyCarrier(fm.get, fm.set, 0, undefined)
    expect(fm.values).toMatchObject({ party_0_name: '', party_0_alias: '', leg_1_scac: '' })
  })
})

describe('inttraMissingFields', () => {
  it('lists every required field of an empty form', () => {
    expect(inttraMissingFields(() => '')).toEqual([
      'Contact Name', 'Contact Email or Phone', 'Move Type', 'Place of Receipt', 'Place of Delivery', 'Carrier party',
      'Booker party', 'INTTRA Company ID on Shipper or Forwarder', 'At least one Reference',
      'Package Details (description, HS code, weight)', 'Equipment (count, size, haulage)', 'Transport Leg (carrier SCAC)',
    ])
  })

  it('a prefilled form still needs the contact email or phone and the SCAC (the forwarder brings its INTTRA company ID)', () => {
    const f = buildInttraPrefill(booking({ contract_no: 'C-1', commodity: 'Tea', hs_code: '0902' }), { cargo_weight: 100 } as Inquiry, undefined, 'Tester')
    expect(inttraMissingFields(k => f[k] ?? '')).toEqual([
      'Contact Email or Phone', 'Transport Leg (carrier SCAC)',
    ])
    // Without the env value the Shipper or Forwarder company ID is missing again
    expect(inttraMissingFields(k => (k === 'party_4_inttraId' ? '' : f[k] ?? ''))).toContain('INTTRA Company ID on Shipper or Forwarder')
    const done: Record<string, string> = { ...f, contactPhone: '+94', leg_0_scac: 'MAEU' }
    expect(inttraMissingFields(k => done[k] ?? '')).toEqual([])
  })
})

describe('INTTRA repeating lists', () => {
  it('adding a leg appends a row with the default values', () => {
    const f = form({ legCount: '1', leg_0_stage: 'PreCarriage' })
    addInttraRow(f.get, f.set, INTTRA_LEGS)
    expect(f.values.legCount).toBe('2')
    expect(f.values.leg_1_stage).toBe('MainCarriage')
    expect(f.values.leg_1_mode).toBe('MaritimeTransport')
    expect(f.values.leg_0_stage).toBe('PreCarriage')
  })

  it('removing a row moves the later rows up and lowers the count', () => {
    const f = form({ legCount: '3', leg_0_scac: 'A', leg_1_scac: 'B', leg_2_scac: 'C' })
    removeInttraRow(f.get, f.set, INTTRA_LEGS, 0)
    expect(f.values.legCount).toBe('2')
    expect([f.values.leg_0_scac, f.values.leg_1_scac]).toEqual(['B', 'C'])
  })

  it('a party moves up with its charges, payment location included', () => {
    const f = form({
      partyCount: '2', party_0_role: 'Carrier', party_0_chargeCount: '0',
      party_1_role: 'Shipper', party_1_chargeCount: '1',
      party_1_charge_0_type: 'OriginHaulage', party_1_charge_0_term: 'Collect', party_1_charge_0_locOverride: 'LKCMB',
    })
    removeInttraRow(f.get, f.set, INTTRA_PARTIES, 0)
    expect(f.values.partyCount).toBe('1')
    expect(f.values.party_0_role).toBe('Shipper')
    expect(f.values.party_0_chargeCount).toBe('1')
    expect(f.values.party_0_charge_0_type).toBe('OriginHaulage')
    expect(f.values.party_0_charge_0_term).toBe('Collect')
    expect(f.values.party_0_charge_0_locOverride).toBe('LKCMB')
  })

  it("a party's charges add and remove under that party", () => {
    const f = form({ party_1_chargeCount: '0' })
    addInttraRow(f.get, f.set, inttraCharges(1))
    expect(f.values).toMatchObject({ party_1_chargeCount: '1', party_1_charge_0_type: 'OceanFreight', party_1_charge_0_term: 'Prepaid', party_1_charge_0_locOverride: '' })
    removeInttraRow(f.get, f.set, inttraCharges(1), 0)
    expect(f.values.party_1_chargeCount).toBe('0')
  })
})

describe('parseBackendErrors separator', () => {
  it('reads the JSON after " - ", the separator the submit handler writes', () => {
    const issues = parseBackendErrors('POST validate failed: 422 - {"detail":{"issues":[{"severity":"error","code":"X","field":"moveType","message":"Bad move","source":"INTTRA_GUIDE"}]}}')
    expect(issues).toEqual([{ severity: 'error', code: 'X', field: 'moveType', message: 'Bad move', source: 'INTTRA_GUIDE' }])
  })

  it('readable API error text with a hyphen is not JSON and gives null', () => {
    expect(parseBackendErrors('Validation error - parties.1.partyName1: Field required')).toBeNull()
  })
})
