import type { AcceptedQuotationRow, QuotationAcceptedOption, QuotationOptionRow } from '../../../api'

type OptionIdentity = Pick<QuotationOptionRow, 'cont_id' | 'option_id' | 'rate_id'>

export function buildAcceptedOptions(
  options: OptionIdentity[],
  selected: Record<number, number>,
): QuotationAcceptedOption[] | null {
  if (!options.length) return null

  const accepted = new Map<number, QuotationAcceptedOption>()
  for (const { cont_id, option_id, rate_id } of options) {
    if (!cont_id || !option_id || !rate_id) return null
    if (selected[cont_id] === option_id) {
      accepted.set(cont_id, { cont_id, option_id, rate_id, is_accepted: true })
    }
  }

  const containers = new Set(options.map(option => option.cont_id))
  return accepted.size === containers.size ? [...accepted.values()] : null
}

export function canBookAcceptedOptionsTogether(options: AcceptedQuotationRow[]): boolean {
  const [first, ...rest] = options
  return rest.every(option =>
    option.lin_id === first.lin_id && option.schedule_id === first.schedule_id &&
    option.vessel === first.vessel && option.voyage === first.voyage &&
    option.vessel_etd === first.vessel_etd && option.destination === first.destination &&
    option.currency === first.currency && Number(option.agreed_rate) === Number(first.agreed_rate),
  )
}
