import { matchRateContainers, normalizeCode } from './rateContainerMatching'
import { useEffect, useMemo, useState } from 'react'
import { ArrowLeft, ChevronRight, FileText, Send } from 'lucide-react'
import {
  type Inquiry, type Customer, type ContainerLine, type LinerRecord,
  type WorkflowStage, type ActivityEntry, type AggregateRate,
  type SchedulePayload, type IncomingRateRequest, type RouteRatesEntry,
  linerDisplay,
} from '../../types'
import { useRole } from '../../RoleContext'
import { apiFetchAllRates, apiGetTradeLanes, apiGetEmployeesDb, apiGetAuthEmployees, apiCreateVesselRate, apiCreateFakRate, apiCreateSpecialRate, apiCreateRateRequest, apiPatchRateRequestProc, apiAddRateRequestOption, apiGetIncomingRateRequests, apiGetAggregateScheduleRates, apiGetCombinedRates, combinedToAggregateResponse, mergeCombinedResponses, BACKEND_ACTOR_ID } from '../../api'
import { Button, Tooltip, uniqueItems, type Option } from '../ui'
import { formatMoney, sortWithinCurrency } from '../../lib/money'
import { ANY_RATE_TYPE, allows, rateSourcesFor } from '../../lib/access'
import { MR_TAB_LABELS, allInLabel, findLiner, toRateOption, type ManualRateEntry, type ManualRateOption, type ManualRateSave } from './rateCheck/manualRate'
import { ROUTE_RATES_KEY, parseAggKey, pivotEnrichedData, toggleGroup, toggleRow, type SelectablePivotRow, type SelectablePivotResult } from './rateCheck/pivot'
import { InquiryDetailsPanel } from './rateCheck/components'
import { useRateCheckState } from './rateCheck/useRateCheckState'
import type { RateCheckRenderContext } from './rateCheck/context'
import { renderDbSelect } from './rateCheck/DbSelectView'
import { renderManualEntryForm } from './rateCheck/ManualEntryForm'
import { renderBriefSidebar } from './rateCheck/BriefSidebar'
import { renderReviewView } from './rateCheck/ReviewView'

export { SelectablePivotRateTable } from './rateCheck/SelectablePivotRateTable'

interface RateCheckProps {
  inquiry: Inquiry
  container?: ContainerLine
  customers: Customer[]
  variant: 'procurement' | 'cs-sales'
  linerList: LinerRecord[]
  onAdvanceWorkflow: (inquiryId: string, nextStage: WorkflowStage, skipApi?: boolean) => void
  onLogActivity: (entry: Omit<ActivityEntry, 'id' | 'timestamp'>) => void
  onFlash: (msg: string, action?: { label: string; onClick: () => void }) => void
  onGoBack: () => void
  /** Called instead of onGoBack when the rate check results in a quotation-prep advancement (proceed to quotation / send brief to sales). */
  onGoToQuotations?: () => void
}

export default function RateCheck({
  inquiry, container, customers, variant, linerList,
  onAdvanceWorkflow, onLogActivity, onFlash, onGoBack, onGoToQuotations,
}: RateCheckProps) {
  const { activeEmployee, activeRole, features } = useRole()
  // The rate types this person holds (RBAC Phase 5): the server sends only those, NAC only for customers they may see
  const rateSources = useMemo(() => rateSourcesFor(features), [features])
  const hasRateTypes = allows(features, ANY_RATE_TYPE)
  const [ratesRefused, setRatesRefused] = useState(false)
  const noRateTypes = !hasRateTypes || ratesRefused
  const isProcurement = variant === 'procurement'

  const {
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
  } = useRateCheckState({ inquiry, container, activeEmployee })

  // Derived values
  const dest = container?.destination || inquiry.destination
  const uniqueDests = [...new Set(
    inquiry.containers && inquiry.containers.length > 0
      ? inquiry.containers.map(c => c.destination || inquiry.destination).filter(Boolean)
      : [dest].filter(Boolean),
  )]
  const destLabel = uniqueDests.join(', ') || inquiry.destination
  const custData = customers.find(c => c.name.toLowerCase() === inquiry.customer_name.toLowerCase())
  const vesselFieldsReady = mrTab !== 'vessel-spot' || !!(mrVesselName.trim() && mrVoyage.trim() && mrVesselEta && mrVesselEtd && mrFclOpenDate && mrFclCutDate)
  // Case-insensitive liner match (name or SCAC)
  const linerMatch = (name: string) => {
    const n = name.trim().toLowerCase()
    return linerList.some(l => l.name.toLowerCase() === n || l.scac?.toLowerCase() === n)
  }
  const fakFieldsReady = mrTab !== 'fak' || !!(mrValidFrom && mrValidTo && linerMatch(mrLiner))
  const specialFieldsReady = mrTab !== 'special' || !!(mrValidFrom && mrValidTo && linerMatch(mrLiner))
  const selectedTradeLane = tradeLaneList.find(lane => String(lane.trln_id) === mrTradeLaneId)
  const canAddEntry = isProcurement && !!(selectedTradeLane && mrOrigin.trim() && mrDestination.trim() && mrLiner.trim() && mrContainers.some(c => c.rate.trim()) && vesselFieldsReady && fakFieldsReady && specialFieldsReady)
  const hasManualEntries = manualEntries.length > 0
  const hasDbSelections = selectedIds.size > 0
  const hasAggregateSelections = selectedAggregateRateIds.size > 0
  const hasScheduleSelections = selectedScheduleIds.size > 0
  const allContainers: { qty: number; type: string }[] =
    inquiry.containers && inquiry.containers.length > 0
      ? inquiry.containers.map(c => ({ qty: c.quantity, type: c.containerType }))
      : container
        ? [{ qty: container.quantity, type: container.containerType }]
        : inquiry.container_qty
          ? [{ qty: inquiry.container_qty, type: inquiry.container_type ?? '20GP' }]
          : []
  const containerLabel = allContainers.map(c => `${c.qty}x ${c.type}`).join(', ')

  // Enriched pivot for CS/Sales tabular view
  const [incomingRows, setIncomingRows] = useState<IncomingRateRequest[]>([])
  const rateContainers = useMemo(() =>
    isProcurement && incomingRows.some(row => row.cont_id != null)
      ? incomingRows.map(row => ({ id: row.cont_id, type: row.container_type, destination: row.destination }))
      : (inquiry.containers ?? []).map(row => ({ id: row.cont_id, type: row.containerType, destination: row.destination || inquiry.destination })),
    [isProcurement, incomingRows, inquiry.containers, inquiry.destination],
  )

  const matchingContainers = (type: string | null, destination: string | null) =>
    matchRateContainers(rateContainers, type, destination)

  // Only show rates whose container_type + destination match an inquiry
  // container so the user cannot select a rate that will fail at submit.
  const pivotRateAllowed = useMemo(() => {
    const pairs = new Set(
      rateContainers.map(c => `${normalizeCode(c.type)}|${normalizeCode(c.destination)}`),
    )
    return (containerType: string, destination: string) =>
      pairs.has(`${normalizeCode(containerType)}|${normalizeCode(destination)}`)
  }, [rateContainers])

  const enrichedPivot = useMemo<SelectablePivotResult>(
    () => !isProcurement && enrichedData ? pivotEnrichedData(enrichedData, linerList, pivotRateAllowed) : { rows: [], rateTypes: [], containerTypes: [] },
    [isProcurement, enrichedData, linerList, pivotRateAllowed],
  )
  const enrichedEmpty = !isProcurement && enrichedData !== null && enrichedPivot.rows.length === 0

  // Aggregate pivot for Procurement tabular view
  const aggregatePivot = useMemo<SelectablePivotResult>(
    () => isProcurement && aggregateData ? pivotEnrichedData(aggregateData, linerList, pivotRateAllowed) : { rows: [], rateTypes: [], containerTypes: [] },
    [isProcurement, aggregateData, linerList, pivotRateAllowed],
  )

  const handleToggleGroup = (row: SelectablePivotRow, rateType: string) => {
    setSelectedAggregateRateIds(prev => toggleGroup(row, rateType, prev))
    // Auto-select the schedule when any rate group is toggled
    if (row.scheduleId !== ROUTE_RATES_KEY) {
      setSelectedScheduleIds(prev => { const n = new Set(prev); n.add(row.scheduleId); return n })
    }
  }

  const handleToggleRow = (row: SelectablePivotRow) => {
    // Use whichever pivot's rateTypes are relevant - enriched for CS/Sales, aggregate for Procurement
    const rt = isProcurement ? aggregatePivot.rateTypes : enrichedPivot.rateTypes
    setSelectedAggregateRateIds(prev => toggleRow(row, rt, prev))
    // Also mark the schedule as selected
    if (row.scheduleId !== ROUTE_RATES_KEY) {
      setSelectedScheduleIds(prev => { const n = new Set(prev); n.add(row.scheduleId); return n })
    }
  }

  const handleToggleSchedule = (scheduleId: number | string) => {
    setSelectedScheduleIds(prev => {
      const next = new Set(prev)
      if (next.has(scheduleId)) next.delete(scheduleId)
      else next.add(scheduleId)
      return next
    })
  }

  // Path 3: Attach manual rate to a specific schedule
  const handleAttachManualRate = (row: SelectablePivotRow) => {
    console.log('[RateCheck] handleAttachManualRate - row:', JSON.stringify({ scheduleId: row.scheduleId, origin: row.origin, destination: row.destination, originCity: row.originCity, destinationCity: row.destinationCity, linerName: row.linerName, vesselName: row.vesselName }))
    console.log('[RateCheck] handleAttachManualRate - inquiry.origin:', inquiry.origin, 'inquiry.destination:', inquiry.destination)
    setLinkedSchedule(row)
    // Pre-fill form fields from the schedule
    if (row.linerName) setMrLiner(row.linerName)
    // Use schedule UNLOCODEs (row.origin / row.destination) - not inquiry city names
    setMrOrigin(row.origin || inquiry.origin || '')
    setMrDestination(row.destination || prefillDest || '')
    setMrVesselName(row.vesselName || '')
    setMrVoyage(row.voyageNumber || '')
    setMrVesselEtd(row.etd ? row.etd.slice(0, 10) : '')
    setMrVesselEta(row.eta ? row.eta.slice(0, 10) : '')
    setMode('manual-entry')
  }

  // Can proceed to review?
  const canReview = isProcurement
    ? (hasManualEntries || hasAggregateSelections)
    : (hasAggregateSelections || skipProcurement || enrichedEmpty)

  // Auto-fetch DB rates on mount - fan-out fetch then filter client-side by route / container
  useEffect(() => {
    if (rateSources.length === 0) { setDbRates([]); setDbSearched(true); return }
    setDbLoading(true)
    apiFetchAllRates(rateSources)
      .then(rates => {
        const o = (inquiry.origin || '').toLowerCase()
        // Match ANY destination / container type from the inquiry
        const allDests = uniqueDests.map(d => d.toLowerCase())
        const allContTypes = [...new Set(
          (inquiry.containers?.length
            ? inquiry.containers.map(c => c.containerType)
            : [inquiry.container_type ?? '']
          ).filter(Boolean).map(ct => ct.replace(/\s/g, '').toLowerCase()),
        )]

        const filtered = rates.filter(r => {
          const ro  = (r.origin         ?? '').toLowerCase()
          const rd  = (r.destination    ?? '').toLowerCase()
          const rct = (r.container_type ?? '').replace(/\s/g, '').toLowerCase()
          // 1. Origin match (bidirectional substring)
          if (o && ro && !ro.includes(o) && !o.includes(ro)) return false
          // 2. Destination match - match ANY destination from the inquiry
          if (allDests.length && rd && !allDests.some(d => rd.includes(d) || d.includes(rd))) return false
          // 3. Container type match - match ANY container type from the inquiry
          if (allContTypes.length && rct && !allContTypes.some(ct => rct.includes(ct) || ct.includes(rct))) return false
          // Rates that expire before cargo ready date are still shown - marked with a warning
          return true
        })

        // Cheapest first within each currency, the most common currency first: no order across currencies
        setDbRates(sortWithinCurrency(filtered, r => ({ amount: r.rate, currency: r.currency })))
        setDbSearched(true)
      })
      .catch(err => {
        if ((err as { status?: number }).status === 403) setRatesRefused(true)
        setDbRates([]); setDbSearched(true)
      })
      .finally(() => setDbLoading(false))
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  // Auto-fetch combined schedule+rates for CS/Sales — one call per unique destination, then merge
  useEffect(() => {
    if (isProcurement) return
    if (!hasRateTypes) { setEnrichedData({}); return }
    setEnrichedLoading(true)
    Promise.all(
      uniqueDests.map(destination =>
        apiGetCombinedRates({ origin: inquiry.origin, destination, cli_id: inquiry.cli_id ?? undefined }),
      ),
    )
      .then(responses => mergeCombinedResponses(responses))
      .then(combinedToAggregateResponse)
      .then(data => { console.log('[RateCheck] enrichedData keys:', Object.keys(data), 'sample schedule_id:', Object.values(data)[0]?.schedule?.schedule_id); setEnrichedData(data) })
      .catch(err => {
        console.error('[RateCheck] combined rates fetch failed:', err)
        if ((err as { status?: number }).status === 403) setRatesRefused(true)
        setEnrichedData({})
      })
      .finally(() => setEnrichedLoading(false))
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  // Fetch reference data for manual entry (procurement only)
  useEffect(() => {
    if (!isProcurement) return
    apiGetTradeLanes()
      .then(lanes => { setTradeLaneList(lanes); setTradeLaneStatus('loaded') })
      .catch(() => setTradeLaneStatus('error'))
    apiGetEmployeesDb().then(emps => {
      setEmployeeList(emps)
      const assigned = emps.find(e => e.emp_id === inquiry.employee_id)
      if (assigned) setMrSalesperson(assigned.name)
    }).catch(() => {})
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  // Fetch reference data on mount.
  // Procurement: also fetch existing incoming request (CS-created) to get schedule_details + request_id.
  // CS/Sales: rate request creation is deferred to submit/escalation time (so schedules can be included).
  useEffect(() => {
    if (!inquiry.inq_id) { console.warn('[RateCheck] inquiry.inq_id is missing'); return }
    apiGetAuthEmployees('procurement')
      .then(emps => { setProcurementEmployees(emps) })
      .catch(() => {})

    if (isProcurement) {
      // Procurement: fetch the incoming rate request that CS escalated
      apiGetIncomingRateRequests()
        .then(incoming => {
          console.log('[RateCheck] incoming rate requests:', incoming.length, 'looking for inq_id:', inquiry.inq_id)
          // Use == for loose comparison in case of string/number mismatch
          const match = incoming.find(r => r.inq_id == inquiry.inq_id)
          if (match) {
            setIncomingRows(incoming.filter(row => row.request_id === match.request_id))
            console.log('[RateCheck] matched incoming request:', match.request_id, 'schedules:', match.schedule_details?.length ?? 0)
            setRateRequestId(match.request_id)
            setIncomingSchedules(match.schedule_details ?? [])
            setIncomingRemark(match.remark)
            // Fetch aggregate schedule + rates (schedule_ids optional - route_rates always returned)
            if (inquiry.cli_id && hasRateTypes) {
              setAggregateLoading(true)
              apiGetAggregateScheduleRates({ cli_id: inquiry.cli_id, schedule_ids: match.schedules ?? undefined, request_id: match.request_id })
                .then(agg => {
                  console.log('[RateCheck] aggregate schedule rates:', Object.keys(agg).length, 'entries')
                  setAggregateData(agg)
                  // Auto-expand all schedule cards
                  setOpenScheduleCards(new Set(Object.keys(agg).filter(k => k !== ROUTE_RATES_KEY)))
                })
                .catch(err => {
                  console.error('[RateCheck] aggregate rates fetch failed:', err)
                  if ((err as { status?: number }).status === 403) setRatesRefused(true)
                })
                .finally(() => setAggregateLoading(false))
            }
          } else {
            console.warn('[RateCheck] no incoming rate request found for inq_id:', inquiry.inq_id, 'available inq_ids:', incoming.map(r => r.inq_id))
          }
        })
        .catch(err => console.error('[RateCheck] incoming rate request fetch failed:', err))
    }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  // Add current manual form as an entry to the brief
  const addEntryToBrief = () => {
    // The backend requires a valid trade lane on every rate (canAddEntry needs one)
    if (!canAddEntry || !selectedTradeLane) return
    const linId = findLiner(linerList, mrLiner)?.lin_id
    if (!linId) {
      onFlash(`Liner "${mrLiner}" not found in liner list - cannot save rate`)
      return
    }
    const trLnId = selectedTradeLane.trln_id
    const currentLinkedSchedule = linkedSchedule
    // The Route Rates row is not a schedule: a rate attached to it is sent without a schedule_id
    const linkedScheduleId = typeof currentLinkedSchedule?.scheduleId === 'number' ? currentLinkedSchedule.scheduleId : undefined
    const filledContainers = mrContainers.filter(c => c.rate.trim())
    const matchesByType = new Map(filledContainers.map(c => [c.containerType, matchingContainers(c.containerType, mrDestination)]))
    if ([...matchesByType.values()].some(ids => !ids.length)) {
      onFlash('Match each manual rate to a saved container type and destination before saving.')
      return
    }
    const entryId = `mr-${++manualEntrySequenceRef.current}`
    setManualEntries(prev => [...prev, {
      id: entryId,
      scheduleId: linkedScheduleId ?? null,
      scheduleSummary: currentLinkedSchedule
        ? `${currentLinkedSchedule.linerName || '-'} / ${currentLinkedSchedule.vesselName || '-'}${currentLinkedSchedule.voyageNumber ? ` V.${currentLinkedSchedule.voyageNumber}` : ''}`
        : null,
      tab: mrTab, liner: mrLiner, tradeLane: selectedTradeLane.trln_name,
      origin: mrOrigin, destination: mrDestination,
      serviceLane: mrServiceLane, salesperson: mrSalesperson,
      containers: mrContainers.filter(c => c.rate.trim()),
      validFrom: mrValidFrom, validTo: mrValidTo,
      note: mrNote, specialRemark: mrSpecialRemark,
      freeTime: mrFreeTime, isSold: mrIsSold,
      isCancelled: mrIsCancelled, cancelReason: mrCancelReason,
      cancelCharge: mrCancelCharge, cancelChargeCurrency: mrCancelChargeCurrency,
      vesselName: mrVesselName, voyage: mrVoyage,
      vesselEta: mrVesselEta, vesselEtd: mrVesselEtd,
      fclOpenDate: mrFclOpenDate, fclOpenTime: mrFclOpenTime,
      fclCutDate: mrFclCutDate, fclCutTime: mrFclCutTime,
      commodityType: mrCommodityType, commodityName: mrCommodityName,
      surcharges: [...mrSurcharges],
    }])

    // Persist to backend - one POST per filled container row. Each save resolves to the option the brief sends.
    const scheduleId = linkedScheduleId
    const saves: ManualRateSave[] = []
    // label names the rate type and container ("FAK 40HC") so a failure says which row to fix
    const trackSave = (request: Promise<Record<string, unknown>>, rateType: string, idKeys: string[], label: string, containerType: string) => {
      const saved = toRateOption(request, rateType, idKeys, scheduleId, message => onFlash(`ERROR saving ${label} rate: ${message}`))
      for (const cont_id of matchesByType.get(containerType) ?? []) {
        saves.push({ label, option: saved.then(option => option && { ...option, cont_id }) })
      }
    }
    manualRateSavesRef.current.set(entryId, saves)
    const inqId  = inquiry.inq_id

    // Map frontend surcharges to backend SurchargeNew format.
    // rate_id is a placeholder - backend overrides it with the newly created rate's ID.
    const surchargePayload = mrSurcharges
      .filter(s => s.type && s.amount)
      .map(s => ({ rate_id: 0, type: s.type, amt: Number(s.amount), currency: s.currency }))

    if (mrTab === 'vessel-spot') {
      filledContainers.forEach(c => {
        const vesselPayload = {
          inq_id: inqId,
          lin_id: linId,
          voyage: mrVoyage,
          vessel_name: mrVesselName,
          eta: mrVesselEta,
          etd: mrVesselEtd,
          rate: Number(c.rate),
          currency: c.currency,
          fcl_opening: `${mrFclOpenDate}T${mrFclOpenTime || '00:00'}:00`,
          fcl_cutoff:  `${mrFclCutDate}T${mrFclCutTime || '00:00'}:00`,
          origin: mrOrigin,
          destination: mrDestination,
          tr_ln_id: trLnId,
          container_type: c.containerType,
          volume: c.tus.trim() ? (parseInt(c.tus) || 1) : 1,
          free_days: mrFreeTime.trim() || undefined,
          max_weight: c.maxWeight.trim() ? parseInt(c.maxWeight) : undefined,
          note: mrNote || undefined,
          special_remark: mrSpecialRemark || undefined,
          issold: mrIsSold || undefined,
          iscancelled: mrIsCancelled || undefined,
          cancellationreason: mrCancelReason || undefined,
          cancellationfee: mrCancelCharge ? Number(mrCancelCharge) : undefined,
          surcharges: surchargePayload.length > 0 ? surchargePayload : undefined,
          schedule_id: linkedScheduleId,
        }
        console.log('[RateCheck] vessel-spot payload →', JSON.stringify(vesselPayload, null, 2))
        trackSave(apiCreateVesselRate(vesselPayload), 'vessel_by_vessel_rate', ['sr_id', 'srid'], `vessel ${c.containerType}`, c.containerType)
      })
    } else if (mrTab === 'fak') {
      filledContainers.forEach(c => {
        trackSave(apiCreateFakRate({
          lin_id: linId,
          tr_ln_id: trLnId,
          inq_id: inqId,
          valid_from: `${mrValidFrom}T00:00:00`,
          valid_to: `${mrValidTo}T00:00:00`,
          volume: c.tus.trim() ? (parseInt(c.tus) || 1) : 1,
          container_type: c.containerType,
          origin: mrOrigin,
          destination: mrDestination,
          rate: Number(c.rate),
          currency: c.currency,
          free_time: mrFreeTime.trim() || undefined,
          max_weight: c.maxWeight.trim() ? parseInt(c.maxWeight) : undefined,
          note: mrNote || undefined,
          special_remark: mrSpecialRemark || undefined,
          issold: mrIsSold || undefined,
          surcharges: surchargePayload.length > 0 ? surchargePayload : undefined,
          schedule_id: linkedScheduleId,
        }), 'fak_rates', ['fak_id'], `FAK ${c.containerType}`, c.containerType)
      })
    } else {
      // special
      const comId = inquiry.com_ids?.[0] ?? 0
      filledContainers.forEach(c => {
        trackSave(apiCreateSpecialRate({
          lin_id: linId,
          tr_ln_id: trLnId,
          inq_id: inqId,
          com_id: comId,
          valid_from: `${mrValidFrom}T00:00:00`,
          valid_to: `${mrValidTo}T00:00:00`,
          rate: Number(c.rate),
          origin: mrOrigin,
          destination: mrDestination,
          container_type: c.containerType,
          volume: c.tus.trim() ? (parseInt(c.tus) || 1) : 1,
          currency: c.currency,
          free_days: mrFreeTime.trim() || undefined,
          max_weight: c.maxWeight.trim() ? parseInt(c.maxWeight) : undefined,
          note: mrNote || undefined,
          special_remark: mrSpecialRemark || undefined,
          issold: mrIsSold || undefined,
          surcharges: surchargePayload.length > 0 ? surchargePayload : undefined,
          schedule_id: linkedScheduleId,
        }), 'special_rate', ['sprid'], `special ${c.containerType}`, c.containerType)
      })
    }

    // Reset rate-specific fields; keep carrier & route
    setMrContainers([defaultMrContainer()]); setMrValidFrom(''); setMrValidTo('')
    setMrNote(''); setMrSpecialRemark('')
    setMrFreeTime(''); setMrIsSold(false)
    setMrIsCancelled(false); setMrCancelReason(''); setMrCancelCharge(''); setMrCancelChargeCurrency('USD')
    setMrVesselName(''); setMrVoyage('')
    setMrVesselEta(''); setMrVesselEtd('')
    setMrFclOpenDate(''); setMrFclOpenTime('')
    setMrFclCutDate(''); setMrFclCutTime('')
    setMrCommodityType(prefillCommodityType); setMrCommodityName(prefillCommodityName)
    setMrSurcharges([])
    setLinkedSchedule(null)
  }
  const removeEntry = (idx: number) => {
    manualRateSavesRef.current.delete(manualEntries[idx].id)
    setManualEntries(prev => prev.filter((_, i) => i !== idx))
  }

  // Summarise a single manual entry for activity log
  const summariseEntry = (e: ManualRateEntry) => {
    const surNames = surchargeTypeNames(e)
    const p: string[] = [
      `type=${MR_TAB_LABELS[e.tab]}`,
      `liner=${e.liner || '?'}`,
      `route=${e.origin || '?'} → ${e.destination || '?'}`,
    ]
    const cSummary = e.containers.map(c => `${c.containerType || '?'}: ${allInLabel(c, e.surcharges)}`).join('; ')
    if (cSummary) p.push(`containers=[${cSummary}]`)
    if (surNames.length > 0) p.push(`inclusive of ${surNames.join(', ')}`)
    if (e.tradeLane) p.push(`tradeLane=${e.tradeLane}`)
    if (e.freeTime) p.push(`freeDays=${e.freeTime}`)
    if (e.validFrom || e.validTo) p.push(`valid=${e.validFrom || '?'} → ${e.validTo || '?'}`)
    if (e.isSold) p.push('SOLD')
    if (e.isCancelled) p.push(`CANCELLED: ${e.cancelReason || 'no reason'}${e.cancelCharge ? ` (charge: ${e.cancelCharge} ${e.cancelChargeCurrency})` : ''}`)
    if (e.tab === 'vessel-spot' && e.vesselName) p.push(`vessel=${e.vesselName}`)
    return p.join(', ')
  }

  // Helper: build SchedulePayload[] from enriched data for selected schedule IDs
  const getEnrichedSchedulePayloads = (): SchedulePayload[] | undefined => {
    if (!enrichedData) return undefined
    // Union: explicit schedule selections + schedule IDs extracted from rate-key selections
    const fromRateKeys = [...selectedAggregateRateIds].map(k => Number(k.split(':')[0]))
    const wantedIds = new Set<number | string>([...selectedScheduleIds, ...fromRateKeys])
    if (wantedIds.size === 0) return undefined
    // enrichedData keys are array indices (0,1,2…), NOT schedule_ids - match by schedule.schedule_id
    const payloads: SchedulePayload[] = []
    for (const [key, entry] of Object.entries(enrichedData)) {
      if (key === ROUTE_RATES_KEY || !('schedule' in entry)) continue
      const s = entry.schedule
      if (!wantedIds.has(s.schedule_id)) continue
      payloads.push({
        scac: s.scac,
        lin_id: s.lin_id,
        service_name: s.service_name ?? null,
        vessel_name: s.vessel_name,
        voyage_number: s.voyage_number,
        origin_unloc: s.origin_unloc,
        origin_city_name: s.origin_city_name ?? null,
        destination_unloc: s.destination_unloc,
        destination_city_name: s.destination_city_name ?? null,
        origin_departure_date: s.origin_departure_date,
        destination_arrival_date: s.destination_arrival_date,
        terminal_cutoff: s.terminal_cutoff ?? null,
        bk_cutoff: s.bk_cutoff ?? null,
        si_cutoff: s.si_cutoff ?? null,
        vgm_cutoff: s.vgm_cutoff ?? null,
        total_duration: s.total_duration,
        schedule_type: s.schedule_type,
        legs: s.legs ?? null,
      })
    }
    console.log('[RateCheck] getEnrichedSchedulePayloads:', wantedIds.size, 'wanted →', payloads.length, 'matched')
    return payloads.length > 0 ? payloads : undefined
  }

  // Helper: create a CS/Sales rate request
  const createCsRateRequest = (remark: string, isGiven: boolean) => {
    const schedules = getEnrichedSchedulePayloads()
    console.log('[RateCheck] createCsRateRequest:', { inq_id: inquiry.inq_id, is_given: isGiven, remark, selected_schedules: schedules })
    return apiCreateRateRequest({
      inq_id: inquiry.inq_id!,
      emp_id_requested: BACKEND_ACTOR_ID,
      is_given: isGiven,
      remark,
      selected_schedules: schedules ?? [],
    })
  }

  const errMsg = (err: unknown) => (err instanceof Error ? err.message : String(err)).slice(0, 160)

  const runExclusive = async (fn: () => Promise<void>) => {
    if (submittingRef.current) return
    submittingRef.current = true
    setSubmitting(true)
    try {
      await fn()
    } finally {
      submittingRef.current = false
      setSubmitting(false)
    }
  }

  // Create the CS/Sales rate request once; a retry after a partial failure reuses it
  const ensureCsRateRequest = async (remark: string, isGiven: boolean): Promise<number | undefined> => {
    if (createdRequestIdRef.current != null) return createdRequestIdRef.current
    const res = await createCsRateRequest(remark, isGiven)
    const id = res?.request_id
    if (id != null) createdRequestIdRef.current = id
    return id
  }

  type OptionLink = { key: string; payload: Parameters<typeof apiAddRateRequestOption>[1] }
  // Link rate options, skipping any already linked by an earlier attempt. Throws if any fail.
  const linkOptions = async (requestId: number, links: OptionLink[]) => {
    const pending = links.filter(l => !linkedOptionKeysRef.current.has(l.key))
    const results = await Promise.allSettled(pending.map(l => apiAddRateRequestOption(requestId, l.payload)))
    results.forEach((r, i) => { if (r.status === 'fulfilled') linkedOptionKeysRef.current.add(pending[i].key) })
    const failed = results.filter((r): r is PromiseRejectedResult => r.status === 'rejected')
    if (failed.length > 0) {
      console.error('[RateCheck] rate option link failed:', failed.map(f => f.reason))
      throw new Error(`${failed.length} of ${pending.length} rate option(s) failed to link: ${errMsg(failed[0].reason)}`)
    }
  }

  // Submit handler
  const handleSubmit = () => runExclusive(async () => {
    // Non-procurement branches: create rate request at submit time (includes schedules)
    if (!isProcurement && skipProcurement) {
      try {
        await createCsRateRequest(
          `Procurement escalation skipped. CS/Sales proceeding directly to quotation for ${inquiry.inq_id}. ${inquiry.origin} → ${destLabel}. ${formNote || ''}`.trim(),
          true,
        )
      } catch (err) {
        console.error('[RateCheck] rate request create failed:', err)
        onFlash(`Could not create the rate request: ${errMsg(err)}`)
        return
      }
      onAdvanceWorkflow(inquiry.id, 'quotation-prep')
      onLogActivity({
        actor_role: activeRole,
        actor_id: activeEmployee.id,
        action: `Rate check completed. Procurement escalation skipped - sent directly to Sales for quotation.`,
        ref_type: 'inquiry',
        ref_id: inquiry.id,
        customer_name: inquiry.customer_name,
        pushed_to: 'Sales',
        notes: formNote || `${inquiry.origin} → ${destLabel} - procurement escalation skipped`,
      })
      onFlash(`${inquiry.id} → Skipped Procurement, sent to Sales`)
      ;(onGoToQuotations ?? onGoBack)()
      return
    }
    if (!isProcurement && !hasDbSelections && !hasAggregateSelections) {
      try {
        await createCsRateRequest(
          `No suitable rates found. Escalating to Procurement for rate sourcing. ${inquiry.inq_id}: ${inquiry.origin} → ${destLabel}. ${formNote || ''}`.trim(),
          false,
        )
      } catch (err) {
        console.error('[RateCheck] rate request create failed:', err)
        onFlash(`Could not escalate to Procurement: ${errMsg(err)}`)
        return
      }
      onAdvanceWorkflow(inquiry.id, 'procurement-request')
      onLogActivity({
        actor_role: activeRole,
        actor_id: activeEmployee.id,
        action: `No suitable rates found. Escalated to Procurement for rate sourcing.`,
        ref_type: 'inquiry',
        ref_id: inquiry.id,
        customer_name: inquiry.customer_name,
        pushed_to: 'Procurement',
        notes: formNote || `${inquiry.origin} → ${destLabel} - escalated to procurement`,
      })
      onFlash(`${inquiry.id} → Escalated to Procurement`)
      onGoBack()
      return
    }

    // Combined: DB selections + manual entries + aggregate selections (procurement) or DB only (cs-sales)
    const selected = hasDbSelections ? dbRates.filter(r => selectedIds.has(r.id)) : []
    const dbSummary = selected.map(r => `${r.liner_name || 'N/A'} ${r.source_type} ${formatMoney(r.rate ?? 0, r.currency)} (${r.container_type || 'N/A'})`).join('; ')
    const manualSummary = manualEntries.map(e => summariseEntry(e)).join(' || ')

    const totalCount = selected.length + manualEntries.length + selectedAggregateRateIds.size
    const actionParts: string[] = []
    if (selected.length) actionParts.push(`${selected.length} DB rate(s)`)
    if (selectedAggregateRateIds.size) actionParts.push(`${selectedAggregateRateIds.size} schedule rate(s)`)
    if (manualEntries.length) actionParts.push(`${manualEntries.length} manual rate(s)`)

    const briefRemark = isProcurement
      ? [
          `Rate brief sent to Sales for ${inquiry.inq_id}.`,
          actionParts.length ? `Rates: ${actionParts.join(' + ')}.` : '',
          manualSummary ? `Manual: ${manualSummary}.` : '',
          formNote ? `Message: ${formNote}` : '',
        ].filter(Boolean).join(' ')
      : [
          `CS/Sales rate check completed for ${inquiry.inq_id}.`,
          `${totalCount} rate(s) selected.`,
          dbSummary ? `Rates: ${dbSummary}.` : '',
          selectedAggregateRateIds.size > 0 ? `${selectedAggregateRateIds.size} enriched schedule rate(s).` : '',
          formNote ? `Note: ${formNote}` : '',
        ].filter(Boolean).join(' ')

    // Rate request option mapping
    const RATE_TYPE_MAP: Record<string, string> = {
      tariff: 'tariff_rates', nac: 'nac', contracted: 'contracted_rates',
      vessel: 'vessel_by_vessel_rate', fak: 'fak_rates', special: 'special_rate',
    }

    type ScopedOption = ManualRateOption & { cont_id: number }
    const selectedOptions: ScopedOption[] = []
    const addOptions = (rateType: string, rateId: number, type: string | null, destination: string | null, scheduleId?: number) => {
      const containerIds = matchingContainers(type, destination)
      if (!containerIds.length || !Number.isInteger(rateId) || rateId <= 0) {
        return false
      }
      for (const cont_id of containerIds) {
        selectedOptions.push({ cont_id, rate_type: rateType, rate_id: rateId, ...(scheduleId != null ? { schedule_id: scheduleId } : {}) })
      }
      return true
    }
    const aggregate = isProcurement ? aggregateData : enrichedData
    for (const key of selectedAggregateRateIds) {
      const selection = parseAggKey(key)
      if (!selection) continue

      // Look up the rate in the aggregate data.  When multiple destinations
      // share a vessel the same schedule_id can appear in several entries,
      // so iterate until the rate_id is actually found.
      let rate: { rate_id: number; container_type: string; destination?: string } | undefined
      let schedDest: string | null = null

      if (selection.scheduleId == null) {
        const rr = aggregate?.[ROUTE_RATES_KEY]
        rate = rr?.[selection.rateType as keyof RouteRatesEntry]?.find(r => r.rate_id === selection.rateId)
      } else {
        for (const row of Object.values(aggregate ?? {})) {
          if (Number(row.schedule?.schedule_id) !== selection.scheduleId) continue
          const found = row[selection.rateType as keyof RouteRatesEntry]?.find(r => r.rate_id === selection.rateId)
          if (found) { rate = found; schedDest = row.schedule?.destination_unloc ?? null; break }
        }
      }

      // Use || (not ??) so empty-string destinations/types fall back properly
      const type = rate?.container_type || null
      const dest = (rate && 'destination' in rate ? (rate as AggregateRate).destination : null) || schedDest || null

      if (!addOptions(selection.rateType, selection.rateId, type, dest, selection.scheduleId)) {
        const ctrs = rateContainers.map(c => `${c.type}→${c.destination}`).join(', ')
        onFlash(`Selected rate (${type ?? '?'} / ${dest ?? '?'}) does not match any inquiry container. Your containers: ${ctrs}`)
        return
      }
    }
    for (const rate of selected) {
      const [prefix, id] = rate.id.split(':')
      if (!addOptions(RATE_TYPE_MAP[prefix] ?? prefix, Number(id), rate.container_type, rate.destination)) {
        const ctrs = rateContainers.map(c => `${c.type}→${c.destination}`).join(', ')
        onFlash(`Selected rate (${rate.container_type ?? '?'} / ${rate.destination ?? '?'}) does not match any inquiry container. Your containers: ${ctrs}`)
        return
      }
    }
    const optionKey = (option: ScopedOption) => JSON.stringify([option.cont_id, option.rate_type, option.rate_id, option.schedule_id])

    // Every step below must succeed before the workflow advances or the page navigates away.
    if (isProcurement) {
      // Procurement: one PATCH carries is_given, the remark and every option. The backend replaces the
      // request's options with the ones sent, so options are not POSTed one by one (they would be wiped).
      const manualSaves = manualEntries.flatMap(entry =>
        manualRateSavesRef.current.get(entry.id) ?? [{ label: MR_TAB_LABELS[entry.tab], option: Promise.resolve(null) }])
      const manualOptions = await Promise.all(manualSaves.map(save => save.option))
      const failedLabels = manualSaves.filter((_, i) => manualOptions[i] === null).map(save => save.label)
      if (failedLabels.length > 0) {
        onFlash(`Not sent. These manual rates could not be saved: ${failedLabels.join(', ')}. Remove the affected entry and add it again before sending.`)
        return
      }
      const savedOptions = manualOptions.filter((option): option is ScopedOption => option?.cont_id != null)
      const procOptions = [...new Map([...savedOptions, ...selectedOptions].map(option => [optionKey(option), option])).values()]
      if (procOptions.length === 0) {
        onFlash('Select or save at least one rate before sending the brief')
        return
      }
      // No incoming request (the CS request was never created or failed): create one. Kept, so a retry reuses it.
      let reqId = rateRequestId
      if (!reqId) {
        try {
          const created = await apiCreateRateRequest({
            inq_id: inquiry.inq_id!,
            emp_id_requested: BACKEND_ACTOR_ID,
            is_given: false,
            remark: `Auto-created by Procurement (CS rate request was missing). ${briefRemark}`,
            selected_schedules: [],
          })
          reqId = created.request_id
          setRateRequestId(reqId)
        } catch (err) {
          console.error('[RateCheck] procurement: failed to create rate request:', err)
          onFlash(`Could not create the rate request: ${errMsg(err)}`)
          return
        }
      }
      try {
        await apiPatchRateRequestProc(reqId, { is_given: true, remark: briefRemark, options: procOptions })
      } catch (err) {
        console.error('[RateCheck] send rate brief failed:', err)
        onFlash(`Could not send the rate brief: ${errMsg(err)}`)
        return
      }
    } else {
      // CS/Sales: create the rate request (once), then link the selected rate options
      let reqId: number | undefined
      try {
        reqId = await ensureCsRateRequest(briefRemark, true)
      } catch (err) {
        console.error('[RateCheck] rate request create failed:', err)
        onFlash(`Could not create the rate request: ${errMsg(err)}`)
        return
      }
      if (reqId) {
        const links: OptionLink[] = [...new Map(selectedOptions.map(option => [optionKey(option), option])).values()]
          .map(option => ({ key: optionKey(option), payload: { ...option, request_id: reqId } }))
        try {
          await linkOptions(reqId, links)
        } catch (err) {
          onFlash(`Rate request created, but ${errMsg(err)}. Press the button again to retry the rest.`)
          return
        }
      }
    }

    // Advance local state (backend may already have auto-advanced via options above - idempotent)
    onAdvanceWorkflow(inquiry.id, 'quotation-prep')

    const notesParts = [`Customer: ${inquiry.customer_name} (${custData?.tier ?? 'N/A'})`, `Route: ${inquiry.origin} → ${destLabel}`]
    if (selectedAggregateRateIds.size) notesParts.push(`Schedules: ${selectedAggregateRateIds.size} selected`)
    if (manualSummary) notesParts.push(`Manual Rates: ${manualSummary}`)

    onLogActivity({
      actor_role: activeRole,
      actor_id: activeEmployee.id,
      action: isProcurement
        ? `Procurement rate check completed. ${actionParts.join(' + ')} sent to Sales.`
        : `Multi-source rate check completed. ${totalCount} rate(s) selected. Proceeding to quotation.`,
      ref_type: 'inquiry',
      ref_id: inquiry.id,
      customer_name: inquiry.customer_name,
      pushed_to: 'Sales',
      notes: formNote ? `${formNote} | ${notesParts.join(' | ')}` : notesParts.join(' | '),
    })
    onFlash(isProcurement
      ? `${inquiry.id} → Rate brief sent to Sales (${actionParts.join(' + ')})`
      : `${inquiry.id} → ${totalCount} rate(s) - proceeding to quotation`
    )
    ;(onGoToQuotations ?? onGoBack)()
  })

  // Direct escalation to procurement (cs-sales, always available)
  const handleEscalate = () => runExclusive(async () => {
    const schedPayloads = getEnrichedSchedulePayloads()
    const schedCount = schedPayloads?.length ?? 0
    const schedNote = schedCount > 0
      ? `Escalated to Procurement with ${schedCount} selected schedule(s) for rate sourcing.`
      : `Escalated to Procurement for rate sourcing.`
    try {
      const res = await createCsRateRequest(
        `${schedNote} ${inquiry.inq_id}: ${inquiry.origin} → ${destLabel}. Customer: ${inquiry.customer_name}. ${formNote || ''}`.trim(),
        false,
      )
      console.log('[RateCheck] escalation rate request created:', res)
    } catch (err) {
      console.error('[RateCheck] rate request create failed:', err)
      onFlash(`Could not escalate to Procurement: ${errMsg(err)}`)
      return
    }
    onAdvanceWorkflow(inquiry.id, 'procurement-request')
    onLogActivity({
      actor_role: activeRole,
      actor_id: activeEmployee.id,
      action: schedNote,
      ref_type: 'inquiry',
      ref_id: inquiry.id,
      customer_name: inquiry.customer_name,
      pushed_to: 'Procurement',
      notes: formNote || `${inquiry.origin} → ${destLabel} - escalated to procurement${schedCount > 0 ? ` (${schedCount} schedules)` : ''}`,
    })
    onFlash(`${inquiry.id} → Escalated to Procurement${schedCount > 0 ? ` (${schedCount} schedules)` : ''}`)
    onGoBack()
  })

  const displayRates = dbRates

  // Helper: list surcharge type names for "inclusive of ..." label
  const surchargeTypeNames = (e: ManualRateEntry) =>
    e.surcharges.filter(s => s.type && s.amount).map(s => s.type)

  // ── Resolve review action label & icon ──
  const getReviewAction = () => {
    const procTotalSelected = selectedAggregateRateIds.size + manualEntries.length
    if (isProcurement && procTotalSelected > 0) {
      return {
        label: `Push to Sales (${procTotalSelected} rate${procTotalSelected !== 1 ? 's' : ''})`,
        icon: <Send size={14} aria-hidden="true" />,
      }
    }
    if (hasDbSelections) {
      return {
        label: `Go to Quotation (${selectedIds.size} rate${selectedIds.size !== 1 ? 's' : ''})`,
        icon: <ChevronRight size={14} aria-hidden="true" />,
      }
    }
    if (!isProcurement && hasAggregateSelections) {
      return {
        label: `Go to Quotation (${selectedAggregateRateIds.size} rate${selectedAggregateRateIds.size !== 1 ? 's' : ''})`,
        icon: <ChevronRight size={14} aria-hidden="true" />,
      }
    }
    if (!isProcurement && skipProcurement) {
      return { label: 'Skip Procurement - Go to Quotation', icon: <ChevronRight size={14} aria-hidden="true" /> }
    }
    if (!isProcurement) {
      return { label: 'Escalate to Procurement', icon: <ChevronRight size={14} aria-hidden="true" /> }
    }
    // Procurement fallback
    return { label: 'Push to Sales', icon: <Send size={14} aria-hidden="true" /> }
  }

  const reviewAction = getReviewAction()

  // Options for the manual entry controls
  const preferredLinerOptions: Option[] = [
    { value: '', label: 'Select preferred liner' },
    ...(inquiry.preferred_liners || []).map(name => {
      const lr = linerList.find(x => x.name === name)
      return { value: name, label: lr ? linerDisplay(lr) : name }
    }),
    { value: '__other__', label: 'Other' },
  ]
  const linerItems = useMemo(() => uniqueItems(linerList.map(l => ({ value: l.name, description: linerDisplay(l) }))), [linerList])
  // A lane without an id cannot be saved, so it is not offered
  const tradeLaneOptions: Option[] = tradeLaneList.filter(t => t.trln_id != null).map(t => ({ value: String(t.trln_id), label: t.trln_name }))
  const tradeLanePlaceholder = tradeLaneStatus === 'loading' ? 'Loading trade lanes…'
    : tradeLaneStatus === 'error' ? 'Could not load trade lanes'
      : tradeLaneOptions.length ? 'Select trade lane' : 'No trade lanes available'
  const serviceLaneItems = uniqueItems(tradeLaneList.map(t => ({ value: t.trln_name })))
  // Optional field: the empty choice stays selectable
  const salesContactOptions: Option[] = [{ value: '', label: 'Select sales contact' }, ...employeeList.map(e => ({ value: e.name, label: e.name }))]

  const backLabel = mode === 'review' ? 'Back to Edit' : mode === 'manual-entry' ? 'Back to Rate Check' : 'Back to Workspace'
  const inquiryPanel = (
    <InquiryDetailsPanel
      inquiry={inquiry}
      container={container}
      custData={custData}
      dest={dest}
      containerLabel={containerLabel}
    />
  )

  // Everything the views below read from this render (type in rateCheck/context.ts)
  const ctx: RateCheckRenderContext = {
    inquiry, linerList, onGoBack, activeEmployee, activeRole, isProcurement, setMode, sidebarOpen, setSidebarOpen,
    dbSearched, selectedIds, skipProcurement, mrTab, setMrTab, mrLiner, setMrLiner, mrLinerOther, setMrLinerOther,
    mrTradeLaneId, setMrTradeLaneId, mrOrigin, setMrOrigin, mrDestination, setMrDestination, mrServiceLane,
    setMrServiceLane, mrSalesperson, setMrSalesperson, mrContainers, updateMrContainer, addMrContainer,
    removeMrContainer, mrValidFrom, setMrValidFrom, mrValidTo, setMrValidTo, mrNote, setMrNote, mrSpecialRemark,
    setMrSpecialRemark, mrFreeTime, setMrFreeTime, mrIsSold, setMrIsSold, mrVesselName, setMrVesselName, mrVoyage,
    setMrVoyage, mrVesselEta, setMrVesselEta, mrVesselEtd, setMrVesselEtd, mrFclOpenDate, setMrFclOpenDate,
    mrFclOpenTime, setMrFclOpenTime, mrFclCutDate, setMrFclCutDate, mrFclCutTime, setMrFclCutTime, mrIsCancelled,
    setMrIsCancelled, mrCancelReason, setMrCancelReason, mrCancelCharge, setMrCancelCharge,
    mrCancelChargeCurrency, setMrCancelChargeCurrency, mrCommodityType, setMrCommodityType, mrCommodityName,
    setMrCommodityName, mrSurcharges, setMrSurcharges, manualEntries, submitting, linkedSchedule,
    setLinkedSchedule, enrichedData, enrichedLoading, incomingSchedules, incomingRemark, aggregateData,
    aggregateLoading, selectedAggregateRateIds, selectedScheduleIds, formNote, setFormNote, dest: destLabel, custData, noRateTypes,
    canAddEntry, hasManualEntries, hasDbSelections, hasAggregateSelections, hasScheduleSelections, containerLabel,
    enrichedPivot, aggregatePivot, handleToggleGroup, handleToggleRow, handleToggleSchedule,
    handleAttachManualRate, canReview, addEntryToBrief, removeEntry, handleSubmit, handleEscalate, displayRates,
    surchargeTypeNames, reviewAction, preferredLinerOptions, linerItems, tradeLaneOptions,
    tradeLanePlaceholder, serviceLaneItems, salesContactOptions, inquiryPanel,
  }

  return (
    <div className="mx-auto max-w-[1280px]">
      {/* Header */}
      <div className="mb-5 flex items-center gap-3">
        <Tooltip content={backLabel}>
          <Button
            size="sm"
            className="w-7 px-0"
            icon={<ArrowLeft size={16} aria-hidden="true" />}
            aria-label={backLabel}
            onClick={
              mode === 'review' ? () => setMode(hasManualEntries ? 'manual-entry' : 'db-select')
              : mode === 'manual-entry' ? () => { setMode('db-select'); setLinkedSchedule(null) }
              : onGoBack
            }
          />
        </Tooltip>
        <div>
          <div className="flex items-center gap-2 text-title font-bold text-fg">
            <FileText size={18} className="text-primary" aria-hidden="true" />
            {mode === 'manual-entry' ? (linkedSchedule ? 'Attach Rate to Schedule' : 'Manual Rate Entry') : mode === 'review' ? 'Review Rate Brief' : 'Rate Check'}
          </div>
          <div className="mt-0.5 text-control text-fg-muted">
            {inquiry.customer_name} · {inquiry.origin} → {uniqueDests.join(', ')}
            {containerLabel && ` · ${containerLabel}`}
          </div>
        </div>
      </div>

      {/* Card body */}
      <div className="rounded-card border border-line-soft bg-surface p-6">
        {mode === 'db-select' ? (
          /* ════════════════ DB-SELECT SCREEN - two-column ════════════════ */
          renderDbSelect(ctx)
        ) : mode === 'manual-entry' ? (
          /* ════════════════ MANUAL-ENTRY SCREEN ════════════════ */
          <div className="flex max-[1360px]:flex-wrap">

            {/* ── LEFT: Inquiry details (same panel as db-select) ── */}
            {inquiryPanel}

            {/* ── CENTER: Manual entry form ── */}
            {renderManualEntryForm(ctx)}

            {/* Right sidebar, below the form where there is no room for three columns */}
            {renderBriefSidebar(ctx)}
          </div>
        ) : (
          /* ════════════════ REVIEW SCREEN ════════════════ */
          renderReviewView(ctx)
        )}
      </div>
    </div>
  )
}
