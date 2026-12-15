import { describe, expect, it } from 'vitest'
import { FORM_SPECS, hasValues, isFillable, mergeFill, sentValues } from './formSpecs'

describe('forms the chat fills', () => {
  it('knows which commands are filled from the chat', () => {
    expect(['new_customer', 'new_inquiry', 'find_rates', 'rates_from_text'].every(isFillable)).toBe(true)
    expect(isFillable('close_inquiry')).toBe(false)
    expect(isFillable('new_booking')).toBe(false)
  })

  it('merges what the AI set: new keys added, changed ones replaced, null removes', () => {
    expect(mergeFill({ name: 'Acme', addr_city: 'Colombo', vat_no: '9' }, { addr_city: 'Kandy', vat_no: null, tin: '7' }))
      .toEqual({ name: 'Acme', addr_city: 'Kandy', tin: '7' })
  })

  it('sends the rates form without its pasted text, only that there is one', () => {
    expect(sentValues('rates_from_text', { lin_id: 4, carrier: 'ONE', text: 'CMB-HAM 40HC 1850' }))
      .toEqual({ lin_id: 4, carrier: 'ONE', has_text: true })
    expect(sentValues('new_customer', { name: 'Acme' })).toEqual({ name: 'Acme' })
  })

  it('a form with nothing in it has no values to lose', () => {
    expect(hasValues({})).toBe(false)
    expect(hasValues({ name: null, containers: [] })).toBe(false)
    expect(hasValues({ addr_city: 'Colombo' })).toBe(true)
  })

  it('/new customer: ready once the five required fields are in; sends what the command takes', () => {
    const spec = FORM_SPECS.new_customer
    const v = { name: 'Blue Ocean', addr_street_ln: '12 Marine Dr', addr_city: 'Colombo', addr_country: 'Sri Lanka' }
    expect(spec.ready(v)).toBe(false)
    const full = { ...v, contact_name: 'Ravi', contact_phone: '0771234567' }
    expect(spec.ready(full)).toBe(true)
    expect(spec.toArgs(full)).toEqual({
      name: 'Blue Ocean', addr_street_ln: '12 Marine Dr', addr_city: 'Colombo', addr_country: 'Sri Lanka',
      vat_no: undefined, tin: undefined,
      contact: { name: 'Ravi', designation: undefined, email: undefined, phone: '0771234567' },
    })
    expect(spec.summary(full)).toBe('/new customer - Blue Ocean, Colombo, Sri Lanka; contact Ravi')
    expect(spec.suggested({ name: 'acme trders' })).toBe('Add customer acme trders, <street>, <city>, <country>. Main contact <contact name>.')
  })

  it('/new inquiry: an existing or a new contact; sends ids and codes', () => {
    const spec = FORM_SPECS.new_inquiry
    const v = {
      cli_id: 1, customer: 'Acme Exports', cp_id: 5, contact: 'Jane', origin: 'LKCMB',
      containers: [{ container_type: '40RF', qty: 2, destination: 'DEHAM', temperature: -18 }],
      ports: { LKCMB: 'Colombo', DEHAM: 'Hamburg' }, service_mode: 'PORT_TO_PORT',
    }
    expect(spec.ready(v)).toBe(true)
    expect(spec.toArgs(v)).toEqual({
      cli_id: 1, cp_id: 5, origin: 'LKCMB',
      containers: [{ container_type: '40RF', qty: 2, destination: 'DEHAM', temperature: -18 }],
      commodity: undefined, cargo_ready_date: undefined, incoterm: undefined, service_mode: 'PORT_TO_PORT', remark: undefined,
    })
    const newContact = { ...v, cp_id: null, contact: null, contact_name: 'Ravi' }
    expect(spec.toArgs(newContact)).toMatchObject({ contact_name: 'Ravi' })
    expect(spec.toArgs(newContact)).not.toHaveProperty('cp_id')
    expect(spec.ready({ ...v, containers: [] })).toBe(false)
    expect(spec.summary(v)).toBe('/new inquiry - Acme Exports, from LKCMB: 2x 40RF to DEHAM')
  })

  it('/find rates: two ports make it ready; Search sends the codes', () => {
    const spec = FORM_SPECS.find_rates
    expect(spec.ready({ pol: 'LKCMB' })).toBe(false)
    const v = { pol: 'LKCMB', pod: 'DEHAM', container_type: '40HC' }
    expect(spec.ready(v)).toBe(true)
    expect(spec.submitLabel).toBe('Search')
    expect(spec.toArgs(v)).toEqual({ pol: 'LKCMB', pod: 'DEHAM', cargo_ready_date: undefined, container_type: '40HC' })
    expect(spec.summary(v)).toBe('/find rates - LKCMB to DEHAM, 40HC')
  })

  it('/rates from text: only Tariff can be sent; the rates go as pasted', () => {
    const spec = FORM_SPECS.rates_from_text
    const v = { lin_id: 4, carrier: 'ONE', rate_type: 'nac', text: 'ONE NAC\nCMB-HAM 40HC 1850' }
    expect(spec.problem?.(v)).toBe('Saving NAC rates here is not available yet. Only Tariff rates can be sent for now.')
    expect(spec.ready(v)).toBe(false)
    const tariff = { ...v, rate_type: 'tariff' }
    expect(spec.ready(tariff)).toBe(true)
    expect(spec.toArgs(tariff)).toEqual({ lin_id: 4, rate_type: 'tariff', text: 'ONE NAC\nCMB-HAM 40HC 1850' })
    expect(spec.summary(tariff)).toBe('/rates from text - ONE, Tariff\nONE NAC\nCMB-HAM 40HC 1850')
  })
})
