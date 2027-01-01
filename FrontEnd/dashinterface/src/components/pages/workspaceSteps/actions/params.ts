// Parameter types shared by useWorkspaceActions and the action files in this folder.

import type React from 'react'
import type {
  Inquiry, Customer, ActivityEntry, WorkflowStage, ContainerLine, LinerRecord, ClientRecord,
  Booking, ReleaseOrderFields, VesselSchedule, QuoteStatus, KycStatus, UserRole, BackendValidationResult,
} from '../../../../types'
import type { KycPendingClient, KycRequestRecord, QuotationOptionRow } from '../../../../api'
import type {
  WorkspaceItem, StepDef, BlContainerRow, MblContainerRow, QuotationOptionOverride, AdditionalCharge,
} from '../types'

// ---------------------------------------------------------------------------
// Params interface
// ---------------------------------------------------------------------------

export interface UseWorkspaceActionsParams {
  customers: Customer[]
  inquiries: Inquiry[]
  activityLog: ActivityEntry[]
  clientList: ClientRecord[]
  linerList: LinerRecord[]
  vesselSchedules: VesselSchedule[]
  activeRole: UserRole
  activeEmployee: { id: number; name: string }
  roleSteps: StepDef[]
  actionModal: WorkspaceItem | null
  selectedItem: WorkspaceItem | null
  pendingVesselForBooking: React.MutableRefObject<{ vesselName: string; voyageNumber: string; pol: string; fpod: string; etdPol: string; etaFpod: string } | null>
  formVessel: string
  formVoyage: string
  formNote: string
  formDecision: 'approve' | 'reject'
  lastQuotationId: number | null
  quotationContent: string
  selectedRateOptionIds: Set<number>
  bestRateOptionId: number | null
  optionOverrides: Record<number, QuotationOptionOverride>
  globalAdditionalCharges: AdditionalCharge[]
  sendMethod: 'email' | 'whatsapp'
  customerContactEmail: string
  customerContactPhone: string
  customerDecision: 'accepted' | 'rejected'
  linerBooked: 'yes' | 'no' | ''
  procBookingTab: 'manual' | 'inttra'
  inttraField: (key: string) => string
  acceptedOptionIds: Record<number, number>
  bkShippingLine: string
  bkContainerType: string
  bkQuantity: number
  bkContainers: { type: string; qty: number }[]
  bkCommodity: string
  bkCargoReadyDate: string
  bkVessel: string
  bkVesselEtd: string
  bkVoyage: string
  bkPod: string
  bkContractNo: string
  bkAgreedRate: string
  bkRateRemark: string
  bkDeliveryTerm: string
  bkHsCode: string
  bkBlType: 'OBL' | 'Seaway Bill' | ''
  bkBookingType: 'Spot' | 'FAK' | ''
  bkReeferTemp: string
  bkDeliveryAgent: string
  bkSpecificRouting: string
  bkRaNumber: string
  roFields: ReleaseOrderFields
  blDecision: 'approved' | 'changes-requested'
  masterBlNumber: string
  masterBlShipper: string
  masterBlConsignee: string
  houseBlNumber: string
  houseBlShipper: string
  houseBlConsignee: string
  cutoffLiner: string
  cutoffSiDate: string
  cutoffBlDate: string
  cutoffVgmDate: string
  cutoffFilingDate: string
  cutoffNotes: string
  siContent: string
  vgmCertFileName: string
  jobRefNumber: string
  kycBrNumber: string
  kycParentOrg: string
  kycDeadline: string
  kycCliType: string
  kycCurrency: string
  kycWebsite: string
  kycSvatNo: string
  kycTaxExemptions: string
  kycSeaImports: boolean
  kycSeaExports: boolean
  kycTradeLanes: boolean
  kycForwarding: boolean
  kycCrossTrade: boolean
  kycAirImports: boolean
  kycAirExports: boolean
  kycGeneralCargo: boolean
  kycDangerousGoods: boolean
  kycPerishableGoods: boolean
  kycDocBrForm: string
  kycDocVatCert: string
  kycDocSvatCert: string
  kycDocTinCert: string
  kycDocForm20: string
  kycAddrLine1: string
  kycAddrLine2: string
  kycCountryCode: string
  kycPostalCode: string
  kycInttraCompanyId: string
  mblSelectedHblIds: string[]
  siIsNvocc: boolean
  siEmailDraft: string
  quotationOptions: QuotationOptionRow[]
  hblField: (key: string) => string
  mblField: (key: string) => string
  siField: (key: string) => string
  paField: (key: string) => string

  setActionModal: React.Dispatch<React.SetStateAction<WorkspaceItem | null>>
  setActiveStep: React.Dispatch<React.SetStateAction<string | null>>
  setFormVessel: React.Dispatch<React.SetStateAction<string>>
  setFormVoyage: React.Dispatch<React.SetStateAction<string>>
  setFormNote: React.Dispatch<React.SetStateAction<string>>
  setFormDecision: React.Dispatch<React.SetStateAction<'approve' | 'reject'>>
  setKycSending: React.Dispatch<React.SetStateAction<boolean>>
  setKycBrNumber: React.Dispatch<React.SetStateAction<string>>
  setKycParentOrg: React.Dispatch<React.SetStateAction<string>>
  setKycDeadline: React.Dispatch<React.SetStateAction<string>>
  setKycCliType: React.Dispatch<React.SetStateAction<string>>
  setKycCurrency: React.Dispatch<React.SetStateAction<string>>
  setKycWebsite: React.Dispatch<React.SetStateAction<string>>
  setKycSvatNo: React.Dispatch<React.SetStateAction<string>>
  setKycTaxExemptions: React.Dispatch<React.SetStateAction<string>>
  setKycSeaImports: React.Dispatch<React.SetStateAction<boolean>>
  setKycSeaExports: React.Dispatch<React.SetStateAction<boolean>>
  setKycTradeLanes: React.Dispatch<React.SetStateAction<boolean>>
  setKycForwarding: React.Dispatch<React.SetStateAction<boolean>>
  setKycCrossTrade: React.Dispatch<React.SetStateAction<boolean>>
  setKycAirImports: React.Dispatch<React.SetStateAction<boolean>>
  setKycAirExports: React.Dispatch<React.SetStateAction<boolean>>
  setKycGeneralCargo: React.Dispatch<React.SetStateAction<boolean>>
  setKycDangerousGoods: React.Dispatch<React.SetStateAction<boolean>>
  setKycPerishableGoods: React.Dispatch<React.SetStateAction<boolean>>
  setKycDocBrForm: React.Dispatch<React.SetStateAction<string>>
  setKycDocVatCert: React.Dispatch<React.SetStateAction<string>>
  setKycDocSvatCert: React.Dispatch<React.SetStateAction<string>>
  setKycDocTinCert: React.Dispatch<React.SetStateAction<string>>
  setKycDocForm20: React.Dispatch<React.SetStateAction<string>>
  setKycAddrLine1: React.Dispatch<React.SetStateAction<string>>
  setKycAddrLine2: React.Dispatch<React.SetStateAction<string>>
  setKycCountryCode: React.Dispatch<React.SetStateAction<string>>
  setKycPostalCode: React.Dispatch<React.SetStateAction<string>>
  setKycInttraCompanyId: React.Dispatch<React.SetStateAction<string>>
  setQuotationContent: React.Dispatch<React.SetStateAction<string>>
  setQuoteCopied: React.Dispatch<React.SetStateAction<boolean>>
  setSelectedRateOptionIds: React.Dispatch<React.SetStateAction<Set<number>>>
  setBestRateOptionId: React.Dispatch<React.SetStateAction<number | null>>
  setOptionOverrides: React.Dispatch<React.SetStateAction<Record<number, QuotationOptionOverride>>>
  setGlobalAdditionalCharges: React.Dispatch<React.SetStateAction<AdditionalCharge[]>>
  setSendMethod: React.Dispatch<React.SetStateAction<'email' | 'whatsapp'>>
  setWaConfirmed: React.Dispatch<React.SetStateAction<boolean>>
  setEmailConfirmed: React.Dispatch<React.SetStateAction<boolean>>
  setDraftCollapsed: React.Dispatch<React.SetStateAction<boolean>>
  setCustomerContactEmail: React.Dispatch<React.SetStateAction<string>>
  setCustomerContactPhone: React.Dispatch<React.SetStateAction<string>>
  setQuotationSending: React.Dispatch<React.SetStateAction<boolean>>
  setCustomerDecision: React.Dispatch<React.SetStateAction<'accepted' | 'rejected'>>
  setLinerBooked: React.Dispatch<React.SetStateAction<'yes' | 'no' | ''>>
  setInttraForm: React.Dispatch<React.SetStateAction<Record<string, string>>>
  setInttraLoading: React.Dispatch<React.SetStateAction<boolean>>
  setInttraError: React.Dispatch<React.SetStateAction<string | null>>
  setBackendValidation: React.Dispatch<React.SetStateAction<BackendValidationResult | null>>
  setLastQuotationId: React.Dispatch<React.SetStateAction<number | null>>
  setQuotationOptions: React.Dispatch<React.SetStateAction<QuotationOptionRow[]>>
  setAcceptedOptionIds: React.Dispatch<React.SetStateAction<Record<number, number>>>
  setQuotationOptionsLoading: React.Dispatch<React.SetStateAction<boolean>>
  setBkShippingLine: React.Dispatch<React.SetStateAction<string>>
  setBkContainerType: React.Dispatch<React.SetStateAction<string>>
  setBkQuantity: React.Dispatch<React.SetStateAction<number>>
  setBkContainers: React.Dispatch<React.SetStateAction<{ type: string; qty: number }[]>>
  setBkCommodity: React.Dispatch<React.SetStateAction<string>>
  setBkCargoReadyDate: React.Dispatch<React.SetStateAction<string>>
  setBkVessel: React.Dispatch<React.SetStateAction<string>>
  setBkVesselEtd: React.Dispatch<React.SetStateAction<string>>
  setBkVoyage: React.Dispatch<React.SetStateAction<string>>
  setBkPod: React.Dispatch<React.SetStateAction<string>>
  setBkContractNo: React.Dispatch<React.SetStateAction<string>>
  setBkAgreedRate: React.Dispatch<React.SetStateAction<string>>
  setBkRateRemark: React.Dispatch<React.SetStateAction<string>>
  setBkDeliveryTerm: React.Dispatch<React.SetStateAction<string>>
  setBkHsCode: React.Dispatch<React.SetStateAction<string>>
  setBkBlType: React.Dispatch<React.SetStateAction<'OBL' | 'Seaway Bill' | ''>>
  setBkBookingType: React.Dispatch<React.SetStateAction<'Spot' | 'FAK' | ''>>
  setBkReeferTemp: React.Dispatch<React.SetStateAction<string>>
  setBkDeliveryAgent: React.Dispatch<React.SetStateAction<string>>
  setBkSpecificRouting: React.Dispatch<React.SetStateAction<string>>
  setBkRaNumber: React.Dispatch<React.SetStateAction<string>>
  setRoFields: React.Dispatch<React.SetStateAction<ReleaseOrderFields>>
  setReleasePhase: React.Dispatch<React.SetStateAction<'review' | 'send'>>
  setReleaseDraft: React.Dispatch<React.SetStateAction<string>>
  setRoRefCollapsed: React.Dispatch<React.SetStateAction<boolean>>
  setCutoffBookingId: React.Dispatch<React.SetStateAction<string>>
  setCutoffLiner: React.Dispatch<React.SetStateAction<string>>
  setCutoffMode: React.Dispatch<React.SetStateAction<'paste' | 'upload'>>
  setCutoffContent: React.Dispatch<React.SetStateAction<string>>
  setCutoffFileName: React.Dispatch<React.SetStateAction<string>>
  setCutoffNotes: React.Dispatch<React.SetStateAction<string>>
  setCutoffSiDate: React.Dispatch<React.SetStateAction<string>>
  setCutoffBlDate: React.Dispatch<React.SetStateAction<string>>
  setCutoffVgmDate: React.Dispatch<React.SetStateAction<string>>
  setCutoffFilingDate: React.Dispatch<React.SetStateAction<string>>
  setSiContent: React.Dispatch<React.SetStateAction<string>>
  setSiFileName: React.Dispatch<React.SetStateAction<string>>
  setSiMode: React.Dispatch<React.SetStateAction<'paste' | 'upload'>>
  setInttraSiLoading: React.Dispatch<React.SetStateAction<boolean>>
  setVgmCertFileName: React.Dispatch<React.SetStateAction<string>>
  setVgmCertContent: React.Dispatch<React.SetStateAction<string>>
  setJobRefNumber: React.Dispatch<React.SetStateAction<string>>
  setVesselScheduleType: React.Dispatch<React.SetStateAction<'FCL' | 'CONSOL' | 'BOTH'>>
  setVesselPol: React.Dispatch<React.SetStateAction<string>>
  setVesselEtaPol: React.Dispatch<React.SetStateAction<string>>
  setVesselEtdPol: React.Dispatch<React.SetStateAction<string>>
  setVesselRoutingType: React.Dispatch<React.SetStateAction<'DIRECT' | 'TRANSSHIPMENT'>>
  setVesselFinalPod: React.Dispatch<React.SetStateAction<string>>
  setVesselEtaFpod: React.Dispatch<React.SetStateAction<string>>
  setVesselRemarks: React.Dispatch<React.SetStateAction<string>>
  setVesselAgent: React.Dispatch<React.SetStateAction<string>>
  setSelectedReleaseOrderId: React.Dispatch<React.SetStateAction<string>>
  setShowVesselSuggestions: React.Dispatch<React.SetStateAction<boolean>>
  setBlDecision: React.Dispatch<React.SetStateAction<'approved' | 'changes-requested'>>
  setMasterBlNumber: React.Dispatch<React.SetStateAction<string>>
  setMasterBlShipper: React.Dispatch<React.SetStateAction<string>>
  setMasterBlConsignee: React.Dispatch<React.SetStateAction<string>>
  setHouseBlNumber: React.Dispatch<React.SetStateAction<string>>
  setHouseBlShipper: React.Dispatch<React.SetStateAction<string>>
  setHouseBlConsignee: React.Dispatch<React.SetStateAction<string>>
  setSiForm: React.Dispatch<React.SetStateAction<Record<string, string>>>
  setSiIsNvocc: React.Dispatch<React.SetStateAction<boolean>>
  setSiEmailShow: React.Dispatch<React.SetStateAction<boolean>>
  setSiEmailDraft: React.Dispatch<React.SetStateAction<string>>
  setSiLinerEmail: React.Dispatch<React.SetStateAction<string>>
  setHblForm: React.Dispatch<React.SetStateAction<Record<string, string>>>
  setHblContainers: React.Dispatch<React.SetStateAction<BlContainerRow[]>>
  setHblCollapsed: React.Dispatch<React.SetStateAction<Record<string, boolean>>>
  setMblForm: React.Dispatch<React.SetStateAction<Record<string, string>>>
  setMblContainers: React.Dispatch<React.SetStateAction<MblContainerRow[]>>
  setMblSelectedHblIds: React.Dispatch<React.SetStateAction<string[]>>
  setMblHblSearch: React.Dispatch<React.SetStateAction<string>>
  setPaForm: React.Dispatch<React.SetStateAction<Record<string, string>>>
  setBkgForm: React.Dispatch<React.SetStateAction<Record<string, string>>>
  setBlActiveTab: React.Dispatch<React.SetStateAction<'mbl' | 'hbl'>>
  setPaCopied: React.Dispatch<React.SetStateAction<boolean>>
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
  onMarkDraftBlSent: (bookingId: string, jobReferenceNumber?: string) => void
  onMarkLinerBlGenerated: (bookingId: string) => void
  onMarkPreAdviceSent: (bookingId: string) => void
  onMarkPreAlertSent: (bookingId: string) => void
  onSetBlStatus: (bookingId: string, status: 'pending' | 'approved' | 'changes-requested') => void
  onRecordMasterBl: (bookingId: string, data: { master_bl_number: string; shipper: string; consignee: string }) => void
  onCreateHouseBl: (bookingId: string, data: { house_bl_number: string; shipper: string; consignee: string }) => void
  onSetQuoteStatus: (quoteId: string, status: QuoteStatus) => void
  onUpdateCustomerKyc: (customerName: string, kycStatus: KycStatus) => void
  onLogActivity: (entry: Omit<ActivityEntry, 'id' | 'timestamp'>) => void
  onFlash: (msg: string, action?: { label: string; onClick: () => void }) => void
  onStartRateCheck: (inquiry: Inquiry, container?: ContainerLine, variant?: 'procurement' | 'cs-sales') => void
  onSetKycPendingClients: React.Dispatch<React.SetStateAction<KycPendingClient[]>>
  onSetKycRequests: React.Dispatch<React.SetStateAction<KycRequestRecord[]>>
  onRefreshKycRequests: () => void
}

/** The toast action handleModalSubmit computes for the next step (or undefined). */
export type NextStepAction = { label: string; onClick: () => void } | undefined
