import { parseInquiry } from './inquiry'
import { findCustomerInText } from './customer'
import type { CustomerTier, PaymentTerms } from './customer'

// ==================== CHAT - INTENT DETECTION ====================
export type ChatIntent =
  | { kind: 'inquiry'; customer: string; request: string; origin: string; destination: string; channel: 'WhatsApp' | 'Email' | 'Phone'; raw: string }
  | { kind: 'followup'; customer: string; note: string; complete: boolean }
  | { kind: 'task'; customer: string; task: string; due: string }
  | { kind: 'complete'; customer: string; note: string }
  | { kind: 'reopen'; customer: string; note: string }
  | { kind: 'customer-flag'; customer: string; flag: 'blacklist' | 'credit-hold'; on: boolean }
  | { kind: 'customer-update'; customer: string; tier?: CustomerTier; payment?: PaymentTerms; location?: string; minMargin?: number }
  | { kind: 'customer-add'; name: string; tier: CustomerTier; payment: PaymentTerms; location: string }
  | { kind: 'quote'; customer: string }
  | { kind: 'unknown'; reason: string }

// Pull a customer phrase out of a chat command. Tries explicit cues first
// ("for X", "with X", "X:") before falling back to title-case capture.
function extractCustomerFromCommand(text: string): string {
  const patterns: RegExp[] = [
    /(?:for|with|of|to|on)\s+([A-Z][A-Za-z0-9 &.'-]{1,40}?)(?=[,:.\n]|\s+(?:said|asked|wants?|needs?|requested|by|on|\u2014|-)|$)/,
    /^([A-Z][A-Za-z0-9 &.'-]{1,40}?)\s*[:\u2014-]/,
    /customer\s+([A-Z][A-Za-z0-9 &.'-]{1,40}?)(?=[,:.\n]|$)/i,
  ]
  for (const re of patterns) {
    const m = text.match(re)
    if (m) return m[1].trim().replace(/\s+/g, ' ')
  }
  return ''
}

export function detectIntent(text: string, existingCustomers: string[] = []): ChatIntent {
  const trimmed = text.trim()
  if (!trimmed) return { kind: 'unknown', reason: 'empty' }
  const lower = trimmed.toLowerCase()

  // Helper: try the regex-based extractor, then fall back to scanning existing names.
  const findCust = (): string => {
    const direct = extractCustomerFromCommand(trimmed)
    if (direct) return direct
    return findCustomerInText(trimmed, existingCustomers)
  }

  // ============= CUSTOMER MANAGEMENT INTENTS (checked first - explicit keywords) =============

  // ---- Add new customer ----
  // "Add new customer Lanka Exports, Regular tier, in Negombo"
  // "Create customer ABC Trading as Walk-in in Mumbai"
  if (/\b(?:add|create|new)\s+(?:a\s+)?(?:new\s+)?customer\b/i.test(lower)) {
    const m = trimmed.match(/\b(?:add|create|new)\s+(?:a\s+)?(?:new\s+)?customer\s+([A-Z][A-Za-z0-9 &.'-]{1,60}?)(?=,|\s+(?:as|tier|in|at|with)\b|$)/i)
    if (m) {
      const name = m[1].trim()
      let tier: CustomerTier = 'Regular'
      if (/\bkey\s*account\b/i.test(trimmed)) tier = 'Key Account'
      else if (/\bwalk\s*-?\s*in\b/i.test(trimmed)) tier = 'Walk-in'

      let payment: PaymentTerms = 'Pay Upfront'
      if (/\b30\s*-?\s*day\b/i.test(lower)) payment = '30-Day Credit'
      else if (/\b60\s*-?\s*day\b/i.test(lower)) payment = '60-Day Credit'

      let location = ''
      const locM = trimmed.match(/\b(?:in|at|located\s+(?:in|at)|location:?)\s+([A-Z][A-Za-z .,'-]+?)(?:\s+(?:as|tier|with|key|regular|walk)\b|[.!?]|$)/i)
      if (locM) location = locM[1].trim().replace(/[,.]+$/, '')

      if (name) return { kind: 'customer-add', name, tier, payment, location }
    }
  }

  // ---- Blacklist toggle ----
  // OFF first (more specific): "unblacklist X", "remove blacklist on X", "clear blacklist for X"
  const blOff = trimmed.match(/\b(?:un-?blacklist|unban|remove\s+(?:the\s+)?blacklist\s+(?:on|from|for)?|clear\s+blacklist\s+(?:on|from|for)?)\s*(.+?)(?=[,.!?\n]|$)/i)
  if (blOff) {
    const customer = blOff[1].trim()
    if (customer && customer.length > 1) return { kind: 'customer-flag', customer, flag: 'blacklist', on: false }
  }
  // ON: "blacklist X", "ban X" (block is too generic - skip to avoid false positives)
  const blOn = trimmed.match(/\b(?:blacklist|ban)\s+(.+?)(?=[,.!?\n]|$)/i)
  if (blOn && !/\bun\b/i.test(blOn[0])) {
    const customer = blOn[1].trim()
    if (customer && customer.length > 1) return { kind: 'customer-flag', customer, flag: 'blacklist', on: true }
  }

  // ---- Credit hold toggle ----
  if (/\bcredit\s+hold\b/i.test(lower)) {
    const chOff = trimmed.match(/\b(?:clear|remove|release|lift|drop|cancel)\s+(?:the\s+)?credit\s+hold\s+(?:on|from|for)?\s*(.+?)(?=[,.!?\n]|$)/i)
    if (chOff) {
      const customer = chOff[1].trim()
      if (customer) return { kind: 'customer-flag', customer, flag: 'credit-hold', on: false }
    }
    const chOff2 = trimmed.match(/\brelease\s+(.+?)\s+from\s+credit\s+hold\b/i)
    if (chOff2) {
      const customer = chOff2[1].trim()
      if (customer) return { kind: 'customer-flag', customer, flag: 'credit-hold', on: false }
    }
    const chOn = trimmed.match(/\b(?:put|set|place|add|flag|mark)\s+(.+?)\s+(?:on|to|as|in)\s+credit\s+hold\b/i)
    if (chOn) {
      const customer = chOn[1].trim()
      if (customer) return { kind: 'customer-flag', customer, flag: 'credit-hold', on: true }
    }
    const chOn2 = trimmed.match(/\bcredit\s+hold\s+(?:on\s+)?(.+?)(?=[,.!?\n]|$)/i)
    if (chOn2) {
      const customer = chOn2[1].trim()
      if (customer) return { kind: 'customer-flag', customer, flag: 'credit-hold', on: true }
    }
  }

  // ---- Tier change ----
  // "Change Hayleys to Key Account", "Make Customer ABC a Walk-in", "Promote Brandix to Key Account"
  const tierM = trimmed.match(/(?:change|set|make|move|promote|downgrade|update|switch)\s+(.+?)\s+(?:to|as|into)\s+(?:a\s+)?(key\s*account|regular|walk\s*-?\s*in)\b/i)
  if (tierM) {
    const customer = tierM[1].trim()
    const t = tierM[2].toLowerCase().replace(/\s+/g, '').replace(/-/g, '')
    const tier: CustomerTier = t.startsWith('key') ? 'Key Account' : t === 'regular' ? 'Regular' : 'Walk-in'
    if (customer) return { kind: 'customer-update', customer, tier }
  }

  // ---- Payment terms change ----
  // "Change Hayleys payment to 60-Day Credit", "Set MAS payment terms to Pay Upfront"
  const payM = trimmed.match(/(?:change|set|update|switch)\s+(.+?)(?:'s)?\s+(?:payment(?:\s+terms?)?)\s+(?:to)\s+(pay\s*upfront|upfront|prepaid|cash|30-?day(?:\s+credit)?|60-?day(?:\s+credit)?|net\s*30|net\s*60)\b/i)
  if (payM) {
    const customer = payM[1].trim()
    const p = payM[2].toLowerCase()
    let payment: PaymentTerms = 'Pay Upfront'
    if (/30/.test(p)) payment = '30-Day Credit'
    else if (/60/.test(p)) payment = '60-Day Credit'
    if (customer) return { kind: 'customer-update', customer, payment }
  }

  // ---- Location change ----
  // "Change Hayleys location to Galle", "Move Brandix to Negombo", "Update MAS location to Colombo, Sri Lanka"
  const locM = trimmed.match(/(?:change|set|update|move)\s+(.+?)(?:'s)?\s+(?:location|address|hq)\s+(?:to|is)\s+(.+?)(?=[.!?\n]|$)/i)
  if (locM) {
    return { kind: 'customer-update', customer: locM[1].trim(), location: locM[2].trim() }
  }

  // ---- Min-margin change ----
  const marginM = trimmed.match(/(?:change|set|update)\s+(.+?)(?:'s)?\s+(?:min(?:imum)?\s+)?margin\s+(?:to)\s+(\d+)\s*%?/i)
  if (marginM) {
    return { kind: 'customer-update', customer: marginM[1].trim(), minMargin: parseInt(marginM[2], 10) }
  }

  // ---- Quote command (Phase 5.3) ----
  // "Quote Hayleys", "Create a quote for Hayleys", "New quotation for MAS Holdings"
  const quoteVerb = trimmed.match(/\b(?:create|make|build|new|prep(?:are)?|do|prepare)\s+(?:a\s+|an\s+)?quot(?:e|ation)\s+(?:for\s+)?(.+?)(?=[,.!?\n]|$)/i)
  const quoteShort = trimmed.match(/^\s*quot(?:e|ation)\s+(.+?)(?=[,.!?\n]|$)/i)
  const qm = quoteVerb ?? quoteShort
  if (qm) {
    const customer = qm[1].trim().replace(/^for\s+/i, '')
    if (customer && customer.length > 1) return { kind: 'quote', customer }
  }

  // ============= ORIGINAL INTENTS =============

  // 1. Reopen / mark-as-pending - explicit "didn't actually do it" updates.
  // Check before complete + before follow-up so phrases like "mark as pending"
  // and "didnt done … mark as pending" don't get misclassified.
  const reopenPattern = /\b(?:reopen|re-open|mark[a-z]*\s+(?:it\s+|that\s+|this\s+|inquiry\s+|deal\s+)?(?:back\s+)?as\s+pending|set\s+(?:back\s+)?(?:to\s+)?pending|still\s+pending|not\s+(?:yet\s+)?(?:done|complete[d]?|finished|confirmed)|(?:didn'?t|didnt|haven'?t|have\s+not)\s+(?:yet\s+|actually\s+)?(?:do(?:ne)?|complete[d]?|finish(?:ed)?|confirm(?:ed)?))\b/i
  if (reopenPattern.test(trimmed)) {
    const customer = findCust()
    if (customer) return { kind: 'reopen', customer, note: trimmed }
  }

  // 2. Mark complete / close - capture customer name between the verb and the modifier
  // Matches: "mark MAS Holdings completed", "mark Hayleys as done", "close Brandix", "close inquiry for Hela"
  const closeMatch = trimmed.match(
    /\b(?:mark(?:ed)?(?:\s+as)?|close[d]?)\s+(?:the\s+)?(?:inquiry\s+(?:for\s+)?|deal\s+(?:for\s+)?)?([A-Za-z][A-Za-z0-9 &.'-]{1,50}?)(?:\s+(?:as\s+)?(?:complete[d]?|done|closed))?(?=[,.:!?\n\u2014-]|\s+(?:by|booking|\u2014)|$)/i,
  )
  if (closeMatch && /\b(?:mark(?:ed)?|close[d]?|done|complete[d]?|deal\s+done|booking\s+confirmed)\b/.test(lower) && !/\bpending\b/.test(lower)) {
    const customer = closeMatch[1].trim()
    if (/[A-Z]/.test(customer) && customer.length >= 2) {
      return { kind: 'complete', customer, note: trimmed }
    }
  }

  // 3. Add task
  if (/\b(add|create|new|set|schedule)\s+(?:a\s+)?(?:task|todo|reminder)|\btask\s*[:-]/i.test(lower) || /\bremind\s+me\b/.test(lower)) {
    const customer = findCust()
    let task = trimmed
    const tm = trimmed.match(/(?:task|todo|reminder)\s*[:-]?\s*(.+?)(?:\s+by\s+|\s+due\s+|$)/i)
    if (tm) task = tm[1].trim()
    let due = ''
    const dm = trimmed.match(/\b(?:by|due)\s+([0-9]{4}-[0-9]{2}-[0-9]{2}|tomorrow|today|next\s+\w+|monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/i)
    if (dm) due = resolveRelativeDate(dm[1])
    if (!due) {
      const d = new Date(); d.setDate(d.getDate() + 1)
      due = d.toISOString().slice(0, 10)
    }
    return { kind: 'task', customer, task: task || 'Task', due }
  }

  // 4. Follow-up (check before inquiry - these messages often look conversational)
  if (/\b(follow(?:ed)?[\s-]?up|f\/u|spoke\s+(?:to|with)|called|rang|messaged|texted|emailed|update[d]?\s+(?:on|with)|chased)\b/.test(lower)) {
    const customer = findCust()
    if (customer) {
      const complete = /\b(complete[d]?|done|closed|confirmed|booking\s+confirmed|sorted)\b/.test(lower) && !/\bpending\b/.test(lower)
      return { kind: 'followup', customer, note: trimmed, complete }
    }
  }

  // 5. Inquiry - falls through to the existing parser, but if the parser couldn't
  // find a customer and the message mentions an existing one, treat it as a free-form
  // follow-up note instead of saving an "Unknown Customer" inquiry.
  const parsed = parseInquiry(trimmed)
  if (parsed.customer === 'Unknown Customer' && existingCustomers.length > 0) {
    const fallback = findCustomerInText(trimmed, existingCustomers)
    if (fallback) {
      return { kind: 'followup', customer: fallback, note: trimmed, complete: false }
    }
  }
  return {
    kind: 'inquiry',
    customer: parsed.customer,
    request: parsed.request,
    origin: parsed.origin,
    destination: parsed.destination,
    channel: parsed.channel,
    raw: trimmed,
  }
}

function resolveRelativeDate(token: string): string {
  const t = token.toLowerCase()
  if (/^\d{4}-\d{2}-\d{2}$/.test(t)) return t
  const d = new Date()
  if (t === 'today') return d.toISOString().slice(0, 10)
  if (t === 'tomorrow') { d.setDate(d.getDate() + 1); return d.toISOString().slice(0, 10) }
  const days = ['sunday','monday','tuesday','wednesday','thursday','friday','saturday']
  const idx = days.indexOf(t.replace(/^next\s+/, ''))
  if (idx >= 0) {
    const diff = (idx - d.getDay() + 7) % 7 || 7
    d.setDate(d.getDate() + diff)
    return d.toISOString().slice(0, 10)
  }
  d.setDate(d.getDate() + 1)
  return d.toISOString().slice(0, 10)
}
