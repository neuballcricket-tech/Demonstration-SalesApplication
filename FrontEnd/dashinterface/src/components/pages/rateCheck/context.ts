import type { Dispatch, JSX, SetStateAction } from 'react'
import type {
  Inquiry, LinerRecord, Customer, Employee, UserRole, UnifiedRate, IncomingScheduleDetail, AggregateScheduleRatesResponse,
} from '../../../types'
import type { ComboBoxItem, Option } from '../../ui'
import type { ManualRateTab, MrContainerRate, ManualRateEntry } from './manualRate'
import type { SelectablePivotRow, SelectablePivotResult } from './pivot'

// What the Rate Check views read from the page render. Built once per render in RateCheck.tsx.
export type RateCheckRenderContext = {
  inquiry: Inquiry
  linerList: LinerRecord[]
  onGoBack: () => void
  activeEmployee: Employee
  activeRole: UserRole
  isProcurement: boolean
  setMode: Dispatch<SetStateAction<"db-select" | "manual-entry" | "review">>
  sidebarOpen: boolean
  setSidebarOpen: Dispatch<SetStateAction<boolean>>
  dbSearched: boolean
  selectedIds: Set<string>
  skipProcurement: boolean
  mrTab: ManualRateTab
  setMrTab: Dispatch<SetStateAction<ManualRateTab>>
  mrLiner: string
  setMrLiner: Dispatch<SetStateAction<string>>
  mrLinerOther: boolean
  setMrLinerOther: Dispatch<SetStateAction<boolean>>
  mrTradeLaneId: string
  setMrTradeLaneId: Dispatch<SetStateAction<string>>
  mrOrigin: string
  setMrOrigin: Dispatch<SetStateAction<string>>
  mrDestination: string
  setMrDestination: Dispatch<SetStateAction<string>>
  mrServiceLane: string
  setMrServiceLane: Dispatch<SetStateAction<string>>
  mrSalesperson: string
  setMrSalesperson: Dispatch<SetStateAction<string>>
  mrContainers: MrContainerRate[]
  updateMrContainer: (idx: number, patch: Partial<MrContainerRate>) => void
  addMrContainer: () => void
  removeMrContainer: (idx: number) => void
  mrValidFrom: string
  setMrValidFrom: Dispatch<SetStateAction<string>>
  mrValidTo: string
  setMrValidTo: Dispatch<SetStateAction<string>>
  mrNote: string
  setMrNote: Dispatch<SetStateAction<string>>
  mrSpecialRemark: string
  setMrSpecialRemark: Dispatch<SetStateAction<string>>
  mrFreeTime: string
  setMrFreeTime: Dispatch<SetStateAction<string>>
  mrIsSold: boolean
  setMrIsSold: Dispatch<SetStateAction<boolean>>
  mrVesselName: string
  setMrVesselName: Dispatch<SetStateAction<string>>
  mrVoyage: string
  setMrVoyage: Dispatch<SetStateAction<string>>
  mrVesselEta: string
  setMrVesselEta: Dispatch<SetStateAction<string>>
  mrVesselEtd: string
  setMrVesselEtd: Dispatch<SetStateAction<string>>
  mrFclOpenDate: string
  setMrFclOpenDate: Dispatch<SetStateAction<string>>
  mrFclOpenTime: string
  setMrFclOpenTime: Dispatch<SetStateAction<string>>
  mrFclCutDate: string
  setMrFclCutDate: Dispatch<SetStateAction<string>>
  mrFclCutTime: string
  setMrFclCutTime: Dispatch<SetStateAction<string>>
  mrIsCancelled: boolean
  setMrIsCancelled: Dispatch<SetStateAction<boolean>>
  mrCancelReason: string
  setMrCancelReason: Dispatch<SetStateAction<string>>
  mrCancelCharge: string
  setMrCancelCharge: Dispatch<SetStateAction<string>>
  mrCancelChargeCurrency: string
  setMrCancelChargeCurrency: Dispatch<SetStateAction<string>>
  mrCommodityType: string
  setMrCommodityType: Dispatch<SetStateAction<string>>
  mrCommodityName: string
  setMrCommodityName: Dispatch<SetStateAction<string>>
  mrSurcharges: { type: string; amount: string; currency: string }[]
  setMrSurcharges: Dispatch<SetStateAction<{ type: string; amount: string; currency: string }[]>>
  manualEntries: ManualRateEntry[]
  submitting: boolean
  linkedSchedule: SelectablePivotRow | null
  setLinkedSchedule: Dispatch<SetStateAction<SelectablePivotRow | null>>
  enrichedData: AggregateScheduleRatesResponse | null
  enrichedLoading: boolean
  /** The person holds no rate types, or the server refused the rates: say how to get them (RBAC Phase 5) */
  noRateTypes: boolean
  incomingSchedules: IncomingScheduleDetail[]
  incomingRemark: string | null
  aggregateData: AggregateScheduleRatesResponse | null
  aggregateLoading: boolean
  selectedAggregateRateIds: Set<string>
  selectedScheduleIds: Set<number | string>
  formNote: string
  setFormNote: Dispatch<SetStateAction<string>>
  dest: string
  custData: Customer | undefined
  canAddEntry: boolean
  hasManualEntries: boolean
  hasDbSelections: boolean
  hasAggregateSelections: boolean
  hasScheduleSelections: boolean
  containerLabel: string
  enrichedPivot: SelectablePivotResult
  aggregatePivot: SelectablePivotResult
  handleToggleGroup: (row: SelectablePivotRow, rateType: string) => void
  handleToggleRow: (row: SelectablePivotRow) => void
  handleToggleSchedule: (scheduleId: number | string) => void
  handleAttachManualRate: (row: SelectablePivotRow) => void
  canReview: boolean
  addEntryToBrief: () => void
  removeEntry: (idx: number) => void
  handleSubmit: () => Promise<void>
  handleEscalate: () => Promise<void>
  displayRates: UnifiedRate[]
  surchargeTypeNames: (e: ManualRateEntry) => string[]
  reviewAction: { label: string; icon: JSX.Element }
  preferredLinerOptions: Option[]
  linerItems: ComboBoxItem[]
  tradeLaneOptions: Option[]
  tradeLanePlaceholder: string
  serviceLaneItems: ComboBoxItem[]
  salesContactOptions: Option[]
  inquiryPanel: JSX.Element
}
