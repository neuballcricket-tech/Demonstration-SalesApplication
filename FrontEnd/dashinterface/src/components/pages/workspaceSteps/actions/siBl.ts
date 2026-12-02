// SI and B/L: SI request/submission, liner BL instruction, draft BL, HBL/MBL, BL approval.

import type { Booking } from '../../../../types'
import type { WorkspaceItem } from '../types'
import { NVOCC_LINES } from '../constants'
import type { UseWorkspaceActionsParams, NextStepAction } from './params'

export function requestSiAction(p: UseWorkspaceActionsParams, item: WorkspaceItem) {
  const {
    customers, setActionModal, setFormNote, setSendMethod, setWaConfirmed, setEmailConfirmed,
    setCustomerContactEmail, setCustomerContactPhone, setVgmCertFileName, setVgmCertContent,
  } = p
  setFormNote('')
  setVgmCertFileName('')
  setVgmCertContent('')
  const siCust = customers.find(c => c.name.toLowerCase() === item.customerName.toLowerCase())
  setCustomerContactEmail(siCust?.contact_email ?? '')
  setCustomerContactPhone(siCust?.contact_phone ?? '')
  setSendMethod(siCust?.contact_email ? 'email' : 'whatsapp')
  setWaConfirmed(false)
  setEmailConfirmed(false)
  setActionModal(item)
}

export function submitSiAction(p: UseWorkspaceActionsParams, item: WorkspaceItem) {
  const {
    setActionModal, setFormNote, setSiContent, setSiFileName, setSiMode, setInttraSiLoading,
    setVgmCertFileName, setVgmCertContent,
  } = p
  setSiContent('')
  setSiFileName('')
  setSiMode('paste')
  setInttraSiLoading(false)
  setVgmCertFileName('')
  setVgmCertContent('')
  setFormNote('')
  setActionModal(item)
}

export function saveDraftBlAction(p: UseWorkspaceActionsParams, item: WorkspaceItem) {
  const { setActionModal, setFormNote, setJobRefNumber } = p
  const sdbInit = item.sourceData.booking as Booking
  setJobRefNumber(sdbInit.job_reference_number || '')
  setFormNote('')
  setActionModal(item)
}

export function generateSiAction(p: UseWorkspaceActionsParams, item: WorkspaceItem) {
  const {
    customers, inquiries, setActionModal, setFormNote, setSiForm, setSiIsNvocc, setSiEmailShow,
    setSiEmailDraft, setSiLinerEmail,
  } = p
  const siBkg = item.sourceData.booking as Booking
  const siCust = customers.find(c => c.name.toLowerCase() === item.customerName.toLowerCase())
  const siInq = inquiries.find(i => i.customer_name.toLowerCase() === item.customerName.toLowerCase())
  const deliveryMap: Record<string, string> = { 'port-to-port': 'CY/CY', 'door-to-door': 'SD/SD', 'port-to-door': 'CY/SD' }
  setSiIsNvocc(NVOCC_LINES.has(siBkg.shipping_line))
  setSiEmailShow(false)
  setSiEmailDraft('')
  setSiLinerEmail('')
  setSiForm({
    to_liner: siBkg.shipping_line || '',
    attn: 'B/L DEPARTMENT',
    bl_type: 'ORIGINAL',
    booking_ref: siBkg.id || '',
    job_ref: siBkg.job_reference_number || '',
    shipper_name: siBkg.customer_name || '',
    shipper_address: siCust?.location || '',
    consignee_name: siBkg.master_bl_consignee || siBkg.house_bl_consignee || '',
    consignee_address: '',
    notify_name: '',
    notify_address: '',
    vessel: siBkg.vessel_name || '',
    voyage: siBkg.voyage_number || '',
    delivery_type: deliveryMap[siBkg.delivery_type || ''] || 'CY/CY',
    place_of_receipt: siBkg.origin || '',
    pol: siBkg.origin || '',
    pod: siBkg.destination || '',
    sob_date: '',
    container_no: '',
    seal_no: '',
    container_size: siBkg.container_type || '',
    marks_and_numbers: siInq?.remark || '',
    description_of_goods: siInq?.containers?.[0]?.commodityName || siInq?.commodity_type || '',
    weight_kgs: siInq?.cargo_weight ? String(siInq.cargo_weight) : '',
    volume_m3: '',
    freight: 'PREPAID',
    total_containers: `${siBkg.quantity || 1}x ${siBkg.container_type || ''}`,
    shipped_on_board: 'YES',
  })
  setFormNote('')
  setActionModal(item)
}

export function createHblAction(p: UseWorkspaceActionsParams, item: WorkspaceItem) {
  const {
    customers, inquiries, vesselSchedules, activeEmployee, setActionModal, setFormNote, setHblForm,
    setHblContainers, setHblCollapsed,
  } = p
  const hblBkg = item.sourceData.booking as Booking
  const hblCust = customers.find(c => c.name.toLowerCase() === item.customerName.toLowerCase())
  const hblInq = inquiries.find(i => i.customer_name.toLowerCase() === item.customerName.toLowerCase())
  const hblVessel = vesselSchedules
    .filter(vs => vs.vessel_name === hblBkg.vessel_name && vs.voyage_number === hblBkg.voyage_number)
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())[0]
  const deliveryMap3: Record<string, string> = { 'port-to-port': 'CY/CY', 'door-to-door': 'DOOR/DOOR', 'port-to-door': 'CY/CFS', 'door-to-port': 'CFS/CY' }
  const parsedSizeH = (hblBkg.container_type || '').match(/(\d+)/)?.[1] || '20'
  const parsedTypeH = (hblBkg.container_type || '').replace(/\d+'\s*/, '').replace(/'/g, '') || 'GP'

  setHblForm({
    // Section 1: Job & Header Information
    jobNumber: hblBkg.job_reference_number || '',
    vesselVoyage: `${hblBkg.vessel_name || ''} / ${hblBkg.voyage_number || ''}`,
    etaColombo: hblVessel?.eta_fpod || '',
    sobDate: hblVessel?.etd_pol || '',
    warehouse: '', yardDepot: '',
    fclCutOff: hblBkg.bl_cutoff_date || '',
    noOfCntrType: `${hblBkg.quantity || 1}x ${hblBkg.container_type || ''}`,
    hdrRemarks: '',
    hdrDestination: hblBkg.destination || '',
    etaDestination: hblVessel?.eta_fpod || '',
    destinationAgent: '',
    carrier: hblBkg.shipping_line || '',
    carrierRef: '', exchangeRate: '',
    containerTypeDropdown: hblBkg.container_type || '',
    // Section 2: B/L Details
    branch: 'COLOMBO', bookingNo: hblBkg.id || '', shipmentCategory: 'LOCAL EXPORT',
    blType: hblBkg.bl_type || 'OWN', houseBlNo: hblBkg.house_bl_number || '', customBlNo: '',
    sttNo: '', hsCode: hblInq?.containers?.[0]?.hs_code || hblBkg.hs_code || '',
    // Section 3: Shipper / Consignee / Notify
    shipperName: hblBkg.house_bl_shipper || hblBkg.customer_name || '',
    shipperAddress: hblCust?.location || '',
    shipperRef: '', displayOnShipperInvoice: '0',
    emailRef: hblCust?.contact_email || '',
    consigneeName: hblBkg.house_bl_consignee || '',
    consigneeAddress: '', notifyType: '', notifyName: '', notifyAddress: '',
    alsoNotify: '',
    // Section 4: Operational & Customer Metadata
    customerCategory: 'CUSTOMER', businessType: 'FREE HAND',
    customerShipper: hblBkg.customer_name || '', billingParty: hblBkg.customer_name || '',
    salesPerson: '', csExecutive: activeEmployee.name || '',
    documentationBy: activeEmployee.name || '', introducedBy: '',
    cargoType: 'GENERAL',
    commodity: hblInq?.containers?.[0]?.commodityName || hblInq?.commodity_type || '',
    showContainersOnAttachment: '0',
    noOfContainersOnBl: String(hblBkg.quantity || 1),
    // Section 5: Package Details
    totalPackages: '', packageType: '', printDetails: 'PACKAGE DETAILS',
    grossWeight: hblInq?.cargo_weight ? String(hblInq.cargo_weight) : '',
    printGrossDecimals: '2', printGrossUnit: 'KGS',
    netWeight: '', printNetWith: 'BOTH',
    cbm: '', printCbmDecimals: '2',
    wmRatio: '1000',
    marksNumbers: hblInq?.remark || '',
    // Section 6: Goods Description & Routing
    descriptionPrefixTop: '',
    descriptionOfGoods: hblInq?.containers?.[0]?.commodityName || hblInq?.commodity_type || '',
    descriptionPrefixBottom: '',
    linerBlDescription: '',
    printToBlShipperSeal: '1',
    attachSheet: '',
    deliveryType: deliveryMap3[hblBkg.delivery_type || ''] || 'CY/CY',
    incoterm: hblInq?.incoterm || '', countryOfOrigin: 'SRI LANKA',
    portOfLoading: hblVessel?.pol || hblBkg.origin || '',
    portOfDischarge: hblVessel?.final_pod || hblBkg.destination || '',
    podEta: hblVessel?.eta_fpod || '', podAta: '',
    finalDestination: hblVessel?.final_pod || hblBkg.destination || '',
    fdEta: hblVessel?.eta_fpod || '', fdAta: '',
    placeOfDelivery: hblVessel?.final_pod || hblBkg.destination || '',
    podelEta: hblVessel?.eta_fpod || '', podelAta: '',
    transitTime: '', sapDescription: '',
    // Section 7: Freight & Financials
    deliveryNo: '',
    placeOfBlIssued: 'COLOMBO, SRI LANKA',
    dateOfBlIssued: new Date().toISOString().slice(0, 10),
    placeOfReceipt: hblBkg.origin || '',
    shippedOnBoardDate: hblVessel?.etd_pol || '',
    freightTerm: 'PREPAID', freightAmount: '',
    freightPayableAt: '', freightTermDetails: '',
    destinationCharges: 'COLLECT', originCharges: 'PREPAID',
    receivedForShipment: 'NO',
    remarks: hblBkg.notes || '',
    podAgent: '',
    // Section 8: POD Agent, B/L Terms & Manifest
    podAgentAddress: '', contactPerson: '',
    blTerm: 'NON-NEGO', noOfOriginalBls: 'THREE (3)',
    blStatus: '', holdCargo: '0', emailSurrenderLetter: '0',
    permitNo: '',
    agentForCarrier: hblBkg.shipping_line || '',
    printAgentForCarrier: '0',
    detentionDays: '',
    displayOnCarrierDraft: '0', displayTariffCharges: '0', displayAdditionalText: '0',
    blFormat: 'CLS',
    draftConfirmed: '0',
  })
  const hblCCount = hblBkg.quantity || 1
  setHblContainers(Array.from({ length: hblCCount }, () => ({
    containerNo: '', size: parsedSizeH, type: parsedTypeH,
    shipmentType: 'FCL/FCL', sealNo: '', packages: '',
    packageType: '', grossWeight: '', cbm: '',
  })))
  setHblCollapsed({})
  setFormNote('')
  setActionModal(item)
}

export function createBlAction(p: UseWorkspaceActionsParams, item: WorkspaceItem) {
  const {
    vesselSchedules, setActionModal, setFormNote, setHblCollapsed, setMblForm, setMblContainers,
    setMblSelectedHblIds, setMblHblSearch,
  } = p
  const blBkg = item.sourceData.booking as Booking
  const blVessel = vesselSchedules
    .filter(vs => vs.vessel_name === blBkg.vessel_name && vs.voyage_number === blBkg.voyage_number)
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())[0]
  // Pre-fill MBL form only (HBL is now a separate step)
  setMblForm({
    // 1. Job Header & Routing
    jobNumber: blBkg.job_reference_number || '',
    vesselVoyage: `${blBkg.vessel_name || ''} / ${blBkg.voyage_number || ''}`.replace(/^ \/ $/, ''),
    etaPol: '',
    sobDate: '',
    warehouse: '',
    yardDepot: '',
    fclCutOff: '',
    noOfCntrType: `${blBkg.quantity || 1}x ${blBkg.container_type || ''}`.trim(),
    remarks: '',
    destination: blVessel?.final_pod || blBkg.destination || '',
    etaDestination: blVessel?.eta_fpod || '',
    destinationAgent: '',
    carrier: (blBkg.shipping_line || '').toUpperCase(),
    carrierRef: '',
    exchangeRate: '',
    mblType: '',
    etdDate: blVessel?.etd_pol || '',
    // 3. Carrier B/L Instructions
    carrierBlInsRef: '',
    category: '',
    masterBlType: '',
    shipperName: 'CL SYNERGY LIMITED',
    shipperAddress: 'NO.30, 6TH FLOOR,\nR.A.DE MEL MAWATHA,\nCOLOMBO 03, SRI LANKA.',
    consigneeName: blBkg.master_bl_consignee || '',
    consigneeAddress: '',
    notifyParty: '',
    notifyAddress: '',
    detentionDays: '',
    displayOnCarrierDraft: '',
    displayContainerNumbers: '',
  })
  // Initialize HBL selection - pre-select the clicked booking if it has an HBL
  setMblSelectedHblIds(blBkg.house_bl_created ? [blBkg.id] : [])
  setMblHblSearch('')
  // Auto-populate B/L table from the selected booking's HBL data
  if (blBkg.house_bl_created && blBkg.house_bl_number) {
    setMblContainers([{
      containerNo: blBkg.house_bl_number,
      containerType: 'GENERAL',
      sealNo: '',
      poNumber: String(blBkg.quantity || 1),
      hsCode: blBkg.destination || '',
      description: blBkg.house_bl_shipper || blBkg.customer_name || '',
      grossWeight: '',
      cbm: '',
    }])
  } else {
    setMblContainers([{ containerNo: '', containerType: 'GENERAL', sealNo: '', poNumber: '', hsCode: '', description: '', grossWeight: '', cbm: '' }])
  }
  setHblCollapsed({})
  setFormNote('')
  setActionModal(item)
}

export function blApprovalAction(p: UseWorkspaceActionsParams, item: WorkspaceItem) {
  const { setActionModal, setFormNote, setBlDecision } = p
  setBlDecision('approved')
  setFormNote('')
  setActionModal(item)
}

export function recordMasterBlAction(p: UseWorkspaceActionsParams, item: WorkspaceItem) {
  const { setActionModal, setFormNote, setMasterBlNumber, setMasterBlShipper, setMasterBlConsignee } = p
  setMasterBlNumber('')
  setMasterBlShipper('Synergy Shipping & Logistics')
  setMasterBlConsignee('')
  setFormNote('')
  setActionModal(item)
}

export function createHouseBlAction(p: UseWorkspaceActionsParams, item: WorkspaceItem) {
  const {
    customers, setActionModal, setFormNote, setSendMethod, setWaConfirmed, setEmailConfirmed,
    setCustomerContactEmail, setCustomerContactPhone, setHouseBlNumber, setHouseBlShipper,
    setHouseBlConsignee,
  } = p
  const { booking: hbBkg } = item.sourceData
  setHouseBlNumber('')
  setHouseBlShipper(hbBkg.customer_name)
  setHouseBlConsignee('')
  setFormNote('')
  const hbCust = customers.find(c => c.name.toLowerCase() === hbBkg.customer_name.toLowerCase())
  setCustomerContactEmail(hbCust?.contact_email ?? '')
  setCustomerContactPhone(hbCust?.contact_phone ?? '')
  setSendMethod(hbCust?.contact_email ? 'email' : 'whatsapp')
  setWaConfirmed(false)
  setEmailConfirmed(false)
  setActionModal(item)
}

export function requestSiSubmit(p: UseWorkspaceActionsParams, modal: WorkspaceItem, nextStepAction: NextStepAction) {
  const {
    activeRole, activeEmployee, formNote, sendMethod, customerContactEmail, customerContactPhone,
    vgmCertFileName, onMarkSiRequested, onLogActivity, onFlash,
  } = p
  const { booking } = modal.sourceData
  onMarkSiRequested(booking.id)
  const sendVia = sendMethod === 'email'
    ? `via Email to ${customerContactEmail}`
    : `via WhatsApp to ${customerContactPhone || 'customer'}`
  const siblCutoff = booking.si_cutoff_date || booking.bl_cutoff_date
  onLogActivity({
    actor_role: activeRole,
    actor_id: activeEmployee.id,
    action: `Cutoff reminder sent to ${booking.customer_name} ${sendVia}. SI/BL cutoff: ${siblCutoff || 'N/A'}.${vgmCertFileName ? ` VGM certificate attached.` : ''}`,
    ref_type: 'booking',
    ref_id: booking.id,
    customer_name: booking.customer_name,
    pushed_to: 'CS',
    notes: `Cutoff reminder sent ${sendVia}. SI/BL: ${siblCutoff || 'N/A'}${vgmCertFileName ? ` | VGM cert: ${vgmCertFileName}` : ''}${formNote ? ` | ${formNote}` : ''}`,
  })
  onFlash(`${booking.id} → Cutoff reminder sent to ${booking.customer_name} ${sendVia}`, nextStepAction)
}

export function submitSiSubmit(p: UseWorkspaceActionsParams, modal: WorkspaceItem, nextStepAction: NextStepAction) {
  const {
    activeRole, activeEmployee, formNote, siContent, vgmCertFileName, onMarkSiSubmitted, onLogActivity,
    onFlash,
  } = p
  const { booking } = modal.sourceData
  onMarkSiSubmitted(booking.id)
  const method = 'manually'
  onLogActivity({
    actor_role: activeRole,
    actor_id: activeEmployee.id,
    action: `SI recorded for ${booking.customer_name} - submitted to ${booking.shipping_line || 'liner'} ${method}.${vgmCertFileName ? ` VGM document attached: ${vgmCertFileName}` : ''}`,
    ref_type: 'booking',
    ref_id: booking.id,
    customer_name: booking.customer_name,
    pushed_to: 'CS',
    notes: `SI recorded ${method}${siContent ? ` | SI document attached` : ''}${vgmCertFileName ? ` | VGM: ${vgmCertFileName}` : ''}${formNote ? ` | ${formNote}` : ''}`,
  })
  onFlash(`${booking.id} → SI recorded for ${booking.customer_name} (${booking.shipping_line || 'liner'})${vgmCertFileName ? ' (VGM attached)' : ''}`, nextStepAction)
}

export function saveDraftBlSubmit(p: UseWorkspaceActionsParams, modal: WorkspaceItem, nextStepAction: NextStepAction) {
  const { activeRole, activeEmployee, formNote, jobRefNumber, onMarkDraftBlSent, onLogActivity, onFlash } = p
  const { booking } = modal.sourceData
  onMarkDraftBlSent(booking.id, jobRefNumber)
  onLogActivity({
    actor_role: activeRole,
    actor_id: activeEmployee.id,
    action: `Draft BL saved for ${booking.customer_name}${jobRefNumber ? ` (Job Ref: ${jobRefNumber})` : ''}.`,
    ref_type: 'booking',
    ref_id: booking.id,
    customer_name: booking.customer_name,
    pushed_to: 'CS',
    notes: `Draft BL saved${jobRefNumber ? ` | Job Ref: ${jobRefNumber}` : ''}${formNote ? ` | ${formNote}` : ''}`,
  })
  onFlash(`${booking.id} → Draft BL saved for ${booking.customer_name}${jobRefNumber ? ` (Job Ref: ${jobRefNumber})` : ''}`, nextStepAction)
}

export function generateSiSubmit(p: UseWorkspaceActionsParams, modal: WorkspaceItem, nextStepAction: NextStepAction) {
  const {
    activeRole, activeEmployee, formNote, siIsNvocc, siEmailDraft, siField, onMarkLinerBlGenerated,
    onLogActivity, onFlash,
  } = p
  const { booking } = modal.sourceData
  onMarkLinerBlGenerated(booking.id)
  if (siIsNvocc) {
    onLogActivity({
      actor_role: activeRole,
      actor_id: activeEmployee.id,
      action: `Liner BL Instruction generated (NVOCC) for ${booking.customer_name} (${siField('to_liner') || booking.shipping_line}).`,
      ref_type: 'booking',
      ref_id: booking.id,
      customer_name: booking.customer_name,
      pushed_to: 'CS',
      notes: `SI generated (NVOCC) | BL Type: ${siField('bl_type')} | Booking: ${siField('booking_ref')} | ${siField('pol')} → ${siField('pod')}${siEmailDraft ? ' | Email drafted' : ''}${formNote ? ` | ${formNote}` : ''}`,
    })
    onFlash(`${booking.id} → Liner BL Instruction generated for ${booking.customer_name}${siEmailDraft ? ' (email drafted)' : ''}`, nextStepAction)
  } else {
    onLogActivity({
      actor_role: activeRole,
      actor_id: activeEmployee.id,
      action: `SI submission to liner confirmed for ${booking.customer_name} (${booking.shipping_line || 'liner'}).`,
      ref_type: 'booking',
      ref_id: booking.id,
      customer_name: booking.customer_name,
      pushed_to: 'CS',
      notes: `SI confirmed submitted to liner${formNote ? ` | ${formNote}` : ''}`,
    })
    onFlash(`${booking.id} → SI confirmed submitted to ${booking.shipping_line || 'liner'} for ${booking.customer_name}`, nextStepAction)
  }
}

export function createHblSubmit(p: UseWorkspaceActionsParams, nextStepAction: NextStepAction) {
  const {
    activeRole, activeEmployee, actionModal, formNote, hblField, onCreateHouseBl, onLogActivity, onFlash,
  } = p
  const { booking: hblBooking } = actionModal!.sourceData
  onCreateHouseBl(hblBooking.id, {
    house_bl_number: hblField('houseBlNo') || hblField('customBlNo') || '',
    shipper: hblField('shipperName'),
    consignee: hblField('consigneeName'),
  })
  onLogActivity({
    actor_role: activeRole,
    actor_id: activeEmployee.id,
    action: `Created House BL ${hblField('houseBlNo') || hblField('customBlNo')} for ${hblBooking.id}.`,
    ref_type: 'booking',
    ref_id: hblBooking.id,
    customer_name: hblBooking.customer_name,
    pushed_to: 'CS',
    notes: `House BL: ${hblField('houseBlNo') || hblField('customBlNo')} | Shipper: ${hblField('shipperName')} | Consignee: ${hblField('consigneeName')}${formNote ? ` | ${formNote}` : ''}`,
  })
  onFlash(`${hblBooking.id} → House BL created for ${hblBooking.customer_name}.`, nextStepAction)
}

export function createBlSubmit(p: UseWorkspaceActionsParams, nextStepAction: NextStepAction) {
  const {
    activeRole, activeEmployee, actionModal, formNote, mblSelectedHblIds, mblField, onRecordMasterBl,
    onLogActivity, onFlash,
  } = p
  const { booking } = actionModal!.sourceData
  const mblRef = mblField('carrierBlInsRef') || mblField('jobNumber')
  // Mark all selected HBL bookings as master_bl_recorded
  const idsToMark = mblSelectedHblIds.length > 0 ? mblSelectedHblIds : [booking.id]
  for (const bId of idsToMark) {
    onRecordMasterBl(bId, {
      master_bl_number: mblRef,
      shipper: mblField('shipperName'),
      consignee: mblField('consigneeName'),
    })
  }
  const hblNames = idsToMark.length > 1
    ? `${idsToMark.length} bookings (${idsToMark.join(', ')})`
    : booking.id
  onLogActivity({
    actor_role: activeRole,
    actor_id: activeEmployee.id,
    action: `Recorded Master BL for ${hblNames} - ${mblRef || 'N/A'}.`,
    ref_type: 'booking',
    ref_id: booking.id,
    customer_name: booking.customer_name,
    pushed_to: 'CS',
    notes: `Master BL Ref: ${mblRef || 'N/A'} | HBLs: ${idsToMark.join(', ')} | Shipper: ${mblField('shipperName')} | Consignee: ${mblField('consigneeName')}${formNote ? ` | ${formNote}` : ''}`,
  })
  onFlash(`Master BL recorded for ${hblNames}.`, nextStepAction)
}

export function blApprovalSubmit(p: UseWorkspaceActionsParams, modal: WorkspaceItem, nextStepAction: NextStepAction) {
  const { activeRole, activeEmployee, formNote, blDecision, onSetBlStatus, onLogActivity, onFlash } = p
  const { booking } = modal.sourceData
  const approved = blDecision === 'approved'
  const baBlType = booking.delivery_type === 'door-to-door' ? 'House BL' : 'Master BL'
  onSetBlStatus(booking.id, blDecision)
  onLogActivity({
    actor_role: activeRole,
    actor_id: activeEmployee.id,
    action: approved
      ? `${booking.customer_name} approved ${baBlType} for ${booking.id}.`
      : `${booking.customer_name} requested changes to ${baBlType} for ${booking.id}.`,
    ref_type: 'booking',
    ref_id: booking.id,
    customer_name: booking.customer_name,
    pushed_to: 'CS',
    notes: approved
      ? `${baBlType} approved by customer${formNote ? ` | ${formNote}` : ''}`
      : `Changes requested: ${formNote || 'No details provided'}`,
  })
  onFlash(approved
    ? `${booking.id} → ${baBlType} approved by ${booking.customer_name}`
    : `${booking.id} → ${booking.customer_name} requested changes to ${baBlType}`,
    approved ? nextStepAction : undefined)
}

export function recordMasterBlSubmit(p: UseWorkspaceActionsParams, modal: WorkspaceItem, nextStepAction: NextStepAction) {
  const {
    activeRole, activeEmployee, formNote, masterBlNumber, masterBlShipper, masterBlConsignee,
    onRecordMasterBl, onLogActivity, onFlash,
  } = p
  const { booking } = modal.sourceData
  onRecordMasterBl(booking.id, { master_bl_number: masterBlNumber, shipper: masterBlShipper, consignee: masterBlConsignee })
  onLogActivity({
    actor_role: activeRole,
    actor_id: activeEmployee.id,
    action: `Recorded Master BL ${masterBlNumber} for ${booking.id}.`,
    ref_type: 'booking',
    ref_id: booking.id,
    customer_name: booking.customer_name,
    pushed_to: 'CS',
    notes: `Master BL: ${masterBlNumber} | Shipper: ${masterBlShipper} | Consignee: ${masterBlConsignee}${formNote ? ` | ${formNote}` : ''}`,
  })
  onFlash(`${booking.id} → Master BL ${masterBlNumber} recorded`, nextStepAction)
}

export function createHouseBlSubmit(p: UseWorkspaceActionsParams, modal: WorkspaceItem, nextStepAction: NextStepAction) {
  const {
    activeRole, activeEmployee, formNote, sendMethod, customerContactEmail, customerContactPhone,
    houseBlNumber, houseBlShipper, houseBlConsignee, onCreateHouseBl, onLogActivity, onFlash,
  } = p
  const { booking } = modal.sourceData
  onCreateHouseBl(booking.id, { house_bl_number: houseBlNumber, shipper: houseBlShipper, consignee: houseBlConsignee })
  const hbSendVia = sendMethod === 'email'
    ? `via Email to ${customerContactEmail}`
    : `via WhatsApp to ${customerContactPhone || 'customer'}`
  onLogActivity({
    actor_role: activeRole,
    actor_id: activeEmployee.id,
    action: `Created House BL ${houseBlNumber} and sent to ${booking.customer_name} ${hbSendVia}. Awaiting customer approval.`,
    ref_type: 'booking',
    ref_id: booking.id,
    customer_name: booking.customer_name,
    pushed_to: 'CS',
    notes: `House BL: ${houseBlNumber} | Shipper: ${houseBlShipper} | Consignee: ${houseBlConsignee} | Master BL: ${booking.master_bl_number || 'N/A'} | Sent ${hbSendVia}${formNote ? ` | ${formNote}` : ''}`,
  })
  onFlash(`${booking.id} → House BL ${houseBlNumber} sent to ${booking.customer_name} ${hbSendVia}`, nextStepAction)
}
