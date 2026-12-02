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
