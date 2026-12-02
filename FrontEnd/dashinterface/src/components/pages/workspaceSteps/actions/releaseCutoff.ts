// Release order, cutoff dates, pre-advice and pre-alert.

import type { Booking } from '../../../../types'
import type { WorkspaceItem } from '../types'
import { generateReleaseOrderDraft, openMailto, empName } from '../utils'
import type { UseWorkspaceActionsParams, NextStepAction } from './params'

export function attachReleaseOrderAction(p: UseWorkspaceActionsParams, item: WorkspaceItem) {
  const { setActionModal, setFormNote, setRoFields } = p
  setRoFields({
    reference_nbr: '', pickup_empty_date: '', validity_expiration_date: '',
    pickup_depot: '', pickup_depot_address: '', cargo_description: '',
    cargo_weight: '', cut_off_date: '', etd: '', eta: '',
    next_port_of_discharge: '', transport_mode: '', transport_carrier: '',
  })
  setFormNote('')
  setActionModal(item)
}

export function releaseBookingAction(p: UseWorkspaceActionsParams, item: WorkspaceItem) {
  const {
    customers, activeEmployee, setActionModal, setFormNote, setSendMethod, setWaConfirmed,
    setEmailConfirmed, setDraftCollapsed, setCustomerContactEmail, setCustomerContactPhone, setReleasePhase,
    setReleaseDraft,
  } = p
  setFormNote('')
  setReleasePhase('review')
  const sendCust = customers.find(c => c.name.toLowerCase() === item.customerName.toLowerCase())
  setCustomerContactEmail(sendCust?.contact_email ?? '')
  setCustomerContactPhone(sendCust?.contact_phone ?? '')
  const initMethod: 'email' | 'whatsapp' = sendCust?.contact_email ? 'email' : 'whatsapp'
  setSendMethod(initMethod)
  setWaConfirmed(false)
  setEmailConfirmed(false)
  setDraftCollapsed(true)
  setReleaseDraft(generateReleaseOrderDraft(item.sourceData.booking as Booking, initMethod, empName(activeEmployee.id)))
  setActionModal(item)
}

export function recordCutoffAction(p: UseWorkspaceActionsParams, item: WorkspaceItem) {
  const {
    setActionModal, setCutoffBookingId, setCutoffLiner, setCutoffMode, setCutoffContent, setCutoffFileName,
    setCutoffNotes, setCutoffSiDate, setCutoffBlDate, setCutoffVgmDate, setCutoffFilingDate,
  } = p
  const bkg = item.sourceData.booking
  setCutoffBookingId(bkg.id)
  setCutoffLiner(bkg.shipping_line || '')
  setCutoffMode('paste')
  setCutoffContent('')
  setCutoffFileName('')
  setCutoffNotes('')
  setCutoffSiDate('')
  setCutoffBlDate('')
  setCutoffVgmDate('')
  setCutoffFilingDate('')
  setActionModal(item)
}

export function sendPreAdviceAction(p: UseWorkspaceActionsParams, item: WorkspaceItem) {
  const {
    customers, inquiries, vesselSchedules, setActionModal, setFormNote, setSendMethod, setWaConfirmed,
    setEmailConfirmed, setDraftCollapsed, setCustomerContactEmail, setCustomerContactPhone, setPaForm,
  } = p
  const paBkg = item.sourceData.booking as Booking
  const paCust = customers.find(c => c.name.toLowerCase() === item.customerName.toLowerCase())
  const paInq = inquiries.find(i => i.customer_name.toLowerCase() === item.customerName.toLowerCase())
  const paVessel = vesselSchedules
    .filter(vs => vs.vessel_name === paBkg.vessel_name && vs.voyage_number === paBkg.voyage_number)
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())[0]
  const paConsignee = paBkg.master_bl_consignee || paBkg.house_bl_consignee || ''
  setPaForm({
    door_agent: '',
    door_agent_address: '',
    door_agent_contact: '',
    door_agent_email: '',
    bl_number: paBkg.master_bl_number || paBkg.house_bl_number || '',
    booking_ref: paBkg.id || '',
    shipper: paBkg.master_bl_shipper || paBkg.house_bl_shipper || paBkg.customer_name || '',
    shipper_address: paCust?.location || '',
    consignee: paConsignee,
    consignee_address: '',
    notify_party: paConsignee || paBkg.customer_name || '',
    notify_address: '',
    vessel: paBkg.vessel_name || '',
    voyage: paBkg.voyage_number || '',
    carrier: paBkg.shipping_line || '',
    pol: paVessel?.pol || paBkg.origin || '',
    pod: paVessel?.final_pod || paBkg.destination || '',
    final_destination: paVessel?.final_pod || paBkg.destination || '',
    eta_destination: paVessel?.eta_fpod || '',
    container_no: '',
    container_size: paBkg.container_type || '',
    container_count: String(paBkg.quantity || 1),
    seal_no: '',
    cargo_description: paInq?.containers?.[0]?.commodityName || paInq?.commodity_type || '',
    hs_code: '',
    no_of_packages: paInq?.container_qty ? String(paInq.container_qty) : String(paBkg.quantity || ''),
    package_type: paInq?.containers?.[0]?.containerType || paBkg.container_type || '',
    gross_weight: paInq?.cargo_weight ? String(paInq.cargo_weight) : '',
    net_weight: '',
    volume_cbm: '',
    freight_terms: 'PREPAID',
    delivery_address: paBkg.release_order_fields?.pickup_depot_address || '',
    delivery_contact: paCust?.contact_person || '',
    delivery_phone: paCust?.contact_phone || '',
    special_instructions: paInq?.remark || '',
    remarks: paBkg.notes || '',
  })
  setFormNote('')
  setCustomerContactEmail(paCust?.contact_email ?? '')
  setCustomerContactPhone(paCust?.contact_phone ?? '')
  setSendMethod(paCust?.contact_email ? 'email' : 'whatsapp')
  setWaConfirmed(false)
  setEmailConfirmed(false)
  setDraftCollapsed(true)
  setActionModal(item)
}

export function sendPreAlertAction(p: UseWorkspaceActionsParams, item: WorkspaceItem) {
  const {
    vesselSchedules, setActionModal, setFormNote, setSendMethod, setEmailConfirmed, setDraftCollapsed,
    setCustomerContactEmail, setPaForm,
  } = p
  const paBkg = item.sourceData.booking as Booking
  const paVessel = vesselSchedules
    .filter(vs => vs.vessel_name === paBkg.vessel_name && vs.voyage_number === paBkg.voyage_number)
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())[0]
  setPaForm({
    dest_agent: paBkg.delivery_agent || '',
    dest_agent_email: '',
    hbl_issue_term: paBkg.bl_type || 'ORIGINAL',
    mbl_issue_term: 'ORIGINAL',
    hbl_freight_term: 'PREPAID',
    mbl_freight_term: 'PREPAID',
    hbl_delivery_type: paBkg.delivery_type === 'door-to-door' ? 'CY/DOOR' : paBkg.delivery_type === 'port-to-door' ? 'CY/DOOR' : 'CY/CY',
    mbl_delivery_type: 'CY/CY',
    vessel: paBkg.vessel_name || '',
    voyage: paBkg.voyage_number || '',
    atd_origin: paVessel?.etd_pol || paBkg.vessel_etd || '',
    container_no: '',
    eta_destination: paVessel?.eta_fpod || '',
    hbl_number: paBkg.house_bl_number || '',
    mbl_number: paBkg.master_bl_number || '',
    shipper: paBkg.master_bl_shipper || paBkg.house_bl_shipper || paBkg.customer_name || '',
    consignee: paBkg.master_bl_consignee || paBkg.house_bl_consignee || '',
    carrier: paBkg.shipping_line || '',
    origin: paBkg.origin || '',
    destination: paBkg.destination || '',
  })
  setFormNote('')
  setCustomerContactEmail('')
  setSendMethod('email')
  setEmailConfirmed(false)
  setDraftCollapsed(true)
  setActionModal(item)
}

export function attachReleaseOrderSubmit(p: UseWorkspaceActionsParams, nextStepAction: NextStepAction) {
  const {
    activeRole, activeEmployee, actionModal, selectedItem, formNote, roFields, onAttachReleaseOrder,
    onLogActivity, onFlash,
  } = p
  const roBkg = (actionModal?.sourceData?.booking ?? selectedItem?.sourceData?.booking) as Booking
  if (!roBkg) return
  onAttachReleaseOrder(roBkg.id, roFields)
  onLogActivity({
    actor_role: activeRole,
    actor_id: activeEmployee.id,
    action: `Release order prepared for ${roBkg.customer_name} and sent to CS. Ref: ${roFields.reference_nbr || 'N/A'}.`,
    ref_type: 'booking',
    ref_id: roBkg.id,
    customer_name: roBkg.customer_name,
    pushed_to: 'CS',
    notes: `Release order sent to CS.${formNote ? ` | ${formNote}` : ''}`,
  })
  onFlash(`Release order sent to CS - ${roBkg.customer_name}`, nextStepAction)
}

export function releaseBookingSubmit(p: UseWorkspaceActionsParams, modal: WorkspaceItem, nextStepAction: NextStepAction) {
  const {
    activeRole, activeEmployee, formNote, sendMethod, customerContactEmail, customerContactPhone,
    onReleaseBooking, onLogActivity, onFlash,
  } = p
  const { booking } = modal.sourceData
  onReleaseBooking(booking.id, formNote)
  const sendVia = sendMethod === 'email'
    ? `via Email to ${customerContactEmail}`
    : `via WhatsApp to ${customerContactPhone || 'customer'}`
  onLogActivity({
    actor_role: activeRole,
    actor_id: activeEmployee.id,
    action: `Release order & booking confirmation sent to ${booking.customer_name} ${sendVia}.`,
    ref_type: 'booking',
    ref_id: booking.id,
    customer_name: booking.customer_name,
    pushed_to: 'CS',
    notes: `Sent ${sendVia}${formNote ? ` | ${formNote}` : ''}`,
  })
  onFlash(`${booking.id} → Release order sent to ${booking.customer_name} ${sendVia}`, nextStepAction)
}

export function recordCutoffSubmit(p: UseWorkspaceActionsParams, modal: WorkspaceItem, nextStepAction: NextStepAction) {
  const {
    activeRole, activeEmployee, cutoffLiner, cutoffSiDate, cutoffBlDate, cutoffVgmDate, cutoffFilingDate,
    cutoffNotes, onSetBookingSiCutoff, onSetBookingBlCutoff, onSetBookingVgmCutoff,
    onSetBookingFilingCutoff, onLogActivity, onFlash,
  } = p
  const { booking } = modal.sourceData
  if (cutoffSiDate)     onSetBookingSiCutoff(booking.id, cutoffSiDate)
  if (cutoffBlDate)     onSetBookingBlCutoff(booking.id, cutoffBlDate)
  if (cutoffVgmDate)    onSetBookingVgmCutoff(booking.id, cutoffVgmDate)
  if (cutoffFilingDate) onSetBookingFilingCutoff(booking.id, cutoffFilingDate)
  const dateNotes = [
    cutoffSiDate     && `SI/BL: ${cutoffSiDate}`,
    cutoffVgmDate    && `VGM: ${cutoffVgmDate}`,
    cutoffFilingDate && `Filing: ${cutoffFilingDate}`,
  ].filter(Boolean).join(' | ')
  onLogActivity({
    actor_role: activeRole,
    actor_id: activeEmployee.id,
    action: `Recorded vessel cutoff schedule for ${booking.customer_name}. Liner: ${cutoffLiner || booking.shipping_line || 'N/A'}.${dateNotes ? ` ${dateNotes}.` : ''}`,
    ref_type: 'booking',
    ref_id: booking.id,
    customer_name: booking.customer_name,
    pushed_to: 'CS',
    notes: `Cutoff dates recorded.${cutoffNotes ? ` | ${cutoffNotes}` : ''}${dateNotes ? ` | ${dateNotes}` : ''}`,
  })
  onFlash(`${booking.id} → Cut off dates saved for ${booking.customer_name}`, nextStepAction)
}

export function sendPreAdviceSubmit(p: UseWorkspaceActionsParams, modal: WorkspaceItem, nextStepAction: NextStepAction) {
  const {
    activeRole, activeEmployee, formNote, sendMethod, paField, onMarkPreAdviceSent, onLogActivity, onFlash,
  } = p
  const { booking } = modal.sourceData
  onMarkPreAdviceSent(booking.id)
  const sendVia = sendMethod === 'email'
    ? `via Email to ${paField('door_agent_email')}`
    : `via WhatsApp`
  onLogActivity({
    actor_role: activeRole,
    actor_id: activeEmployee.id,
    action: `Pre-Advice sent to door agent ${paField('door_agent')} for ${booking.customer_name} ${sendVia}.`,
    ref_type: 'booking',
    ref_id: booking.id,
    customer_name: booking.customer_name,
    pushed_to: 'CS',
    notes: `Pre-Advice → ${paField('door_agent')} | ${booking.origin} → ${booking.destination} | B/L: ${paField('bl_number') || 'N/A'}${formNote ? ` | ${formNote}` : ''}`,
  })
  onFlash(`${booking.id} → Pre-Advice sent to ${paField('door_agent')} ${sendVia}`, nextStepAction)
}

export function sendPreAlertSubmit(p: UseWorkspaceActionsParams, modal: WorkspaceItem, nextStepAction: NextStepAction) {
  const { activeRole, activeEmployee, formNote, paField, onMarkPreAlertSent, onLogActivity, onFlash } = p
  const { booking } = modal.sourceData
  // Auto-open Outlook with the pre-alert email
  const praSubject = `Pre-Alert - ${paField('hbl_number') || paField('mbl_number') || 'N/A'} - ${paField('vessel')} ${paField('voyage')}`
  const praBody = [
    'Dear Sir / Madam,',
    '',
    'Greetings!',
    '',
    'Please find the below pre-alert for your reference.',
    '',
    '──────────────────────────────────────',
    `HBL Issue Term      : ${paField('hbl_issue_term')}`,
    `MBL Issue Term      : ${paField('mbl_issue_term')}`,
    `HBL Freight Term    : ${paField('hbl_freight_term')}`,
    `MBL Freight Term    : ${paField('mbl_freight_term')}`,
    `HBL Delivery Type   : ${paField('hbl_delivery_type')}`,
    `MBL Delivery Type   : ${paField('mbl_delivery_type')}`,
    `Vessel / Voyage     : ${paField('vessel')} / ${paField('voyage')}`,
    `ATD ${paField('origin') || 'Origin'}        : ${paField('atd_origin') || 'TBC'}`,
    `Container No        : ${paField('container_no') || 'TBC'}`,
    `ETA ${paField('destination') || 'Destination'}    : ${paField('eta_destination') || 'TBC'}`,
    `H B/L No            : ${paField('hbl_number') || 'N/A'}`,
    `M B/L No            : ${paField('mbl_number') || 'N/A'}`,
    '──────────────────────────────────────',
    '',
    'Please do the needful.',
    '',
    'Thank you.',
    activeEmployee.name,
    'Synergy Shipping & Logistics',
  ].join('\n')
  openMailto(paField('dest_agent_email'), praSubject, praBody)
  onMarkPreAlertSent(booking.id)
  onLogActivity({
    actor_role: activeRole,
    actor_id: activeEmployee.id,
    action: `Pre-Alert sent to destination agent ${paField('dest_agent')} for ${booking.customer_name} via Email to ${paField('dest_agent_email')}.`,
    ref_type: 'booking',
    ref_id: booking.id,
    customer_name: booking.customer_name,
    pushed_to: 'CS',
    notes: `Pre-Alert → ${paField('dest_agent')} | ${booking.origin} → ${booking.destination} | H B/L: ${paField('hbl_number') || 'N/A'}${formNote ? ` | ${formNote}` : ''}`,
  })
  onFlash(`${booking.id} → Pre-Alert sent to ${paField('dest_agent')}`, nextStepAction)
}
