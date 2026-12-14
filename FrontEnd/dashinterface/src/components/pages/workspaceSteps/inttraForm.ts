/**
 * INTTRA booking form model: the flat form state (`inttraField(key)`) is turned into the
 * request payload, pre-filled from a booking, checked for missing required fields, and its
 * repeating lists (legs, parties, charges, references, packages, equipment) are edited here.
 * Pure functions. No React.
 */

import type { Booking, ContainerLine, Inquiry, LinerRecord } from '../../../types'
import { EXPECTED_HAULAGE, expectedPaymentUnloc, routeFromForm, formatTemperature } from './inttraValidation'

type FormGet = (key: string) => string
type FormSet = (key: string, value: string) => void

// ---------------------------------------------------------------------------
// INTTRA payload builder - shared by the submit handler and the validation call
// ---------------------------------------------------------------------------

export function buildInttraPayload(
  inttraField: FormGet,
): Record<string, unknown> {
  // ── Contact ──
  const txContact: Record<string, unknown> = {
    name: inttraField('contactName'),
    contactType: inttraField('contactType') || 'InformationContact',
    emails: inttraField('contactEmail') ? [inttraField('contactEmail')] : null,
    phones: inttraField('contactPhone') ? [inttraField('contactPhone')] : null,
  }

  // ── Transaction locations with optional date ──
  const dateType = inttraField('locationDateType') || 'EarliestDepartureDate'
  const dateFmt = inttraField('locationDateFormat') || 'CCYYMMDDHHMM'
  const fmtLen: Record<string, number> = { CCYYMMDDHHMMSS: 14, CCYYMMDDHHMM: 12, YYMMDDHHMM: 10, CCYYMMDD: 8 }
  const dateRaw = inttraField('earliestDepartureDate').replace(/[-T:]/g, '').slice(0, fmtLen[dateFmt] ?? 12)
  const dateOnReceipt = ['EarliestDepartureDate', 'EstimatedDepartureDate', 'ClosingDate', 'AMSFilingDueDate'].includes(dateType)
  const locationDate = dateRaw ? [{ dateValue: dateRaw, dateFormat: dateFmt, type: dateType }] : undefined
  const txLocations: Record<string, unknown>[] = [
    {
      identifierValue: inttraField('placeOfReceipt'),
      identifierType: inttraField('receiptIdentifierType') || 'UNLOC',
      locationType: 'PlaceOfReceipt',
      ...(dateOnReceipt && locationDate ? { locationDates: locationDate } : {}),
    },
    {
      identifierValue: inttraField('placeOfDelivery'),
      identifierType: inttraField('deliveryIdentifierType') || 'UNLOC',
      locationType: 'PlaceOfDelivery',
      ...(!dateOnReceipt && locationDate ? { locationDates: locationDate } : {}),
    },
  ]

  // ── References ──
  const refCount = parseInt(inttraField('refCount')) || 0
  const refs: Record<string, unknown>[] = []
  for (let ri = 0; ri < refCount; ri++) {
    const rType = inttraField(`ref_${ri}_type`)
    const rVal = inttraField(`ref_${ri}_value`)
    if (rType && rVal) refs.push({ referenceType: rType, referenceValue: rVal })
  }

  // ── Parties (with per-party charges) ──
  const partyCount = parseInt(inttraField('partyCount')) || 0
  const parties: Record<string, unknown>[] = []
  for (let pi = 0; pi < partyCount; pi++) {
    const pRole = inttraField(`party_${pi}_role`)
    const pName = inttraField(`party_${pi}_name`)
    const pAlias = inttraField(`party_${pi}_alias`)
    const pInttraId = inttraField(`party_${pi}_inttraId`)
    if (!pRole || (!pName && !pAlias && !pInttraId)) continue
    const party: Record<string, unknown> = { partyRole: pRole, partyName1: pName || '' }
    if (pAlias) party.partyAlias = pAlias
    if (pInttraId) party.partyINTTRACompanyId = pInttraId
    const pAddr = inttraField(`party_${pi}_address`)
    const pCity = inttraField(`party_${pi}_city`)
    const pCountry = inttraField(`party_${pi}_country`)
    if (pAddr || pCity || pCountry) {
      party.address = {
        ...(pAddr ? { unstructuredAddress01: pAddr } : {}),
        ...(pCity ? { city: pCity } : {}),
        ...(pCountry ? { country: { countryCodeType: 'ISO', countryCodeValue: pCountry } } : {}),
      }
    }
    const chCount = parseInt(inttraField(`party_${pi}_chargeCount`)) || 0
    if (chCount > 0) {
      const charges: Record<string, unknown>[] = []
      for (let ci = 0; ci < chCount; ci++) {
        const cType = inttraField(`party_${pi}_charge_${ci}_type`)
        const cTerm = inttraField(`party_${pi}_charge_${ci}_term`)
        if (cType && cTerm) {
          const charge: Record<string, unknown> = { chargeType: cType, paymentTerm: cTerm }
          const locOverride = inttraField(`party_${pi}_charge_${ci}_locOverride`)
          const payLoc = locOverride || expectedPaymentUnloc(cType, cTerm, routeFromForm(inttraField))
          if (payLoc) charge.chargeLocation = { identifierValue: payLoc, identifierType: 'UNLOC', locationType: 'PlaceOfPayment' }
          charges.push(charge)
        }
      }
      if (charges.length) party.charges = charges
    }
    parties.push(party)
  }

  // ── Package details ──
  const pkgCount = parseInt(inttraField('pkgCount')) || 0
  const packageDetails: Record<string, unknown>[] = []
  for (let ki = 0; ki < pkgCount; ki++) {
    const weightVal = inttraField(`pkg_${ki}_weight`)
    const pkg: Record<string, unknown> = {
      lineNumber: ki + 1,
      goodsDescription: inttraField(`pkg_${ki}_goodsDesc`),
      goodsClassificationValue: inttraField(`pkg_${ki}_hsCode`) || undefined,
      goodsClassificationType: inttraField(`pkg_${ki}_classType`) || 'WCO',
      goodsGrossWeight: { weightValue: weightVal || '0', weightType: inttraField(`pkg_${ki}_weightUnit`) || 'KGM' },
    }
    if (inttraField(`pkg_${ki}_pkgCount`)) pkg.count = parseInt(inttraField(`pkg_${ki}_pkgCount`)) || null
    if (inttraField(`pkg_${ki}_pkgCode`)) { pkg.typeCode = 'EDI'; pkg.typeValue = inttraField(`pkg_${ki}_pkgCode`) }
    if (inttraField(`pkg_${ki}_pkgDesc`)) pkg.typeDescription = inttraField(`pkg_${ki}_pkgDesc`)
    if (inttraField(`pkg_${ki}_volume`)) pkg.goodsGrossVolume = { volumeValue: inttraField(`pkg_${ki}_volume`), volumeType: inttraField(`pkg_${ki}_volumeUnit`) || 'MTQ' }
    packageDetails.push(pkg)
  }

  // ── Equipments ──
  const moveType = inttraField('moveType')
  const needShipFrom = moveType === 'DoorToPort' || moveType === 'DoorToDoor'
  const needShipTo = moveType === 'PortToDoor' || moveType === 'DoorToDoor'

  // Build a party object by role for haulage points (door movements)
  function findPartyByRole(role: string): Record<string, unknown> | null {
    for (let pi = 0; pi < partyCount; pi++) {
      if (inttraField(`party_${pi}_role`) === role) {
        const p: Record<string, unknown> = { partyRole: role, partyName1: inttraField(`party_${pi}_name`) || '' }
        const addr = inttraField(`party_${pi}_address`)
        const city = inttraField(`party_${pi}_city`)
        const country = inttraField(`party_${pi}_country`)
        if (addr || city || country) {
          p.address = {
            ...(addr ? { unstructuredAddress01: addr } : {}),
            ...(city ? { city } : {}),
            ...(country ? { country: { countryCodeType: 'ISO', countryCodeValue: country } } : {}),
          }
        }
        return p
      }
    }
    return null
  }

  const eqCount = parseInt(inttraField('eqCount')) || 0
  const equipments: Record<string, unknown>[] = []
  for (let ei = 0; ei < eqCount; ei++) {
    const eSvcType = inttraField(`eq_${ei}_svcType`) || (inttraField('serviceType') === 'FCL' ? 'FCLFCL' : null)

    // Build haulage with optional points for door movements
    const haulageObj: Record<string, unknown> = { arrangement: inttraField(`eq_${ei}_haulage`) }
    const haulagePoints: Record<string, unknown>[] = []
    if (needShipFrom) {
      const shipFrom = findPartyByRole('ShipFrom')
      if (shipFrom) haulagePoints.push({ haulageParty: shipFrom })
    }
    if (needShipTo) {
      const shipTo = findPartyByRole('ShipTo')
      if (shipTo) haulagePoints.push({ haulageParty: shipTo })
    }
    if (haulagePoints.length) haulageObj.points = haulagePoints

    const eq: Record<string, unknown> = {
      count: parseInt(inttraField(`eq_${ei}_count`)) || 1,
      equipmentSizeCode: { sizeCodeType: 'ISO', sizeCodeValue: inttraField(`eq_${ei}_sizeCode`) },
      ...(eSvcType ? { serviceType: eSvcType } : {}),
      haulage: haulageObj,
    }
    if (inttraField(`eq_${ei}_supplier`)) eq.supplierType = inttraField(`eq_${ei}_supplier`)
    if (inttraField(`eq_${ei}_reeferTemp`)) {
      eq.temperature = { value: formatTemperature(inttraField(`eq_${ei}_reeferTemp`)), type: inttraField(`eq_${ei}_reeferUnit`) || 'CEL' }
    }
    if (inttraField(`eq_${ei}_comments`)) eq.comments = inttraField(`eq_${ei}_comments`)
    equipments.push(eq)
  }

  // ── Transport legs ──
  const legCount = parseInt(inttraField('legCount')) || 0
  const transportLegs: Record<string, unknown>[] = []
  for (let li = 0; li < legCount; li++) {
    const scac = inttraField(`leg_${li}_scac`)
    transportLegs.push({
      stage: inttraField(`leg_${li}_stage`) || 'MainCarriage',
      sequenceNumber: String(li + 1),
      ...(scac ? { carrierScac: scac } : {}),
      vesselName: inttraField(`leg_${li}_vessel`).slice(0, 35) || undefined,
      conveyanceNumber: inttraField(`leg_${li}_voyage`).slice(0, 17) || undefined,
      mode: inttraField(`leg_${li}_mode`) || 'MaritimeTransport',
      means: inttraField(`leg_${li}_means`) || 'OceanVessel',
      startLocation: { identifierValue: inttraField(`leg_${li}_startLoc`) || inttraField('placeOfReceipt'), identifierType: inttraField('receiptIdentifierType') || 'UNLOC', locationType: 'PlaceOfLoad' },
      endLocation: { identifierValue: inttraField(`leg_${li}_endLoc`) || inttraField('placeOfDelivery'), identifierType: inttraField('deliveryIdentifierType') || 'UNLOC', locationType: 'PlaceOfDischarge' },
    })
  }

  // ── Assemble top-level payload ──
  return {
    bookingState: 'REQUEST',
    transactionContact: txContact,
    moveType: inttraField('moveType'),
    ...(inttraField('serviceType') ? { serviceType: inttraField('serviceType') } : {}),
    ...(inttraField('shipmentId') ? { shipmentId: inttraField('shipmentId') } : {}),
    cargoHazardousIndicator: inttraField('cargoHazardous') === 'true',
    cargoControlledEnvironmentIndicator: inttraField('cargoControlledEnvironment') === 'true',
    cargoEnvironmentalPollutantIndicator: inttraField('cargoEnvironmentalPollutant') === 'true',
    cargoOutofGaugeIndicator: inttraField('cargoOutOfGauge') === 'true',
    transactionLocations: txLocations,
    references: refs,
    parties,
    transportLegs,
    packageDetails,
    equipments,
    ...(inttraField('generalComments') ? { generalComments: inttraField('generalComments') } : {}),
    ...(inttraField('perContainerReleaseFlag') === 'true' ? { perContainerReleaseFlag: true } : {}),
    ...(inttraField('notifyMe') === 'true' ? { notifyMe: true } : {}),
  }
}

// ---------------------------------------------------------------------------
// Pre-fill from the booking and its inquiry (Booking step, "INTTRA Booking" tab)
// ---------------------------------------------------------------------------

const MOVE_TYPE_BY_DELIVERY: Record<string, string> = {
  'port-to-port': 'PortToPort', 'door-to-door': 'DoorToDoor',
  'port-to-door': 'PortToDoor', 'door-to-port': 'DoorToPort',
}

const ISO_SIZE_BY_CONTAINER: Record<string, string> = {
  "20'GP": '22G1', "40'GP": '42G1', "40'HC": '45G1',
  "20'RF": '22R1', "40'RF": '42R1', "20'OT": '22U1', "40'OT": '42U1',
  "20'FR": '22P1', "40'FR": '42P1', "45'HC": '45G1',
  '20 GP': '22G1', '40 GP': '42G1', '40 HC': '45G1',
  '20 REEFER': '22R1', '40 REEFER': '42R1',
  '20 OPEN TOP': '22U1', '40 OPEN TOP': '42U1',
  '20 FLAT RACK': '22P1', '40 FLAT RACK': '42P1',
  // ContainerType enum values (used by inquiry ContainerLine)
  '20GP': '22G1', '40GP': '42G1', '40HC': '45G1',
  '20RF': '22R1', '40RF': '42R1', '20OT': '22U1', '40OT': '42U1',
  '20FR': '22P1', '40FR': '42P1',
}

/** Our company (CL Synergy) as the Booker and Forwarder party on INTTRA bookings, from the build env (FrontEnd/dashinterface/.env). Blank when unset. */
export const INTTRA_CLS_COMPANY: { name: string; companyId: string } = {
  name: import.meta.env.VITE_INTTRA_FORWARDER_NAME ?? '',
  companyId: import.meta.env.VITE_INTTRA_FORWARDER_COMPANY_ID ?? '',
}

/** The booking's carrier: by lin_id, else by shipping line name. */
export function findBookingLiner(bkg: Booking, liners: LinerRecord[]): LinerRecord | undefined {
  return liners.find(l => l.lin_id === bkg.lin_id)
    ?? liners.find(l => l.name.toLowerCase() === bkg.shipping_line.toLowerCase())
}

/** Build equipment entries: one per inquiry container line, or fall back to booking's single type. */
function buildEquipmentEntries(
  containers: ContainerLine[] | null,
  bkg: Booking,
  moveType: string,
): Record<string, string> {
  const haulage = EXPECTED_HAULAGE[moveType] || 'MerchantMerchant'
  const entries: Record<string, string> = {}
  if (containers) {
    entries.eqCount = String(containers.length)
    for (let i = 0; i < containers.length; i++) {
      const cl = containers[i]
      entries[`eq_${i}_count`] = String(cl.quantity || 1)
      entries[`eq_${i}_sizeCode`] = ISO_SIZE_BY_CONTAINER[cl.containerType] || '22G1'
      entries[`eq_${i}_haulage`] = haulage
      entries[`eq_${i}_supplier`] = 'CarrierSupplied'
      entries[`eq_${i}_svcType`] = ''
      entries[`eq_${i}_reeferTemp`] = cl.temperature != null ? String(cl.temperature) : ''
      entries[`eq_${i}_reeferUnit`] = 'CEL'
      entries[`eq_${i}_comments`] = ''
    }
  } else {
    entries.eqCount = '1'
    entries.eq_0_count = String(bkg.quantity || 1)
    entries.eq_0_sizeCode = ISO_SIZE_BY_CONTAINER[bkg.container_type] || '22G1'
    entries.eq_0_haulage = haulage
    entries.eq_0_supplier = 'CarrierSupplied'
    entries.eq_0_svcType = ''
    entries.eq_0_reeferTemp = bkg.reefer_temp || ''
    entries.eq_0_reeferUnit = 'CEL'
    entries.eq_0_comments = ''
  }
  return entries
}

/** The INTTRA form's starting values for a booking: contact, route, five parties, one reference, package, equipment and leg. */
export function buildInttraPrefill(
  bkg: Booking, inq: Inquiry | undefined, liner: LinerRecord | undefined, contactName: string,
): Record<string, string> {
  const moveType = MOVE_TYPE_BY_DELIVERY[bkg.delivery_type || ''] || 'PortToPort'
  // Use inquiry containers for equipment only when they have containerType (e.g. '20GP', '40RF')
  const containers = inq?.containers?.filter(cl => cl.containerType)
  const hasContainers = containers != null && containers.length > 0
  const isReefer = hasContainers
    ? containers.some(cl => /RF/i.test(cl.containerType))
    : /RF|REEFER/i.test(bkg.container_type || '')
  const carrierScac = liner?.scac?.trim().toUpperCase() ?? ''
  return {
    // Transaction contact
    contactName,
    contactType: 'InformationContact',
    contactEmail: '',
    contactPhone: '',
    // Shipment
    moveType,
    incoterm: inq?.incoterm || '',
    serviceType: inq?.is_fcl !== false ? 'FCL' : 'LCL',
    shipmentId: '',
    // Cargo indicators
    cargoHazardous: 'false',
    cargoControlledEnvironment: isReefer ? 'true' : 'false',
    cargoEnvironmentalPollutant: 'false',
    cargoOutOfGauge: 'false',
    // Locations
    placeOfReceipt: bkg.origin || '',
    receiptIdentifierType: 'UNLOC',
    placeOfDelivery: bkg.destination || '',
    deliveryIdentifierType: 'UNLOC',
    locationDateType: 'EarliestDepartureDate',
    earliestDepartureDate: bkg.vessel_etd || inq?.cargo_ready_date || '',
    locationDateFormat: 'CCYYMMDDHHMM',
    // --- Dynamic Parties (indexed) ---
    partyCount: '5',
    // 0: Carrier
    party_0_role: 'Carrier', party_0_name: liner?.name ?? bkg.shipping_line, party_0_inttraId: '', party_0_alias: carrierScac, party_0_address: '', party_0_city: '', party_0_country: '', party_0_chargeCount: '0',
    // 1: Booker
    party_1_role: 'Booker', party_1_name: INTTRA_CLS_COMPANY.name, party_1_inttraId: INTTRA_CLS_COMPANY.companyId, party_1_alias: '', party_1_address: '', party_1_city: '', party_1_country: '', party_1_chargeCount: '0',
    // 2: Shipper (with freight charge)
    party_2_role: 'Shipper', party_2_name: bkg.customer_name || '', party_2_inttraId: '', party_2_alias: '', party_2_address: '', party_2_city: '', party_2_country: '',
    party_2_chargeCount: '1', party_2_charge_0_type: 'OceanFreight', party_2_charge_0_term: 'Prepaid',
    // 3: Consignee
    party_3_role: 'Consignee', party_3_name: '', party_3_inttraId: '', party_3_alias: '', party_3_address: '', party_3_city: '', party_3_country: '', party_3_chargeCount: '0',
    // 4: Forwarder
    party_4_role: 'Forwarder', party_4_name: INTTRA_CLS_COMPANY.name, party_4_inttraId: INTTRA_CLS_COMPANY.companyId, party_4_alias: '', party_4_address: '', party_4_city: '', party_4_country: '', party_4_chargeCount: '0',
    // --- Dynamic References (indexed) ---
    refCount: '1',
    ref_0_type: 'ContractNumber', ref_0_value: bkg.contract_no || bkg.ra_number || '',
    // --- Dynamic Package Details (indexed) ---
    pkgCount: '1',
    pkg_0_goodsDesc: String(bkg.commodity ?? inq?.containers?.[0]?.commodityName ?? inq?.commodity_type ?? ''),
    pkg_0_hsCode: String(bkg.hs_code ?? inq?.containers?.[0]?.hs_code ?? ''),
    pkg_0_classType: 'WCO',
    pkg_0_weight: inq?.cargo_weight ? String(inq.cargo_weight) : '',
    pkg_0_weightUnit: 'KGM',
    pkg_0_volume: '',
    pkg_0_volumeUnit: 'MTQ',
    pkg_0_pkgCount: '',
    pkg_0_pkgCode: '',
    pkg_0_pkgDesc: '',
    // --- Dynamic Equipment (indexed) --- one row per inquiry container line, or single row from booking
    ...buildEquipmentEntries(hasContainers ? containers : null, bkg, moveType),
    // --- Dynamic Transport Legs (indexed) ---
    legCount: '1',
    leg_0_stage: 'MainCarriage',
    leg_0_scac: carrierScac,
    leg_0_vessel: (bkg.vessel_name || '').slice(0, 35),
    leg_0_voyage: (bkg.voyage_number || '').slice(0, 17),
    leg_0_mode: 'MaritimeTransport',
    leg_0_means: 'OceanVessel',
    // Flags
    perContainerReleaseFlag: 'false',
    // Other
    generalComments: '',
    notifyMe: 'true',
  }
}

/** Sets a party's role. Picking Forwarder or Booker fills in our company name and INTTRA company ID. */
export function setInttraPartyRole(set: FormSet, i: number, role: string) {
  set(`party_${i}_role`, role)
  if (role === 'Forwarder' || role === 'Booker') {
    set(`party_${i}_name`, INTTRA_CLS_COMPANY.name)
    set(`party_${i}_inttraId`, INTTRA_CLS_COMPANY.companyId)
  }
}

/** Picks the carrier party's liner: its name, its SCAC as the alias, and the SCAC on the first main-carriage leg. */
export function setInttraPartyCarrier(f: FormGet, set: FormSet, i: number, carrier: LinerRecord | undefined) {
  const scac = carrier?.scac?.trim().toUpperCase() ?? ''
  set(`party_${i}_name`, carrier?.name ?? '')
  set(`party_${i}_alias`, scac)
  const legs = Number(f('legCount'))
  for (let leg = 0; leg < legs; leg++) {
    if (f(`leg_${leg}_stage`) === 'MainCarriage') {
      set(`leg_${leg}_scac`, scac)
      break
    }
  }
}

// ---------------------------------------------------------------------------
// Required fields (the Submit button stays disabled while any is missing)
// ---------------------------------------------------------------------------

/** Names of the required fields that are still empty, in form order. */
export function inttraMissingFields(f: FormGet): string[] {
  const idx = (count: string) => Array.from({ length: parseInt(f(count)) || 0 }, (_, i) => i)
  const parties = idx('partyCount')
  const hasCarrier = parties.some(i => f(`party_${i}_role`) === 'Carrier' && f(`party_${i}_name`))
  const hasBooker = parties.some(i => f(`party_${i}_role`) === 'Booker' && f(`party_${i}_name`))
  const hasInttraId = parties.some(i => (f(`party_${i}_role`) === 'Shipper' || f(`party_${i}_role`) === 'Forwarder') && f(`party_${i}_inttraId`))
  const hasRef = idx('refCount').some(i => f(`ref_${i}_type`) && f(`ref_${i}_value`))
  const hasPkg = (parseInt(f('pkgCount')) || 0) > 0 && f('pkg_0_goodsDesc') && f('pkg_0_hsCode') && f('pkg_0_weight')
  const hasEq = (parseInt(f('eqCount')) || 0) > 0 && f('eq_0_count') && f('eq_0_sizeCode') && f('eq_0_haulage')
  const hasLeg = (parseInt(f('legCount')) || 0) > 0 && f('leg_0_scac')
  const missing: string[] = []
  if (!f('contactName')) missing.push('Contact Name')
  if (!(f('contactEmail') || f('contactPhone'))) missing.push('Contact Email or Phone')
  if (!f('moveType')) missing.push('Move Type')
  if (!f('placeOfReceipt')) missing.push('Place of Receipt')
  if (!f('placeOfDelivery')) missing.push('Place of Delivery')
  if (!hasCarrier) missing.push('Carrier party')
  if (!hasBooker) missing.push('Booker party')
  if (!hasInttraId) missing.push('INTTRA Company ID on Shipper or Forwarder')
  if (!hasRef) missing.push('At least one Reference')
  if (!hasPkg) missing.push('Package Details (description, HS code, weight)')
  if (!hasEq) missing.push('Equipment (count, size, haulage)')
  if (!hasLeg) missing.push('Transport Leg (carrier SCAC)')
  return missing
}

// ---------------------------------------------------------------------------
// Repeating lists: `<prefix>_<i>_<key>` fields counted by `<countKey>`
// ---------------------------------------------------------------------------

export interface InttraList {
  countKey: string
  prefix: string
  /** Fields of one row and the value a new row starts with. */
  defaults: Record<string, string>
}

export const INTTRA_LEGS: InttraList = {
  countKey: 'legCount', prefix: 'leg',
  defaults: { stage: 'MainCarriage', scac: '', vessel: '', voyage: '', mode: 'MaritimeTransport', means: 'OceanVessel', startLoc: '', endLoc: '' },
}
export const INTTRA_PARTIES: InttraList = {
  countKey: 'partyCount', prefix: 'party',
  defaults: { role: '', name: '', inttraId: '', alias: '', address: '', city: '', country: '', chargeCount: '0' },
}
export const INTTRA_REFERENCES: InttraList = {
  countKey: 'refCount', prefix: 'ref',
  defaults: { type: 'ContractNumber', value: '' },
}
export const INTTRA_PACKAGES: InttraList = {
  countKey: 'pkgCount', prefix: 'pkg',
  defaults: { goodsDesc: '', hsCode: '', classType: 'WCO', weight: '', weightUnit: 'KGM', volume: '', volumeUnit: 'MTQ', pkgCount: '', pkgCode: '', pkgDesc: '' },
}
export const INTTRA_EQUIPMENT: InttraList = {
  countKey: 'eqCount', prefix: 'eq',
  defaults: { count: '1', sizeCode: '22G1', haulage: 'CarrierCarrier', supplier: 'CarrierSupplied', svcType: '', reeferTemp: '', reeferUnit: 'CEL', comments: '' },
}
/** A party's charges: `party_<p>_charge_<i>_<key>` counted by `party_<p>_chargeCount`. */
export const inttraCharges = (party: number): InttraList => ({
  countKey: `party_${party}_chargeCount`, prefix: `party_${party}_charge`,
  defaults: { type: 'OceanFreight', term: 'Prepaid', locOverride: '' },
})

export function inttraCount(f: FormGet, list: InttraList): number {
  return parseInt(f(list.countKey)) || 0
}

/** Append a row with the list's default values. */
export function addInttraRow(f: FormGet, set: FormSet, list: InttraList): void {
  const n = inttraCount(f, list)
  set(list.countKey, String(n + 1))
  for (const [k, v] of Object.entries(list.defaults)) set(`${list.prefix}_${n}_${k}`, v)
}

/** Remove row `idx`: every later row moves up one place, then the count drops by one. */
export function removeInttraRow(f: FormGet, set: FormSet, list: InttraList, idx: number): void {
  const n = inttraCount(f, list)
  for (let i = idx; i < n - 1; i++) {
    for (const k of Object.keys(list.defaults)) set(`${list.prefix}_${i}_${k}`, f(`${list.prefix}_${i + 1}_${k}`))
    // A party carries its charges with it
    if (list === INTTRA_PARTIES) {
      const cc = parseInt(f(`party_${i + 1}_chargeCount`)) || 0
      for (let c = 0; c < cc; c++) {
        for (const k of Object.keys(inttraCharges(0).defaults)) set(`party_${i}_charge_${c}_${k}`, f(`party_${i + 1}_charge_${c}_${k}`))
      }
    }
  }
  set(list.countKey, String(n - 1))
}
