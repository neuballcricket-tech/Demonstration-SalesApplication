import React, { useState, useMemo, useEffect, useEffectEvent, useRef } from 'react'
import {
  EMPLOYEES, ROLE_COLORS,
  type Inquiry, type Booking, type Quote, type Customer,
  type ActivityEntry, type WorkflowStage,
  type QuoteStatus, type KycStatus,
  type ContainerLine, type LinerRecord, type ClientRecord,
  type ReleaseOrderFields, type BackendValidationResult,
} from '../../types'
import { useRole } from '../../RoleContext'
import { apiValidateInttraBooking, type KycPendingClient, type KycRequestRecord, type QuotationOptionRow, type UnsentQuotation, type SentQuotationRow, type AcceptedQuotationRow, type PendingConfirmationBooking, type HsCodeRecord, type PackageTypeRecord } from '../../api'
import type { CompletedRateRequest } from '../../types'
import { useWorkspaceActions, buildInttraPayload } from './workspaceSteps/useWorkspaceActions'
import { generateReleaseOrderDraft } from './workspaceSteps/utils'
import type { WorkspaceItem } from './workspace/types'
import { CS_STEPS, ROLE_STEP_MAP } from './workspace/steps'
import { buildPendingItems } from './workspace/pendingItems'
import type { WorkspaceRenderContext } from './workspace/context'
import { renderItemList } from './workspace/ItemList'
import { renderDetailPanel } from './workspace/DetailPanel'
import { renderStepRibbon } from './workspace/StepRibbon'
import { renderActionModal, renderVesselCreatedPrompt } from './workspace/Modals'

// ---------------------------------------------------------------------------
// Props
// ---------------------------------------------------------------------------

interface WorkspaceProps {
  inquiries: Inquiry[]
  bookings: Booking[]
  pendingConfirmationBookings: PendingConfirmationBooking[]   // Procurement's release-order queue
  pendingConfirmationLoading: boolean
  pendingConfirmationError: string | null
  onRefreshPendingConfirmation: () => Promise<void>
  quotes: Quote[]
  customers: Customer[]
  clientList: ClientRecord[]
  activityLog: ActivityEntry[]
  onGoTo: (page: import('../../types').PageId) => void
  onAdvanceWorkflow: (inquiryId: string, nextStage: WorkflowStage, skipApi?: boolean) => void
  onConfirmBooking: (bookingId: string, vesselName: string, voyageNumber: string, skipApi?: boolean) => Promise<void>
  onMarkRaAssigned: (bookingId: string, raNumber: string, vessel: string, carrier: string) => Promise<void>
  onRevertBookingRequest: (bookingId: string) => void
  onAttachReleaseOrder: (booking: Booking, fields: ReleaseOrderFields) => Promise<void>
  onReleaseBooking: (bookingId: string, note: string) => Promise<void>
  onAcknowledgeProcurement: (bookingId: string) => void
  onCreateBooking: (payload: {
    customer_name: string; quote_id: string; shipping_line: string;
    container_type: string; quantity: number; origin: string; destination: string;
    is_urgent: boolean; booked_by: number; notes: string; delivery_type?: 'port-to-port' | 'door-to-door';
    inq_id?: number; cli_id?: number; lin_id?: number; commodity_id?: number;
    vessel_etd?: string; agreed_rate?: string; delivery_term?: string;
    hs_code?: string; bl_type?: string; cargo_ready_date?: string;
    contract_no?: string; ra_number?: string; specific_routing?: string;
    booking_type?: string; reefer_temp?: string; delivery_agent?: string;
    vessel?: string; voyage?: string; rate_remark?: string;
    containers?: { type: string; qty: number }[];
  }) => Promise<string>
  onSetBookingSiCutoff: (bookingId: string, date: string) => void
  onSetBookingBlCutoff: (bookingId: string, date: string) => void
  onSetBookingVgmCutoff: (bookingId: string, date: string) => void
  onSetBookingFilingCutoff: (bookingId: string, date: string) => void
  onMarkSiRequested: (bookingId: string) => void
  onMarkSiSubmitted: (bookingId: string) => void
  vesselSchedules: import('../../types').VesselSchedule[]
  onAddVesselSchedule: (vs: Omit<import('../../types').VesselSchedule, 'id'>) => void
  onMarkBlVesselConfirmed: (bookingId: string) => void
  onMarkBlBookingCreated: (bookingId: string) => void
  onMarkDraftBlSent: (bookingId: string, jobReferenceNumber?: string) => void
  onMarkLinerBlGenerated: (bookingId: string) => void
  onMarkPreAdviceSent: (bookingId: string) => void
  onMarkPreAlertSent: (bookingId: string) => void
  onSetBlStatus: (bookingId: string, status: 'pending' | 'approved' | 'changes-requested') => void
  onRecordMasterBl: (bookingId: string, data: { master_bl_number: string; shipper: string; consignee: string }) => void
  onCreateHouseBl: (bookingId: string, data: { house_bl_number: string; shipper: string; consignee: string }) => void
  onSetQuoteStatus: (quoteId: string, status: QuoteStatus) => void
  onUpdateCustomerKyc: (customerName: string, kycStatus: KycStatus) => void
  onAutoAdvanceForCustomer: (customerName: string, targetStage: WorkflowStage) => void
  onLogActivity: (entry: Omit<ActivityEntry, 'id' | 'timestamp'>) => void
  /** isError shows the message as an error (red, stays until dismissed) */
  onFlash: (msg: string, action?: { label: string; onClick: () => void }, isError?: boolean) => void
  onStartRateCheck: (inquiry: Inquiry, container?: ContainerLine, variant?: 'procurement' | 'cs-sales') => void
  kycPendingClients: KycPendingClient[]
  onSetKycPendingClients: React.Dispatch<React.SetStateAction<KycPendingClient[]>>
  kycRequests: KycRequestRecord[]
  onSetKycRequests: React.Dispatch<React.SetStateAction<KycRequestRecord[]>>
  onRefreshKycRequests: () => void
  completedRateRequests: CompletedRateRequest[]
  unsentQuotations: UnsentQuotation[]
  sentQuotations: SentQuotationRow[]
  acceptedQuotations: AcceptedQuotationRow[]
  linerList: LinerRecord[]
  hsCodes: HsCodeRecord[]
  packageTypes: PackageTypeRecord[]
  onRefreshWorkspaceData: () => void
  addressStep?: string   // The step key in the address (?step=, e.g. after rate-check → Prepare Quotation): Workspace opens on it and follows it when it changes (Back, a menu link)
  onStepChange?: (step: string | null) => void   // Told the step the user is on, so the address keeps it across a reload
}


// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export default function Workspace({
  inquiries, bookings, quotes, customers, clientList, activityLog,
  pendingConfirmationBookings, pendingConfirmationLoading, pendingConfirmationError, onRefreshPendingConfirmation,
  onGoTo, onAdvanceWorkflow, onConfirmBooking, onMarkRaAssigned, onRevertBookingRequest, onAttachReleaseOrder, onReleaseBooking,
  onAcknowledgeProcurement, onCreateBooking,
  onSetBookingSiCutoff, onSetBookingBlCutoff, onSetBookingVgmCutoff, onSetBookingFilingCutoff,
  onMarkSiRequested, onMarkSiSubmitted, vesselSchedules, onAddVesselSchedule, onMarkBlVesselConfirmed, onMarkBlBookingCreated, onMarkDraftBlSent, onMarkLinerBlGenerated, onMarkPreAdviceSent, onMarkPreAlertSent, onSetBlStatus,
  onRecordMasterBl, onCreateHouseBl,
  onSetQuoteStatus, onUpdateCustomerKyc,
  onLogActivity, onFlash, onStartRateCheck,
  kycPendingClients, onSetKycPendingClients,
  kycRequests, onSetKycRequests, onRefreshKycRequests,
  completedRateRequests, unsentQuotations, sentQuotations, acceptedQuotations,
  linerList, hsCodes, packageTypes,
  onRefreshWorkspaceData,
  addressStep, onStepChange,
}: WorkspaceProps) {
  const { activeRole, activeEmployee } = useRole()

  // Modal state for actions that need a form
  const [actionModal, setActionModal] = useState<WorkspaceItem | null>(null)
  const [formVessel, setFormVessel] = useState('')
  const [formVoyage, setFormVoyage] = useState('')
  const [formNote, setFormNote] = useState('')
  const [formDecision, setFormDecision] = useState<'approve' | 'reject'>('approve')
  const [kycSending, setKycSending] = useState(false)
  // kycPendingClients come from props (fetched in App.tsx loadAppData alongside inquiries)
  // KYC document form state (Check Documents modal - CS/Sales fill in and submit to backend)
  const [kycBrNumber, setKycBrNumber] = useState('')
  const [kycParentOrg, setKycParentOrg] = useState('')
  const [kycDeadline, setKycDeadline] = useState('')
  const [kycCliType, setKycCliType] = useState('')
  const [kycCurrency, setKycCurrency] = useState('USD')
  const [kycWebsite, setKycWebsite] = useState('')
  const [kycSvatNo, setKycSvatNo] = useState('')
  const [kycTaxExemptions, setKycTaxExemptions] = useState('N/A')
  const [kycSeaImports, setKycSeaImports] = useState(false)
  const [kycSeaExports, setKycSeaExports] = useState(false)
  const [kycTradeLanes, setKycTradeLanes] = useState(false)
  const [kycForwarding, setKycForwarding] = useState(false)
  const [kycCrossTrade, setKycCrossTrade] = useState(false)
  const [kycAirImports, setKycAirImports] = useState(false)
  const [kycAirExports, setKycAirExports] = useState(false)
  const [kycGeneralCargo, setKycGeneralCargo] = useState(false)
  const [kycDangerousGoods, setKycDangerousGoods] = useState(false)
  const [kycPerishableGoods, setKycPerishableGoods] = useState(false)
  // Document checklist - backend accepts 'true' or 'false' as strings
  const [kycDocBrForm, setKycDocBrForm] = useState('false')
  const [kycDocVatCert, setKycDocVatCert] = useState('false')
  const [kycDocSvatCert, setKycDocSvatCert] = useState('false')
  const [kycDocTinCert, setKycDocTinCert] = useState('false')
  const [kycDocForm20, setKycDocForm20] = useState('false')
  // Address & INTTRA fields
  const [kycAddrLine1, setKycAddrLine1] = useState('')
  const [kycAddrLine2, setKycAddrLine2] = useState('')
  const [kycCountryCode, setKycCountryCode] = useState('')
  const [kycPostalCode, setKycPostalCode] = useState('')
  const [kycInttraCompanyId, setKycInttraCompanyId] = useState('')
  // Quotation prep state (Sales edits document)
  const [quotationContent, setQuotationContent] = useState('')
  const [quoteCopied, setQuoteCopied] = useState(false)
  // Selected rate option IDs for quotation prep - user ticks which options to include
  const [selectedRateOptionIds, setSelectedRateOptionIds] = useState<Set<number>>(new Set())
  // The single "best option" recommended to the customer
  const [bestRateOptionId, setBestRateOptionId] = useState<number | null>(null)
  const [paCopied, setPaCopied] = useState(false)
  // Send-to-customer state (CS sends via Email or WhatsApp)
  const [sendMethod, setSendMethod] = useState<'email' | 'whatsapp'>('email')
  const [waConfirmed, setWaConfirmed] = useState(false)
  const [emailConfirmed, setEmailConfirmed] = useState(false)
  const [draftCollapsed, setDraftCollapsed] = useState(true)
  const [customerContactEmail, setCustomerContactEmail] = useState('')
  const [customerContactPhone, setCustomerContactPhone] = useState('')
  const [quotationSending, setQuotationSending] = useState(false)
  // Per-option margin/remark overrides for the prepare-quotation step
  const [optionOverrides, setOptionOverrides] = useState<Record<number, import('./workspaceSteps/types').QuotationOptionOverride>>({})
  // Global additional charges for the prepare-quotation step (quotation-level charges)
  const [globalAdditionalCharges, setGlobalAdditionalCharges] = useState<import('./workspaceSteps/types').AdditionalCharge[]>([])
  // Customer response state (accept / reject)
  const [customerDecision, setCustomerDecision] = useState<'accepted' | 'rejected'>('accepted')
  // Liner booking confirmation state (Procurement Booking step)
  const [linerBooked, setLinerBooked] = useState<'yes' | 'no' | ''>('')
  // INTTRA booking request (Procurement Booking step, "INTTRA Booking" tab)
  const [procBookingTab, setProcBookingTab] = useState<'manual' | 'inttra'>('manual')
  const [inttraForm, setInttraForm] = useState<Record<string, string>>({})
  const inttraField = (key: string) => inttraForm[key] ?? ''
  const setInttraField = (key: string, value: string) => setInttraForm(prev => ({ ...prev, [key]: value }))
  const [inttraLoading, setInttraLoading] = useState(false)
  const [inttraError, setInttraError] = useState<string | null>(null)
  const [backendValidation, setBackendValidation] = useState<BackendValidationResult | null>(null)
  const [validationLoading, setValidationLoading] = useState(false)
  // Backend quotation ID - set in prepare-quotation, used in customer-response
  const [lastQuotationId, setLastQuotationId] = useState<number | null>(null)
  // Quotation options loaded from backend for the customer-response modal
  const [quotationOptions, setQuotationOptions] = useState<QuotationOptionRow[]>([])
  const [acceptedOptionIds, setAcceptedOptionIds] = useState<Record<number, number>>({})
  const [quotationOptionsLoading, setQuotationOptionsLoading] = useState(false)
  // Booking request form state
  const [bkShippingLine, setBkShippingLine] = useState('')       // Carrier
  const [bkContainerType, setBkContainerType] = useState("20'GP")
  const [bkQuantity, setBkQuantity] = useState(1)
  // Dynamic container list (prefilled from inquiry, editable)
  const [bkContainers, setBkContainers] = useState<{ type: string; qty: number }[]>([{ type: "20'GP", qty: 1 }])
  const [bkCommodity, setBkCommodity] = useState('')
  const [bkCargoReadyDate, setBkCargoReadyDate] = useState('')
  const [bkVessel, setBkVessel] = useState('')                   // Vessel name
  const [bkVesselEtd, setBkVesselEtd] = useState('')             // Vessel ETD (required by backend)
  const [bkVoyage, setBkVoyage] = useState('')                   // Voyage number
  const [bkPod, setBkPod] = useState('')                        // Port of Discharge
  const [bkContractNo, setBkContractNo] = useState('')
  const [bkAgreedRate, setBkAgreedRate] = useState('')
  const [bkRateRemark, setBkRateRemark] = useState('')
  const [bkDeliveryTerm, setBkDeliveryTerm] = useState('')
  const [bkHsCode, setBkHsCode] = useState('')
  const [bkBlType, setBkBlType] = useState<'OBL' | 'Seaway Bill' | ''>('')
  const [bkBookingType, setBkBookingType] = useState<'Spot' | 'FAK' | ''>('')
  const [bkReeferTemp, setBkReeferTemp] = useState('')
  const [bkDeliveryAgent, setBkDeliveryAgent] = useState('')
  const [bkSpecificRouting, setBkSpecificRouting] = useState('')
  const [bkRaNumber, setBkRaNumber] = useState('')        // RA number - added by Procurement

  // Release order attachment state (Procurement Release Order step)
  const [roFields, setRoFields] = useState<ReleaseOrderFields>({
    reference_nbr: '', pickup_empty_date: '', validity_expiration_date: '',
    pickup_depot: '', pickup_depot_address: '', cargo_description: '',
    cargo_weight: '', cut_off_date: '', etd: '', eta: '',
    next_port_of_discharge: '', transport_mode: '', transport_carrier: '',
  })
  // CS Release Order - two-phase: review first, then send
  const [releasePhase, setReleasePhase] = useState<'review' | 'send'>('review')
  const [releaseDraft, setReleaseDraft] = useState('')
  const [roRefCollapsed, setRoRefCollapsed] = useState(true)

  // Vessel cutoff schedule panel state
  // cutoffPanelOpen removed - cutoff is now a workflow step modal
  const [_cutoffBookingId, setCutoffBookingId] = useState('')
  const [cutoffLiner, setCutoffLiner] = useState('')
  const [cutoffMode, setCutoffMode] = useState<'paste' | 'upload'>('paste')
  const [cutoffContent, setCutoffContent] = useState('')
  const [cutoffFileName, setCutoffFileName] = useState('')

  // Re-fetch the Workspace lists (held by App) when the number of inquiries at quotation-prep/quotation-sent
  // changes, i.e. after a rate check completes.
  const quotPrepSignal = inquiries.filter(i => i.workflow_stage === 'quotation-prep' || i.workflow_stage === 'quotation-sent').length
  const prevQuotPrepSignal = useRef(quotPrepSignal)
  useEffect(() => {
    // Skip the first render - App already fetched them
    if (prevQuotPrepSignal.current === quotPrepSignal) return
    prevQuotPrepSignal.current = quotPrepSignal
    onRefreshWorkspaceData()
  }, [quotPrepSignal]) // eslint-disable-line react-hooks/exhaustive-deps
  const [cutoffNotes, setCutoffNotes] = useState('')
  const [cutoffSiDate, setCutoffSiDate] = useState('')
  const [cutoffBlDate, setCutoffBlDate] = useState('')
  const [cutoffVgmDate, setCutoffVgmDate] = useState('')
  const [cutoffFilingDate, setCutoffFilingDate] = useState('')
  // Submit SI to liner state
  const [siContent, setSiContent] = useState('')
  const [siFileName, setSiFileName] = useState('')
  const [siMode, setSiMode] = useState<'paste' | 'upload'>('paste')
  const [inttraSiLoading, setInttraSiLoading] = useState(false)
  // VGM certificate upload
  const [vgmCertFileName, setVgmCertFileName] = useState('')
  const [vgmCertContent, setVgmCertContent] = useState('')
  // Draft BL state
  const [_draftBlContent, _setDraftBlContent] = useState('')
  const [_draftBlFileName, _setDraftBlFileName] = useState('')
  const [_draftBlMode, _setDraftBlMode] = useState<'paste' | 'upload'>('paste')
  const [jobRefNumber, setJobRefNumber] = useState('')
  // Draft BL - Phase 1 vessel / Phase 2 booking / Phase 3 save
  const [draftBlPhase, setDraftBlPhase] = useState<1 | 2 | 3>(1)
  const [vesselScheduleType, setVesselScheduleType] = useState<'FCL' | 'CONSOL' | 'BOTH'>('FCL')
  const [vesselPol, setVesselPol] = useState('')
  const [vesselEtaPol, setVesselEtaPol] = useState('')
  const [vesselEtdPol, setVesselEtdPol] = useState('')
  const [vesselRoutingType, setVesselRoutingType] = useState<'DIRECT' | 'TRANSSHIPMENT'>('DIRECT')
  const [vesselFinalPod, setVesselFinalPod] = useState('')
  const [vesselEtaFpod, setVesselEtaFpod] = useState('')
  const [vesselRemarks, setVesselRemarks] = useState('')
  const [vesselAgent, setVesselAgent] = useState('')
  const [selectedReleaseOrderId, setSelectedReleaseOrderId] = useState('')
  const [showVesselSuggestions, setShowVesselSuggestions] = useState(false)
  const [vesselDropOpen, setVesselDropOpen] = useState(false)
  const [voyageDropOpen, setVoyageDropOpen] = useState(false)
  const [unknownVoyageWarning, setUnknownVoyageWarning] = useState<{ field: 'vessel' | 'voyage'; value: string } | null>(null)
  const vesselPickedRef = useRef(false)   // true when user just selected from the vessel dropdown
  const voyagePickedRef = useRef(false)   // true when user just selected from the voyage dropdown
  const [vesselCreatedPrompt, setVesselCreatedPrompt] = useState<{ vesselName: string; voyageNumber: string; pol: string; fpod: string; etdPol: string; etaFpod: string; bookingId: string } | null>(null)
  const pendingVesselForBooking = useRef<{ vesselName: string; voyageNumber: string; pol: string; fpod: string; etdPol: string; etaFpod: string } | null>(null)
  // Draft BL - Phase 2 booking form (Gensoft fields)
  const [bkgForm, setBkgForm] = useState<Record<string, string>>({})
  const bkgField = (key: string) => bkgForm[key] ?? ''
  const setBkgField = (key: string, value: string) => setBkgForm(prev => ({ ...prev, [key]: value }))
  // BL Approval state
  const [blDecision, setBlDecision] = useState<'approved' | 'changes-requested'>('approved')
  // Master BL state
  const [masterBlNumber, setMasterBlNumber] = useState('')
  const [masterBlShipper, setMasterBlShipper] = useState('Synergy Shipping & Logistics')
  const [masterBlConsignee, setMasterBlConsignee] = useState('')
  // House BL state
  const [houseBlNumber, setHouseBlNumber] = useState('')
  const [houseBlShipper, setHouseBlShipper] = useState('')
  const [houseBlConsignee, setHouseBlConsignee] = useState('')
  // Generate SI (Liner BL Instruction) state
  const [siForm, setSiForm] = useState<Record<string, string>>({})
  const siField = (key: string) => siForm[key] ?? ''
  const setSiField = (key: string, value: string) => setSiForm(prev => ({ ...prev, [key]: value }))
  const [siIsNvocc, setSiIsNvocc] = useState(true)
  const [siEmailShow, setSiEmailShow] = useState(false)
  const [siEmailDraft, setSiEmailDraft] = useState('')
  const [siLinerEmail, setSiLinerEmail] = useState('')
  // Create BL (combined MBL + HBL) state
  const [_blActiveTab, setBlActiveTab] = useState<'mbl' | 'hbl'>('mbl')
  const [mblForm, setMblForm] = useState<Record<string, string>>({})
  const mblField = (key: string) => mblForm[key] ?? ''
  const setMblField = (key: string, value: string) => setMblForm(prev => ({ ...prev, [key]: value }))
  const [hblForm, setHblForm] = useState<Record<string, string>>({})
  const hblField = (key: string) => hblForm[key] ?? ''
  const setHblField = (key: string, value: string) => setHblForm(prev => ({ ...prev, [key]: value }))
  interface BlContainerRow { containerNo: string; size: string; type: string; shipmentType: string; sealNo: string; packages: string; packageType: string; grossWeight: string; cbm: string }
  const [hblContainers, setHblContainers] = useState<BlContainerRow[]>([])
  interface MblContainerRow { containerNo: string; containerType: string; sealNo: string; poNumber: string; hsCode: string; description: string; grossWeight: string; cbm: string }
  const [mblContainers, setMblContainers] = useState<MblContainerRow[]>([{ containerNo: '', containerType: "40' HIGH CUBE", sealNo: '', poNumber: '', hsCode: '', description: '', grossWeight: '', cbm: '' }])
  const [hblCollapsed, setHblCollapsed] = useState<Record<string, boolean>>({})
  const toggleHblSection = (sectionId: string) => setHblCollapsed(prev => ({ ...prev, [sectionId]: !prev[sectionId] }))
  // MBL step: HBL selection state - search and pick HBLs to attach to this Master BL
  const [mblSelectedHblIds, setMblSelectedHblIds] = useState<string[]>([])
  const [mblHblSearch, setMblHblSearch] = useState('')
  // Pre-Advice state
  const [paForm, setPaForm] = useState<Record<string, string>>({})
  const paField = (key: string) => paForm[key] ?? ''
  const setPaField = (key: string, value: string) => setPaForm(prev => ({ ...prev, [key]: value }))

  // Step navigation state - follows the step in the address; the user's picks go back to it through onStepChange
  const [activeStep, setActiveStep] = useState<string | null>(addressStep ?? null)
  const [shownAddressStep, setShownAddressStep] = useState(addressStep)
  if (shownAddressStep !== addressStep) {
    setShownAddressStep(addressStep)
    setActiveStep(addressStep ?? null)
  }
  // A role switch starts again from the role's first step. Compared with the last role, not run on mount, so the address's step is kept.
  const [stepRole, setStepRole] = useState(activeRole)
  if (stepRole !== activeRole) {
    setStepRole(activeRole)
    setActiveStep(null)
  }
  const reportStep = useEffectEvent((step: string | null) => onStepChange?.(step))
  useEffect(() => { reportStep(activeStep) }, [activeStep])

  const empName = (id: number) => EMPLOYEES.find(e => e.id === id)?.name ?? `EMP-${id}`

  const mkReleaseOrderDraft = (bkg: Booking, method: 'email' | 'whatsapp') =>
    generateReleaseOrderDraft(bkg, method, empName(activeEmployee.id))

  const findContext = (refId: string): ActivityEntry | null =>
    activityLog.find(a => a.ref_id === refId) ?? null

  // ---------------------------------------------------------------------------
  // Derive pending items from existing data
  // ---------------------------------------------------------------------------

  const { pendingItems } = useMemo(() => buildPendingItems({
    inquiries, bookings, pendingConfirmationBookings, linerList, quotes, customers, activityLog, kycPendingClients, kycRequests, activeRole,
    completedRateRequests, sentQuotations, acceptedQuotations, findContext,
  }), [inquiries, bookings, pendingConfirmationBookings, linerList, quotes, customers, activityLog, activeRole, kycPendingClients, kycRequests, completedRateRequests, sentQuotations, acceptedQuotations]) // eslint-disable-line react-hooks/exhaustive-deps

  // ---------------------------------------------------------------------------
  // Step-based filtering (replaces filter chips)
  // ---------------------------------------------------------------------------

  const roleSteps = ROLE_STEP_MAP[activeRole] ?? CS_STEPS

  const stepCounts = useMemo(() => {
    const counts: Record<string, number> = {}
    for (const step of roleSteps) {
      counts[step.key] = pendingItems.filter(i => step.actionKinds.includes(i.actionKind)).length
    }
    return counts
  }, [pendingItems, roleSteps])

  // For parallel groups: a group is "available" if ANY step in it has items
  const groupHasItems = useMemo(() => {
    const result: Record<string, boolean> = {}
    for (const step of roleSteps) {
      if (step.group) {
        if (!result[step.group]) result[step.group] = false
        if ((stepCounts[step.key] ?? 0) > 0) result[step.group] = true
      }
    }
    return result
  }, [roleSteps, stepCounts])

  const effectiveStep = useMemo(() => {
    if (activeStep && roleSteps.some(s => s.key === activeStep)) return activeStep
    const firstWithItems = roleSteps.find(s =>
      s.key !== 'cs-kyc' && s.key !== 'sales-kyc' && (stepCounts[s.key] ?? 0) > 0,
    )
    return firstWithItems?.key ?? roleSteps[0]?.key ?? null
  }, [activeStep, roleSteps, stepCounts])

  // Procurement's and Admin's Release Order step lists the pending-confirmation queue: reload it when the role starts, and on a click of the step
  const isReleaseQueueStep = effectiveStep === 'proc-release' || effectiveStep === 'adm-proc-release'
  // The first load can go out before sign-in sets a token: harmless while the backend has no auth; reload after loadAppData when auth arrives.
  useEffect(() => {
    if (activeRole === 'Procurement' || activeRole === 'Admin') void onRefreshPendingConfirmation()
  }, [activeRole, onRefreshPendingConfirmation])
  const selectStep = (stepKey: string) => {
    setActiveStep(stepKey)
    if (stepKey === 'proc-release' || stepKey === 'adm-proc-release') void onRefreshPendingConfirmation()
  }

  const filteredItems = useMemo(() => {
    if (!effectiveStep) return pendingItems
    const step = roleSteps.find(s => s.key === effectiveStep)
    if (!step) return pendingItems
    return pendingItems.filter(i => step.actionKinds.includes(i.actionKind))
  }, [pendingItems, effectiveStep, roleSteps])


  // Group work items by RFQ. Items with no rfq_ref stay ungrouped and sort last.
  const itemGroups = useMemo(() => {
    const groups = new Map<number | null, WorkspaceItem[]>()
    for (const it of filteredItems) {
      const k = it.rfqRef ?? null
      if (!groups.has(k)) groups.set(k, [])
      groups.get(k)!.push(it)
    }
    return [...groups.entries()]
      .sort((a, b) => {
        const aDate = a[1][0]?.createdAt ?? ''
        const bDate = b[1][0]?.createdAt ?? ''
        return bDate.localeCompare(aDate)
      })
      .map(([rfqRef, items]) => ({ rfqRef, items }))
  }, [filteredItems])

// ---------------------------------------------------------------------------
  // Action handlers (extracted to useWorkspaceActions)

  // Selected item for split-panel detail view
  const [selectedItemId, setSelectedItemId] = useState<string | null>(null)

  // Action kinds that fire immediately on click (navigate away, open modal, or
  // advance workflow). These should NOT be auto-selected on load - the right
  // panel stays blank until the user explicitly clicks one.
  const IMMEDIATE_FIRE_KINDS = useMemo(() => new Set([
    'check-rates', 'check-inttra-rates',
    'confirm-booking', 'bl-approval',
    'verify-kyc', 'approve-quote', 'record-master-bl', 'create-house-bl',
    'acknowledge-procurement', 'advance-workflow',
  ]), [])

  const selectedItem = useMemo(() => {
    if (!selectedItemId) {
      // No explicit click yet - auto-select the first item ONLY if it has an
      // inline form (i.e. is NOT an immediate-fire kind). Otherwise show blank.
      const first = filteredItems[0] ?? null
      if (first && IMMEDIATE_FIRE_KINDS.has(first.actionKind)) return null
      return first
    }
    return filteredItems.find(i => `${i.type}-${i.refId}-${i.actionKind}-${(i.sourceData as { containerIdx?: number } | undefined)?.containerIdx ?? 0}` === selectedItemId) ?? filteredItems[0] ?? null
  }, [selectedItemId, filteredItems, IMMEDIATE_FIRE_KINDS])

  const getItemKey = (item: WorkspaceItem) => `${item.type}-${item.refId}-${item.actionKind}-${(item.sourceData as { containerIdx?: number } | undefined)?.containerIdx ?? 0}`
  // actionModal is set when an item is clicked, but switching steps (or a completed item
  // dropping out of the list) auto-selects another item without updating it. The inline
  // form must only use actionModal when it belongs to the selected item; otherwise it would
  // read the previous item's data (and crash when that item has a different shape).
  const inlineActionModal =
    actionModal && selectedItem && getItemKey(actionModal) === getItemKey(selectedItem) ? actionModal : null

  // Debounced backend validation for INTTRA form
  const validationSeqRef = useRef(0)
  useEffect(() => {
    if (procBookingTab !== 'inttra') return
    const booking = (selectedItem?.sourceData as { booking?: Booking } | undefined)?.booking
    const inqId = booking?.inq_id
    if (!inqId) return

    validationSeqRef.current += 1
    const seq = validationSeqRef.current
    const ctrl = new AbortController()

    const timer = setTimeout(() => {
      setValidationLoading(true)
      const payload = buildInttraPayload(inttraField)
      apiValidateInttraBooking(inqId, payload, ctrl.signal)
        .then(result => {
          if (seq === validationSeqRef.current) {
            setBackendValidation(result)
            setValidationLoading(false)
          }
        })
        .catch(() => {
          if (seq === validationSeqRef.current) setValidationLoading(false)
        })
    }, 1500)

    return () => { clearTimeout(timer); ctrl.abort() }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inttraForm, procBookingTab, selectedItem])
  // ---------------------------------------------------------------------------

  const { handleAction, handleModalSubmit: runModalSubmit } = useWorkspaceActions({
    customers, inquiries, activityLog, clientList, linerList, vesselSchedules,
    activeRole, activeEmployee,
    roleSteps, actionModal, selectedItem, pendingVesselForBooking,
    formVessel, formVoyage, formNote, formDecision,
    lastQuotationId, quotationContent, selectedRateOptionIds, bestRateOptionId,
    optionOverrides, globalAdditionalCharges,
    sendMethod, customerContactEmail, customerContactPhone,
    customerDecision, linerBooked, procBookingTab, inttraField, acceptedOptionIds,
    bkShippingLine, bkContainerType, bkQuantity, bkContainers,
    bkCommodity, bkCargoReadyDate, bkVessel, bkVesselEtd, bkVoyage, bkPod,
    bkContractNo, bkAgreedRate, bkRateRemark, bkDeliveryTerm,
    bkHsCode, bkBlType, bkBookingType, bkReeferTemp, bkDeliveryAgent,
    bkSpecificRouting, bkRaNumber,
    roFields, blDecision,
    masterBlNumber, masterBlShipper, masterBlConsignee,
    houseBlNumber, houseBlShipper, houseBlConsignee,
    cutoffLiner, cutoffSiDate, cutoffBlDate, cutoffVgmDate, cutoffFilingDate, cutoffNotes,
    siContent, vgmCertFileName, jobRefNumber,
    kycBrNumber, kycParentOrg, kycDeadline, kycCliType, kycCurrency,
    kycWebsite, kycSvatNo, kycTaxExemptions,
    kycSeaImports, kycSeaExports, kycTradeLanes, kycForwarding, kycCrossTrade,
    kycAirImports, kycAirExports, kycGeneralCargo, kycDangerousGoods, kycPerishableGoods,
    kycDocBrForm, kycDocVatCert, kycDocSvatCert, kycDocTinCert, kycDocForm20,
    kycAddrLine1, kycAddrLine2, kycCountryCode, kycPostalCode, kycInttraCompanyId,
    mblSelectedHblIds, siIsNvocc, siEmailDraft, quotationOptions,
    hblField, mblField, siField, paField,
    setActionModal, setActiveStep,
    setFormVessel, setFormVoyage, setFormNote, setFormDecision,
    setKycSending, setKycBrNumber, setKycParentOrg, setKycDeadline,
    setKycCliType, setKycCurrency, setKycWebsite, setKycSvatNo, setKycTaxExemptions,
    setKycSeaImports, setKycSeaExports, setKycTradeLanes, setKycForwarding, setKycCrossTrade,
    setKycAirImports, setKycAirExports, setKycGeneralCargo, setKycDangerousGoods, setKycPerishableGoods,
    setKycDocBrForm, setKycDocVatCert, setKycDocSvatCert, setKycDocTinCert, setKycDocForm20,
    setKycAddrLine1, setKycAddrLine2, setKycCountryCode, setKycPostalCode, setKycInttraCompanyId,
    setQuotationContent, setQuoteCopied, setSelectedRateOptionIds, setBestRateOptionId,
    setOptionOverrides, setGlobalAdditionalCharges,
    setSendMethod, setWaConfirmed, setEmailConfirmed, setDraftCollapsed,
    setCustomerContactEmail, setCustomerContactPhone, setQuotationSending,
    setCustomerDecision, setLinerBooked, setInttraForm, setInttraLoading, setInttraError, setBackendValidation,
    setLastQuotationId, setQuotationOptions, setAcceptedOptionIds, setQuotationOptionsLoading,
    setBkShippingLine, setBkContainerType, setBkQuantity, setBkContainers,
    setBkCommodity, setBkCargoReadyDate, setBkVessel, setBkVesselEtd, setBkVoyage, setBkPod,
    setBkContractNo, setBkAgreedRate, setBkRateRemark, setBkDeliveryTerm,
    setBkHsCode, setBkBlType, setBkBookingType, setBkReeferTemp, setBkDeliveryAgent,
    setBkSpecificRouting, setBkRaNumber,
    setRoFields, setReleasePhase, setReleaseDraft, setRoRefCollapsed,
    setCutoffBookingId, setCutoffLiner, setCutoffMode, setCutoffContent, setCutoffFileName,
    setCutoffNotes, setCutoffSiDate, setCutoffBlDate, setCutoffVgmDate, setCutoffFilingDate,
    setSiContent, setSiFileName, setSiMode, setInttraSiLoading,
    setVgmCertFileName, setVgmCertContent, setJobRefNumber,
    setVesselScheduleType, setVesselPol, setVesselEtaPol, setVesselEtdPol,
    setVesselRoutingType, setVesselFinalPod, setVesselEtaFpod,
    setVesselRemarks, setVesselAgent, setSelectedReleaseOrderId, setShowVesselSuggestions,
    setBlDecision, setMasterBlNumber, setMasterBlShipper, setMasterBlConsignee,
    setHouseBlNumber, setHouseBlShipper, setHouseBlConsignee,
    setSiForm, setSiIsNvocc, setSiEmailShow, setSiEmailDraft, setSiLinerEmail,
    setHblForm, setHblContainers, setHblCollapsed,
    setMblForm, setMblContainers, setMblSelectedHblIds, setMblHblSearch,
    setPaForm, setBkgForm, setBlActiveTab, setPaCopied,
    onAdvanceWorkflow, onConfirmBooking, onMarkRaAssigned, onRevertBookingRequest,
    onAttachReleaseOrder, onReleaseBooking, onAcknowledgeProcurement, onCreateBooking,
    onSetBookingSiCutoff, onSetBookingBlCutoff, onSetBookingVgmCutoff, onSetBookingFilingCutoff,
    onMarkSiRequested, onMarkSiSubmitted,
    onMarkDraftBlSent, onMarkLinerBlGenerated, onMarkPreAdviceSent, onMarkPreAlertSent,
    onSetBlStatus, onRecordMasterBl, onCreateHouseBl,
    onSetQuoteStatus, onUpdateCustomerKyc,
    onLogActivity, onFlash, onStartRateCheck,
    onSetKycPendingClients, onSetKycRequests, onRefreshKycRequests,
  })

  // Every step's submit button goes through this guard, so a double click (or a click while a
  // previous submit is still waiting on the backend) can never send the same request twice.
  const modalSubmitInFlight = useRef(false)
  // Mirrors the ref for rendering: the step modal can't be dismissed while a submit is in flight.
  const [modalSubmitting, setModalSubmitting] = useState(false)
  // A save that throws (App's booking saves) keeps the form open and shows the error.
  const submitWorkspaceItem = async (item: WorkspaceItem | null) => {
    if (modalSubmitInFlight.current) return
    modalSubmitInFlight.current = true
    setModalSubmitting(true)
    try {
      await runModalSubmit(item)
    } catch (err) {
      onFlash(err instanceof Error ? err.message : 'Could not save workspace action', undefined, true)
    } finally {
      modalSubmitInFlight.current = false
      setModalSubmitting(false)
    }
  }
  const handleModalSubmit = () => submitWorkspaceItem(actionModal)
  // The inline panel submits the selected item's own actionModal, never one left over from another item
  const submitInlineItem = () => {
    if (inlineActionModal || selectedItem?.actionKind === 'attach-release-order') {
      void submitWorkspaceItem(inlineActionModal)
    }
  }

  // ---------------------------------------------------------------------------
  // Render
  // ---------------------------------------------------------------------------

  const roleColor = ROLE_COLORS[activeRole]

  // Left panel collapse state
  const [leftPanelOpen, setLeftPanelOpen] = useState(true)
  const [stepRibbonOpen, setStepRibbonOpen] = useState(true)

  // Everything the panels below read from this render (type in workspace/context.ts)
  const ctx: WorkspaceRenderContext = {
    bookings, customers, onGoTo, vesselSchedules, onAddVesselSchedule, onMarkBlVesselConfirmed,
    onMarkBlBookingCreated, onLogActivity, onFlash, activeRole, activeEmployee, actionModal, setActionModal,
    formVessel, setFormVessel, formVoyage, setFormVoyage, formNote, setFormNote, formDecision, setFormDecision,
    kycSending, kycBrNumber, setKycBrNumber, kycParentOrg, setKycParentOrg, kycDeadline, setKycDeadline, kycCliType,
    setKycCliType, kycCurrency, setKycCurrency, kycWebsite, setKycWebsite, kycSvatNo, setKycSvatNo,
    kycTaxExemptions, setKycTaxExemptions, kycSeaImports, setKycSeaImports, kycSeaExports, setKycSeaExports,
    kycTradeLanes, setKycTradeLanes, kycForwarding, setKycForwarding, kycCrossTrade, setKycCrossTrade,
    kycAirImports, setKycAirImports, kycAirExports, setKycAirExports, kycGeneralCargo, setKycGeneralCargo,
    kycDangerousGoods, setKycDangerousGoods, kycPerishableGoods, setKycPerishableGoods, kycDocBrForm,
    setKycDocBrForm, kycDocVatCert, setKycDocVatCert, kycDocSvatCert, setKycDocSvatCert, kycDocTinCert,
    setKycDocTinCert, kycDocForm20, setKycDocForm20,
    kycAddrLine1, setKycAddrLine1, kycAddrLine2, setKycAddrLine2, kycCountryCode, setKycCountryCode,
    kycPostalCode, setKycPostalCode, kycInttraCompanyId, setKycInttraCompanyId,
    quotationContent, setQuotationContent, quoteCopied,
    setQuoteCopied, selectedRateOptionIds, setSelectedRateOptionIds, bestRateOptionId, setBestRateOptionId,
    paCopied, setPaCopied, sendMethod, setSendMethod, waConfirmed, setWaConfirmed, emailConfirmed,
    setEmailConfirmed, draftCollapsed, setDraftCollapsed, customerContactEmail, setCustomerContactEmail,
    customerContactPhone, setCustomerContactPhone, quotationSending, optionOverrides, setOptionOverrides, globalAdditionalCharges, setGlobalAdditionalCharges,
    customerDecision, setCustomerDecision, linerBooked, setLinerBooked, procBookingTab, setProcBookingTab,
    inttraField, setInttraField, inttraLoading, inttraError, backendValidation, validationLoading,
    lastQuotationId, quotationOptions,
    acceptedOptionIds, setAcceptedOptionIds, quotationOptionsLoading, bkShippingLine, setBkShippingLine,
    bkContainerType, setBkContainerType, bkQuantity, setBkQuantity, bkContainers, setBkContainers, bkCommodity,
    setBkCommodity, bkCargoReadyDate, setBkCargoReadyDate, bkVessel, setBkVessel, bkVesselEtd, setBkVesselEtd,
    bkVoyage, setBkVoyage, bkPod, setBkPod, bkContractNo, setBkContractNo, bkAgreedRate, setBkAgreedRate,
    bkRateRemark, setBkRateRemark, bkDeliveryTerm, setBkDeliveryTerm, bkHsCode, setBkHsCode, bkBlType, setBkBlType,
    bkBookingType, setBkBookingType, bkReeferTemp, setBkReeferTemp, bkDeliveryAgent, setBkDeliveryAgent,
    bkSpecificRouting, setBkSpecificRouting, bkRaNumber, setBkRaNumber, roFields, setRoFields, releasePhase,
    setReleasePhase, releaseDraft, setReleaseDraft, roRefCollapsed, setRoRefCollapsed, cutoffLiner, setCutoffLiner,
    cutoffMode, setCutoffMode, cutoffContent, setCutoffContent, cutoffFileName, setCutoffFileName, linerList,
    unsentQuotations, cutoffNotes, setCutoffNotes, cutoffSiDate, setCutoffSiDate, cutoffBlDate, setCutoffBlDate,
    cutoffVgmDate, setCutoffVgmDate, cutoffFilingDate, setCutoffFilingDate, siContent, setSiContent, siFileName,
    setSiFileName, siMode, setSiMode, inttraSiLoading, vgmCertFileName, setVgmCertFileName, vgmCertContent,
    setVgmCertContent, jobRefNumber, setJobRefNumber, draftBlPhase, setDraftBlPhase, vesselScheduleType,
    setVesselScheduleType, vesselPol, setVesselPol, vesselEtaPol, setVesselEtaPol, vesselEtdPol, setVesselEtdPol,
    vesselRoutingType, setVesselRoutingType, vesselFinalPod, setVesselFinalPod, vesselEtaFpod, setVesselEtaFpod,
    vesselRemarks, setVesselRemarks, vesselAgent, setVesselAgent, selectedReleaseOrderId, setSelectedReleaseOrderId,
    showVesselSuggestions, setShowVesselSuggestions, vesselDropOpen, setVesselDropOpen, voyageDropOpen,
    setVoyageDropOpen, unknownVoyageWarning, setUnknownVoyageWarning, vesselPickedRef, voyagePickedRef,
    vesselCreatedPrompt, setVesselCreatedPrompt, pendingVesselForBooking, bkgField, setBkgField, blDecision,
    setBlDecision, masterBlNumber, setMasterBlNumber, masterBlShipper, setMasterBlShipper, masterBlConsignee,
    setMasterBlConsignee, houseBlNumber, setHouseBlNumber, houseBlShipper, setHouseBlShipper, houseBlConsignee,
    setHouseBlConsignee, siField, setSiField, siIsNvocc, siEmailShow, setSiEmailShow, siEmailDraft, setSiEmailDraft,
    siLinerEmail, setSiLinerEmail, mblField, setMblField, hblField, setHblField, hblContainers, setHblContainers,
    mblContainers, setMblContainers, hblCollapsed, toggleHblSection, mblSelectedHblIds, setMblSelectedHblIds,
    mblHblSearch, setMblHblSearch, paField, setPaField, setActiveStep, selectStep, mkReleaseOrderDraft, roleSteps,
    stepCounts, groupHasItems, effectiveStep, filteredItems, itemGroups, setSelectedItemId, selectedItem,
    getItemKey, inlineActionModal, handleAction, modalSubmitting, handleModalSubmit, submitInlineItem, roleColor, leftPanelOpen,
    setLeftPanelOpen, stepRibbonOpen, setStepRibbonOpen,
    isReleaseQueueStep, pendingConfirmationLoading, pendingConfirmationError, onRefreshPendingConfirmation,
    hsCodes, packageTypes,
  }

  return (
    <div className="flex h-full flex-col overflow-hidden">
      <div className="flex min-h-0 flex-1">
      {/* ---- Left Panel: Item List ---- */}
      {renderItemList(ctx)}

      {/* ---- Right Panel: Detail + Action ---- */}
      {renderDetailPanel(ctx)}
      </div>{/* end split body */}

      {/* Step Navigation Bar */}
      {renderStepRibbon(ctx)}

      {/* Action Modal - extracted to ModalStepForms */}
      {renderActionModal(ctx)}


      {/* ── "Create Booking?" prompt ── */}
      {renderVesselCreatedPrompt(ctx)}

    </div>
  )
}
