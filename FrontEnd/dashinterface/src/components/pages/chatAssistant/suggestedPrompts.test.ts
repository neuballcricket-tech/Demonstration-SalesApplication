import { describe, expect, it } from 'vitest'
import { bookingPrompt, customerPrompt, inquiryPrompt, ratesPrompt } from './suggestedPrompts'

describe('the sentence a form could have been typed as', () => {
  it('a new customer: what is filled in, placeholders for what is still needed', () => {
    expect(customerPrompt({ name: '', street: '', city: '', country: '', contact: '', designation: '', email: '', phone: '' }))
      .toBe('Add customer <company name>, <street>, <city>, <country>. Main contact <contact name>.')
    expect(customerPrompt({ name: 'Blue Ocean Traders', street: '12 Galle Rd', city: 'Colombo', country: 'Sri Lanka',
      contact: 'Nimal Perera', designation: 'Manager', email: 'nimal@blueocean.lk', phone: '' }))
      .toBe('Add customer Blue Ocean Traders, 12 Galle Rd, Colombo, Sri Lanka. Main contact Nimal Perera, Manager, nimal@blueocean.lk.')
  })

  it('a new inquiry', () => {
    expect(inquiryPrompt({ customer: '', contact: '', origin: '', containers: [{ qty: 1, type: '40HC', destination: '', temperature: '' }],
      commodity: '', readyDate: '', incoterm: '', serviceMode: '' }))
      .toBe('New inquiry for <customer> from <origin port>: 1x40HC to <destination>.')
    expect(inquiryPrompt({ customer: 'Acme Exports Ltd', contact: 'Ravi', origin: 'LKCMB',
      containers: [{ qty: 2, type: '40HC', destination: 'DEHAM', temperature: '' }, { qty: 1, type: '20RF', destination: 'NLRTM', temperature: '-18' }],
      commodity: 'Coconut oil', readyDate: '2026-12-20', incoterm: 'FOB', serviceMode: 'Port to port' }))
      .toBe('New inquiry for Acme Exports Ltd, contact Ravi, from LKCMB: 2x40HC to DEHAM, 1x20RF at -18°C to NLRTM. '
        + 'Coconut oil, cargo ready 2026-12-20, FOB, port to port.')
  })

  it('rates from text', () => {
    expect(ratesPrompt('', '')).toBe("These are <carrier> rates: <paste the carrier's message here>")
    expect(ratesPrompt('MSC', 'Tariff')).toBe("These are MSC tariff rates: <paste the carrier's message here>")
  })

  it('a new booking', () => {
    expect(bookingPrompt({ inqId: 11, carrier: '', vessel: '', voyage: '', etd: '', rate: '', currency: null, blType: '' }))
      .toBe('Book inquiry 11 on <carrier>, <vessel> voyage <voyage>, ETD <date>.')
    expect(bookingPrompt({ inqId: 11, carrier: 'ONE', vessel: 'ONE PROCESSION', voyage: '25N', etd: '2026-12-18', rate: '1351', currency: 'USD', blType: 'OBL' }))
      .toBe('Book inquiry 11 on ONE, ONE PROCESSION voyage 25N, ETD 2026-12-18, rate USD 1351, OBL.')
  })
})
