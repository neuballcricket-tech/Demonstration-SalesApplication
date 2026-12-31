import { describe, expect, it } from 'vitest'
import { ACTION_NEEDS, ANY_RATE_TYPE, COMMAND_NEEDS, NAV_PAGES, PAGE_NEEDS, allows, can, hasAnyAccess, rateSourcesFor } from './access'
import { FEATURE_CODES, FIN_LIKE, SE_LIKE, grant } from '../test/personas'

describe('can', () => {
  it('lets a higher level satisfy a lower one, and nothing satisfy a missing feature', () => {
    const f = grant({ 'rate.nac': 2 })
    expect(can(f, 'rate.nac', 'V')).toBe(true)
    expect(can(f, 'rate.nac', 'E')).toBe(true)
    expect(can(f, 'rate.nac', 'A')).toBe(false)
    expect(can(f, 'rate.cost', 'V')).toBe(false)
  })
})

describe('allows', () => {
  it('reads signed-in, hidden and any-of requirements', () => {
    expect(allows({}, 'signed-in')).toBe(true)
    expect(allows(grant(Object.fromEntries([...FEATURE_CODES].map(c => [c, 4]))), 'hidden')).toBe(false)
    expect(allows(grant({ 'rate.spot': 2 }), 'inquiry.capture:E|rate.spot:E')).toBe(true)
    expect(allows(grant({ 'rate.spot': 1 }), 'inquiry.capture:E|rate.spot:E')).toBe(false)
  })
})

describe('hasAnyAccess', () => {
  it('is false with no features, or only level-0 ones', () => {
    expect(hasAnyAccess({})).toBe(false)
    expect(hasAnyAccess(grant({ 'rate.nac': 0 }))).toBe(false)
    expect(hasAnyAccess(grant({ 'tracking.view': 1 }))).toBe(true)
  })
})

describe('requirement tables', () => {
  it('use only feature codes the access matrix has', () => {
    const needs = [...Object.values(PAGE_NEEDS), ...Object.values(ACTION_NEEDS), ...Object.values(COMMAND_NEEDS)]
    const codes = needs.filter(n => n !== 'signed-in' && n !== 'hidden').flatMap(n => n.split('|').map(p => p.split(':')[0]))
    expect(codes.filter(c => !FEATURE_CODES.has(c))).toEqual([])
  })

  it('list owner assignment as a key action for those who hold the right', () => {
    expect(ACTION_NEEDS['customer:assign-sales']).toBe('customer.assign_sales:A')
    expect(ACTION_NEEDS['customer:assign-cs']).toBe('customer.assign_cs:E')
  })

  it('give a Sales Executive the RFQ page but not Record Rate or Booking List', () => {
    expect(allows(SE_LIKE, PAGE_NEEDS['rfq-new'])).toBe(true)
    expect(allows(SE_LIKE, PAGE_NEEDS['record-rate'])).toBe(false)
    expect(allows(SE_LIKE, PAGE_NEEDS['booking-list'])).toBe(false)
  })

  it('give Finance Customers, KYC and Schedules but not the Command Center or Inquiry List', () => {
    for (const page of ['customers', 'kyc', 'schedules'] as const) expect(allows(FIN_LIKE, PAGE_NEEDS[page])).toBe(true)
    for (const page of ['chat', 'inquiry-list'] as const) expect(allows(FIN_LIKE, PAGE_NEEDS[page])).toBe(false)
  })

  it('offer Rate Access, in the menu, only to those who may assign rate types', () => {
    expect(PAGE_NEEDS['rate-access']).toBe('admin.rate_access:E')
    expect(NAV_PAGES).toContain('rate-access')
    expect(allows(grant({ 'admin.rate_access': 2 }), PAGE_NEEDS['rate-access'])).toBe(true)
    expect(allows(SE_LIKE, PAGE_NEEDS['rate-access'])).toBe(false)
  })

  it('offer Approvals to those who send quotes or decide approvals, and Margin Limits to Finance managers and Management', () => {
    expect(NAV_PAGES).toEqual(expect.arrayContaining(['approvals', 'margin-limits']))
    expect(allows(SE_LIKE, PAGE_NEEDS.approvals)).toBe(true)
    expect(allows(grant({ 'quotation.approve_low_margin': 3 }), PAGE_NEEDS.approvals)).toBe(true)
    expect(allows(FIN_LIKE, PAGE_NEEDS.approvals)).toBe(false)
    expect(allows(grant({ 'admin.margin_limits': 2 }), PAGE_NEEDS['margin-limits'])).toBe(true)
    expect(allows(grant({ 'admin.margin_limits': 1 }), PAGE_NEEDS['margin-limits'])).toBe(true)
    expect(allows(SE_LIKE, PAGE_NEEDS['margin-limits'])).toBe(false)
  })

  it('keep Rate List open to those with rate types, and to those still waiting for some', () => {
    expect(allows(grant({ 'rate.fak': 1 }), PAGE_NEEDS['rate-list'])).toBe(true)
    expect(allows(grant({ 'rate.contract': 1 }), PAGE_NEEDS['rate-list'])).toBe(true)
    expect(allows(grant({ 'tracking.view': 1 }), PAGE_NEEDS['rate-list'])).toBe(false)
  })
})

describe('rate types', () => {
  it('need any one of the seven rate types', () => {
    expect(ANY_RATE_TYPE.split('|').sort()).toEqual(
      ['rate.adhoc:V', 'rate.contracted:V', 'rate.fak:V', 'rate.nac:V', 'rate.special:V', 'rate.tariff:V', 'rate.vbv:V'])
  })

  it('give the Rate List types the person holds, and none without any', () => {
    expect(rateSourcesFor(grant({ 'rate.tariff': 1, 'rate.vbv': 1, 'rate.nac': 2 }))).toEqual(['Spot', 'Tariff Rate', 'NAC'])
    expect(rateSourcesFor(grant({ 'rate.contract': 1, 'rate.spot': 2 }))).toEqual([])
  })
})
