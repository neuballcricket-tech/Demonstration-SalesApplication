// ==================== CUSTOMER MASTER ====================
// Key Account = top recurring customers (best rates, longer terms, lower margin floor).
// Regular     = standard recurring customers.
// Walk-in     = ad-hoc / one-off (highest margin floor, cash only).
export type CustomerTier = 'Key Account' | 'Regular' | 'Walk-in'
export type PaymentTerms = 'Pay Upfront' | '30-Day Credit' | '60-Day Credit'

export type KycStatus = 'not_started' | 'pending_customer' | 'approved'

// Customer classification - shipper, buyer, agent, trader per the meeting requirement.
export type CustomerType = 'Shipper' | 'Buyer' | 'Agent' | 'Trader'
export const CUSTOMER_TYPES: CustomerType[] = ['Shipper', 'Buyer', 'Agent', 'Trader']

export interface Customer {
  id: string
  name: string
  location: string         // where the customer's office is based (e.g. 'Colombo, Sri Lanka')
  tier: CustomerTier
  payment_terms: PaymentTerms
  blacklisted: boolean
  credit_hold: boolean
  min_margin_pct: number   // floor used by quote-builder margin checks
  notes?: string
  kyc_status?: KycStatus   // onboarding KYC status - new customers start as 'not_started'
  contact_email?: string
  contact_phone?: string
  contact_person?: string    // primary contact person name
  customer_type?: CustomerType // classification: shipper, buyer, agent, trader
  assigned_salesperson_id?: number // salesperson responsible for this customer
}

export function findCustomer(name: string, customers: Customer[]): Customer | undefined {
  return customers.find(c => c.name.toLowerCase() === name.toLowerCase())
}

// ==================== CHAT - CUSTOMER MATCHING ====================
// Strip common business-name boilerplate + lowercase so "Customer ABC" ≈ "ABC Industries"
function normaliseCustomer(name: string): string {
  return name
    .toLowerCase()
    .replace(/\bcustomer\b/g, '')
    .replace(/\b(pvt|ltd|plc|inc|co\.?|corp|limited|holdings|group|company)\b/g, '')
    .replace(/[^a-z0-9 ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

// Scan a free-form message for any existing customer name. Token-overlap based
// so "in Dilmah Tea" finds "Dilmah Tea" and "spoke with Hayleys" finds "Hayleys Logistics".
export function findCustomerInText(text: string, existing: string[]): string {
  const lower = text.toLowerCase()
  let best: { name: string; score: number } | null = null
  for (const c of existing) {
    const norm = normaliseCustomer(c)
    const tokens = norm.split(' ').filter(t => t.length >= 3)
    if (tokens.length === 0) continue
    let hits = 0
    for (const t of tokens) {
      const re = new RegExp(`\\b${t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i')
      if (re.test(lower)) hits++
    }
    if (hits === 0) continue
    const score = (hits / tokens.length) * 100 + hits * 5
    if (!best || score > best.score) best = { name: c, score }
  }
  return best ? best.name : ''
}

// Returns existing customer names that look similar to `name`, ranked best-first.
// Exact match (case-insensitive) is returned alone - caller can skip disambiguation.
export function findCustomerCandidates(name: string, existing: string[]): {
  exact: string | null
  candidates: string[]
} {
  const exact = existing.find(c => c.toLowerCase() === name.toLowerCase()) ?? null
  if (exact) return { exact, candidates: [] }

  const target = normaliseCustomer(name)
  if (!target) return { exact: null, candidates: [] }
  const targetTokens = new Set(target.split(' ').filter(t => t.length >= 2))

  const scored: { name: string; score: number }[] = []
  for (const c of existing) {
    const norm = normaliseCustomer(c)
    if (!norm) continue
    let score = 0
    if (norm === target) score = 100
    else if (norm.includes(target) || target.includes(norm)) score = 80
    else {
      const overlap = norm.split(' ').filter(t => targetTokens.has(t)).length
      if (overlap > 0) score = 30 + overlap * 20
    }
    if (score > 0) scored.push({ name: c, score })
  }
  scored.sort((a, b) => b.score - a.score)
  return { exact: null, candidates: scored.slice(0, 4).map(s => s.name) }
}

// Enhanced duplicate detection - fuzzy match on name, email, phone, address, contact person.
// Returns potential duplicates with match reasons so the UI can warn before creation.
export function findDuplicateCustomers(
  newCust: { name: string; email?: string; phone?: string; address?: string; contact_person?: string },
  existing: Customer[]
): { customer: Customer; reasons: string[]; score: number }[] {
  const results: { customer: Customer; reasons: string[]; score: number }[] = []
  const normName = normaliseCustomer(newCust.name)
  const normNameTokens = new Set(normName.split(' ').filter(t => t.length >= 2))
  const normEmail = newCust.email?.toLowerCase().trim() ?? ''
  const normPhone = newCust.phone?.replace(/[\s\-()+ ]/g, '') ?? ''
  const normAddress = newCust.address?.toLowerCase().trim() ?? ''
  const normContact = newCust.contact_person?.toLowerCase().trim() ?? ''

  for (const c of existing) {
    const reasons: string[] = []
    let score = 0

    // Name matching (fuzzy)
    const cn = normaliseCustomer(c.name)
    if (cn === normName) { reasons.push('Exact name match'); score += 50 }
    else if (cn.includes(normName) || normName.includes(cn)) { reasons.push('Similar name'); score += 35 }
    else {
      const overlap = cn.split(' ').filter(t => normNameTokens.has(t)).length
      if (overlap > 0) { reasons.push(`Name token overlap (${overlap} words)`); score += 15 + overlap * 10 }
    }

    // Email matching
    if (normEmail && c.contact_email) {
      const ce = c.contact_email.toLowerCase().trim()
      if (ce === normEmail) { reasons.push('Same email'); score += 40 }
      else if (ce.split('@')[1] === normEmail.split('@')[1] && normEmail.includes('@')) {
        reasons.push('Same email domain'); score += 15
      }
    }

    // Phone matching (strip formatting)
    if (normPhone && c.contact_phone) {
      const cp = c.contact_phone.replace(/[\s\-()+ ]/g, '')
      if (cp === normPhone || cp.endsWith(normPhone.slice(-7)) || normPhone.endsWith(cp.slice(-7))) {
        reasons.push('Same phone number'); score += 35
      }
    }

    // Address matching
    if (normAddress && c.location) {
      const cl = c.location.toLowerCase().trim()
      if (cl === normAddress) { reasons.push('Same address'); score += 25 }
      else if (cl.includes(normAddress) || normAddress.includes(cl)) { reasons.push('Similar address'); score += 10 }
    }

    // Contact person matching
    if (normContact && c.contact_person) {
      const cc = c.contact_person.toLowerCase().trim()
      if (cc === normContact) { reasons.push('Same contact person'); score += 20 }
    }

    if (score > 0) results.push({ customer: c, reasons, score })
  }

  results.sort((a, b) => b.score - a.score)
  return results.filter(r => r.score >= 15) // minimum threshold to be considered a potential duplicate
}
