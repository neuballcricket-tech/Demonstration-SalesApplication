import type { LinerRecord } from '../../../types'
import { formatMoney, sumByCurrency } from '../../../lib/money'

export type ManualRateTab = 'vessel-spot' | 'fak' | 'special'
export const MR_TAB_LABELS: Record<ManualRateTab, string> = { 'vessel-spot': 'Spot Rate', fak: 'FAK', special: 'Special Rate' }
const MR_CONTAINER_TYPES = ['20GP', '40GP', '40HC', '20RF', '40RF', '20FR', '40FR', '20OT', '40OT'] as const
export const MR_VESSEL_CONTAINER_TYPES = [...MR_CONTAINER_TYPES, 'TANKER'] as const
export interface MrContainerRate {
  containerType: string
  tus: string
  maxWeight: string
  rate: string
  currency: string
}

export const SURCHARGE_TYPES = [
  'BAF', 'CAF', 'THC', 'PSS', 'GRI', 'EBS', 'ISPS',
  'Documentation Fee', 'Seal Fee', 'VGM Fee', 'Inland Haulage',
  'Wharfage', 'CFS Charge', 'Bill of Lading Fee', 'DDC', 'ORC',
]

export interface ManualRateEntry {
  id: string
  tab: ManualRateTab
  scheduleId: number | null
  scheduleSummary: string | null
  liner: string
  tradeLane: string
  origin: string
  destination: string
  serviceLane: string
  salesperson: string
  containers: MrContainerRate[]
  validFrom: string
  validTo: string
  note: string
  specialRemark: string
  freeTime: string
  isSold: boolean
  isCancelled: boolean
  cancelReason: string
  cancelCharge: string
  cancelChargeCurrency: string
  vesselName: string
  voyage: string
  vesselEta: string
  vesselEtd: string
  fclOpenDate: string
  fclOpenTime: string
  fclCutDate: string
  fclCutTime: string
  commodityType: string
  commodityName: string
  surcharges: { type: string; amount: string; currency: string }[]
}

/**
 * All-in price of one container row: the rate plus surcharges in its currency as one amount, then
 * surcharges in any other currency listed after it, never converted ("EUR 1,650.00 + USD 50.00").
 */
export function allInLabel(container: Pick<MrContainerRate, 'rate' | 'currency'>, surcharges: ManualRateEntry['surcharges']): string {
  return sumByCurrency([
    { amount: Number(container.rate || 0), currency: container.currency },
    ...surcharges.filter(s => s.type && s.amount).map(s => ({ amount: Number(s.amount), currency: s.currency })),
  ]).map(total => formatMoney(total.amount, total.currency)).join(' + ')
}

/** A saved manual rate, as sent in the procurement PATCH options. */
export interface ManualRateOption {
  cont_id?: number
  rate_type: string
  rate_id: number
  schedule_id?: number
}

/** One container row's save: what it is called in messages ("FAK 40HC") and the option it resolves to (null on failure). */
export interface ManualRateSave {
  label: string
  option: Promise<ManualRateOption | null>
}

/** The liner typed in the manual form: exact name, then name ignoring case, then SCAC. */
export function findLiner(linerList: LinerRecord[], name: string): LinerRecord | undefined {
  const norm = name.trim().toLowerCase()
  return linerList.find(l => l.name === name)
    ?? linerList.find(l => l.name.toLowerCase() === norm)
    ?? linerList.find(l => l.scac?.toLowerCase() === norm)
}

/**
 * Turns a rate POST into the option to send with the brief: the first positive integer id under
 * `idKeys` in the response. On failure (or no id) it reports the error and resolves to null.
 */
export function toRateOption(
  request: Promise<Record<string, unknown>>,
  rateType: string,
  idKeys: string[],
  scheduleId: number | undefined,
  onError: (message: string) => void,
): Promise<ManualRateOption | null> {
  return request.then(response => {
    const rateId = idKeys.map(key => response[key]).find(
      (value): value is number => typeof value === 'number' && Number.isInteger(value) && value > 0,
    )
    if (rateId == null) throw new Error('The server did not return a rate ID')
    return { rate_type: rateType, rate_id: rateId, ...(scheduleId != null ? { schedule_id: scheduleId } : {}) }
  }).catch((err: Error) => {
    onError(err.message)
    return null
  })
}
