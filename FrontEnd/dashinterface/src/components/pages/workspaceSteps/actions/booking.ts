import { canBookAcceptedOptionsTogether } from '../quotationAcceptance'
// Booking and vessel: booking request, RA review, liner confirmation, vessel schedule and vessel booking.

import type { Booking } from '../../../../types'
import { BACKEND_ACTOR_ID } from '../../../../api'
import type { WorkspaceItem } from '../types'
import { buildInttraPrefill, findBookingLiner } from '../inttraForm'
import type { UseWorkspaceActionsParams, NextStepAction } from './params'

export function acknowledgeProcurementAction(p: UseWorkspaceActionsParams, item: WorkspaceItem) {
  const { activeRole, activeEmployee, onAcknowledgeProcurement, onLogActivity } = p
  const { booking } = item.sourceData
  onAcknowledgeProcurement(booking.id)
  onLogActivity({
    actor_role: activeRole,
    actor_id: activeEmployee.id,
    action: `Acknowledged urgent booking ${booking.id}`,
    ref_type: 'booking',
    ref_id: booking.id,
    customer_name: booking.customer_name,
    pushed_to: 'CS',
    notes: 'Procurement acknowledged urgent bypass booking.',
  })
}

export function bookingRequestAction(p: UseWorkspaceActionsParams, item: WorkspaceItem) {
  const {
    activityLog, linerList, setActionModal, setFormNote, setBkShippingLine, setBkContainerType,
    setBkQuantity, setBkContainers, setBkCommodity, setBkCargoReadyDate, setBkVessel, setBkVesselEtd,
    setBkVoyage, setBkPod, setBkContractNo, setBkAgreedRate, setBkRateRemark, setBkDeliveryTerm,
    setBkHsCode, setBkBlType, setBkBookingType, setBkReeferTemp, setBkDeliveryAgent, setBkSpecificRouting,
  } = p
  // Pre-fill from accepted quotation data (GET /quotations/accepted)
  const { inquiry: brInq, acceptedQuotation: aq } = item.sourceData
  setFormNote('')

  // Use accepted quotation data for structured pre-fill when available
  if (aq) {
    // Resolve liner name from lin_id
    const resolvedLiner = aq.lin_id ? linerList.find(l => l.lin_id === aq.lin_id)?.name ?? '' : ''
    const ctFmt = (ct: string) => ct.replace(/\s+/g, '').replace(/(\d{2})(.*)/,(_, sz: string, tp: string) => `${sz}'${tp}`)
    const fmtContainer = ctFmt(aq.container_type || "20GP")

    setBkShippingLine(resolvedLiner)
    setBkContainerType(fmtContainer)
    setBkQuantity(aq.qty || 1)
    setBkContainers((item.sourceData.acceptedOptions ?? [aq]).map((option: typeof aq) => ({
      type: ctFmt(option.container_type || '20GP'), qty: option.qty ?? 1,
    })))
    setBkCommodity(brInq?.containers?.[0]?.commodityName ?? '')
    setBkCargoReadyDate(aq.cargo_ready_date ?? brInq?.cargo_ready_date ?? '')
    setBkDeliveryTerm(aq.delivery_term ?? brInq?.incoterm ?? '')
    setBkHsCode(aq.hs_code ?? brInq?.containers?.[0]?.hs_code ?? '')
    setBkVessel(aq.vessel ?? '')
    setBkVesselEtd(aq.vessel_etd ? aq.vessel_etd.split('T')[0] : '')
    setBkVoyage(aq.voyage ?? '')
    setBkPod(aq.destination ?? brInq?.destination ?? '')
    setBkAgreedRate(aq.agreed_rate != null ? String(aq.agreed_rate) : '')
    setBkRateRemark(aq.rate_remark ?? '')
    setBkContractNo('')
    setBkBlType('')
    setBkBookingType('')
    setBkReeferTemp('')
    setBkDeliveryAgent('')
    setBkSpecificRouting('')
  } else {
    // Fallback: legacy pre-fill from inquiry data + activity log
    const allCtx = activityLog.filter(a => a.ref_id === brInq.id)
    let liner = ''
    let container = ''
    let qty = ''
    for (const entry of allCtx) {
      const n = entry.notes ?? ''
      const rateMatch = n.match(/Selected rates?:\s*(\w[\w\s-]*?)\s+\$/i)
      if (rateMatch && !liner) liner = rateMatch[1].trim()
      const manualMatch = n.match(/Manual Rate:\s*(\w[\w\s-]*?)\s+\$/i)
      if (manualMatch && !liner) liner = manualMatch[1].trim()
      const cMatch = n.match(/(\d{2}['']?\s*(?:GP|HC|OT|FR|RF))/i)
      if (cMatch && !container) container = cMatch[1].replace(/\s/g, '')
      const qMatch = n.match(/(\d+)\s*x\s*\d{2}['']?\s*(?:GP|HC|OT|FR|RF)/i)
      if (qMatch && !qty) qty = qMatch[1]
    }
    if (!container) container = brInq.request?.match(/(\d{2}['']?\s*(?:GP|HC|OT|FR|RF))/i)?.[1]?.replace(/\s/g, '') ?? ''
    if (!qty) qty = brInq.request?.match(/(\d+)/)?.[1] ?? '1'
    if (!liner && brInq.preferred_liners?.length) liner = brInq.preferred_liners[0]

    setBkShippingLine(liner)
    setBkContainerType(container || "20'GP")
    setBkQuantity(parseInt(qty, 10) || 1)
    const ctFmt = (ct: string) => ct.replace(/\s+/g, '').replace(/(\d{2})(.*)/,(_, sz: string, tp: string) => `${sz}'${tp}`)
    if (brInq.containers && brInq.containers.length > 0) {
      setBkContainers(brInq.containers.map((c: { containerType: string; quantity: number }) => ({ type: ctFmt(c.containerType), qty: c.quantity })))
    } else {
      setBkContainers([{ type: container || "20'GP", qty: parseInt(qty, 10) || 1 }])
    }
    setBkCommodity(brInq.containers?.[0]?.commodityName ?? '')
    setBkCargoReadyDate(brInq.cargo_ready_date ?? '')
    setBkDeliveryTerm(brInq.incoterm ?? '')
    setBkHsCode(brInq.containers?.[0]?.hs_code ?? '')
    setBkVessel('')
    setBkVesselEtd('')
    setBkVoyage('')
    setBkPod(brInq.destination ?? '')
    setBkContractNo('')
    setBkAgreedRate('')
    setBkRateRemark('')
    setBkBlType('')
    setBkBookingType('')
    setBkReeferTemp('')
    setBkDeliveryAgent('')
    setBkSpecificRouting('')
  }
  setActionModal(item)
}

export function reviewBookingRequestAction(p: UseWorkspaceActionsParams, item: WorkspaceItem) {
  const {
    setActionModal, setFormNote, setBkShippingLine, setBkContainerType, setBkQuantity, setBkContainers,
    setBkCommodity, setBkCargoReadyDate, setBkVessel, setBkVesselEtd, setBkVoyage, setBkPod,
    setBkContractNo, setBkAgreedRate, setBkRateRemark, setBkDeliveryTerm, setBkHsCode, setBkBlType,
    setBkBookingType, setBkReeferTemp, setBkDeliveryAgent, setBkSpecificRouting, setBkRaNumber,
  } = p
  // Pre-fill form fields from the backend booking record
  const rbBkg = item.sourceData.booking as Booking
  setBkShippingLine(rbBkg.shipping_line ?? '')
  setBkContainerType(rbBkg.container_type ?? "20'GP")
  setBkQuantity(rbBkg.quantity ?? 1)
  setBkContainers([{ type: rbBkg.container_type ?? "20'GP", qty: rbBkg.quantity ?? 1 }])
  setBkCommodity(rbBkg.commodity ?? '')
  setBkCargoReadyDate(rbBkg.cargo_ready_date ?? '')
  setBkVessel(rbBkg.vessel_name ?? '')
  setBkVesselEtd(rbBkg.vessel_etd ?? '')
  setBkVoyage(rbBkg.voyage_number ?? '')
  setBkPod(rbBkg.destination ?? '')
  setBkContractNo(rbBkg.contract_no ?? '')
  setBkAgreedRate(rbBkg.agreed_rate != null ? String(rbBkg.agreed_rate) : '')
  setBkRateRemark(rbBkg.rate_remark ?? '')
  setBkDeliveryTerm(rbBkg.delivery_term ?? '')
  setBkHsCode(rbBkg.hs_code ?? '')
  setBkBlType((rbBkg.bl_type as 'OBL' | 'Seaway Bill' | undefined) ?? '')
  setBkBookingType((rbBkg.booking_type as 'Spot' | 'FAK' | undefined) ?? '')
  setBkReeferTemp(rbBkg.reefer_temp ?? '')
  setBkDeliveryAgent(rbBkg.delivery_agent ?? '')
  setBkSpecificRouting(rbBkg.specific_routing ?? '')
  setBkRaNumber(rbBkg.ra_number ?? '')
  setFormNote('')
  setActionModal(item)
}

export function confirmLinerBookingAction(p: UseWorkspaceActionsParams, item: WorkspaceItem) {
  const { inquiries, linerList, activeEmployee, setActionModal, setFormNote, setLinerBooked, setInttraForm, setInttraError, setBackendValidation } = p
  setLinerBooked('')
  setFormNote('')
  // Prefill INTTRA form from booking + inquiry data
  const cbBkg = item.sourceData.booking as Booking
  const cbInq = inquiries.find(i => i.inq_id === cbBkg.inq_id)
  const cbLiner = findBookingLiner(cbBkg, linerList)
  setInttraForm(buildInttraPrefill(cbBkg, cbInq, cbLiner, activeEmployee.name))
  setInttraError(null)
  // Drop the previous booking's backend validation so its can_submit=false can't block this one
  setBackendValidation(null)
  setActionModal(item)
}

export function confirmBookingAction(p: UseWorkspaceActionsParams, item: WorkspaceItem) {
  const { setActionModal, setFormVessel, setFormVoyage, setFormNote } = p
  setFormVessel('')
  setFormVoyage('')
  setFormNote('')
  setActionModal(item)
}

export function saveVesselScheduleAction(p: UseWorkspaceActionsParams, item: WorkspaceItem) {
  const {
    setActionModal, setFormVessel, setFormVoyage, setVesselScheduleType, setVesselPol, setVesselEtaPol,
    setVesselEtdPol, setVesselRoutingType, setVesselFinalPod, setVesselEtaFpod, setVesselRemarks,
    setVesselAgent, setSelectedReleaseOrderId, setShowVesselSuggestions,
  } = p
  const vsInit = item.sourceData.booking as Booking
  setVesselScheduleType('FCL')
  setFormVessel(vsInit.vessel_name || '')
  setFormVoyage(vsInit.voyage_number || '')
  setVesselPol(vsInit.origin || '')
  setVesselEtaPol('')
  setVesselEtdPol('')
  setVesselRoutingType('DIRECT')
  setVesselFinalPod(vsInit.destination || '')
  setVesselEtaFpod('')
  setVesselRemarks('')
  setVesselAgent('')
  setSelectedReleaseOrderId('')
  setShowVesselSuggestions(false)
  setActionModal(item)
}

export function createVesselBookingAction(p: UseWorkspaceActionsParams, item: WorkspaceItem) {
  const {
    customers, inquiries, activeEmployee, pendingVesselForBooking, setActionModal, setFormVessel,
    setFormVoyage, setFormNote, setVesselPol, setVesselEtdPol, setVesselRoutingType, setVesselFinalPod,
    setVesselEtaFpod, setBkgForm,
  } = p
  const blBkgInit = item.sourceData.booking as Booking
  // Pre-fill vessel strip - use pending vessel if user came from the vessel step prompt
  const pv = pendingVesselForBooking.current
  if (pv) {
    setFormVessel(pv.vesselName); setFormVoyage(pv.voyageNumber)
    setVesselPol(pv.pol); setVesselFinalPod(pv.fpod)
    setVesselEtdPol(pv.etdPol); setVesselEtaFpod(pv.etaFpod)
    pendingVesselForBooking.current = null
  } else {
    setFormVessel(blBkgInit.vessel_name || '')
    setFormVoyage(blBkgInit.voyage_number || '')
    setVesselPol(blBkgInit.origin || '')
    setVesselFinalPod(blBkgInit.destination || '')
    setVesselEtdPol(''); setVesselEtaFpod('')
  }
  setVesselRoutingType('DIRECT')
  // Phase 2 booking form - prefill from booking + customer
  const blCust = customers.find(c => c.name.toLowerCase() === item.customerName.toLowerCase())
  // Look up the related inquiry by customer name for commodity / weight / incoterm
  const blInq = inquiries.find(i => i.customer_name.toLowerCase() === item.customerName.toLowerCase())
  const blCommodity = blInq?.containers?.[0]?.commodityName || blInq?.commodity_type || ''
  const blGoodsDesc = blInq?.containers?.[0]?.commodityName || ''
  const blPackageType = blInq?.containers?.[0]?.containerType || blBkgInit.container_type || ''
  // Map delivery_type → Gensoft CY/CY notation
  const deliveryTypeToBkg = (dt?: string) => {
    if (dt === 'door-to-door') return 'CY/DR'
    if (dt === 'port-to-door') return 'CY/DR'
    if (dt === 'door-to-port') return 'DR/CY'
    return 'CY/CY'
  }
  // Map customer tier → Gensoft customer category
  const tierToCategory = (tier?: string) => {
    if (tier === 'Key Account') return 'KEY ACCOUNT'
    return 'DIRECT'
  }
  setBkgForm({
    customer_category: tierToCategory(blCust?.tier),
    business_type: 'SALES NOMINATION',
    revenue_type: 'FREIGHT FORWARDING',
    customer: blBkgInit.customer_name || '',
    billing_party: blBkgInit.customer_name || '',
    sales_person: activeEmployee.name || '',
    cs_executive: '',
    documentation_by: '',
    inquiry_ref: blInq?.id || blBkgInit.id || '',
    quotation_ref: blBkgInit.quote_id || '',
    fcl_cutoff_date: blBkgInit.si_cutoff_date || '',
    lcl_cutoff_date: '',
    shipper_name: blBkgInit.customer_name || '',
    shipper_address: blCust?.location || '',
    actual_shipper: blBkgInit.customer_name || '',
    contact_person: blCust?.contact_person || '',
    telephone: blCust?.contact_phone || '',
    email_address: blCust?.contact_email || '',
    consignee: '',
    consignee_address: '',
    notify: blBkgInit.customer_name || '',
    notify_address: blCust?.location || '',
    commodity: blCommodity,
    receiving_terminal: blBkgInit.origin || '',   // vessel POL will override on Phase 1 → 2
    final_destination: blBkgInit.destination || '',
    transit_days: '',                              // computed on Phase 1 → 2
    eta_final_destination: '',                     // filled on Phase 1 → 2
    place_of_delivery: blBkgInit.destination || '',
    eta_place_of_delivery: '',                     // filled on Phase 1 → 2
    carrier: blBkgInit.shipping_line || '',
    booking_carrier_ref: '',
    intra_booking_no: '',
    po_no: '',
    email_ref: '',
    cargo_type: blInq?.commodity_type?.toLowerCase().includes('refrigerated') ? 'REEFER'
      : blInq?.commodity_type?.toLowerCase().includes('hazardous') ? 'HAZMAT'
      : 'GENERAL',
    freight_term: 'PREPAID',
    mbl_term: 'PREPAID',
    no_of_packages: blInq?.container_qty ? String(blInq.container_qty) : String(blBkgInit.quantity || ''),
    package_type: blPackageType,
    gross_weight: blInq?.cargo_weight ? String(blInq.cargo_weight) : '',
    volume_cbm: '',
    weight_measurement_ratio: '',
    container_size: blBkgInit.container_type || '',
    container_count: String(blBkgInit.quantity || 1),
    delivery_type_bkg: deliveryTypeToBkg(blBkgInit.delivery_type),
    incoterm: blInq?.incoterm || '',
    pickup_type: '',
    inland_haulage_type: '',
    bl_issue_type: 'OWN',
    hbl_issue_term: '',
    mbl_issue_term: '',
    bl_format: '',
    bl_number: blBkgInit.master_bl_number || '',
    shipping_bill_no: '',
    bl_cutoff_date: blBkgInit.bl_cutoff_date || '',
    bl_cutoff_time: '',
    vgm_cutoff_date: blBkgInit.vgm_cutoff_date || '',
    vgm_cutoff_time: '',
    destination_charges: 'COLLECT',
    permit_no: '',
    sob_date: '',                                  // filled on Phase 1 → 2 (ETD POL)
    marks_and_numbers: blInq?.remark || '',
    description_of_goods: blGoodsDesc,
    bl_instructions: '',
    remarks_customer: '',
    remarks_internal: blBkgInit.notes || '',
  })
  setFormNote('')
  setActionModal(item)
}

/** The onCreateBooking payload for the booking-request form (handleModalSubmit awaits the save). */
export function bookingRequestPayload(p: UseWorkspaceActionsParams, modal: WorkspaceItem): Parameters<UseWorkspaceActionsParams['onCreateBooking']>[0] {
  const {
    linerList, bkShippingLine, bkContainerType, bkContainers, bkCommodity,
    bkCargoReadyDate, bkVessel, bkVesselEtd, bkVoyage, bkPod, bkContractNo, bkAgreedRate, bkRateRemark,
    bkDeliveryTerm, bkHsCode, bkBlType, bkBookingType, bkReeferTemp, bkDeliveryAgent, bkSpecificRouting,
    bkRaNumber,
  } = p
  const { inquiry, acceptedQuotation: aqSubmit } = modal.sourceData
  if (!canBookAcceptedOptionsTogether(modal.sourceData.acceptedOptions ?? [])) {
    throw new Error('The accepted containers have different booking details and require separate bookings.')
  }
  const ctnSummary = bkContainers.map(c => `${c.qty}x${c.type}`).join(', ')
  // Resolve liner ID: prefer accepted quotation's lin_id, fallback to name lookup
  const resolvedLinId = aqSubmit?.lin_id ?? linerList.find(l => l.name.toLowerCase() === bkShippingLine.toLowerCase())?.lin_id
  const resolvedCommodityId = aqSubmit?.commodity ?? inquiry.com_ids?.[0]

  return {
    customer_name: aqSubmit?.client_name ?? inquiry.customer_name,
    quote_id: inquiry.id,
    shipping_line: bkShippingLine,
    container_type: bkContainers[0]?.type ?? bkContainerType,
    quantity: bkContainers.reduce((s, c) => s + c.qty, 0),
    origin: inquiry.origin,
    destination: bkPod || inquiry.destination,
    is_urgent: false,
    booked_by: BACKEND_ACTOR_ID,
    notes: [
      `Containers: ${ctnSummary}`,
      bkCommodity && `Commodity: ${bkCommodity}`,
      bkContractNo && `Contract: ${bkContractNo}`,
      bkAgreedRate && `Agreed Rate: ${bkAgreedRate}`,
      bkRateRemark && `Rate Remark: ${bkRateRemark}`,
      bkDeliveryTerm && `Delivery Term: ${bkDeliveryTerm}`,
      bkHsCode && `HS Code: ${bkHsCode}`,
      bkBlType && `BL Type: ${bkBlType}`,
      bkBookingType && `Booking Type: ${bkBookingType}`,
      bkSpecificRouting && `Routing: ${bkSpecificRouting}`,
      bkReeferTemp && `Reefer/PTI: ${bkReeferTemp}`,
      bkDeliveryAgent && `Delivery Agent: ${bkDeliveryAgent}`,
      bkCargoReadyDate && `Cargo Ready: ${bkCargoReadyDate}`,
      bkVessel && `Vessel: ${bkVessel}`,
      bkVoyage && `Voyage: ${bkVoyage}`,
      bkRaNumber && `RA No: ${bkRaNumber}`,
    ].filter(Boolean).join(' | ') || `Booking for ${inquiry.customer_name}: ${inquiry.request}`,
    delivery_type: aqSubmit?.delivery_type ?? inquiry.delivery_type,
    // Backend integration fields
    inq_id: aqSubmit?.inq_id ?? inquiry.inq_id,
    cli_id: aqSubmit?.cli_id ?? inquiry.cli_id,
    lin_id: resolvedLinId,
    commodity_id: resolvedCommodityId,
    vessel_etd: bkVesselEtd || undefined,
    agreed_rate: bkAgreedRate ? parseFloat(bkAgreedRate) : undefined,
    delivery_term: bkDeliveryTerm || undefined,
    hs_code: bkHsCode || undefined,
    bl_type: bkBlType || undefined,
    cargo_ready_date: bkCargoReadyDate || inquiry.cargo_ready_date || undefined,
    contract_no: bkContractNo || undefined,
    ra_number: bkRaNumber || undefined,
    specific_routing: bkSpecificRouting || undefined,
    booking_type: bkBookingType || undefined,
    reefer_temp: bkReeferTemp || undefined,
    delivery_agent: bkDeliveryAgent || undefined,
    vessel: bkVessel || undefined,
    voyage: bkVoyage || undefined,
    rate_remark: bkRateRemark || undefined,
    containers: bkContainers,
  }
}

/** After the booking is saved: stage, activity log and toast. */
export function bookingRequestSubmit(p: UseWorkspaceActionsParams, modal: WorkspaceItem, bookingId: string, nextStepAction: NextStepAction) {
  const {
    activeRole, activeEmployee, bkShippingLine, bkContainers, bkCommodity,
    bkCargoReadyDate, bkVessel, bkVoyage, bkPod, bkContractNo, bkAgreedRate, bkRateRemark,
    bkDeliveryTerm, bkHsCode, bkBlType, bkBookingType, bkReeferTemp, bkDeliveryAgent,
    bkRaNumber, onAdvanceWorkflow, onLogActivity, onFlash,
  } = p
  const { inquiry } = modal.sourceData
  const ctnSummary = bkContainers.map(c => `${c.qty}x${c.type}`).join(', ')
  // Workflow auto-advances via POST /booking-requests
  onAdvanceWorkflow(inquiry.id, 'booking-request', true)
  const noteParts = [
    ctnSummary,
    bkShippingLine || 'Any carrier',
    `${inquiry.origin} → ${bkPod || inquiry.destination}`,
    bkCommodity && `Commodity: ${bkCommodity}`,
    bkContractNo && `Contract: ${bkContractNo}`,
    bkAgreedRate && `Rate: ${bkAgreedRate}`,
    bkRateRemark && `Rate Remark: ${bkRateRemark}`,
    bkDeliveryTerm && `Term: ${bkDeliveryTerm}`,
    bkHsCode && `HS: ${bkHsCode}`,
    bkBlType && `BL: ${bkBlType}`,
    bkBookingType && `${bkBookingType} Booking`,
    bkReeferTemp && `Reefer/PTI: ${bkReeferTemp}`,
    bkDeliveryAgent && `Agent: ${bkDeliveryAgent}`,
    bkCargoReadyDate && `Cargo Ready: ${bkCargoReadyDate}`,
    bkVessel && `Vessel: ${bkVessel}`,
    bkVoyage && `Voyage: ${bkVoyage}`,
    bkRaNumber && `RA No: ${bkRaNumber}`,
  ].filter(Boolean).join(' | ')
  onLogActivity({
    actor_role: activeRole,
    actor_id: activeEmployee.id,
    action: `Booking request ${bookingId} created and sent to Procurement.`,
    ref_type: 'inquiry',
    ref_id: inquiry.id,
    customer_name: inquiry.customer_name,
    pushed_to: 'Procurement',
    notes: noteParts,
  })
  onFlash(`${inquiry.id} → Booking request sent to Procurement`, nextStepAction)
}

export function reviewBookingRequestSubmit(p: UseWorkspaceActionsParams, modal: WorkspaceItem, nextStepAction: NextStepAction) {
  const {
    activeRole, activeEmployee, bkShippingLine, bkContainers, bkCommodity, bkCargoReadyDate, bkVessel,
    bkVoyage, bkPod, bkContractNo, bkAgreedRate, bkRateRemark, bkDeliveryTerm, bkHsCode, bkBlType,
    bkBookingType, bkReeferTemp, bkDeliveryAgent, bkSpecificRouting, bkRaNumber,
    onLogActivity, onFlash,
  } = p
  const { booking: rbBkg } = modal.sourceData
  // handleModalSubmit has already assigned the RA number (onMarkRaAssigned)
  const rbNoteParts = [
    bkContainers.map(c => `${c.qty}x${c.type}`).join(', '),
    bkShippingLine && `Carrier: ${bkShippingLine}`,
    `${rbBkg.origin} → ${bkPod || rbBkg.destination}`,
    bkCommodity && `Commodity: ${bkCommodity}`,
    bkContractNo && `Contract: ${bkContractNo}`,
    bkAgreedRate && `Rate: ${bkAgreedRate}`,
    bkRateRemark && `Rate Remark: ${bkRateRemark}`,
    bkDeliveryTerm && `Term: ${bkDeliveryTerm}`,
    bkHsCode && `HS: ${bkHsCode}`,
    bkBlType && `BL: ${bkBlType}`,
    bkBookingType && `${bkBookingType} Booking`,
    bkReeferTemp && `Reefer/PTI: ${bkReeferTemp}`,
    bkDeliveryAgent && `Agent: ${bkDeliveryAgent}`,
    bkSpecificRouting && `Routing: ${bkSpecificRouting}`,
    bkCargoReadyDate && `Cargo Ready: ${bkCargoReadyDate}`,
    bkVessel && `Vessel: ${bkVessel}`,
    bkVoyage && `Voyage: ${bkVoyage}`,
    bkRaNumber && `RA#: ${bkRaNumber}`,
  ].filter(Boolean).join(' | ')
  onLogActivity({
    actor_role: activeRole,
    actor_id: activeEmployee.id,
    action: `RA# assigned for ${rbBkg.customer_name}.${bkRaNumber ? ` RA#: ${bkRaNumber}` : ''} Moved to Procurement Booking step.`,
    ref_type: 'booking',
    ref_id: rbBkg.id,
    customer_name: rbBkg.customer_name,
    pushed_to: 'Procurement',
    notes: rbNoteParts,
  })
  onFlash(`RA# assigned - ${rbBkg.customer_name} moved to Booking step`, nextStepAction)
}

export function confirmLinerBookingSubmit(p: UseWorkspaceActionsParams, modal: WorkspaceItem, nextStepAction: NextStepAction) {
  const {
    activeRole, activeEmployee, formNote, linerBooked, onRevertBookingRequest,
    onLogActivity, onFlash,
  } = p
  const { booking: cbBkg } = modal.sourceData
  if (linerBooked === 'yes') {
    // handleModalSubmit has already confirmed the booking (onConfirmBooking)
    onLogActivity({
      actor_role: activeRole,
      actor_id: activeEmployee.id,
      action: `Liner booking confirmed for ${cbBkg.customer_name}. RA#: ${cbBkg.voyage_number || 'N/A'}.`,
      ref_type: 'booking',
      ref_id: cbBkg.id,
      customer_name: cbBkg.customer_name,
      pushed_to: 'CS',
      notes: `Liner confirmed. RA#: ${cbBkg.voyage_number || 'N/A'}${formNote ? ` | ${formNote}` : ''}`,
    })
    onFlash(`Liner confirmed - ${cbBkg.customer_name}`, nextStepAction)
  } else if (linerBooked === 'no') {
    onRevertBookingRequest(cbBkg.id)
    onLogActivity({
      actor_role: activeRole,
      actor_id: activeEmployee.id,
      action: `Liner booking failed for ${cbBkg.customer_name}. Booking reverted to Pending Liner.`,
      ref_type: 'booking',
      ref_id: cbBkg.id,
      customer_name: cbBkg.customer_name,
      pushed_to: 'Procurement',
      notes: `Booking failed. Reason: ${formNote || 'Not specified'}`,
    })
    onFlash(`Booking reverted - ${cbBkg.customer_name} (reason logged)`, nextStepAction)
  }
}

export function confirmBookingSubmit(p: UseWorkspaceActionsParams, modal: WorkspaceItem) {
  const { activeRole, activeEmployee, formVessel, formVoyage, formNote, onLogActivity } = p
  const { booking } = modal.sourceData
  // handleModalSubmit has already confirmed the booking (onConfirmBooking)
  const confirmNotes = [
    `Vessel: ${formVessel || 'TBD'}, Voyage: ${formVoyage || 'TBD'}`,
    formNote ?? '',
  ].filter(Boolean).join(' | ')
  onLogActivity({
    actor_role: activeRole,
    actor_id: activeEmployee.id,
    action: `Liner confirmed. Vessel: ${formVessel || 'TBD'}, Voyage: ${formVoyage || 'TBD'}.`,
    ref_type: 'booking',
    ref_id: booking.id,
    customer_name: booking.customer_name,
    pushed_to: 'CS',
    notes: confirmNotes,
  })
}
