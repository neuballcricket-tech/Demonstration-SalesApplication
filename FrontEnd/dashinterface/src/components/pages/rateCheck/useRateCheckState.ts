import { useState, useRef } from 'react'
import type {
  Inquiry, ContainerLine, Employee, UnifiedRate, TradeLaneRecord, EmployeeRecord,
  IncomingScheduleDetail, AggregateScheduleRatesResponse,
} from '../../../types'
import type { ManualRateTab, MrContainerRate, ManualRateEntry, ManualRateOption } from './manualRate'
import type { SelectablePivotRow } from './pivot'

// Every useState / useRef of the Rate Check page, in the original order and with the original initial values.
// Called once, at the top of RateCheck, right after useRole.
export function useRateCheckState({ inquiry, container, activeEmployee }: {
  inquiry: Inquiry
  container?: ContainerLine
  activeEmployee: Employee
}) {
  // Mode toggle
  const [mode, setMode] = useState<'db-select' | 'manual-entry' | 'review'>('db-select')
  const [sidebarOpen, setSidebarOpen] = useState(true)

  // DB rate state
  const [dbRates, setDbRates] = useState<UnifiedRate[]>([])
  const [, setDbLoading] = useState(false)
  const [dbSearched, setDbSearched] = useState(false)
  const [selectedIds] = useState<Set<string>>(new Set())

  // Skip procurement flag (cs-sales only)
  const [skipProcurement] = useState(false)

  // ID of the rate request created on mount - used to PATCH it on submit
  const [rateRequestId, setRateRequestId] = useState<number | null>(null)

  // Reference data
  const [tradeLaneList, setTradeLaneList] = useState<TradeLaneRecord[]>([])
  const [employeeList, setEmployeeList] = useState<EmployeeRecord[]>([])
  const [, setProcurementEmployees] = useState<EmployeeRecord[]>([])

  // Helpers to derive prefill values from inquiry / container
  const prefillDest = container?.destination || inquiry.destination
  const prefillContType = container?.containerType || inquiry.container_type || '20GP'
  const prefillCommodityType = container?.commodityType || inquiry.commodity_type || ''
  const prefillCommodityName = container?.commodityName || ''
  const prefillWeight = String(container?.weight ?? inquiry.cargo_weight ?? '')

  // Manual rate entry state (procurement only)
  const [mrTab, setMrTab] = useState<ManualRateTab>('vessel-spot')
  const [mrLiner, setMrLiner] = useState('')
  const [mrLinerOther, setMrLinerOther] = useState(!inquiry.preferred_liners?.length)
  const [mrTradeLaneId, setMrTradeLaneId] = useState('')
  const [mrOrigin, setMrOrigin] = useState(inquiry.origin || '')
  const [mrDestination, setMrDestination] = useState(prefillDest || '')
  const [mrServiceLane, setMrServiceLane] = useState('')
  const [mrSalesperson, setMrSalesperson] = useState(activeEmployee.name || '')
  const defaultMrContainer = (): MrContainerRate => ({ containerType: prefillContType, tus: '', maxWeight: prefillWeight, rate: '', currency: 'USD' })
  const [mrContainers, setMrContainers] = useState<MrContainerRate[]>([defaultMrContainer()])
  const updateMrContainer = (idx: number, patch: Partial<MrContainerRate>) =>
    setMrContainers(prev => prev.map((c, i) => i === idx ? { ...c, ...patch } : c))
  const addMrContainer = () => setMrContainers(prev => [...prev, defaultMrContainer()])
  const removeMrContainer = (idx: number) => setMrContainers(prev => prev.filter((_, i) => i !== idx))
  const [mrValidFrom, setMrValidFrom] = useState('')
  const [mrValidTo, setMrValidTo] = useState('')
  const [mrNote, setMrNote] = useState('')
  const [mrSpecialRemark, setMrSpecialRemark] = useState('')
  const [mrFreeTime, setMrFreeTime] = useState('')
  const [mrIsSold, setMrIsSold] = useState(false)
  // Vessel Spot only
  const [mrVesselName, setMrVesselName] = useState('')
  const [mrVoyage, setMrVoyage] = useState('')
  const [mrVesselEta, setMrVesselEta] = useState('')
  const [mrVesselEtd, setMrVesselEtd] = useState('')
  const [mrFclOpenDate, setMrFclOpenDate] = useState('')
  const [mrFclOpenTime, setMrFclOpenTime] = useState('')
  const [mrFclCutDate, setMrFclCutDate] = useState('')
  const [mrFclCutTime, setMrFclCutTime] = useState('')
  const [mrIsCancelled, setMrIsCancelled] = useState(false)
  const [mrCancelReason, setMrCancelReason] = useState('')
  const [mrCancelCharge, setMrCancelCharge] = useState('')
  const [mrCancelChargeCurrency, setMrCancelChargeCurrency] = useState('USD')
  // Special only
  const [mrCommodityType, setMrCommodityType] = useState<string>(prefillCommodityType)
  const [mrCommodityName, setMrCommodityName] = useState(prefillCommodityName)
  const [mrSurcharges, setMrSurcharges] = useState<{ type: string; amount: string; currency: string }[]>([])

  // Multi-entry manual rates (procurement can add several rate types per inquiry)
  const [manualEntries, setManualEntries] = useState<ManualRateEntry[]>([])
  // Submit/escalate run one at a time. The ref blocks a second click in the same tick;
  // the state drives the disabled/busy button.
  const [submitting, setSubmitting] = useState(false)
  const submittingRef = useRef(false)
  // Kept across retries so a retry never creates a second rate request or links an option twice
  const createdRequestIdRef = useRef<number | null>(null)
  const linkedOptionKeysRef = useRef<Set<string>>(new Set())

  // Path 3: schedule-linked manual rate entry - holds the schedule row the user wants to attach a rate to
  const [linkedSchedule, setLinkedSchedule] = useState<SelectablePivotRow | null>(null)

  // Enriched schedule+rates data (CS/Sales only)
  const [enrichedData, setEnrichedData] = useState<AggregateScheduleRatesResponse | null>(null)
  const [enrichedLoading, setEnrichedLoading] = useState(false)

  // Incoming schedule details from CS (Procurement view - read-only)
  const [incomingSchedules, setIncomingSchedules] = useState<IncomingScheduleDetail[]>([])
  const [incomingRemark, setIncomingRemark] = useState<string | null>(null)

  // Aggregate schedule + rates data (procurement view)
  const [aggregateData, setAggregateData] = useState<AggregateScheduleRatesResponse | null>(null)
  const [aggregateLoading, setAggregateLoading] = useState(false)
  const [, setOpenScheduleCards] = useState<Set<string>>(new Set())
  // Aggregate rate selections - keys are "schedule_id:rate_type:rate_id" e.g. "3:tariff_rates:42"
  const [selectedAggregateRateIds, setSelectedAggregateRateIds] = useState<Set<string>>(new Set())
  // Schedule-level selections (independent of rate keys - works for rate-less schedules too)
  const [selectedScheduleIds, setSelectedScheduleIds] = useState<Set<number | string>>(new Set())

  // Notes
  const [formNote, setFormNote] = useState('')

  const [tradeLaneStatus, setTradeLaneStatus] = useState<'loading' | 'loaded' | 'error'>('loading')
  // Numbers the manual entries (ids stay unique when two are added in the same millisecond)
  const manualEntrySequenceRef = useRef(0)
  // Per manual entry: the backend saves of its rate rows, each resolving to the rate option to send (null if the save failed)
  const manualRateSavesRef = useRef(new Map<string, Promise<ManualRateOption | null>[]>())

  return {
    mode, setMode, sidebarOpen, setSidebarOpen, dbRates, setDbRates, setDbLoading, dbSearched, setDbSearched,
    selectedIds, skipProcurement, rateRequestId, setRateRequestId,
    tradeLaneList, setTradeLaneList, employeeList, setEmployeeList, setProcurementEmployees, prefillDest,
    prefillCommodityType, prefillCommodityName, mrTab, setMrTab, mrLiner, setMrLiner, mrLinerOther,
    setMrLinerOther, mrTradeLaneId, setMrTradeLaneId, mrOrigin, setMrOrigin, mrDestination, setMrDestination,
    mrServiceLane, setMrServiceLane, mrSalesperson, setMrSalesperson, defaultMrContainer, mrContainers,
    setMrContainers, updateMrContainer, addMrContainer, removeMrContainer, mrValidFrom, setMrValidFrom, mrValidTo,
    setMrValidTo, mrNote, setMrNote, mrSpecialRemark, setMrSpecialRemark, mrFreeTime, setMrFreeTime, mrIsSold,
    setMrIsSold, mrVesselName, setMrVesselName, mrVoyage, setMrVoyage, mrVesselEta, setMrVesselEta, mrVesselEtd,
    setMrVesselEtd, mrFclOpenDate, setMrFclOpenDate, mrFclOpenTime, setMrFclOpenTime, mrFclCutDate,
    setMrFclCutDate, mrFclCutTime, setMrFclCutTime, mrIsCancelled, setMrIsCancelled, mrCancelReason,
    setMrCancelReason, mrCancelCharge, setMrCancelCharge, mrCancelChargeCurrency, setMrCancelChargeCurrency,
    mrCommodityType, setMrCommodityType, mrCommodityName, setMrCommodityName, mrSurcharges, setMrSurcharges,
    manualEntries, setManualEntries, submitting, setSubmitting,
    submittingRef, createdRequestIdRef, linkedOptionKeysRef, linkedSchedule, setLinkedSchedule, enrichedData,
    setEnrichedData, enrichedLoading, setEnrichedLoading, incomingSchedules, setIncomingSchedules, incomingRemark,
    setIncomingRemark, aggregateData, setAggregateData, aggregateLoading, setAggregateLoading,
    setOpenScheduleCards, selectedAggregateRateIds, setSelectedAggregateRateIds, selectedScheduleIds,
    setSelectedScheduleIds, formNote, setFormNote, tradeLaneStatus, setTradeLaneStatus, manualEntrySequenceRef,
    manualRateSavesRef,
  }
}
