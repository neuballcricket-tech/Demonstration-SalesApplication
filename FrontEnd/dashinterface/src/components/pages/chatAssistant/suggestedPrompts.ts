/*
 * The sentence a form could have been typed as, shown under the big forms so users learn they can just ask.
 * Filled fields appear as typed; required ones still empty appear as <placeholders>.
 */
const or = (value: string, placeholder: string) => value.trim() || `<${placeholder}>`
const extras = (...parts: string[]) => parts.map(p => p.trim()).filter(Boolean)

export function customerPrompt(f: { name: string; street: string; city: string; country: string; contact: string; designation: string; email: string; phone: string }): string {
  const contact = [or(f.contact, 'contact name'), ...extras(f.designation, f.email, f.phone)].join(', ')
  return `Add customer ${or(f.name, 'company name')}, ${or(f.street, 'street')}, ${or(f.city, 'city')}, ${or(f.country, 'country')}. Main contact ${contact}.`
}

export interface PromptContainer { qty: number; type: string; destination: string; temperature: string }

export function inquiryPrompt(f: { customer: string; contact: string; origin: string; containers: PromptContainer[]; commodity: string; readyDate: string; incoterm: string; serviceMode: string }): string {
  const who = [or(f.customer, 'customer'), ...extras(f.contact).map(c => `contact ${c}`)].join(', ')
  const boxes = f.containers.map(c => `${c.qty}x${c.type}${c.temperature.trim() ? ` at ${c.temperature.trim()}°C` : ''} to ${or(c.destination, 'destination')}`).join(', ')
  const more = extras(f.commodity, f.readyDate && `cargo ready ${f.readyDate}`, f.incoterm, f.serviceMode.toLowerCase())
  return `New inquiry for ${who}${f.contact.trim() ? ',' : ''} from ${or(f.origin, 'origin port')}: ${boxes}.${more.length ? ` ${more.join(', ')}.` : ''}`
}

export function ratesPrompt(carrier: string, rateType: string): string {
  const what = [or(carrier, 'carrier'), ...extras(rateType.toLowerCase())].join(' ')
  return `These are ${what} rates: <paste the carrier's message here>`
}

export function bookingPrompt(f: { inqId: number; carrier: string; vessel: string; voyage: string; etd: string; rate: string; currency: string | null; blType: string }): string {
  const more = extras(f.rate && `rate ${[f.currency ?? '', f.rate].join(' ').trim()}`, f.blType)
  return `Book inquiry ${f.inqId} on ${or(f.carrier, 'carrier')}, ${or(f.vessel, 'vessel')} voyage ${or(f.voyage, 'voyage')}, ETD ${or(f.etd, 'date')}${more.length ? `, ${more.join(', ')}` : ''}.`
}
