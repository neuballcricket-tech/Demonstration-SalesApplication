// InlineStepForms -- extracted from Workspace.tsx ternary chain
import React from "react"
import {
  AlertTriangle, Check, Paperclip, ClipboardPaste,
  FileText, Ship, ShieldCheck, X, User, Mail, Loader2, MessageSquare,
  Globe, MessageCircle, Copy, ClipboardCheck, Send, Clock, Search, ChevronDown, ChevronRight,
} from "lucide-react"
import { MOCK_OPEN_VOYAGES } from "../../../mockData"
import {
  ROLE_LABELS, daysUntil, linerDisplay, hasReceivedReleaseOrder, type UserRole,
  type Booking, type LinerRecord, type ReleaseOrderFields,
  type Inquiry, type ContainerLine,
} from "../../../types"
import { apiGetQuotationFile, type KycPendingClient, type QuotationOptionRow, type UnsentQuotation } from "../../../api"
import type { CompletedRateRequest } from "../../../types"
import { EXPECTED_HAULAGE, INCOTERM_TERMS, UNLOC_RE, expectedPaymentUnloc, incotermPaymentTerm, routeFromForm, computeAdvisories, parseBackendErrors, backendFieldToFormKey, mergeValidationIssues, type BackendValidationResult } from "./inttraValidation"
import type { WorkspaceItem, BlContainerRow, MblContainerRow, QuotationOptionOverride } from "./types"
import { empName, openMailto, buildRateSection, generateQuotationPdf, quotationContainerLabel } from "./utils"
import { INTTRA_CLS_COMPANY, lookupQuotationId } from "./useWorkspaceActions"
import PortCombobox from "../../shared/PortCombobox"

export interface InlineStepFormsProps {
  selectedItem: WorkspaceItem
  actionModal: WorkspaceItem | null
  kycBrNumber: string; setKycBrNumber: (v: string) => void
  kycParentOrg: string; setKycParentOrg: (v: string) => void
  kycDeadline: string; setKycDeadline: (v: string) => void
  kycCliType: string; setKycCliType: (v: string) => void
  kycCurrency: string; setKycCurrency: (v: string) => void
  kycWebsite: string; setKycWebsite: (v: string) => void
  kycSvatNo: string; setKycSvatNo: (v: string) => void
  kycTaxExemptions: string; setKycTaxExemptions: (v: string) => void
  kycSeaImports: boolean; setKycSeaImports: (v: boolean) => void
  kycSeaExports: boolean; setKycSeaExports: (v: boolean) => void
  kycTradeLanes: boolean; setKycTradeLanes: (v: boolean) => void
  kycForwarding: boolean; setKycForwarding: (v: boolean) => void
  kycCrossTrade: boolean; setKycCrossTrade: (v: boolean) => void
  kycAirImports: boolean; setKycAirImports: (v: boolean) => void
  kycAirExports: boolean; setKycAirExports: (v: boolean) => void
  kycGeneralCargo: boolean; setKycGeneralCargo: (v: boolean) => void
  kycDangerousGoods: boolean; setKycDangerousGoods: (v: boolean) => void
  kycPerishableGoods: boolean; setKycPerishableGoods: (v: boolean) => void
  kycDocBrForm: string; setKycDocBrForm: (v: string) => void
  kycDocVatCert: string; setKycDocVatCert: (v: string) => void
  kycDocSvatCert: string; setKycDocSvatCert: (v: string) => void
  kycDocTinCert: string; setKycDocTinCert: (v: string) => void
  kycDocForm20: string; setKycDocForm20: (v: string) => void
  customerDecision: "accepted" | "rejected"; setCustomerDecision: (v: "accepted" | "rejected") => void
  quotationOptions: QuotationOptionRow[]; quotationOptionsLoading: boolean
  selectedOptionRateId: number | null; setSelectedOptionRateId: (v: number | null) => void
  selectedRateOptionIds: Set<number>; setSelectedRateOptionIds: React.Dispatch<React.SetStateAction<Set<number>>>
  bestRateOptionId: number | null; setBestRateOptionId: (v: number | null) => void
  optionOverrides: Record<number, QuotationOptionOverride>; setOptionOverrides: React.Dispatch<React.SetStateAction<Record<number, QuotationOptionOverride>>>
  quotationContent: string; setQuotationContent: (v: string) => void
  quoteCopied: boolean; setQuoteCopied: (v: boolean) => void
  cutoffLiner: string; setCutoffLiner: (v: string) => void
  cutoffMode: "paste" | "upload"; setCutoffMode: (v: "paste" | "upload") => void
  cutoffContent: string; setCutoffContent: (v: string) => void
  cutoffFileName: string; setCutoffFileName: (v: string) => void
  cutoffNotes: string; setCutoffNotes: (v: string) => void
  cutoffSiDate: string; setCutoffSiDate: (v: string) => void
  cutoffBlDate: string; setCutoffBlDate: (v: string) => void
  cutoffVgmDate: string; setCutoffVgmDate: (v: string) => void
  cutoffFilingDate: string; setCutoffFilingDate: (v: string) => void
  roRefCollapsed: boolean; setRoRefCollapsed: (v: boolean) => void
  sendMethod: "email" | "whatsapp"; setSendMethod: (v: "email" | "whatsapp") => void
  waConfirmed: boolean; setWaConfirmed: (v: boolean) => void
  emailConfirmed: boolean; setEmailConfirmed: (v: boolean) => void
  draftCollapsed: boolean; setDraftCollapsed: (v: boolean | ((prev: boolean) => boolean)) => void
  customerContactEmail: string; setCustomerContactEmail: (v: string) => void
  customerContactPhone: string; setCustomerContactPhone: (v: string) => void
  vgmCertFileName: string; setVgmCertFileName: (v: string) => void
  vgmCertContent: string; setVgmCertContent: (v: string) => void
  paField: (key: string) => string; setPaField: (key: string, value: string) => void
  paCopied: boolean; setPaCopied: (v: boolean) => void
  releasePhase: "review" | "send"; setReleasePhase: (v: "review" | "send") => void
  releaseDraft: string; setReleaseDraft: (v: string) => void
  mkReleaseOrderDraft: (bkg: Booking, method: "email" | "whatsapp") => string
  roFields: ReleaseOrderFields; setRoFields: (v: ReleaseOrderFields | ((prev: ReleaseOrderFields) => ReleaseOrderFields)) => void
  linerBooked: "yes" | "no" | ""; setLinerBooked: (v: "yes" | "no" | "") => void
  procBookingTab: "manual" | "inttra"; setProcBookingTab: (v: "manual" | "inttra") => void
  inttraField: (key: string) => string; setInttraField: (key: string, value: string) => void
  inttraLoading: boolean
  inttraError: string | null
  backendValidation: BackendValidationResult | null
  validationLoading: boolean
  onSubmitInttraBooking: () => void
  siContent: string; setSiContent: (v: string) => void
  siFileName: string; setSiFileName: (v: string) => void
  siMode: "paste" | "upload"; setSiMode: (v: "paste" | "upload") => void
  inttraSiLoading: boolean
  siField: (key: string) => string; setSiField: (key: string, value: string) => void
  siIsNvocc: boolean
  siEmailShow: boolean; setSiEmailShow: (v: boolean) => void
  siEmailDraft: string; setSiEmailDraft: (v: string) => void
  siLinerEmail: string; setSiLinerEmail: (v: string) => void
  vesselScheduleType: "FCL" | "CONSOL" | "BOTH"; setVesselScheduleType: (v: "FCL" | "CONSOL" | "BOTH") => void
  formVessel: string; setFormVessel: (v: string) => void
  formVoyage: string; setFormVoyage: (v: string) => void
  vesselPol: string; setVesselPol: (v: string) => void
  vesselEtaPol: string; setVesselEtaPol: (v: string) => void
  vesselEtdPol: string; setVesselEtdPol: (v: string) => void
  vesselRoutingType: "DIRECT" | "TRANSSHIPMENT"; setVesselRoutingType: (v: "DIRECT" | "TRANSSHIPMENT") => void
  vesselFinalPod: string; setVesselFinalPod: (v: string) => void
  vesselEtaFpod: string; setVesselEtaFpod: (v: string) => void
  vesselRemarks: string; setVesselRemarks: (v: string) => void
  vesselAgent: string; setVesselAgent: (v: string) => void
  selectedReleaseOrderId: string; setSelectedReleaseOrderId: (v: string) => void
  showVesselSuggestions: boolean; setShowVesselSuggestions: (v: boolean) => void
  draftBlPhase: 1 | 2 | 3; setDraftBlPhase: (v: 1 | 2 | 3) => void
  vesselDropOpen: boolean; setVesselDropOpen: (v: boolean) => void
  voyageDropOpen: boolean; setVoyageDropOpen: (v: boolean) => void
  unknownVoyageWarning: { field: "vessel" | "voyage"; value: string } | null; setUnknownVoyageWarning: (v: { field: "vessel" | "voyage"; value: string } | null) => void
  vesselPickedRef: React.MutableRefObject<boolean>
  voyagePickedRef: React.MutableRefObject<boolean>
  bkgField: (key: string) => string; setBkgField: (key: string, value: string) => void
  hblField: (key: string) => string; setHblField: (key: string, value: string) => void
  hblContainers: BlContainerRow[]; setHblContainers: (v: BlContainerRow[]) => void
  hblCollapsed: Record<string, boolean>; toggleHblSection: (sectionId: string) => void
  mblField: (key: string) => string; setMblField: (key: string, value: string) => void
  mblContainers: MblContainerRow[]; setMblContainers: (v: MblContainerRow[]) => void
  mblSelectedHblIds: string[]; setMblSelectedHblIds: (v: string[] | ((prev: string[]) => string[])) => void
  mblHblSearch: string; setMblHblSearch: (v: string) => void
  bkShippingLine: string; setBkShippingLine: (v: string) => void
  bkContainerType: string; setBkContainerType: (v: string) => void
  bkQuantity: number; setBkQuantity: (v: number) => void
  bkContainers: { type: string; qty: number }[]; setBkContainers: (v: { type: string; qty: number }[] | ((prev: { type: string; qty: number }[]) => { type: string; qty: number }[])) => void
  bkCommodity: string; setBkCommodity: (v: string) => void
  bkCargoReadyDate: string; setBkCargoReadyDate: (v: string) => void
  bkVessel: string; setBkVessel: (v: string) => void
  bkVesselEtd: string; setBkVesselEtd: (v: string) => void
  bkVoyage: string; setBkVoyage: (v: string) => void
  bkPod: string; setBkPod: (v: string) => void
  bkContractNo: string; setBkContractNo: (v: string) => void
  bkAgreedRate: string; setBkAgreedRate: (v: string) => void
  bkRateRemark: string; setBkRateRemark: (v: string) => void
  bkDeliveryTerm: string; setBkDeliveryTerm: (v: string) => void
  bkHsCode: string; setBkHsCode: (v: string) => void
  bkBlType: "OBL" | "Seaway Bill" | ""; setBkBlType: (v: "OBL" | "Seaway Bill" | "") => void
  bkBookingType: "Spot" | "FAK" | ""; setBkBookingType: (v: "Spot" | "FAK" | "") => void
  bkReeferTemp: string; setBkReeferTemp: (v: string) => void
  bkDeliveryAgent: string; setBkDeliveryAgent: (v: string) => void
  bkSpecificRouting: string; setBkSpecificRouting: (v: string) => void
  bkRaNumber: string; setBkRaNumber: (v: string) => void
  formNote: string; setFormNote: (v: string) => void
  linerList: LinerRecord[]
  bookings: Booking[]
  vesselSchedules: import("../../../types").VesselSchedule[]
  unsentQuotations: UnsentQuotation[]
  lastQuotationId: number | null
  activeEmployee: { id: number; name: string }
  activeRole: string
  handleModalSubmit: () => void
  handleAction: (item: WorkspaceItem) => void
  onAddVesselSchedule: (vs: Omit<import("../../../types").VesselSchedule, "id">) => void
  onMarkBlVesselConfirmed: (bookingId: string) => void
  onMarkBlBookingCreated: (bookingId: string) => void
  onLogActivity: (entry: Omit<import("../../../types").ActivityEntry, "id" | "timestamp">) => void
  onFlash: (msg: string, action?: { label: string; onClick: () => void }) => void
  setActionModal: (item: WorkspaceItem | null) => void
  setVesselCreatedPrompt: (v: { vesselName: string; voyageNumber: string; pol: string; fpod: string; etdPol: string; etaFpod: string; bookingId: string } | null) => void
  setActiveStep: (v: string | null) => void
}

export default function InlineStepForms({
  selectedItem, actionModal,
  kycBrNumber, setKycBrNumber, kycParentOrg, setKycParentOrg, kycDeadline, setKycDeadline,
  kycCliType, setKycCliType, kycCurrency, setKycCurrency, kycWebsite, setKycWebsite,
  kycSvatNo, setKycSvatNo, kycTaxExemptions, setKycTaxExemptions,
  kycSeaImports, setKycSeaImports, kycSeaExports, setKycSeaExports,
  kycTradeLanes, setKycTradeLanes, kycForwarding, setKycForwarding,
  kycCrossTrade, setKycCrossTrade, kycAirImports, setKycAirImports,
  kycAirExports, setKycAirExports, kycGeneralCargo, setKycGeneralCargo,
  kycDangerousGoods, setKycDangerousGoods, kycPerishableGoods, setKycPerishableGoods,
  kycDocBrForm, setKycDocBrForm, kycDocVatCert, setKycDocVatCert,
  kycDocSvatCert, setKycDocSvatCert, kycDocTinCert, setKycDocTinCert,
  kycDocForm20, setKycDocForm20,
  customerDecision, setCustomerDecision, quotationOptions, quotationOptionsLoading,
  selectedOptionRateId, setSelectedOptionRateId,
  selectedRateOptionIds, setSelectedRateOptionIds,
  bestRateOptionId, setBestRateOptionId,
  optionOverrides, setOptionOverrides,
  quotationContent, setQuotationContent,
  quoteCopied, setQuoteCopied,
  cutoffLiner, setCutoffLiner, cutoffMode, setCutoffMode,
  cutoffContent, setCutoffContent, cutoffFileName, setCutoffFileName,
  cutoffNotes, setCutoffNotes, cutoffSiDate, setCutoffSiDate,
  setCutoffBlDate, cutoffVgmDate, setCutoffVgmDate,
  cutoffFilingDate, setCutoffFilingDate,
  roRefCollapsed, setRoRefCollapsed,
  sendMethod, setSendMethod, waConfirmed, setWaConfirmed,
  emailConfirmed, setEmailConfirmed, draftCollapsed, setDraftCollapsed,
  customerContactEmail, setCustomerContactEmail,
  customerContactPhone, setCustomerContactPhone,
  vgmCertFileName, setVgmCertFileName, setVgmCertContent,
  paField, setPaField, paCopied, setPaCopied,
  releasePhase, setReleasePhase, releaseDraft, setReleaseDraft, mkReleaseOrderDraft,
  roFields, setRoFields, linerBooked, setLinerBooked, procBookingTab, setProcBookingTab,
  inttraField, setInttraField, inttraLoading, inttraError, backendValidation, validationLoading, onSubmitInttraBooking,
  siContent, setSiContent, siFileName, setSiFileName, siMode, setSiMode, inttraSiLoading,
  siField, setSiField, siIsNvocc, siEmailShow, setSiEmailShow,
  siEmailDraft, setSiEmailDraft, siLinerEmail, setSiLinerEmail,
  vesselScheduleType, setVesselScheduleType,
  formVessel, setFormVessel, formVoyage, setFormVoyage,
  vesselPol, setVesselPol, vesselEtaPol, setVesselEtaPol,
  vesselEtdPol, setVesselEtdPol, vesselRoutingType, setVesselRoutingType,
  vesselFinalPod, setVesselFinalPod, vesselEtaFpod, setVesselEtaFpod,
  vesselRemarks, setVesselRemarks, vesselAgent, setVesselAgent,
  selectedReleaseOrderId, setSelectedReleaseOrderId,
  showVesselSuggestions, setShowVesselSuggestions,
  vesselDropOpen, setVesselDropOpen, voyageDropOpen, setVoyageDropOpen,
  unknownVoyageWarning, setUnknownVoyageWarning,
  vesselPickedRef, voyagePickedRef, bkgField, setBkgField,
  hblField, setHblField, hblContainers, setHblContainers,
  hblCollapsed, toggleHblSection,
  mblField, setMblField, setMblContainers,
  mblSelectedHblIds, setMblSelectedHblIds, mblHblSearch, setMblHblSearch,
  bkShippingLine, setBkShippingLine, 
  bkContainers, setBkContainers,
  bkCommodity, setBkCommodity, bkCargoReadyDate, setBkCargoReadyDate,
  bkVessel, setBkVessel, bkVesselEtd, setBkVesselEtd,
  bkVoyage, setBkVoyage, bkPod, setBkPod,
  bkContractNo, setBkContractNo, bkAgreedRate, setBkAgreedRate,
  bkRateRemark, setBkRateRemark, bkDeliveryTerm, setBkDeliveryTerm,
  bkHsCode, setBkHsCode, bkBlType, setBkBlType,
  bkBookingType, setBkBookingType, bkReeferTemp, setBkReeferTemp,
  bkDeliveryAgent, setBkDeliveryAgent, bkSpecificRouting, setBkSpecificRouting,
  bkRaNumber, setBkRaNumber, formNote, setFormNote,
  linerList, bookings, vesselSchedules, unsentQuotations, lastQuotationId, activeEmployee, activeRole,
  handleModalSubmit, handleAction,
  onAddVesselSchedule, onMarkBlVesselConfirmed, onMarkBlBookingCreated,
  onLogActivity, onFlash, setActionModal,
  setVesselCreatedPrompt, setActiveStep,
}: InlineStepFormsProps) {
  // PDF download state for send-to-customer step
  const [pdfDownloading, setPdfDownloading] = React.useState(false)
  const [finalAmountDraft, setFinalAmountDraft] = React.useState<{ optionId: number; value: string } | null>(null)
  const [pdfDownloaded, setPdfDownloaded] = React.useState(false)

  // Auto-initialise state when send-to-customer is auto-selected (no card click yet)
  React.useEffect(() => {
    if (selectedItem.actionKind === 'send-to-customer' && !actionModal) {
      handleAction(selectedItem)
    }
  }, [selectedItem.actionKind, selectedItem.refId]) // eslint-disable-line react-hooks/exhaustive-deps

  // Regenerate the RATE OPTIONS section of the quotation draft when margins/selections change
  React.useEffect(() => {
    if (selectedItem.actionKind !== 'prepare-quotation' || !actionModal) return
    const { rateRequest: rr } = actionModal.sourceData as { rateRequest?: CompletedRateRequest }
    if (!rr) return

    const selectedArr = Array.from(selectedRateOptionIds)
    const rateSection = buildRateSection(rr, selectedArr, bestRateOptionId, linerList, actionModal.previousContext, optionOverrides)

    setQuotationContent(prev => {
      // Splice the updated RATE OPTIONS block into the existing quotation text
      const marker = '━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━'
      const rateHeaderIdx = prev.indexOf('RATE OPTIONS')
      if (rateHeaderIdx === -1) return prev
      // Find the divider line after RATE OPTIONS header
      const afterHeader = prev.indexOf(marker, rateHeaderIdx)
      if (afterHeader === -1) return prev
      const sectionStart = afterHeader + marker.length + 1 // skip past the divider + newline
      // Find the next divider (marks the start of TERMS or next section)
      const sectionEnd = prev.indexOf(marker, sectionStart)
      if (sectionEnd === -1) return prev
      // Replace the content between the two dividers
      return prev.slice(0, sectionStart) + rateSection + '\n\n' + prev.slice(sectionEnd)
    })
    setQuoteCopied(false)
  }, [selectedRateOptionIds, bestRateOptionId, optionOverrides]) // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <>
{selectedItem.actionKind === 'send-kyc' && actionModal ? (() => {
  const kycClient = actionModal.sourceData.kycClient as KycPendingClient | undefined
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* Header */}
      <div style={{ padding: '10px 14px', background: '#0891b2', borderRadius: 8, display: 'flex', alignItems: 'center', gap: 8 }}>
        <ShieldCheck size={14} style={{ color: '#fff' }} />
        <span style={{ fontSize: 13, fontWeight: 600, color: '#fff', letterSpacing: 0.5 }}>KYC — CHECK DOCUMENTS</span>
      </div>

      {/* Pre-fetched client registry data */}
      {kycClient && (() => {
        const address = [kycClient.addr_street_ln, kycClient.addr_city, kycClient.addr_country].filter(Boolean).join(', ')
        return (
          <div style={{ padding: '12px 14px', background: 'rgba(8,145,178,0.04)', border: '1px solid rgba(8,145,178,0.14)', borderLeft: '3px solid #0891b2', borderRadius: 8 }}>
            <div style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase' as const, letterSpacing: '0.07em', color: '#0891b2', marginBottom: 10 }}>From Client Registry</div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '6px 16px' }}>
              {kycClient.vat_no && (
                <div>
                  <div style={{ fontSize: 10, color: 'var(--text-muted)', marginBottom: 2 }}>VAT No.</div>
                  <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--text)' }}>{kycClient.vat_no}</div>
                </div>
              )}
              {kycClient.tin && (
                <div>
                  <div style={{ fontSize: 10, color: 'var(--text-muted)', marginBottom: 2 }}>TIN</div>
                  <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--text)' }}>{kycClient.tin}</div>
                </div>
              )}
              {kycClient.credit_limit != null && (
                <div>
                  <div style={{ fontSize: 10, color: 'var(--text-muted)', marginBottom: 2 }}>Credit Limit</div>
                  <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--text)' }}>{kycClient.credit_limit.toLocaleString()}</div>
                </div>
              )}
              {address && (
                <div style={{ gridColumn: '1 / -1' }}>
                  <div style={{ fontSize: 10, color: 'var(--text-muted)', marginBottom: 2 }}>Address</div>
                  <div style={{ fontSize: 13, color: 'var(--text)' }}>{address}</div>
                </div>
              )}
            </div>
          </div>
        )
      })()}

      {/* Client Information */}
      <div>
        <div style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase' as const, letterSpacing: '0.07em', color: 'var(--text-muted)', marginBottom: 10 }}>Client Information</div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px 16px' }}>
          <div>
            <label className="lt-label">Customer</label>
            <input className="lt-input" style={{ width: '100%', background: 'rgba(0,0,0,0.04)' }} value={actionModal.customerName} disabled />
          </div>
          <div>
            <label className="lt-label">BR Number <span style={{ color: '#dc2626' }}>*</span></label>
            <input className="lt-input" style={{ width: '100%' }} value={kycBrNumber} onChange={e => setKycBrNumber(e.target.value)} placeholder="e.g. PV 12345" autoFocus />
          </div>
          <div>
            <label className="lt-label">Parent Organisation</label>
            <input className="lt-input" style={{ width: '100%' }} value={kycParentOrg} onChange={e => setKycParentOrg(e.target.value)} placeholder="If subsidiary, enter parent name" />
          </div>
          <div>
            <label className="lt-label">Client Type <span style={{ color: '#dc2626' }}>*</span></label>
            <select className="lt-input" style={{ width: '100%' }} value={kycCliType} onChange={e => setKycCliType(e.target.value)}>
              <option value="">Select type...</option>
              <option value="Shipper">Shipper</option>
              <option value="Buyer">Buyer</option>
              <option value="Agent">Agent</option>
              <option value="Trader">Trader</option>
            </select>
          </div>
          <div>
            <label className="lt-label">Currency <span style={{ color: '#dc2626' }}>*</span></label>
            <select className="lt-input" style={{ width: '100%' }} value={kycCurrency} onChange={e => setKycCurrency(e.target.value)}>
              <option value="USD">USD</option>
              <option value="LKR">LKR</option>
              <option value="EUR">EUR</option>
              <option value="GBP">GBP</option>
            </select>
          </div>
          <div>
            <label className="lt-label">Document Submission Deadline <span style={{ color: '#dc2626' }}>*</span></label>
            <input className="lt-input" style={{ width: '100%' }} type="date" value={kycDeadline} onChange={e => setKycDeadline(e.target.value)} />
          </div>
          <div>
            <label className="lt-label">Website</label>
            <input className="lt-input" style={{ width: '100%' }} value={kycWebsite} onChange={e => setKycWebsite(e.target.value)} placeholder="https://..." />
          </div>
          <div>
            <label className="lt-label">SVAT No.</label>
            <input className="lt-input" style={{ width: '100%' }} value={kycSvatNo} onChange={e => setKycSvatNo(e.target.value)} placeholder="SVAT registration number" />
          </div>
          <div style={{ gridColumn: '1 / -1' }}>
            <label className="lt-label">Tax Exemptions</label>
            <input className="lt-input" style={{ width: '100%' }} value={kycTaxExemptions} onChange={e => setKycTaxExemptions(e.target.value)} placeholder="e.g. N/A, BOI exemption..." />
          </div>
        </div>
      </div>

      {/* Services Required */}
      <div>
        <div style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase' as const, letterSpacing: '0.07em', color: 'var(--text-muted)', marginBottom: 10 }}>Services Required</div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px 24px' }}>
          {([
            ['Sea Imports', kycSeaImports, setKycSeaImports],
            ['Sea Exports', kycSeaExports, setKycSeaExports],
            ['Trade Lanes', kycTradeLanes, setKycTradeLanes],
            ['Forwarding', kycForwarding, setKycForwarding],
            ['Cross Trade', kycCrossTrade, setKycCrossTrade],
            ['Air Imports', kycAirImports, setKycAirImports],
            ['Air Exports', kycAirExports, setKycAirExports],
            ['General Cargo', kycGeneralCargo, setKycGeneralCargo],
            ['Dangerous Goods', kycDangerousGoods, setKycDangerousGoods],
            ['Perishable Goods', kycPerishableGoods, setKycPerishableGoods],
          ] as [string, boolean, (v: boolean) => void][]).map(([label, val, setter]) => (
            <label key={label} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, color: 'var(--text-secondary)', cursor: 'pointer', userSelect: 'none' }}>
              <input type="checkbox" checked={val} onChange={e => setter(e.target.checked)} style={{ width: 14, height: 14, accentColor: '#0891b2', cursor: 'pointer' }} />
              {label}
            </label>
          ))}
        </div>
      </div>

      {/* Document Checklist */}
      <div>
        <div style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase' as const, letterSpacing: '0.07em', color: 'var(--text-muted)', marginBottom: 10 }}>Document Checklist</div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, padding: '12px 14px', background: 'rgba(8,145,178,0.04)', borderRadius: 8, border: '1px solid rgba(8,145,178,0.12)' }}>
          {([
            ['BR Form', kycDocBrForm, setKycDocBrForm],
            ['VAT Certificate', kycDocVatCert, setKycDocVatCert],
            ['SVAT Certificate', kycDocSvatCert, setKycDocSvatCert],
            ['TIN Certificate', kycDocTinCert, setKycDocTinCert],
            ['Form 20', kycDocForm20, setKycDocForm20],
          ] as [string, string, (v: string) => void][]).map(([label, val, setter]) => (
            <label key={label} style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 13, color: 'var(--text-secondary)', cursor: 'pointer', userSelect: 'none' }}>
              <input type="checkbox" checked={val === 'true'} onChange={e => setter(e.target.checked ? 'true' : 'false')} style={{ width: 15, height: 15, accentColor: '#16a34a', cursor: 'pointer' }} />
              <span style={{ color: val === 'true' ? '#16a34a' : 'var(--text-secondary)', fontWeight: val === 'true' ? 600 : 400 }}>{label}</span>
              <span style={{ marginLeft: 'auto', fontSize: 11, color: val === 'true' ? '#16a34a' : 'var(--text-muted)', fontWeight: 600 }}>{val === 'true' ? 'Received' : 'Pending'}</span>
            </label>
          ))}
        </div>
      </div>

      <div>
        <label className="lt-label">Notes (optional)</label>
        <input className="lt-input" style={{ width: '100%' }} value={formNote} onChange={e => setFormNote(e.target.value)} placeholder="Any additional notes..." />
      </div>

      {/* Submit button */}
      <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
        <button className="db-btn primary"
          disabled={!kycBrNumber.trim() || !kycCliType || !kycDeadline}
          style={!kycBrNumber.trim() || !kycCliType || !kycDeadline ? { opacity: 0.4, cursor: 'not-allowed' } : { background: '#0891b2', borderColor: '#0891b2' }}
          onClick={handleModalSubmit}>
          <ShieldCheck size={12} style={{ marginRight: 6 }} /> Submit KYC Request
        </button>
      </div>
    </div>
  )
})() : selectedItem.actionKind === 'prepare-quotation' && actionModal ? (() => {
  const { inquiry: pqInq, container: pqCont, rateRequest: pqRr } = actionModal.sourceData as {
    inquiry: import('../../../types').Inquiry; container: import('../../../types').ContainerLine; rateRequest?: CompletedRateRequest
  }
  const pqOptions = pqRr?.options ?? []
  const pqDest = pqCont?.destination || pqInq.destination
  const pqContainerLabel = quotationContainerLabel(pqInq, pqCont)
  const pqCommodity = pqCont?.commodityType || pqInq.commodity_type || ''
  const rateOptionColumns = '36px minmax(100px, 1fr) 110px 88px 80px 100px 80px minmax(95px, 1fr)'

  const computeFinal = (optId: number, baseRate: number) => {
    const ovr = optionOverrides[optId]
    if (!ovr) return baseRate
    return ovr.isPercentage ? baseRate * (1 + ovr.margin / 100) : baseRate + ovr.margin
  }

  // Check if any selected option has zero or negative margin
  const hasInvalidMargin = pqOptions.some(opt => {
    if (!selectedRateOptionIds.has(opt.option_id)) return false
    const ovr = optionOverrides[opt.option_id]
    if (!ovr) return true // no override means margin=0
    return ovr.margin <= 0
  })

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 0 }}>
      {/* Header */}
      <div style={{ padding: '8px 14px', background: 'var(--accent)', borderRadius: '8px 8px 0 0', marginBottom: 1 }}>
        <span style={{ fontSize: 12, fontWeight: 600, color: '#fff', letterSpacing: 0.5 }}>PREPARE QUOTATION</span>
        <span style={{ fontSize: 11, color: 'rgba(255,255,255,0.7)', marginLeft: 10 }}>
          Select rates, set margins, and review before sending
        </span>
      </div>

      {/* Fields */}
      <div style={{ border: '1px solid var(--border)', borderRadius: '0 0 8px 8px', overflow: 'hidden' }}>
        {/* Customer row */}
        <div style={{ display: 'grid', gridTemplateColumns: '140px 1fr', borderBottom: '1px solid var(--border)' }}>
          <div style={{ padding: '8px 12px', background: 'var(--bg-card)', borderRight: '1px solid var(--border)', fontSize: 11, fontWeight: 600, color: 'var(--text-secondary)', display: 'flex', alignItems: 'center' }}>Customer</div>
          <div style={{ padding: '8px 10px', fontSize: 12, fontWeight: 600, color: 'var(--text)' }}>
            {pqInq.customer_name}{pqInq.tier ? ` (${pqInq.tier})` : ''}
          </div>
        </div>

        {/* Route row */}
        <div style={{ display: 'grid', gridTemplateColumns: '140px 1fr', borderBottom: '1px solid var(--border)' }}>
          <div style={{ padding: '8px 12px', background: 'var(--bg-card)', borderRight: '1px solid var(--border)', fontSize: 11, fontWeight: 600, color: 'var(--text-secondary)', display: 'flex', alignItems: 'center' }}>Route</div>
          <div style={{ padding: '8px 10px', fontSize: 12, fontWeight: 600, color: 'var(--text)' }}>
            {pqInq.origin} → {pqDest}
          </div>
        </div>

        {/* Cargo row */}
        <div style={{ display: 'grid', gridTemplateColumns: '140px 1fr', borderBottom: '1px solid var(--border)' }}>
          <div style={{ padding: '8px 12px', background: 'var(--bg-card)', borderRight: '1px solid var(--border)', fontSize: 11, fontWeight: 600, color: 'var(--text-secondary)', display: 'flex', alignItems: 'center' }}>Cargo</div>
          <div style={{ padding: '8px 10px', fontSize: 12, fontWeight: 600, color: 'var(--text)' }}>
            {pqContainerLabel}{pqCommodity ? ` · ${pqCommodity}` : ''}
          </div>
        </div>

        {/* RATE OPTIONS section divider */}
        <div style={{ padding: '7px 12px', background: 'rgba(15,143,168,0.12)', borderBottom: '1px solid var(--border)' }}>
          <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--accent)', letterSpacing: 0.4 }}>RATE OPTIONS</span>
          <span style={{ fontSize: 9, color: 'var(--text-muted)', marginLeft: 8 }}>{pqOptions.length} option{pqOptions.length !== 1 ? 's' : ''}</span>
        </div>

        {/* Rate options table header */}
        <div style={{ overflowX: 'auto' }}>
        {pqOptions.length > 0 && (
          <div style={{ display: 'grid', gridTemplateColumns: rateOptionColumns, minWidth: 689, borderBottom: '1px solid var(--border)', background: 'var(--bg-card)' }}>
            <div style={{ padding: '6px 4px', fontSize: 10, fontWeight: 700, color: 'var(--text-muted)', textAlign: 'center' }}></div>
            <div style={{ padding: '6px 8px', fontSize: 10, fontWeight: 700, color: 'var(--text-muted)', borderRight: '1px solid var(--border)' }}>LINER / VESSEL</div>
            <div style={{ padding: '6px 8px', fontSize: 10, fontWeight: 700, color: 'var(--text-muted)', textAlign: 'center', borderRight: '1px solid var(--border)' }}>SCHEDULE</div>
            <div style={{ padding: '6px 8px', fontSize: 10, fontWeight: 700, color: 'var(--text-muted)', textAlign: 'center', borderRight: '1px solid var(--border)' }}>CONTAINER TYPE</div>
            <div style={{ padding: '6px 8px', fontSize: 10, fontWeight: 700, color: 'var(--text-muted)', textAlign: 'right', borderRight: '1px solid var(--border)' }}>RATE</div>
            <div style={{ padding: '6px 8px', fontSize: 10, fontWeight: 700, color: 'var(--text-muted)', textAlign: 'center', borderRight: '1px solid var(--border)' }}>MARGIN</div>
            <div style={{ padding: '6px 8px', fontSize: 10, fontWeight: 700, color: 'var(--text-muted)', textAlign: 'right', borderRight: '1px solid var(--border)' }}>FINAL</div>
            <div style={{ padding: '6px 8px', fontSize: 10, fontWeight: 700, color: 'var(--text-muted)' }}>REMARK</div>
          </div>
        )}

        {/* Rate option rows */}
        {pqOptions.map((opt, idx) => {
          const r = opt.rate!
          const isSelected = selectedRateOptionIds.has(opt.option_id)
          const isBest = bestRateOptionId === opt.option_id
          const ovr = optionOverrides[opt.option_id] ?? { margin: 0, isPercentage: true, remark: '' }
          const baseRate = r.rate ?? 0
          const finalAmt = computeFinal(opt.option_id, baseRate)
          const linerName = r.lin_id ? (linerList.find(l => l.lin_id === r.lin_id)?.name ?? `Liner #${r.lin_id}`) : opt.rate_type.replace(/_/g, ' ')
          const typeLabel = opt.rate_type.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase())
          const isLast = idx === pqOptions.length - 1
          const fmtShort = (d: string | null | undefined) => d ? new Date(d).toLocaleDateString('en-GB', { day: '2-digit', month: 'short' }) : null
          const vesselLabel = opt.vessel_name || r.vessel_name || null
          const voyageLabel = opt.voyage_number || null

          return (
            <div key={opt.option_id} style={{
              display: 'grid',
              gridTemplateColumns: rateOptionColumns,
              minWidth: 689,
              borderBottom: isLast ? undefined : '1px solid var(--border)',
              opacity: isSelected ? 1 : 0.4,
              background: isBest ? 'rgba(22,163,74,0.04)' : undefined,
            }}>
              {/* Checkbox + best star */}
              <div style={{ padding: '6px 4px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 2 }}>
                <input type="checkbox" checked={isSelected}
                  onChange={() => {
                    setSelectedRateOptionIds(prev => {
                      const next = new Set(prev)
                      if (next.has(opt.option_id)) next.delete(opt.option_id)
                      else next.add(opt.option_id)
                      return next
                    })
                  }}
                  style={{ cursor: 'pointer' }}
                />
                <button type="button" title={isBest ? 'Best rate' : 'Mark as best'}
                  onClick={() => setBestRateOptionId(isBest ? null : opt.option_id)}
                  style={{ border: 'none', background: 'none', cursor: 'pointer', padding: 0, fontSize: 13, lineHeight: 1, color: isBest ? '#f59e0b' : 'var(--text-muted)' }}>
                  {isBest ? '★' : '☆'}
                </button>
              </div>

              {/* Liner / Vessel info */}
              <div style={{ padding: '6px 8px', borderRight: '1px solid var(--border)', display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: 1 }}>
                <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--text)' }}>{linerName}</span>
                {vesselLabel && <span style={{ fontSize: 10, color: 'var(--text-secondary)' }}>{vesselLabel}{voyageLabel ? ` / ${voyageLabel}` : ''}</span>}
                <span style={{ fontSize: 10, color: 'var(--text-muted)' }}>{typeLabel}{opt.service_name ? ` · ${opt.service_name}` : ''}</span>
              </div>

              {/* Schedule — ETD / ETA / Cutoff */}
              <div style={{ padding: '5px 8px', borderRight: '1px solid var(--border)', display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: 1 }}>
                {(opt.etd_pol || opt.eta_pod) ? (<>
                  {opt.etd_pol && <div style={{ fontSize: 10, color: 'var(--text-secondary)' }}>ETD {fmtShort(opt.etd_pol)}</div>}
                  {opt.eta_pod && <div style={{ fontSize: 10, color: 'var(--text-secondary)' }}>ETA {fmtShort(opt.eta_pod)}</div>}
                  {opt.bk_cutoff && <div style={{ fontSize: 9, color: '#b45309' }}>Cut {fmtShort(opt.bk_cutoff)}</div>}
                </>) : (
                  <span style={{ fontSize: 10, color: 'var(--text-muted)' }}>{r.transit ? `${r.transit}d transit` : '—'}</span>
                )}
              </div>

              {/* Container type */}
              <div style={{ padding: '6px 8px', borderRight: '1px solid var(--border)', display: 'grid', placeItems: 'center', fontSize: 12, color: 'var(--text)' }}>
                {r.container_type || '—'}
              </div>

              {/* Base rate */}
              <div style={{ padding: '6px 8px', borderRight: '1px solid var(--border)', textAlign: 'right', fontSize: 12, fontWeight: 600, color: 'var(--text)', display: 'flex', alignItems: 'center', justifyContent: 'flex-end' }}>
                {baseRate.toLocaleString()} {r.currency ?? 'USD'}
              </div>

              {/* Margin input + toggle */}
              <div style={{ padding: '4px 4px', borderRight: '1px solid var(--border)', display: 'flex', alignItems: 'center', gap: 2 }}>
                <input className="lt-input" type="number" step="any"
                  aria-label={`Margin for ${r.container_type ?? 'rate'} option ${opt.option_id}`}
                  style={{ width: 48, border: `1px solid ${isSelected && ovr.margin <= 0 ? '#dc2626' : 'var(--border)'}`, borderRadius: 4, background: isSelected && ovr.margin <= 0 ? 'rgba(220,38,38,0.04)' : 'transparent', padding: '3px 4px', textAlign: 'right', fontSize: 11 }}
                  value={ovr.margin}
                  onChange={e => {
                    const val = parseFloat(e.target.value) || 0
                    setOptionOverrides(prev => ({ ...prev, [opt.option_id]: { ...ovr, margin: val } }))
                  }}
                  disabled={!isSelected}
                />
                <button type="button"
                  style={{ border: '1px solid var(--border)', borderRadius: 4, background: 'transparent', cursor: 'pointer', padding: '2px 4px', fontSize: 10, fontWeight: 600, color: ovr.isPercentage ? 'var(--accent)' : 'var(--text-muted)', minWidth: 24, textAlign: 'center' }}
                  onClick={() => setOptionOverrides(prev => ({ ...prev, [opt.option_id]: { ...ovr, isPercentage: !ovr.isPercentage } }))}
                  disabled={!isSelected}
                  title={ovr.isPercentage ? 'Percentage markup' : 'Flat amount markup'}>
                  {ovr.isPercentage ? '%' : '$'}
                </button>
              </div>

              {/* Final amount */}
              <div style={{ padding: '4px 6px', borderRight: '1px solid var(--border)', display: 'flex', alignItems: 'center' }}>
                <input className="lt-input" type="number" step="0.01"
                  aria-label={`Final amount for ${r.container_type ?? 'rate'} option ${opt.option_id}`}
                  style={{ width: '100%', minWidth: 0, border: '1px solid var(--border)', borderRadius: 4, background: 'transparent', padding: '3px 4px', textAlign: 'right', fontSize: 11, fontWeight: 700, color: isBest ? '#16a34a' : 'var(--text)' }}
                  value={finalAmountDraft?.optionId === opt.option_id ? finalAmountDraft.value : Math.round(finalAmt * 100) / 100}
                  onChange={e => {
                    const { value, valueAsNumber } = e.currentTarget
                    setFinalAmountDraft({ optionId: opt.option_id, value })
                    if (!Number.isFinite(valueAsNumber)) return

                    const final = Math.round(valueAsNumber * 100) / 100
                    const isPercentage = ovr.isPercentage && baseRate !== 0
                    const difference = final - baseRate
                    const margin = isPercentage ? Number((difference / baseRate * 100).toPrecision(14)) : difference
                    setOptionOverrides(prev => ({ ...prev, [opt.option_id]: { ...ovr, margin, isPercentage } }))
                  }}
                  onBlur={() => setFinalAmountDraft(null)}
                  disabled={!isSelected}
                />
              </div>

              {/* Remark input */}
              <div style={{ padding: '4px 6px', display: 'flex', alignItems: 'center' }}>
                <input className="lt-input"
                  style={{ width: '100%', border: 'none', background: 'transparent', padding: '3px 0', fontSize: 11 }}
                  value={ovr.remark}
                  onChange={e => setOptionOverrides(prev => ({ ...prev, [opt.option_id]: { ...ovr, remark: e.target.value } }))}
                  placeholder="Add remark…"
                  disabled={!isSelected}
                />
              </div>
            </div>
          )
        })}
        </div>

        {pqOptions.length === 0 && (
          <div style={{ padding: '16px 12px', fontSize: 12, color: 'var(--text-muted)', textAlign: 'center' }}>
            No rate options match the container types in this inquiry.
          </div>
        )}

        {/* QUOTATION DOCUMENT section divider */}
        <div style={{ padding: '7px 12px', background: 'rgba(15,143,168,0.12)', borderBottom: '1px solid var(--border)' }}>
          <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--accent)', letterSpacing: 0.4 }}>QUOTATION DOCUMENT</span>
        </div>

        {/* Quotation textarea */}
        <div style={{ padding: '8px 10px', borderBottom: '1px solid var(--border)' }}>
          <textarea
            className="lt-input"
            style={{ width: '100%', minHeight: 140, border: '1px solid var(--border)', borderRadius: 6, background: 'transparent', padding: '8px 10px', fontSize: 11, fontFamily: 'monospace', resize: 'vertical' }}
            value={quotationContent}
            onChange={e => { setQuotationContent(e.target.value); setQuoteCopied(false) }}
          />
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 4 }}>
            <button type="button"
              style={{ border: '1px solid var(--border)', borderRadius: 4, background: 'transparent', cursor: 'pointer', padding: '3px 10px', fontSize: 11, fontWeight: 600, color: 'var(--accent)', display: 'flex', alignItems: 'center', gap: 4 }}
              onClick={() => generateQuotationPdf(
                pqInq,
                pqCont,
                pqOptions,
                selectedRateOptionIds,
                bestRateOptionId,
                optionOverrides,
                linerList,
                activeEmployee.name,
                computeFinal,
              )}>
              <FileText size={11} /> Download PDF
            </button>
            <button type="button"
              style={{ border: '1px solid var(--border)', borderRadius: 4, background: quoteCopied ? 'rgba(22,163,74,0.08)' : 'transparent', cursor: 'pointer', padding: '3px 10px', fontSize: 11, fontWeight: 600, color: quoteCopied ? '#16a34a' : 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: 4 }}
              onClick={() => { navigator.clipboard.writeText(quotationContent); setQuoteCopied(true) }}>
              {quoteCopied ? <><ClipboardCheck size={11} /> Copied</> : <><Copy size={11} /> Copy to Clipboard</>}
            </button>
          </div>
        </div>

        {/* Notes row */}
        <div style={{ display: 'grid', gridTemplateColumns: '140px 1fr' }}>
          <div style={{ padding: '8px 12px', background: 'var(--bg-card)', borderRight: '1px solid var(--border)', fontSize: 11, fontWeight: 600, color: 'var(--text-secondary)', display: 'flex', alignItems: 'center' }}>Notes</div>
          <div style={{ padding: '4px 8px' }}>
            <input className="lt-input" style={{ width: '100%', border: 'none', background: 'transparent', padding: '4px 0' }}
              value={formNote} onChange={e => setFormNote(e.target.value)}
              placeholder="Internal notes (optional)"
            />
          </div>
        </div>
      </div>

      {/* Margin warning */}
      {hasInvalidMargin && selectedRateOptionIds.size > 0 && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '8px 14px', marginTop: 12, background: 'rgba(220,38,38,0.06)', border: '1px solid rgba(220,38,38,0.2)', borderRadius: 8, fontSize: 12, color: '#dc2626' }}>
          <AlertTriangle size={14} />
          <span>One or more selected options have a <strong>zero or negative margin</strong>. Special permission is required to proceed with non-positive margins.</span>
        </div>
      )}

      {/* Submit */}
      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 20 }}>
        <button className="db-btn primary"
          disabled={!pqOptions.some(opt => selectedRateOptionIds.has(opt.option_id)) || hasInvalidMargin}
          onClick={handleModalSubmit}>
          <Send size={12} /> Save Quotation
        </button>
      </div>
    </div>
  )
})() : selectedItem.actionKind === 'customer-response' && actionModal ? (() => {
  const ctx = actionModal.previousContext
  const crDisabled = customerDecision === 'accepted' && quotationOptions.length > 0 && selectedOptionRateId == null
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* Header */}
      <div style={{ padding: '10px 14px', background: '#7c3aed', borderRadius: 8, display: 'flex', alignItems: 'center', gap: 8 }}>
        <MessageSquare size={14} style={{ color: '#fff' }} />
        <span style={{ fontSize: 13, fontWeight: 600, color: '#fff', letterSpacing: 0.5 }}>RECORD CUSTOMER RESPONSE</span>
      </div>

      {/* Previous context */}
      {ctx && (
        <div className="ws-context-card" style={{ marginTop: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 4 }}>
            <User size={11} style={{ color: 'var(--text-muted)' }} />
            <span style={{ fontSize: 11, fontWeight: 600, color: 'var(--text-secondary)' }}>
              {empName(ctx.actor_id)} ({ROLE_LABELS[ctx.actor_role]})
            </span>
          </div>
          <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{ctx.action}</div>
        </div>
      )}

      {/* Customer Decision */}
      <div>
        <label className="lt-label">Customer Decision</label>
        <div style={{ display: 'flex', gap: 8, marginTop: 4 }}>
          <button
            className={`db-btn ${customerDecision === 'accepted' ? 'primary' : ''}`}
            style={customerDecision === 'accepted' ? { background: '#16a34a', borderColor: '#16a34a' } : { background: 'var(--bg-card)', border: '1px solid var(--border)', color: 'var(--text-secondary)' }}
            onClick={() => setCustomerDecision('accepted')}
          >
            <Check size={13} style={{ marginRight: 4 }} /> Accepted
          </button>
          <button
            className={`db-btn ${customerDecision === 'rejected' ? 'primary' : ''}`}
            style={customerDecision === 'rejected' ? { background: '#dc2626', borderColor: '#dc2626' } : { background: 'var(--bg-card)', border: '1px solid var(--border)', color: 'var(--text-secondary)' }}
            onClick={() => setCustomerDecision('rejected')}
          >
            <X size={13} style={{ marginRight: 4 }} /> Rejected
          </button>
        </div>
      </div>

      {/* Quotation option selection — shown only when accepted */}
      {customerDecision === 'accepted' && (
        <div>
          <label className="lt-label">Accepted Option</label>
          {quotationOptionsLoading ? (
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '8px 0', color: 'var(--text-muted)', fontSize: 12 }}>
              <Loader2 size={13} className="spin" /> Loading options…
            </div>
          ) : quotationOptions.length === 0 ? (
            <div style={{ padding: '8px 0', color: 'var(--text-muted)', fontSize: 12 }}>
              No options found for this quotation.
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 4 }}>
              {quotationOptions.map((opt: any) => {
                const isSelected = selectedOptionRateId === opt.rate_id
                const rateLabel: Record<string, string> = { fak_rates: 'FAK', nac: 'NAC', contracted_rates: 'Contracted', tariff_rates: 'Tariff', special_rate: 'Special', vessel_by_vessel_rate: 'Spot' }
                const vesselDisplay = opt.vessel || `Option ${opt.option_id}`
                const voyageDisplay = opt.voyage ? ` / ${opt.voyage}` : ''
                const etdDisplay = opt.vessel_etd ? new Date(opt.vessel_etd).toLocaleDateString('en-GB', { day: '2-digit', month: 'short' }) : null
                return (
                  <button
                    key={opt.option_id}
                    type="button"
                    onClick={() => setSelectedOptionRateId(opt.rate_id)}
                    style={{
                      display: 'flex', alignItems: 'center', gap: 10,
                      padding: '10px 12px', borderRadius: 8, cursor: 'pointer',
                      border: isSelected ? '2px solid #16a34a' : '1px solid var(--border)',
                      background: isSelected ? 'rgba(22,163,74,0.06)' : 'var(--bg-card)',
                      textAlign: 'left', width: '100%',
                    }}
                  >
                    <div style={{
                      width: 16, height: 16, borderRadius: '50%', flexShrink: 0,
                      border: isSelected ? '5px solid #16a34a' : '2px solid var(--border)',
                      background: 'var(--bg)',
                    }} />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--text)', display: 'flex', alignItems: 'center', gap: 6 }}>
                        {vesselDisplay}{voyageDisplay}
                        {opt.rate_type && (
                          <span style={{ fontSize: 10, fontWeight: 600, padding: '1px 5px', borderRadius: 4, background: 'rgba(100,116,139,0.1)', color: 'var(--text-secondary)' }}>
                            {rateLabel[opt.rate_type] ?? opt.rate_type}
                          </span>
                        )}
                      </div>
                      <div style={{ fontSize: 11, color: 'var(--text-secondary)', marginTop: 2 }}>
                        {(opt as any).currency ?? opt.option_currency ?? 'USD'} {opt.final_amt != null ? Number(opt.final_amt).toLocaleString(undefined, { minimumFractionDigits: 2 }) : opt.amt != null ? Number(opt.amt).toLocaleString(undefined, { minimumFractionDigits: 2 }) : '—'}
                        {etdDisplay && <span style={{ marginLeft: 8 }}>ETD {etdDisplay}</span>}
                        {opt.rate_id != null && <span style={{ marginLeft: 8, color: 'var(--text-muted)' }}>Rate #{opt.rate_id}</span>}
                      </div>
                    </div>
                    {isSelected && <Check size={14} style={{ color: '#16a34a', flexShrink: 0 }} />}
                  </button>
                )
              })}
            </div>
          )}
        </div>
      )}

      {/* Notes */}
      <div>
        <label className="lt-label">{customerDecision === 'rejected' ? 'Rejection Reason' : 'Notes'} (optional)</label>
        <input className="lt-input" style={{ width: '100%' }} value={formNote}
          onChange={e => setFormNote(e.target.value)}
          placeholder={customerDecision === 'rejected' ? 'Reason for rejection...' : 'Any follow-up notes...'} />
      </div>

      {/* Submit button */}
      <div style={{ display: 'flex', justifyContent: 'flex-end', paddingTop: 4 }}>
        <button className="db-btn primary"
          disabled={crDisabled}
          style={
            crDisabled ? { opacity: 0.4, cursor: 'not-allowed' } :
            customerDecision === 'accepted' ? { background: '#16a34a', borderColor: '#16a34a' } :
            { background: '#dc2626', borderColor: '#dc2626' }
          }
          onClick={handleModalSubmit}>
          {customerDecision === 'accepted'
            ? <><Check size={12} style={{ marginRight: 6 }} /> Customer Accepted — Proceed to Booking</>
            : <><X size={12} style={{ marginRight: 6 }} /> Customer Rejected — Close Inquiry</>}
        </button>
      </div>
    </div>
  )
})() : selectedItem.actionKind === 'record-cutoff' && actionModal ? (() => {
  const coBkg = actionModal.sourceData.booking as Booking
  const coRo = coBkg.release_order_fields
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* Booking summary */}
      <div style={{ padding: '10px 14px', background: 'rgba(15,143,168,0.06)', border: '1px solid rgba(15,143,168,0.15)', borderRadius: 8, fontSize: 12 }}>
        <strong>{coBkg.customer_name}</strong> — {coBkg.origin} → {coBkg.destination}
        <div style={{ color: 'var(--text-muted)', marginTop: 2 }}>
          {coBkg.quantity}x {coBkg.container_type} · {coBkg.shipping_line || 'No liner'}
        </div>
      </div>

      {/* Collapsible Release Order reference */}
      {coRo && (
        <div style={{ border: '1px solid rgba(124,58,237,0.2)', borderRadius: 8, overflow: 'hidden' }}>
          <button type="button" onClick={() => setRoRefCollapsed(!roRefCollapsed)}
            style={{ width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '8px 12px', background: 'rgba(124,58,237,0.06)', border: 'none', cursor: 'pointer' }}>
            <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <FileText size={12} style={{ color: '#7c3aed' }} />
              <span style={{ fontSize: 11, fontWeight: 700, color: '#7c3aed', textTransform: 'uppercase' as const, letterSpacing: 0.4 }}>Release Order Reference</span>
            </span>
            <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <span style={{ fontSize: 10, color: 'var(--text-muted)', fontFamily: 'monospace' }}>{coRo.reference_nbr}</span>
              <ChevronDown size={14} style={{ color: '#7c3aed', transform: roRefCollapsed ? 'rotate(-90deg)' : 'rotate(0deg)', transition: 'transform 0.2s' }} />
            </span>
          </button>
          {!roRefCollapsed && (
            <div style={{ fontSize: 11, borderTop: '1px solid rgba(124,58,237,0.12)' }}>
              {[
                ['Reference No.', coRo.reference_nbr],
                ['Pick Up Date', coRo.pickup_empty_date],
                ['Valid Until', coRo.validity_expiration_date],
                ['Depot', coRo.pickup_depot],
                ['Depot Address', coRo.pickup_depot_address],
                ['Vessel', coBkg.vessel_name],
                ['Voyage', coBkg.voyage_number],
                ['Cut-Off', coRo.cut_off_date],
                ['ETD', coRo.etd],
                ['ETA', coRo.eta],
                ['Container', `${coBkg.quantity}x ${coBkg.container_type}`],
                ['Cargo', coRo.cargo_description],
                ['Weight', coRo.cargo_weight ? `${coRo.cargo_weight} kg` : undefined],
              ].filter(([, v]) => v).map(([label, value]) => (
                <div key={label} style={{ display: 'grid', gridTemplateColumns: '120px 1fr', borderBottom: '1px solid rgba(124,58,237,0.08)' }}>
                  <div style={{ padding: '4px 10px', background: 'rgba(124,58,237,0.04)', fontSize: 10, fontWeight: 600, color: '#7c3aed', display: 'flex', alignItems: 'center', borderRight: '1px solid rgba(124,58,237,0.08)' }}>{label}</div>
                  <div style={{ padding: '4px 10px', fontSize: 11, color: 'var(--text)' }}>{value}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      <div>
        <label className="lt-label">Shipping Line / Liner</label>
        <input list="ws-cut-liners-inline" className="lt-input" style={{ width: '100%' }} value={cutoffLiner}
          onChange={e => setCutoffLiner(e.target.value)}
          placeholder="e.g. Maersk, MSC, Hapag-Lloyd" />
        <datalist id="ws-cut-liners-inline">
          {linerList.map(l => <option key={l.lin_id} value={l.name}>{linerDisplay(l)}</option>)}
        </datalist>
      </div>

      {/* Paste / Upload toggle */}
      <div>
        <label className="lt-label">Cutoff Schedule</label>
        <div style={{ display: 'flex', gap: 8, marginTop: 4, marginBottom: 8 }}>
          <button className={`db-btn ${cutoffMode === 'paste' ? 'primary' : ''}`}
            style={cutoffMode !== 'paste' ? { background: 'var(--bg-card)', border: '1px solid var(--border)', color: 'var(--text-secondary)' } : {}}
            onClick={() => setCutoffMode('paste')}><ClipboardPaste size={13} style={{ marginRight: 4 }} /> Paste</button>
          <button className={`db-btn ${cutoffMode === 'upload' ? 'primary' : ''}`}
            style={cutoffMode !== 'upload' ? { background: 'var(--bg-card)', border: '1px solid var(--border)', color: 'var(--text-secondary)' } : {}}
            onClick={() => setCutoffMode('upload')}><Paperclip size={13} style={{ marginRight: 4 }} /> Upload</button>
        </div>
        {cutoffMode === 'paste' && (
          <textarea className="lt-input" style={{ width: '100%', minHeight: 90, fontFamily: 'monospace', fontSize: 11, lineHeight: 1.5, resize: 'vertical' as const }}
            value={cutoffContent} onChange={e => setCutoffContent(e.target.value)}
            placeholder="Paste vessel cutoff schedule here..." />
        )}
        {cutoffMode === 'upload' && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <label className="db-btn" style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 11, cursor: 'pointer', background: 'var(--bg-card)', border: '1px solid var(--border)', color: 'var(--text-secondary)' }}>
              <Paperclip size={13} />
              {cutoffFileName ? 'Replace file' : 'Choose file'}
              <input type="file" accept=".pdf,.xlsx,.xls,.csv,.png,.jpg,.jpeg,.txt" style={{ display: 'none' }}
                onChange={e => {
                  const file = e.target.files?.[0]
                  if (!file) return
                  setCutoffFileName(file.name)
                  const reader = new FileReader()
                  reader.onload = () => setCutoffContent(reader.result as string)
                  reader.readAsDataURL(file)
                  e.target.value = ''
                }} />
            </label>
            {cutoffFileName && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12 }}>
                <FileText size={13} style={{ color: '#16a34a' }} />
                <span style={{ fontWeight: 600 }}>{cutoffFileName}</span>
                <button style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 2, color: 'var(--text-muted)' }}
                  onClick={() => { setCutoffFileName(''); setCutoffContent('') }}><X size={12} /></button>
              </div>
            )}
          </div>
        )}
      </div>

      <div>
        <div style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase' as const, letterSpacing: 0.4, color: 'var(--text-muted)', marginBottom: 10 }}>Cutoff Dates from Liner</div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
          <div>
            <label className="lt-label">SI/BL Cutoff Date</label>
            <input className="lt-input" style={{ width: '100%' }} type="date"
              value={cutoffSiDate} onChange={e => { setCutoffSiDate(e.target.value); setCutoffBlDate(e.target.value) }} />
          </div>
          <div>
            <label className="lt-label">VGM Cutoff Date</label>
            <input className="lt-input" style={{ width: '100%' }} type="date"
              value={cutoffVgmDate} onChange={e => setCutoffVgmDate(e.target.value)} />
          </div>
          <div>
            <label className="lt-label">Filing Cutoff Date</label>
            <input className="lt-input" style={{ width: '100%' }} type="date"
              value={cutoffFilingDate} onChange={e => setCutoffFilingDate(e.target.value)} />
          </div>
        </div>
      </div>
      <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
        SI/BL cutoff dates trigger downstream follow-up tasks and reminders.
      </div>

      <div>
        <label className="lt-label">Notes (optional)</label>
        <input className="lt-input" style={{ width: '100%' }} value={cutoffNotes}
          onChange={e => setCutoffNotes(e.target.value)}
          placeholder="Any notes about vessel cutoff schedule..." />
      </div>

      {/* Submit button */}
      <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
        <button className="db-btn primary"
          style={{ background: '#0891b2', borderColor: '#0891b2' }}
          onClick={handleModalSubmit}>
          <Ship size={12} style={{ marginRight: 6 }} /> Record Cutoff & Push
        </button>
      </div>
    </div>
  )
})() : selectedItem.actionKind === 'request-si' && actionModal ? (() => {
  const siBkg = actionModal.sourceData.booking as Booking
  const ctx = actionModal.previousContext
  const siblCutoff = siBkg.si_cutoff_date || siBkg.bl_cutoff_date
  const dLeft = siblCutoff ? daysUntil(siblCutoff) : 999
  const isOvd = dLeft < 0
  const urgencyColor = isOvd ? '#dc2626' : dLeft === 0 ? '#d97706' : '#0891b2'
  const urgencyText = isOvd
    ? `OVERDUE by ${Math.abs(dLeft)} day(s)`
    : dLeft === 0 ? 'Due TODAY' : `${dLeft} day(s) remaining`
  const canSend = sendMethod === 'email'
    ? customerContactEmail.trim() !== '' && customerContactEmail.includes('@') && emailConfirmed
    : waConfirmed
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* Context card */}
      {ctx && (
        <div className="ws-context-card" style={{ marginTop: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 4 }}>
            <User size={11} style={{ color: 'var(--text-muted)' }} />
            <span style={{ fontSize: 11, fontWeight: 600, color: 'var(--text-secondary)' }}>
              {empName(ctx.actor_id)} ({ROLE_LABELS[ctx.actor_role]})
            </span>
          </div>
          <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{ctx.action}</div>
        </div>
      )}

      {/* Collapsible Release Order reference */}
      {siBkg.release_order_fields && (() => {
        const siRo = siBkg.release_order_fields!
        return (
          <div style={{ border: '1px solid rgba(124,58,237,0.2)', borderRadius: 8, overflow: 'hidden' }}>
            <button type="button" onClick={() => setRoRefCollapsed(!roRefCollapsed)}
              style={{ width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '8px 12px', background: 'rgba(124,58,237,0.06)', border: 'none', cursor: 'pointer' }}>
              <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <FileText size={12} style={{ color: '#7c3aed' }} />
                <span style={{ fontSize: 11, fontWeight: 700, color: '#7c3aed', textTransform: 'uppercase' as const, letterSpacing: 0.4 }}>Release Order Reference</span>
              </span>
              <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <span style={{ fontSize: 10, color: 'var(--text-muted)', fontFamily: 'monospace' }}>{siRo.reference_nbr}</span>
                <ChevronDown size={14} style={{ color: '#7c3aed', transform: roRefCollapsed ? 'rotate(-90deg)' : 'rotate(0deg)', transition: 'transform 0.2s' }} />
              </span>
            </button>
            {!roRefCollapsed && (
              <div style={{ fontSize: 11, borderTop: '1px solid rgba(124,58,237,0.12)' }}>
                {[
                  ['Reference No.', siRo.reference_nbr],
                  ['Pick Up Date', siRo.pickup_empty_date],
                  ['Valid Until', siRo.validity_expiration_date],
                  ['Depot', siRo.pickup_depot],
                  ['Depot Address', siRo.pickup_depot_address],
                  ['Vessel', siBkg.vessel_name],
                  ['Voyage', siBkg.voyage_number],
                  ['Cut-Off', siRo.cut_off_date],
                  ['ETD', siRo.etd],
                  ['ETA', siRo.eta],
                  ['Container', `${siBkg.quantity}x ${siBkg.container_type}`],
                  ['Cargo', siRo.cargo_description],
                  ['Weight', siRo.cargo_weight ? `${siRo.cargo_weight} kg` : undefined],
                ].filter(([, v]) => v).map(([label, value]) => (
                  <div key={label} style={{ display: 'grid', gridTemplateColumns: '120px 1fr', borderBottom: '1px solid rgba(124,58,237,0.08)' }}>
                    <div style={{ padding: '4px 10px', background: 'rgba(124,58,237,0.04)', fontSize: 10, fontWeight: 600, color: '#7c3aed', display: 'flex', alignItems: 'center', borderRight: '1px solid rgba(124,58,237,0.08)' }}>{label}</div>
                    <div style={{ padding: '4px 10px', fontSize: 11, color: 'var(--text)' }}>{value}</div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )
      })()}

      {/* Cutoff dates card */}
      <div style={{ padding: '14px 16px', background: urgencyColor + '0a', border: `1px solid ${urgencyColor}30`, borderRadius: 8 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 8 }}>
          <AlertTriangle size={14} style={{ color: urgencyColor }} />
          <span style={{ fontSize: 13, fontWeight: 700, color: urgencyColor }}>Cutoff Dates</span>
          <span style={{ fontSize: 11, fontWeight: 700, color: urgencyColor, marginLeft: 'auto', padding: '2px 8px', background: urgencyColor + '15', borderRadius: 10 }}>
            {urgencyText}
          </span>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, marginBottom: 8 }}>
          {siblCutoff && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span style={{ width: 100, color: 'var(--text-muted)', fontWeight: 600, fontSize: 11 }}>SI/BL Cutoff</span>
              <span style={{ fontWeight: 700 }}>{siblCutoff}</span>
              <span style={{ color: 'var(--text-muted)', fontSize: 11 }}>({dLeft < 0 ? `${Math.abs(dLeft)}d overdue` : `${dLeft}d left`})</span>
            </div>
          )}
          {siBkg.vgm_cutoff_date && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span style={{ width: 100, color: 'var(--text-muted)', fontWeight: 600, fontSize: 11 }}>VGM Cutoff</span>
              <span style={{ fontWeight: 700 }}>{siBkg.vgm_cutoff_date}</span>
              <span style={{ color: 'var(--text-muted)', fontSize: 11 }}>({daysUntil(siBkg.vgm_cutoff_date) < 0 ? `${Math.abs(daysUntil(siBkg.vgm_cutoff_date))}d overdue` : `${daysUntil(siBkg.vgm_cutoff_date)}d left`})</span>
            </div>
          )}
          {siBkg.filing_cutoff_date && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span style={{ width: 100, color: 'var(--text-muted)', fontWeight: 600, fontSize: 11 }}>Filing Cutoff</span>
              <span style={{ fontWeight: 700 }}>{siBkg.filing_cutoff_date}</span>
              <span style={{ color: 'var(--text-muted)', fontSize: 11 }}>({daysUntil(siBkg.filing_cutoff_date) < 0 ? `${Math.abs(daysUntil(siBkg.filing_cutoff_date))}d overdue` : `${daysUntil(siBkg.filing_cutoff_date)}d left`})</span>
            </div>
          )}
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px 16px', fontSize: 12 }}>
          <div><span style={{ color: 'var(--text-muted)' }}>Customer:</span> <strong>{siBkg.customer_name}</strong></div>
          <div><span style={{ color: 'var(--text-muted)' }}>Route:</span> {siBkg.origin} → {siBkg.destination}</div>
          <div><span style={{ color: 'var(--text-muted)' }}>Vessel:</span> {siBkg.vessel_name || 'TBD'}</div>
          <div><span style={{ color: 'var(--text-muted)' }}>Voyage:</span> {siBkg.voyage_number || 'TBD'}</div>
          <div><span style={{ color: 'var(--text-muted)' }}>Container:</span> {siBkg.quantity}x {siBkg.container_type}</div>
          <div><span style={{ color: 'var(--text-muted)' }}>Liner:</span> {siBkg.shipping_line || 'N/A'}</div>
        </div>
      </div>

      {/* Send method toggle */}
      <div>
        <label className="lt-label">Contact Customer via</label>
        <div style={{ display: 'flex', gap: 8, marginTop: 4 }}>
          <button className={`db-btn ${sendMethod === 'email' ? 'primary' : ''}`}
            style={sendMethod !== 'email' ? { background: 'var(--bg-card)', border: '1px solid var(--border)', color: 'var(--text-secondary)' } : {}}
            onClick={() => { setSendMethod('email'); setEmailConfirmed(false) }}><Mail size={13} style={{ marginRight: 4 }} /> Email</button>
          <button className={`db-btn ${sendMethod === 'whatsapp' ? 'primary' : ''}`}
            style={sendMethod === 'whatsapp' ? { background: '#25d366', borderColor: '#25d366' } : { background: 'var(--bg-card)', border: '1px solid var(--border)', color: 'var(--text-secondary)' }}
            onClick={() => { setSendMethod('whatsapp'); setEmailConfirmed(false) }}><MessageCircle size={13} style={{ marginRight: 4 }} /> WhatsApp</button>
        </div>
      </div>

      {sendMethod === 'email' && (
        <>
          <div>
            <label className="lt-label">Customer Email <span style={{ color: '#dc2626' }}>*</span></label>
            <input className="lt-input" style={{ width: '100%' }} type="email"
              value={customerContactEmail} onChange={e => setCustomerContactEmail(e.target.value)}
              placeholder="customer@example.com" />
          </div>
          {customerContactEmail.includes('@') && (
            <>
              <button className="db-btn" type="button"
                onClick={() => openMailto(customerContactEmail, `SI/BL Cutoff Reminder — ${siBkg.id} — ${siBkg.customer_name}`, `Dear ${siBkg.customer_name},\n\nThis is a reminder that the SI/BL cutoff date is approaching${siblCutoff ? ` (${siblCutoff})` : ''}. Please submit your shipping instructions at your earliest convenience.\n\nBest regards,\n${activeEmployee.name}\nSynergy Shipping & Logistics`)}
                style={{ background: '#0078d4', borderColor: '#0078d4', color: '#fff', width: '100%' }}>
                <Mail size={13} style={{ marginRight: 6 }} /> Open in Outlook
              </button>
              <div style={{ padding: '10px 14px', background: 'rgba(0,120,212,0.06)', border: '1px solid rgba(0,120,212,0.2)', borderRadius: 8 }}>
                <label style={{ display: 'flex', alignItems: 'flex-start', gap: 8, cursor: 'pointer', fontSize: 12, color: 'var(--text-secondary)' }}>
                  <input type="checkbox" checked={emailConfirmed} onChange={e => setEmailConfirmed(e.target.checked)} style={{ marginTop: 2 }} />
                  <span>
                    I confirm that I have sent the cutoff reminder to the customer via email.
                    <span style={{ display: 'block', fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>Click "Open in Outlook" above, send the email, then check this box.</span>
                  </span>
                </label>
              </div>
            </>
          )}
        </>
      )}

      {sendMethod === 'whatsapp' && (
        <>
          <div>
            <label className="lt-label">Customer WhatsApp Number</label>
            <input className="lt-input" style={{ width: '100%' }}
              value={customerContactPhone} onChange={e => setCustomerContactPhone(e.target.value)}
              placeholder="+94 7X XXX XXXX" />
          </div>
          <div style={{ padding: '10px 14px', background: 'rgba(37,211,102,0.06)', border: '1px solid rgba(37,211,102,0.2)', borderRadius: 8 }}>
            <label style={{ display: 'flex', alignItems: 'flex-start', gap: 8, cursor: 'pointer', fontSize: 12, color: 'var(--text-secondary)' }}>
              <input type="checkbox" checked={waConfirmed} onChange={e => setWaConfirmed(e.target.checked)} style={{ marginTop: 2 }} />
              <span>I confirm that I have sent the cutoff reminder to the customer via WhatsApp.
                <span style={{ display: 'block', fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>No WhatsApp integration — manual confirmation.</span>
              </span>
            </label>
          </div>
        </>
      )}

      {/* VGM Certificate upload */}
      {siBkg.vgm_cutoff_date && (
        <div>
          <label className="lt-label">VGM Certificate (optional)</label>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 4 }}>
            <label className="db-btn"
              style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 11, cursor: 'pointer', background: 'var(--bg-card)', border: '1px solid var(--border)', color: 'var(--text-secondary)' }}>
              <Paperclip size={13} />
              {vgmCertFileName ? 'Replace file' : 'Attach VGM certificate'}
              <input type="file" accept=".pdf,.xlsx,.xls,.csv,.png,.jpg,.jpeg,.doc,.docx" style={{ display: 'none' }}
                onChange={e => {
                  const f = e.target.files?.[0]
                  if (!f) return
                  setVgmCertFileName(f.name)
                  const r = new FileReader()
                  r.onload = () => setVgmCertContent(r.result as string)
                  r.readAsDataURL(f)
                  e.target.value = ''
                }} />
            </label>
            {vgmCertFileName && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12 }}>
                <FileText size={13} style={{ color: '#16a34a' }} />
                <span style={{ fontWeight: 600 }}>{vgmCertFileName}</span>
                <button style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 2, color: 'var(--text-muted)' }}
                  onClick={() => { setVgmCertFileName(''); setVgmCertContent('') }}><X size={12} /></button>
              </div>
            )}
          </div>
        </div>
      )}

      <div>
        <label className="lt-label">Notes (optional)</label>
        <input className="lt-input" style={{ width: '100%' }} value={formNote}
          onChange={e => setFormNote(e.target.value)}
          placeholder="Any instructions or reminders for the customer..." />
      </div>

      {/* Submit button */}
      <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
        <button className="db-btn primary"
          disabled={!canSend}
          style={
            !canSend ? { opacity: 0.4, cursor: 'not-allowed' }
              : sendMethod === 'whatsapp' ? { background: '#25d366', borderColor: '#25d366' } : {}
          }
          onClick={handleModalSubmit}>
          {sendMethod === 'email' ? <><Mail size={12} style={{ marginRight: 6 }} /> Send Reminder via Email</> : <><MessageCircle size={12} style={{ marginRight: 6 }} /> Confirm Reminder Sent</>}
        </button>
      </div>
    </div>
  )
})() : selectedItem.actionKind === 'send-pre-advice' && actionModal ? (() => {
  const paBkg = actionModal.sourceData.booking as Booking
  const blCutoff = paBkg.bl_cutoff_date || paBkg.si_cutoff_date

  const paSectionHeader = (title: string) => (
    <div style={{ fontSize: 11, fontWeight: 700, color: '#0891b2', textTransform: 'uppercase', letterSpacing: 0.5, padding: '12px 0 6px', borderBottom: '2px solid #0891b220' }}>{title}</div>
  )
  const paInput = (label: string, key: string, opts?: { readOnly?: boolean; span?: boolean }) => (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 3, gridColumn: opts?.span ? '1 / -1' : undefined }}>
      <label style={{ fontSize: 10, fontWeight: 600, color: 'var(--text-muted)' }}>{label}</label>
      <input value={paField(key)} onChange={e => setPaField(key, e.target.value)} readOnly={opts?.readOnly}
        style={{ padding: '6px 8px', borderRadius: 6, border: '1px solid var(--border)', fontSize: 12, background: opts?.readOnly ? 'rgba(0,0,0,0.03)' : 'var(--bg-card)' }} />
    </div>
  )
  const paTextarea = (label: string, key: string) => (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 3, gridColumn: '1 / -1' }}>
      <label style={{ fontSize: 10, fontWeight: 600, color: 'var(--text-muted)' }}>{label}</label>
      <textarea value={paField(key)} onChange={e => setPaField(key, e.target.value)} rows={3}
        style={{ padding: '6px 8px', borderRadius: 6, border: '1px solid var(--border)', fontSize: 12, resize: 'vertical', fontFamily: 'inherit' }} />
    </div>
  )

  return (
    <div style={{ padding: 20, overflowY: 'auto', maxHeight: '100%' }}>
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
        <FileText size={18} style={{ color: '#0891b2' }} />
        <span style={{ fontSize: 15, fontWeight: 700, color: '#0f172a' }}>Pre-Advice Notice</span>
      </div>
      <div style={{ fontSize: 11, color: 'var(--text-muted)', marginBottom: 6 }}>
        {paBkg.id} &middot; {paBkg.customer_name} &middot; {paBkg.origin} &rarr; {paBkg.destination}
      </div>
      {blCutoff && (
        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 4, padding: '3px 10px', borderRadius: 6, background: '#fef3c7', color: '#92400e', fontSize: 11, fontWeight: 600, marginBottom: 14 }}>
          <Clock size={12} /> BL Cutoff: {blCutoff}
        </div>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px 14px' }}>
        {/* Door Agent */}
        {paSectionHeader('Door Agent')}
        <div style={{ gridColumn: '1 / -1', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px 14px' }}>
          {paInput('Agent Name', 'door_agent')}
          {paInput('Contact Person', 'door_agent_contact')}
          {paInput('Address', 'door_agent_address', { span: true })}
          {paInput('Email', 'door_agent_email')}
        </div>

        {/* Shipment Reference */}
        {paSectionHeader('Shipment Reference')}
        <div style={{ gridColumn: '1 / -1', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px 14px' }}>
          {paInput('B/L Number', 'bl_number')}
          {paInput('Booking Ref', 'booking_ref', { readOnly: true })}
        </div>

        {/* Parties */}
        {paSectionHeader('Parties')}
        <div style={{ gridColumn: '1 / -1', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px 14px' }}>
          {paInput('Shipper', 'shipper')}
          {paInput('Shipper Address', 'shipper_address')}
          {paInput('Consignee', 'consignee')}
          {paInput('Consignee Address', 'consignee_address')}
          {paInput('Notify Party', 'notify_party')}
          {paInput('Notify Address', 'notify_address')}
        </div>

        {/* Vessel & Route */}
        {paSectionHeader('Vessel & Route')}
        <div style={{ gridColumn: '1 / -1', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px 14px' }}>
          {paInput('Vessel', 'vessel', { readOnly: true })}
          {paInput('Voyage', 'voyage', { readOnly: true })}
          {paInput('Carrier', 'carrier', { readOnly: true })}
          {paInput('Port of Loading', 'pol', { readOnly: true })}
          {paInput('Port of Discharge', 'pod', { readOnly: true })}
          {paInput('Final Destination', 'final_destination')}
          {paInput('ETA Destination', 'eta_destination')}
        </div>

        {/* Container Details */}
        {paSectionHeader('Container Details')}
        <div style={{ gridColumn: '1 / -1', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px 14px' }}>
          {paInput('Container No.', 'container_no')}
          {paInput('Size / Type', 'container_size', { readOnly: true })}
          {paInput('Qty', 'container_count', { readOnly: true })}
          {paInput('Seal No.', 'seal_no')}
        </div>

        {/* Cargo Details */}
        {paSectionHeader('Cargo Details')}
        <div style={{ gridColumn: '1 / -1', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px 14px' }}>
          {paTextarea('Description of Goods', 'cargo_description')}
          {paInput('HS Code', 'hs_code')}
          {paInput('No. of Packages', 'no_of_packages')}
          {paInput('Package Type', 'package_type')}
          {paInput('Gross Weight (kg)', 'gross_weight')}
          {paInput('Net Weight (kg)', 'net_weight')}
          {paInput('Volume (CBM)', 'volume_cbm')}
          {paInput('Freight Terms', 'freight_terms')}
        </div>

        {/* Door Delivery */}
        {paSectionHeader('Door Delivery')}
        <div style={{ gridColumn: '1 / -1', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px 14px' }}>
          {paTextarea('Delivery Address', 'delivery_address')}
          {paInput('Contact at Delivery', 'delivery_contact')}
          {paInput('Phone', 'delivery_phone')}
          {paTextarea('Special Instructions', 'special_instructions')}
          {paTextarea('Remarks', 'remarks')}
        </div>
      </div>

      {/* Generated Email Body */}
      {(() => {
        const emailBody = [
          `Subject: PRE-ADVICE — ${paField('bl_number') || paBkg.id} — ${paField('vessel')} ${paField('voyage')} — ${paField('pol')} → ${paField('final_destination')}`,
          ``,
          `Dear ${paField('door_agent') || '[Door Agent]'},`,
          ``,
          `Please find below the pre-advice details for the following shipment. Kindly arrange door delivery accordingly.`,
          ``,
          `════════════════════════════════════════`,
          `  SHIPMENT REFERENCE`,
          `════════════════════════════════════════`,
          `B/L Number       : ${paField('bl_number') || 'N/A'}`,
          `Booking Ref      : ${paField('booking_ref')}`,
          `Carrier          : ${paField('carrier')}`,
          ``,
          `════════════════════════════════════════`,
          `  PARTIES`,
          `════════════════════════════════════════`,
          `Shipper          : ${paField('shipper')}`,
          ...(paField('shipper_address') ? [`                   ${paField('shipper_address')}`] : []),
          `Consignee        : ${paField('consignee') || 'N/A'}`,
          ...(paField('consignee_address') ? [`                   ${paField('consignee_address')}`] : []),
          `Notify Party     : ${paField('notify_party') || 'SAME AS CONSIGNEE'}`,
          ...(paField('notify_address') ? [`                   ${paField('notify_address')}`] : []),
          ``,
          `════════════════════════════════════════`,
          `  VESSEL & ROUTE`,
          `════════════════════════════════════════`,
          `Vessel / Voyage  : ${paField('vessel')} / ${paField('voyage')}`,
          `Port of Loading  : ${paField('pol')}`,
          `Port of Discharge: ${paField('pod')}`,
          `Final Destination: ${paField('final_destination')}`,
          `ETA Destination  : ${paField('eta_destination') || 'TBC'}`,
          ``,
          `════════════════════════════════════════`,
          `  CONTAINER DETAILS`,
          `════════════════════════════════════════`,
          `Container No.    : ${paField('container_no') || 'TBC'}`,
          `Size / Type      : ${paField('container_size')} × ${paField('container_count')}`,
          `Seal No.         : ${paField('seal_no') || 'TBC'}`,
          ``,
          `════════════════════════════════════════`,
          `  CARGO DETAILS`,
          `════════════════════════════════════════`,
          `Description      : ${paField('cargo_description') || 'N/A'}`,
          ...(paField('hs_code') ? [`HS Code          : ${paField('hs_code')}`] : []),
          `No. of Packages  : ${paField('no_of_packages') || 'N/A'} ${paField('package_type') || ''}`.trimEnd(),
          `Gross Weight     : ${paField('gross_weight') ? paField('gross_weight') + ' kg' : 'N/A'}`,
          ...(paField('net_weight') ? [`Net Weight       : ${paField('net_weight')} kg`] : []),
          `Volume           : ${paField('volume_cbm') ? paField('volume_cbm') + ' CBM' : 'N/A'}`,
          `Freight Terms    : ${paField('freight_terms')}`,
          ``,
          `════════════════════════════════════════`,
          `  DOOR DELIVERY`,
          `════════════════════════════════════════`,
          `Delivery Address : ${paField('delivery_address') || 'N/A'}`,
          ...(paField('delivery_contact') ? [`Contact Person   : ${paField('delivery_contact')}`] : []),
          ...(paField('delivery_phone') ? [`Phone            : ${paField('delivery_phone')}`] : []),
          ...(paField('special_instructions') ? [`\nSpecial Instructions:\n${paField('special_instructions')}`] : []),
          ...(paField('remarks') ? [`\nRemarks:\n${paField('remarks')}`] : []),
          ``,
          `════════════════════════════════════════`,
          ``,
          `Please confirm receipt of this pre-advice and arrange delivery as per the above details.`,
          ``,
          `Best regards,`,
          `${activeEmployee.name}`,
          `Synergy Shipping & Logistics`,
        ].join('\n')

        const paEmailSubject = `PRE-ADVICE — ${paField('bl_number') || paBkg.id} — ${paField('vessel')} ${paField('voyage')} — ${paField('pol')} → ${paField('final_destination')}`
        const paEmailBodyOnly = emailBody.split('\n').slice(2).join('\n')
        return (
          <>
            {/* Generated Email — collapsible */}
            <div style={{ marginTop: 18, border: '1px solid var(--border)', borderRadius: 8, overflow: 'hidden' }}>
              <button type="button" onClick={() => setDraftCollapsed(c => !c)}
                style={{ width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '8px 12px', background: 'var(--bg-card)', border: 'none', cursor: 'pointer' }}>
                <span style={{ fontSize: 11, fontWeight: 700, color: '#0891b2', textTransform: 'uppercase' as const, letterSpacing: 0.5 }}>Generated Email</span>
                <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  {!draftCollapsed && (
                    <button type="button"
                      style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 11, background: paCopied ? '#dcfce7' : 'none', border: paCopied ? '1px solid #86efac' : 'none', cursor: 'pointer', color: paCopied ? '#16a34a' : 'var(--text-muted)', padding: '3px 8px', borderRadius: 5 }}
                      onClick={e => { e.stopPropagation(); navigator.clipboard.writeText(emailBody); setPaCopied(true); setTimeout(() => setPaCopied(false), 2000) }}>
                      {paCopied ? <><ClipboardCheck size={11} /> Copied!</> : <><Copy size={11} /> Copy</>}
                    </button>
                  )}
                  <ChevronDown size={13} style={{ color: 'var(--text-muted)', transform: draftCollapsed ? 'rotate(-90deg)' : 'rotate(0deg)', transition: 'transform 0.15s' }} />
                </span>
              </button>
              {!draftCollapsed && (
                <div style={{ padding: '10px 12px', borderTop: '1px solid var(--border)' }}>
                  <textarea
                    readOnly
                    rows={18}
                    value={emailBody}
                    style={{ width: '100%', padding: '10px 12px', borderRadius: 6, border: '1px solid var(--border)', fontSize: 11, fontFamily: 'ui-monospace, monospace', lineHeight: 1.6, resize: 'vertical', background: 'rgba(0,0,0,0.02)', color: 'var(--text)', boxSizing: 'border-box' }}
                  />
                </div>
              )}
            </div>

            {/* Send Method */}
            <div style={{ marginTop: 14, padding: '14px 16px', borderRadius: 10, background: 'rgba(8,145,178,0.04)', border: '1px solid rgba(8,145,178,0.12)' }}>
              <div style={{ fontSize: 11, fontWeight: 700, color: '#0891b2', marginBottom: 8 }}>SEND TO DOOR AGENT</div>
              <div style={{ display: 'flex', gap: 8, marginBottom: 10 }}>
                <button onClick={() => { setSendMethod('email'); setEmailConfirmed(false) }}
                  style={{ padding: '5px 14px', borderRadius: 6, border: sendMethod === 'email' ? '1.5px solid #0891b2' : '1px solid var(--border)', background: sendMethod === 'email' ? '#0891b210' : 'var(--bg-card)', fontSize: 11, fontWeight: 600, color: sendMethod === 'email' ? '#0891b2' : 'var(--text-secondary)', cursor: 'pointer' }}>
                  <Mail size={11} style={{ marginRight: 4 }} /> Email
                </button>
                <button onClick={() => { setSendMethod('whatsapp'); setWaConfirmed(false); setEmailConfirmed(false) }}
                  style={{ padding: '5px 14px', borderRadius: 6, border: sendMethod === 'whatsapp' ? '1.5px solid #25d366' : '1px solid var(--border)', background: sendMethod === 'whatsapp' ? '#25d36610' : 'var(--bg-card)', fontSize: 11, fontWeight: 600, color: sendMethod === 'whatsapp' ? '#25d366' : 'var(--text-secondary)', cursor: 'pointer' }}>
                  <MessageCircle size={11} style={{ marginRight: 4 }} /> WhatsApp
                </button>
              </div>
              {sendMethod === 'email' ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  <input placeholder="Door agent email" value={paField('door_agent_email')} onChange={e => setPaField('door_agent_email', e.target.value)}
                    style={{ width: '100%', padding: '6px 10px', borderRadius: 6, border: '1px solid var(--border)', fontSize: 12, boxSizing: 'border-box' }} />
                  {paField('door_agent_email').includes('@') && (
                    <>
                      <button className="db-btn" type="button"
                        onClick={() => openMailto(paField('door_agent_email'), paEmailSubject, paEmailBodyOnly)}
                        style={{ background: '#0078d4', borderColor: '#0078d4', color: '#fff', width: '100%' }}>
                        <Mail size={13} style={{ marginRight: 6 }} /> Open in Outlook
                      </button>
                      <div style={{ padding: '10px 14px', background: 'rgba(0,120,212,0.06)', border: '1px solid rgba(0,120,212,0.2)', borderRadius: 8 }}>
                        <label style={{ display: 'flex', alignItems: 'flex-start', gap: 8, cursor: 'pointer', fontSize: 11, color: 'var(--text-secondary)' }}>
                          <input type="checkbox" checked={emailConfirmed} onChange={e => setEmailConfirmed(e.target.checked)} style={{ marginTop: 2 }} />
                          <span>
                            I confirm that I have sent this pre-advice to the door agent via email.
                            <span style={{ display: 'block', fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>Click "Open in Outlook" above, send the email, then check this box.</span>
                          </span>
                        </label>
                      </div>
                    </>
                  )}
                </div>
              ) : (
                <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11, color: waConfirmed ? '#16a34a' : 'var(--text-secondary)', cursor: 'pointer' }}>
                  <input type="checkbox" checked={waConfirmed} onChange={e => setWaConfirmed(e.target.checked)} />
                  I have sent the pre-advice via WhatsApp (copy message above first)
                </label>
              )}
            </div>

            {/* Notes */}
            <div style={{ marginTop: 12 }}>
              <label style={{ fontSize: 10, fontWeight: 600, color: 'var(--text-muted)' }}>Internal Notes</label>
              <textarea value={formNote} onChange={e => setFormNote(e.target.value)} rows={2} placeholder="Optional notes..."
                style={{ width: '100%', padding: '6px 10px', borderRadius: 6, border: '1px solid var(--border)', fontSize: 12, resize: 'vertical', fontFamily: 'inherit', marginTop: 4, boxSizing: 'border-box' }} />
            </div>

            {/* Submit */}
            <div style={{ marginTop: 16, display: 'flex', justifyContent: 'flex-end' }}>
              <button
                disabled={
                  !paField('door_agent').trim() ||
                  (sendMethod === 'email' && (!paField('door_agent_email').includes('@') || !emailConfirmed)) ||
                  (sendMethod === 'whatsapp' && !waConfirmed)
                }
                onClick={() => handleModalSubmit()}
                style={{
                  padding: '8px 22px', borderRadius: 8, border: 'none', fontWeight: 700, fontSize: 12,
                  background: '#0891b2', color: '#fff', cursor: 'pointer',
                  opacity: (!paField('door_agent').trim() || (sendMethod === 'email' && (!paField('door_agent_email').includes('@') || !emailConfirmed)) || (sendMethod === 'whatsapp' && !waConfirmed)) ? 0.4 : 1,
                }}>
                <FileText size={12} style={{ marginRight: 4 }} /> Send Pre-Advice
              </button>
            </div>
          </>
        )
      })()}
    </div>
  )
})() : selectedItem.actionKind === 'send-pre-alert' && actionModal ? (() => {
  const paBkg = actionModal.sourceData.booking as Booking

  const praSectionHeader = (title: string) => (
    <div style={{ fontSize: 11, fontWeight: 700, color: '#7c3aed', textTransform: 'uppercase', letterSpacing: 0.5, padding: '12px 0 6px', borderBottom: '2px solid #7c3aed20' }}>{title}</div>
  )
  const praInput = (label: string, key: string, opts?: { readOnly?: boolean; span?: boolean }) => (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 3, gridColumn: opts?.span ? '1 / -1' : undefined }}>
      <label style={{ fontSize: 10, fontWeight: 600, color: 'var(--text-muted)' }}>{label}</label>
      <input value={paField(key)} onChange={e => setPaField(key, e.target.value)} readOnly={opts?.readOnly}
        style={{ padding: '6px 8px', borderRadius: 6, border: '1px solid var(--border)', fontSize: 12, background: opts?.readOnly ? 'rgba(0,0,0,0.03)' : 'var(--bg-card)' }} />
    </div>
  )
  const praSelect = (label: string, key: string, options: string[]) => (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
      <label style={{ fontSize: 10, fontWeight: 600, color: 'var(--text-muted)' }}>{label}</label>
      <select value={paField(key)} onChange={e => setPaField(key, e.target.value)}
        style={{ padding: '6px 8px', borderRadius: 6, border: '1px solid var(--border)', fontSize: 12, background: 'var(--bg-card)' }}>
        {options.map(o => <option key={o} value={o}>{o || '—'}</option>)}
      </select>
    </div>
  )

  const praEmailBody = [
    `Subject: Pre-Alert — ${paField('hbl_number') || paField('mbl_number') || 'N/A'} — ${paField('vessel')} ${paField('voyage')}`,
    '',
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
    `${activeEmployee.name}`,
    'Synergy Shipping & Logistics',
  ].join('\n')

  const ISSUE_TERMS = ['', 'COPY', 'DRAFT', 'NON-NEGO', 'ORIGINAL', 'SEAWAY', 'SURRENDER', 'AS PER B/L INSTRUCTIONS']
  const FREIGHT_TERMS = ['', 'PREPAID', 'COLLECT']
  const DELIVERY_TYPES = ['', 'CY/CY', 'CY/DOOR', 'DOOR/DOOR']

  return (
    <div style={{ padding: 20, overflowY: 'auto', maxHeight: '100%' }}>
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
        <Send size={18} style={{ color: '#7c3aed' }} />
        <span style={{ fontSize: 15, fontWeight: 700, color: '#0f172a' }}>Pre-Alert to Destination Agent</span>
      </div>
      <div style={{ fontSize: 11, color: 'var(--text-muted)', marginBottom: 14 }}>
        {paBkg.id} &middot; {paBkg.customer_name} &middot; {paBkg.origin} &rarr; {paBkg.destination}
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px 14px' }}>
        {/* Destination Agent */}
        {praSectionHeader('Destination Agent')}
        <div style={{ gridColumn: '1 / -1', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px 14px' }}>
          {praInput('Agent Name', 'dest_agent')}
          {praInput('Agent Email', 'dest_agent_email')}
        </div>

        {/* Shipment Details */}
        {praSectionHeader('Shipment Details')}
        <div style={{ gridColumn: '1 / -1', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px 14px' }}>
          {praSelect('HBL Issue Term', 'hbl_issue_term', ISSUE_TERMS)}
          {praSelect('MBL Issue Term', 'mbl_issue_term', ISSUE_TERMS)}
          {praSelect('HBL Freight Term', 'hbl_freight_term', FREIGHT_TERMS)}
          {praSelect('MBL Freight Term', 'mbl_freight_term', FREIGHT_TERMS)}
          {praSelect('HBL Delivery Type', 'hbl_delivery_type', DELIVERY_TYPES)}
          {praSelect('MBL Delivery Type', 'mbl_delivery_type', DELIVERY_TYPES)}
        </div>

        {/* Vessel & Route */}
        {praSectionHeader('Vessel & Route')}
        <div style={{ gridColumn: '1 / -1', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px 14px' }}>
          {praInput('Vessel', 'vessel', { readOnly: true })}
          {praInput('Voyage', 'voyage', { readOnly: true })}
          {praInput('ATD ' + (paField('origin') || 'Origin'), 'atd_origin')}
          {praInput('Container No.', 'container_no')}
          {praInput('ETA ' + (paField('destination') || 'Destination'), 'eta_destination')}
          {praInput('Carrier', 'carrier', { readOnly: true })}
        </div>

        {/* BL References */}
        {praSectionHeader('BL References')}
        <div style={{ gridColumn: '1 / -1', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px 14px' }}>
          {praInput('H B/L No.', 'hbl_number')}
          {praInput('M B/L No.', 'mbl_number')}
          {praInput('Shipper', 'shipper', { readOnly: true })}
          {praInput('Consignee', 'consignee', { readOnly: true })}
        </div>
      </div>

      {/* Generated Email — collapsible */}
      <div style={{ marginTop: 18, border: '1px solid var(--border)', borderRadius: 8, overflow: 'hidden' }}>
        <button type="button" onClick={() => setDraftCollapsed(c => !c)}
          style={{ width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '8px 12px', background: 'var(--bg-card)', border: 'none', cursor: 'pointer' }}>
          <span style={{ fontSize: 11, fontWeight: 700, color: '#7c3aed', textTransform: 'uppercase' as const, letterSpacing: 0.5 }}>Generated Email</span>
          <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            {!draftCollapsed && (
              <button type="button"
                style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 11, background: paCopied ? '#dcfce7' : 'none', border: paCopied ? '1px solid #86efac' : 'none', cursor: 'pointer', color: paCopied ? '#16a34a' : 'var(--text-muted)', padding: '3px 8px', borderRadius: 5 }}
                onClick={e => { e.stopPropagation(); navigator.clipboard.writeText(praEmailBody); setPaCopied(true); setTimeout(() => setPaCopied(false), 2000) }}>
                {paCopied ? <><ClipboardCheck size={11} /> Copied!</> : <><Copy size={11} /> Copy</>}
              </button>
            )}
            <ChevronDown size={13} style={{ color: 'var(--text-muted)', transform: draftCollapsed ? 'rotate(-90deg)' : 'rotate(0deg)', transition: 'transform 0.15s' }} />
          </span>
        </button>
        {!draftCollapsed && (
          <div style={{ padding: '10px 12px', borderTop: '1px solid var(--border)' }}>
            <textarea
              readOnly
              rows={18}
              value={praEmailBody}
              style={{ width: '100%', padding: '10px 12px', borderRadius: 6, border: '1px solid var(--border)', fontSize: 11, fontFamily: 'ui-monospace, monospace', lineHeight: 1.6, resize: 'vertical', background: 'rgba(0,0,0,0.02)', color: 'var(--text)', boxSizing: 'border-box' }}
            />
          </div>
        )}
      </div>

      {/* Notes */}
      <div style={{ marginTop: 14 }}>
        <label style={{ fontSize: 10, fontWeight: 600, color: 'var(--text-muted)' }}>Internal Notes</label>
        <textarea value={formNote} onChange={e => setFormNote(e.target.value)} rows={2} placeholder="Optional notes..."
          style={{ width: '100%', padding: '6px 10px', borderRadius: 6, border: '1px solid var(--border)', fontSize: 12, resize: 'vertical', fontFamily: 'inherit', marginTop: 4, boxSizing: 'border-box' }} />
      </div>

      {/* Submit — auto-opens Outlook Web with pre-alert email */}
      <div style={{ marginTop: 16, display: 'flex', justifyContent: 'flex-end' }}>
        <button
          disabled={
            !paField('dest_agent').trim() ||
            !paField('dest_agent_email').includes('@')
          }
          onClick={() => handleModalSubmit()}
          style={{
            padding: '8px 22px', borderRadius: 8, border: 'none', fontWeight: 700, fontSize: 12,
            background: '#7c3aed', color: '#fff', cursor: 'pointer',
            opacity: (!paField('dest_agent').trim() || !paField('dest_agent_email').includes('@')) ? 0.4 : 1,
          }}>
          <Mail size={12} style={{ marginRight: 4 }} /> Send Pre-Alert
        </button>
      </div>
    </div>
  )
})() : selectedItem.actionKind === 'release-booking' && actionModal ? (() => {
  const rbkg = actionModal.sourceData.booking as Booking
  const ro = rbkg.release_order_fields
  const roRow = (label: string, value: string | undefined) =>
    value ? (
      <div key={label} style={{ display: 'grid', gridTemplateColumns: '150px 1fr', borderBottom: '1px solid rgba(124,58,237,0.12)' }}>
        <div style={{ padding: '6px 12px', background: 'rgba(124,58,237,0.06)', fontSize: 10, fontWeight: 700, textTransform: 'uppercase' as const, letterSpacing: 0.4, color: '#7c3aed', display: 'flex', alignItems: 'center', borderRight: '1px solid rgba(124,58,237,0.12)' }}>{label}</div>
        <div style={{ padding: '6px 12px', fontSize: 12, color: 'var(--text)' }}>{value}</div>
      </div>
    ) : null
  const switchMethod = (m: 'email' | 'whatsapp') => {
    setSendMethod(m)
    setReleaseDraft(mkReleaseOrderDraft(rbkg, m))
    setWaConfirmed(false)
    setEmailConfirmed(false)
  }
  const canSend = sendMethod === 'email'
    ? customerContactEmail.includes('@') && releaseDraft.trim() && emailConfirmed
    : waConfirmed && releaseDraft.trim()

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>

      {/* ═══════ PHASE 1: REVIEW RELEASE ORDER ═══════ */}
      {releasePhase === 'review' && (
        <>
          {/* Header */}
          <div style={{ padding: '10px 14px', background: '#7c3aed', borderRadius: 8, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <FileText size={14} style={{ color: '#fff' }} />
              <span style={{ fontSize: 13, fontWeight: 600, color: '#fff', letterSpacing: 0.5 }}>RELEASE ORDER — REVIEW</span>
            </div>
            <span style={{ fontSize: 10, fontWeight: 600, color: 'rgba(255,255,255,0.7)', textTransform: 'uppercase' as const, letterSpacing: 0.5 }}>Step 1 of 2</span>
          </div>

          {/* Booking summary */}
          <div style={{ padding: '10px 14px', background: 'rgba(124,58,237,0.04)', border: '1px solid rgba(124,58,237,0.15)', borderRadius: 8, fontSize: 12 }}>
            <strong>{rbkg.customer_name}</strong> — {rbkg.origin} → {rbkg.destination}
            <div style={{ color: 'var(--text-muted)', marginTop: 2 }}>
              {rbkg.quantity}x {rbkg.container_type} · {rbkg.shipping_line || 'No liner'} · {rbkg.vessel_name || 'No vessel'} / {rbkg.voyage_number || '—'}
            </div>
          </div>

          {/* Release Order details */}
          {ro ? (
            <div style={{ border: '1px solid rgba(124,58,237,0.25)', borderRadius: 8, overflow: 'hidden' }}>
              {/* RO header */}
              <div style={{ padding: '8px 12px', background: 'rgba(124,58,237,0.08)', borderBottom: '1px solid rgba(124,58,237,0.15)', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <span style={{ fontSize: 11, fontWeight: 700, color: '#7c3aed', textTransform: 'uppercase' as const, letterSpacing: 0.5 }}>Release Order Details</span>
                <span style={{ fontSize: 11, fontWeight: 600, color: '#7c3aed', fontFamily: 'monospace' }}>{ro.reference_nbr}</span>
              </div>

              {/* Liner Reference section */}
              <div style={{ padding: '6px 12px', background: 'rgba(124,58,237,0.03)', fontSize: 10, fontWeight: 700, textTransform: 'uppercase' as const, letterSpacing: 0.5, color: '#94a3b8', borderBottom: '1px solid rgba(124,58,237,0.08)' }}>Liner Reference</div>
              {roRow('Reference No.',  ro.reference_nbr)}
              {roRow('Pick Up Date',   ro.pickup_empty_date)}
              {roRow('Valid Until',    ro.validity_expiration_date)}

              {/* Depot section */}
              <div style={{ padding: '6px 12px', background: 'rgba(124,58,237,0.03)', fontSize: 10, fontWeight: 700, textTransform: 'uppercase' as const, letterSpacing: 0.5, color: '#94a3b8', borderBottom: '1px solid rgba(124,58,237,0.08)' }}>Pick Up Depot</div>
              {roRow('Depot Name',     ro.pickup_depot)}
              {roRow('Depot Address',  ro.pickup_depot_address)}

              {/* Routing section */}
              <div style={{ padding: '6px 12px', background: 'rgba(124,58,237,0.03)', fontSize: 10, fontWeight: 700, textTransform: 'uppercase' as const, letterSpacing: 0.5, color: '#94a3b8', borderBottom: '1px solid rgba(124,58,237,0.08)' }}>Routing & Schedule</div>
              {roRow('Booking Client', rbkg.customer_name)}
              {roRow('Port of Loading', rbkg.origin)}
              {ro.next_port_of_discharge ? roRow('Next Port', ro.next_port_of_discharge) : null}
              {roRow('Port of Discharge', rbkg.destination)}
              {roRow('Vessel',         rbkg.vessel_name)}
              {roRow('Voyage',         rbkg.voyage_number)}
              {roRow('Cut-Off',        ro.cut_off_date)}
              {roRow('ETD',            ro.etd)}
              {roRow('ETA',            ro.eta)}

              {/* Cargo section */}
              <div style={{ padding: '6px 12px', background: 'rgba(124,58,237,0.03)', fontSize: 10, fontWeight: 700, textTransform: 'uppercase' as const, letterSpacing: 0.5, color: '#94a3b8', borderBottom: '1px solid rgba(124,58,237,0.08)' }}>Cargo & Container</div>
              {roRow('Container',      `${rbkg.quantity}x ${rbkg.container_type}`)}
              {roRow('Cargo',          ro.cargo_description)}
              {roRow('Weight',         ro.cargo_weight ? `${ro.cargo_weight} kg` : undefined)}
              {ro.transport_mode ? roRow('Transport Mode', ro.transport_mode) : null}
              {ro.transport_carrier ? roRow('Transport Carrier', ro.transport_carrier) : null}
            </div>
          ) : (
            <div style={{ padding: '20px 14px', background: 'rgba(239,68,68,0.04)', border: '1px solid rgba(239,68,68,0.2)', borderRadius: 8, textAlign: 'center' as const }}>
              <div style={{ fontSize: 13, fontWeight: 600, color: '#dc2626', marginBottom: 4 }}>No Release Order Attached</div>
              <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Procurement has not yet attached a release order to this booking.</div>
            </div>
          )}

          {/* Action buttons */}
          <div style={{ display: 'flex', gap: 10, paddingTop: 4 }}>
            <button type="button"
              disabled={!ro}
              style={{
                flex: 1, padding: '10px 16px', border: '1px solid #7c3aed', borderRadius: 8,
                background: '#7c3aed', color: '#fff', fontWeight: 600, fontSize: 13,
                cursor: !ro ? 'not-allowed' : 'pointer',
                opacity: !ro ? 0.4 : 1,
                display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6,
              }}
              onClick={() => setReleasePhase('send')}
            >
              <Send size={12} /> Proceed to Release
            </button>
          </div>
        </>
      )}

      {/* ═══════ PHASE 2: SEND TO CUSTOMER ═══════ */}
      {releasePhase === 'send' && (
        <>
          {/* Header */}
          <div style={{ padding: '10px 14px', background: '#7c3aed', borderRadius: 8, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <Send size={14} style={{ color: '#fff' }} />
              <span style={{ fontSize: 13, fontWeight: 600, color: '#fff', letterSpacing: 0.5 }}>RELEASE TO CUSTOMER</span>
            </div>
            <span style={{ fontSize: 10, fontWeight: 600, color: 'rgba(255,255,255,0.7)', textTransform: 'uppercase' as const, letterSpacing: 0.5 }}>Step 2 of 2</span>
          </div>

          {/* Back to review link */}
          <button type="button" onClick={() => setReleasePhase('review')}
            style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 11, color: '#7c3aed', background: 'none', border: 'none', cursor: 'pointer', padding: 0, fontWeight: 600 }}>
            ← Back to Release Order Review
          </button>

          {/* Compact RO reference */}
          {ro && (
            <div style={{ padding: '8px 12px', background: 'rgba(124,58,237,0.06)', border: '1px solid rgba(124,58,237,0.15)', borderRadius: 8, fontSize: 11, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span><strong style={{ color: '#7c3aed' }}>R/O:</strong> {ro.reference_nbr} · {rbkg.customer_name}</span>
              <span style={{ color: 'var(--text-muted)' }}>{rbkg.origin} → {rbkg.destination}</span>
            </div>
          )}

          {/* Send method */}
          <div>
            <div style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase' as const, letterSpacing: 0.4, color: 'var(--text-muted)', marginBottom: 8 }}>Send via</div>
            <div style={{ display: 'flex', gap: 8 }}>
              <button
                className={`db-btn ${sendMethod === 'email' ? 'primary' : ''}`}
                style={sendMethod !== 'email' ? { background: 'var(--bg-card)', border: '1px solid var(--border)', color: 'var(--text-secondary)' } : {}}
                onClick={() => switchMethod('email')}
              >
                <Mail size={13} style={{ marginRight: 4 }} /> Email
              </button>
              <button
                className={`db-btn ${sendMethod === 'whatsapp' ? 'primary' : ''}`}
                style={sendMethod === 'whatsapp' ? { background: '#25d366', borderColor: '#25d366' } : { background: 'var(--bg-card)', border: '1px solid var(--border)', color: 'var(--text-secondary)' }}
                onClick={() => switchMethod('whatsapp')}
              >
                <MessageCircle size={13} style={{ marginRight: 4 }} /> WhatsApp
              </button>
            </div>
          </div>

          {/* Contact input */}
          {sendMethod === 'email' && (
            <div>
              <label className="lt-label">Customer Email <span style={{ color: '#dc2626' }}>*</span></label>
              <input className="lt-input" style={{ width: '100%' }} type="email"
                value={customerContactEmail} onChange={e => setCustomerContactEmail(e.target.value)}
                placeholder="customer@example.com" />
            </div>
          )}
          {sendMethod === 'whatsapp' && (
            <div>
              <label className="lt-label">Customer WhatsApp Number</label>
              <input className="lt-input" style={{ width: '100%' }}
                value={customerContactPhone} onChange={e => setCustomerContactPhone(e.target.value)}
                placeholder="+94 7X XXX XXXX" />
            </div>
          )}

          {/* Open in Outlook + confirmation (email) */}
          {sendMethod === 'email' && customerContactEmail.includes('@') && (
            <>
              <button className="db-btn" type="button"
                onClick={() => openMailto(customerContactEmail, `Release Order — ${rbkg.id} — ${rbkg.customer_name}`, releaseDraft)}
                style={{ background: '#0078d4', borderColor: '#0078d4', color: '#fff', width: '100%' }}>
                <Mail size={13} style={{ marginRight: 6 }} /> Open in Outlook
              </button>
              <div style={{ padding: '10px 14px', background: 'rgba(0,120,212,0.06)', border: '1px solid rgba(0,120,212,0.2)', borderRadius: 8 }}>
                <label style={{ display: 'flex', alignItems: 'flex-start', gap: 8, cursor: 'pointer', fontSize: 12, color: 'var(--text-secondary)' }}>
                  <input type="checkbox" checked={emailConfirmed} onChange={e => setEmailConfirmed(e.target.checked)} style={{ marginTop: 2 }} />
                  <span>
                    I confirm that I have sent this release order to the customer via email.
                    <span style={{ display: 'block', fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>
                      Click "Open in Outlook" above, send the email, then check this box.
                    </span>
                  </span>
                </label>
              </div>
            </>
          )}

          {/* Draft message — collapsible */}
          <div style={{ border: '1px solid var(--border)', borderRadius: 8, overflow: 'hidden' }}>
            <button type="button" onClick={() => setDraftCollapsed(c => !c)}
              style={{ width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '8px 12px', background: 'var(--bg-card)', border: 'none', cursor: 'pointer' }}>
              <span style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase' as const, letterSpacing: 0.4, color: sendMethod === 'whatsapp' ? '#25d366' : 'var(--text-muted)' }}>
                {sendMethod === 'email' ? 'Email Draft' : 'WhatsApp Message'}
              </span>
              <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                {!draftCollapsed && (
                  <button type="button"
                    style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 11, background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)', padding: '2px 6px', borderRadius: 4 }}
                    onClick={e => { e.stopPropagation(); navigator.clipboard.writeText(releaseDraft) }}
                    title="Copy to clipboard">
                    <Copy size={12} /> Copy
                  </button>
                )}
                <ChevronDown size={13} style={{ color: 'var(--text-muted)', transform: draftCollapsed ? 'rotate(-90deg)' : 'rotate(0deg)', transition: 'transform 0.15s' }} />
              </span>
            </button>
            {!draftCollapsed && (
              <div style={{ padding: '10px 12px', borderTop: '1px solid var(--border)' }}>
                <textarea
                  className="lt-input"
                  rows={sendMethod === 'email' ? 14 : 12}
                  style={{ width: '100%', resize: 'vertical' as const, fontFamily: sendMethod === 'email' ? 'ui-monospace, monospace' : 'inherit', fontSize: 11.5, lineHeight: 1.6 }}
                  value={releaseDraft}
                  onChange={e => setReleaseDraft(e.target.value)}
                />
              </div>
            )}
          </div>

          {/* WhatsApp manual confirm */}
          {sendMethod === 'whatsapp' && (
            <div style={{ padding: '10px 14px', background: 'rgba(37,211,102,0.06)', border: '1px solid rgba(37,211,102,0.2)', borderRadius: 8 }}>
              <label style={{ display: 'flex', alignItems: 'flex-start', gap: 8, cursor: 'pointer', fontSize: 12, color: 'var(--text-secondary)' }}>
                <input type="checkbox" checked={waConfirmed} onChange={e => setWaConfirmed(e.target.checked)} style={{ marginTop: 2 }} />
                <span>
                  I confirm I have sent the release order to the customer via WhatsApp.
                  <span style={{ display: 'block', fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>Copy the message above and paste it into WhatsApp, then check this box.</span>
                </span>
              </label>
            </div>
          )}

          {/* Optional notes */}
          <div>
            <label className="lt-label">Internal Note (optional)</label>
            <input className="lt-input" style={{ width: '100%' }} value={formNote}
              onChange={e => setFormNote(e.target.value)}
              placeholder="Collection instructions, remarks, etc." />
          </div>

          {/* Submit */}
          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <button
              className="db-btn primary"
              disabled={!canSend}
              style={
                !canSend ? { opacity: 0.4, cursor: 'not-allowed' } :
                sendMethod === 'whatsapp' ? { background: '#25d366', borderColor: '#25d366' } : {}
              }
              onClick={handleModalSubmit}
            >
              {sendMethod === 'email'
                ? <><Mail size={12} style={{ marginRight: 6 }} /> Send Release Order via Email</>
                : <><MessageCircle size={12} style={{ marginRight: 6 }} /> Confirm WhatsApp Sent</>
              }
            </button>
          </div>
        </>
      )}
    </div>
  )
})() : selectedItem.actionKind === 'attach-release-order' ? (() => {
  const roBkg = selectedItem.sourceData.booking as Booking
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 0 }}>
      {/* Header */}
      <div style={{ padding: '8px 14px', background: '#7c3aed', borderRadius: '8px 8px 0 0', marginBottom: 1, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <span style={{ fontSize: 12, fontWeight: 600, color: '#fff', letterSpacing: 0.5 }}>RELEASE ORDER</span>
        <span style={{ fontSize: 11, color: 'rgba(255,255,255,0.75)' }}>Attach & send to CS</span>
      </div>
      {/* Booking summary — read-only */}
      <div style={{ border: '1px solid var(--border)', borderRadius: '0 0 8px 8px', overflow: 'hidden', marginBottom: 16 }}>
        {[
          { label: 'Customer',   value: roBkg.customer_name },
          { label: 'Carrier',    value: roBkg.shipping_line || '—' },
          { label: 'Container',  value: `${roBkg.quantity}x ${roBkg.container_type}` },
          { label: 'Vessel',     value: roBkg.vessel_name || '—' },
          { label: 'Voyage',     value: roBkg.voyage_number || '—' },
          { label: 'Route',      value: `${roBkg.origin} → ${roBkg.destination}` },
        ].map(({ label, value }) => (
          <div key={label} style={{ display: 'grid', gridTemplateColumns: '100px 1fr', borderBottom: '1px solid var(--border)' }}>
            <div style={{ padding: '7px 12px', background: 'var(--bg-card)', borderRight: '1px solid var(--border)', fontSize: 11, fontWeight: 600, color: 'var(--text-secondary)', display: 'flex', alignItems: 'center' }}>{label}</div>
            <div style={{ padding: '7px 12px', fontSize: 12, color: 'var(--text)' }}>{value}</div>
          </div>
        ))}
      </div>
      {/* Release Order Fields — structured form matching liner release order format */}
      <div style={{ marginBottom: 14 }}>
        <div style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase' as const, letterSpacing: 0.4, color: '#7c3aed', marginBottom: 10 }}>Release Order Details</div>

        {/* Liner Reference */}
        <div style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase' as const, letterSpacing: 0.5, color: 'var(--text-muted)', marginBottom: 6 }}>Liner Reference</div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 8, marginBottom: 12 }}>
          <div>
            <label className="lt-label">Reference Nbr</label>
            <input className="lt-input" style={{ width: '100%' }} value={roFields.reference_nbr}
              onChange={e => setRoFields(f => ({ ...f, reference_nbr: e.target.value }))}
              placeholder="e.g. EBKG16474591" />
          </div>
          <div>
            <label className="lt-label">Pick Up Empty Date</label>
            <input type="date" className="lt-input" style={{ width: '100%' }} value={roFields.pickup_empty_date}
              onChange={e => setRoFields(f => ({ ...f, pickup_empty_date: e.target.value }))} />
          </div>
          <div>
            <label className="lt-label">Validity Expiration</label>
            <input type="date" className="lt-input" style={{ width: '100%' }} value={roFields.validity_expiration_date}
              onChange={e => setRoFields(f => ({ ...f, validity_expiration_date: e.target.value }))} />
          </div>
        </div>

        {/* Pick Up Depot */}
        <div style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase' as const, letterSpacing: 0.5, color: 'var(--text-muted)', marginBottom: 6 }}>Pick Up Depot</div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 2fr', gap: 8, marginBottom: 12 }}>
          <div>
            <label className="lt-label">Depot Name</label>
            <input className="lt-input" style={{ width: '100%' }} value={roFields.pickup_depot}
              onChange={e => setRoFields(f => ({ ...f, pickup_depot: e.target.value }))}
              placeholder="e.g. Spectra Integrated Logistics" />
          </div>
          <div>
            <label className="lt-label">Depot Address</label>
            <input className="lt-input" style={{ width: '100%' }} value={roFields.pickup_depot_address}
              onChange={e => setRoFields(f => ({ ...f, pickup_depot_address: e.target.value }))}
              placeholder="Full address" />
          </div>
        </div>

        {/* Cargo */}
        <div style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase' as const, letterSpacing: 0.5, color: 'var(--text-muted)', marginBottom: 6 }}>Cargo</div>
        <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: 8, marginBottom: 12 }}>
          <div>
            <label className="lt-label">Cargo Description</label>
            <input className="lt-input" style={{ width: '100%' }} value={roFields.cargo_description}
              onChange={e => setRoFields(f => ({ ...f, cargo_description: e.target.value }))}
              placeholder="e.g. Coconut Milk" />
          </div>
          <div>
            <label className="lt-label">Cargo Weight (kg)</label>
            <input className="lt-input" style={{ width: '100%' }} value={roFields.cargo_weight}
              onChange={e => setRoFields(f => ({ ...f, cargo_weight: e.target.value }))}
              placeholder="e.g. 16,000" />
          </div>
        </div>

        {/* Schedule */}
        <div style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase' as const, letterSpacing: 0.5, color: 'var(--text-muted)', marginBottom: 6 }}>Vessel Schedule</div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 8, marginBottom: 12 }}>
          <div>
            <label className="lt-label">Cut-Off Date</label>
            <input type="date" className="lt-input" style={{ width: '100%' }} value={roFields.cut_off_date}
              onChange={e => setRoFields(f => ({ ...f, cut_off_date: e.target.value }))} />
          </div>
          <div>
            <label className="lt-label">ETD</label>
            <input type="date" className="lt-input" style={{ width: '100%' }} value={roFields.etd}
              onChange={e => setRoFields(f => ({ ...f, etd: e.target.value }))} />
          </div>
          <div>
            <label className="lt-label">ETA (Destination)</label>
            <input type="date" className="lt-input" style={{ width: '100%' }} value={roFields.eta}
              onChange={e => setRoFields(f => ({ ...f, eta: e.target.value }))} />
          </div>
        </div>

        {/* Optional */}
        <div>
          <label className="lt-label">Next Port of Discharge (if transshipment)</label>
          <input className="lt-input" style={{ width: '100%' }} value={roFields.next_port_of_discharge ?? ''}
            onChange={e => setRoFields(f => ({ ...f, next_port_of_discharge: e.target.value }))}
            placeholder="Optional — leave blank for direct service" />
        </div>
      </div>

      {/* Notes */}
      <div style={{ marginBottom: 16 }}>
        <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 6 }}>Notes for CS (optional)</div>
        <textarea className="lt-input" rows={2} style={{ width: '100%', resize: 'vertical' as const, fontSize: 13 }}
          value={formNote} onChange={e => setFormNote(e.target.value)}
          placeholder="Any instructions or remarks for the CS team…" />
      </div>
      {/* Submit */}
      <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
        <button className="db-btn primary"
          style={{ background: '#7c3aed', borderColor: '#7c3aed' }}
          disabled={!roFields.reference_nbr.trim()}
          onClick={handleModalSubmit}>
          <Send size={12} style={{ marginRight: 6 }} /> Send Release Order to CS
        </button>
      </div>
    </div>
  )
})() : selectedItem.actionKind === 'confirm-liner-booking' && actionModal ? (() => {
  const { booking: cbBkg } = actionModal.sourceData
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 0 }}>
      {/* Tabs */}
      <div style={{ display: 'flex', gap: 0, marginBottom: 16, borderBottom: '2px solid var(--border)' }}>
        {([['manual', 'Manual Booking'], ['inttra', 'INTTRA Booking']] as const).map(([key, label]) => (
          <button key={key} onClick={() => setProcBookingTab(key)}
            style={{
              padding: '10px 20px', border: 'none', cursor: 'pointer', fontSize: 12, fontWeight: 700,
              background: 'transparent',
              color: procBookingTab === key ? '#16a34a' : 'var(--text-muted)',
              borderBottom: procBookingTab === key ? '2px solid #16a34a' : '2px solid transparent',
              marginBottom: -2,
            }}>
            {label}
          </button>
        ))}
      </div>

      {procBookingTab === 'manual' ? (
        <>
          {/* Form header */}
          <div style={{ padding: '8px 14px', background: '#16a34a', borderRadius: '8px 8px 0 0', marginBottom: 1, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span style={{ fontSize: 12, fontWeight: 600, color: '#fff', letterSpacing: 0.5 }}>LINER BOOKING CONFIRMATION</span>
            <span style={{ fontSize: 11, color: 'rgba(255,255,255,0.75)' }}>RA# {cbBkg.voyage_number || '—'}</span>
          </div>
          {/* Booking summary — read-only */}
          <div style={{ border: '1px solid var(--border)', borderRadius: '0 0 8px 8px', overflow: 'hidden', marginBottom: 16 }}>
            {[
              { label: 'Customer', value: cbBkg.customer_name },
              { label: 'Carrier', value: cbBkg.shipping_line || '—' },
              { label: 'Container', value: `${cbBkg.quantity}x ${cbBkg.container_type}` },
              { label: 'RA Number', value: cbBkg.voyage_number || 'Not assigned' },
              { label: 'Vessel', value: cbBkg.vessel_name || '—' },
              { label: 'Route', value: `${cbBkg.origin} → ${cbBkg.destination}` },
            ].map(({ label, value }) => (
              <div key={label} style={{ display: 'grid', gridTemplateColumns: '120px 1fr', borderBottom: '1px solid var(--border)' }}>
                <div style={{ padding: '8px 12px', background: 'var(--bg-card)', borderRight: '1px solid var(--border)', fontSize: 11, fontWeight: 600, color: 'var(--text-secondary)', display: 'flex', alignItems: 'center' }}>{label}</div>
                <div style={{ padding: '8px 12px', fontSize: 12, color: 'var(--text)', fontWeight: label === 'RA Number' ? 700 : 400 }}>{value}</div>
              </div>
            ))}
          </div>
          {/* Booked? toggle */}
          <div style={{ marginBottom: 14 }}>
            <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--text)', marginBottom: 10 }}>Was the liner booking confirmed?</div>
            <div style={{ display: 'flex', gap: 10 }}>
              {(['yes', 'no'] as const).map(v => (
                <button key={v} onClick={() => setLinerBooked(v)}
                  style={{ flex: 1, padding: '10px 0', borderRadius: 8, border: `2px solid ${linerBooked === v ? (v === 'yes' ? '#16a34a' : '#dc2626') : 'var(--border)'}`,
                    background: linerBooked === v ? (v === 'yes' ? 'rgba(22,163,74,0.08)' : 'rgba(220,38,38,0.06)') : '#fff',
                    color: linerBooked === v ? (v === 'yes' ? '#16a34a' : '#dc2626') : 'var(--text-secondary)',
                    fontWeight: 700, fontSize: 13, cursor: 'pointer' }}>
                  {v === 'yes' ? '✓ Yes, booked' : '✗ No, couldn\'t book'}
                </button>
              ))}
            </div>
          </div>
          {/* Reason — shown only when No */}
          {linerBooked === 'no' && (
            <div style={{ marginBottom: 14 }}>
              <div style={{ fontSize: 12, fontWeight: 600, color: '#dc2626', marginBottom: 6 }}>Reason (required)</div>
              <textarea className="lt-input" rows={3} style={{ width: '100%', resize: 'vertical' as const, fontSize: 13 }}
                value={formNote} onChange={e => setFormNote(e.target.value)}
                placeholder="Explain why the booking couldn't be made…" />
            </div>
          )}
          {/* Submit */}
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 4 }}>
            <button className="db-btn primary"
              disabled={!linerBooked || (linerBooked === 'no' && !formNote.trim())}
              style={{ background: linerBooked === 'no' ? '#dc2626' : '#16a34a', borderColor: linerBooked === 'no' ? '#dc2626' : '#16a34a',
                opacity: (!linerBooked || (linerBooked === 'no' && !formNote.trim())) ? 0.5 : 1 }}
              onClick={handleModalSubmit}>
              {linerBooked === 'no' ? 'Revert to Pending Liner' : 'Confirm Liner Booking'}
            </button>
          </div>
        </>
      ) : (
        <div style={{ padding: '12px 14px', display: 'flex', flexDirection: 'column', gap: 14 }}>
          {/* Error banner — structured parsing of backend errors */}
          {inttraError && (() => {
            const parsed = parseBackendErrors(inttraError)
            if (parsed && parsed.length > 0) {
              const errs = parsed.filter(i => i.severity === 'error')
              const warns = parsed.filter(i => i.severity === 'warning')
              return (
                <>
                  {errs.length > 0 && (
                    <div style={{ padding: '10px 12px', background: 'rgba(220,38,38,0.06)', border: '1px solid rgba(220,38,38,0.2)', borderRadius: 8, fontSize: 12, color: '#dc2626' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 700, marginBottom: 6 }}>
                        <AlertTriangle size={14} /> Booking validation failed ({errs.length} error{errs.length > 1 ? 's' : ''})
                      </div>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 3, marginLeft: 20 }}>
                        {errs.map((e, i) => (
                          <div key={i} style={{ display: 'flex', gap: 6, alignItems: 'baseline', fontSize: 11, lineHeight: 1.4 }}>
                            <span style={{ color: '#ef4444' }}>•</span>
                            <span>
                              {e.field && <span style={{ fontFamily: 'monospace', fontSize: 10, background: 'rgba(220,38,38,0.08)', padding: '1px 4px', borderRadius: 3, marginRight: 4 }}>{backendFieldToFormKey(e.field) ?? e.field}</span>}
                              {e.message}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                  {warns.length > 0 && (
                    <div style={{ padding: '10px 12px', background: 'rgba(234,179,8,0.06)', border: '1px solid rgba(234,179,8,0.15)', borderRadius: 8, fontSize: 12, color: '#a16207' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 700, marginBottom: 6 }}>
                        <AlertTriangle size={14} /> {warns.length} warning{warns.length > 1 ? 's' : ''}
                      </div>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 3, marginLeft: 20 }}>
                        {warns.map((w, i) => (
                          <div key={i} style={{ display: 'flex', gap: 6, alignItems: 'baseline', fontSize: 11, lineHeight: 1.4 }}>
                            <span style={{ color: '#ca8a04' }}>•</span>
                            <span>
                              {w.field && <span style={{ fontFamily: 'monospace', fontSize: 10, background: 'rgba(234,179,8,0.08)', padding: '1px 4px', borderRadius: 3, marginRight: 4 }}>{backendFieldToFormKey(w.field) ?? w.field}</span>}
                              {w.message}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </>
              )
            }
            // Fallback: plain string display
            return (
              <div style={{ padding: '10px 12px', background: 'rgba(220,38,38,0.06)', border: '1px solid rgba(220,38,38,0.2)', borderRadius: 8, fontSize: 12, color: '#dc2626' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 700, marginBottom: inttraError.includes('\n') ? 6 : 0 }}>
                  <AlertTriangle size={14} /> {inttraError.includes('\n') ? 'Booking validation failed' : inttraError}
                </div>
                {inttraError.includes('\n') && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 3, marginLeft: 20 }}>
                    {inttraError.split('\n').map((line, i) => (
                      <div key={i} style={{ display: 'flex', gap: 6, alignItems: 'baseline', fontSize: 11, lineHeight: 1.4 }}>
                        <span style={{ color: '#ef4444' }}>•</span>
                        <span>{line}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )
          })()}

          {/* ── Contact ── */}
          <div>
            <div style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', color: '#64748b', marginBottom: 8 }}>Transaction Contact</div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
              <div>
                <label style={{ fontSize: 11, fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 3, display: 'block' }}>Name *</label>
                <input className="lt-input" style={{ width: '100%', fontSize: 12 }} value={inttraField('contactName')} onChange={e => setInttraField('contactName', e.target.value)} />
              </div>
              <div>
                <label style={{ fontSize: 11, fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 3, display: 'block' }}>Contact Type *</label>
                <select className="lt-input" style={{ width: '100%', fontSize: 12 }} value={inttraField('contactType')} onChange={e => setInttraField('contactType', e.target.value)}>
                  <option value="InformationContact">Information Contact</option>
                  <option value="NotificationContact">Notification Contact</option>
                  <option value="ConfirmedWith">Confirmed With</option>
                  <option value="EquipmentContact">Equipment Contact</option>
                  <option value="EmergencyDangerousGoodsContact">Emergency DG Contact</option>
                </select>
              </div>
              <div>
                <label style={{ fontSize: 11, fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 3, display: 'block' }}>Email *</label>
                <input className="lt-input" type="email" style={{ width: '100%', fontSize: 12 }} value={inttraField('contactEmail')} onChange={e => setInttraField('contactEmail', e.target.value)} placeholder="email@example.com" />
              </div>
              <div>
                <label style={{ fontSize: 11, fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 3, display: 'block' }}>Phone</label>
                <input className="lt-input" style={{ width: '100%', fontSize: 12 }} value={inttraField('contactPhone')} onChange={e => setInttraField('contactPhone', e.target.value)} placeholder="+94 11 234 5678" />
              </div>
            </div>
            <div style={{ fontSize: 10, color: 'var(--text-muted)', marginTop: 4 }}>At least one of email or phone is required</div>
          </div>

          {/* ── Shipment ── */}
          <div>
            <div style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', color: '#64748b', marginBottom: 8 }}>Shipment</div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
              <div>
                <label style={{ fontSize: 11, fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 3, display: 'block' }}>Move Type *</label>
                <select className="lt-input" style={{ width: '100%', fontSize: 12 }} value={inttraField('moveType')} onChange={e => {
                  const mt = e.target.value; setInttraField('moveType', mt)
                  const h = EXPECTED_HAULAGE[mt]; if (h) { const ec = parseInt(inttraField('eqCount')) || 0; for (let i = 0; i < ec; i++) setInttraField(`eq_${i}_haulage`, h) }
                }}>
                  <option value="PortToPort">Port to Port</option>
                  <option value="DoorToDoor">Door to Door</option>
                  <option value="PortToDoor">Port to Door</option>
                  <option value="DoorToPort">Door to Port</option>
                </select>
              </div>
              <div>
                <label style={{ fontSize: 11, fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 3, display: 'block' }}>Service Type</label>
                <select className="lt-input" style={{ width: '100%', fontSize: 12 }} value={inttraField('serviceType')} onChange={e => setInttraField('serviceType', e.target.value)}>
                  <option value="FCL">FCL</option>
                  <option value="LCL">LCL</option>
                </select>
              </div>
              <div>
                <label style={{ fontSize: 11, fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 3, display: 'block' }}>Shipment ID</label>
                <input className="lt-input" style={{ width: '100%', fontSize: 12 }} value={inttraField('shipmentId')} onChange={e => setInttraField('shipmentId', e.target.value)} placeholder="Optional (max 35)" />
              </div>
              <div>
                <label style={{ fontSize: 11, fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 3, display: 'block' }}>Incoterm</label>
                <select className="lt-input" style={{ width: '100%', fontSize: 12 }} value={inttraField('incoterm')} onChange={e => {
                  const inc = e.target.value; setInttraField('incoterm', inc)
                  if (inc && INCOTERM_TERMS[inc]) {
                    const pCount = parseInt(inttraField('partyCount')) || 0
                    for (let p = 0; p < pCount; p++) {
                      const cCount = parseInt(inttraField(`party_${p}_chargeCount`)) || 0
                      for (let c = 0; c < cCount; c++) {
                        const ct = inttraField(`party_${p}_charge_${c}_type`)
                        const suggested = incotermPaymentTerm(inc, ct)
                        if (suggested) setInttraField(`party_${p}_charge_${c}_term`, suggested)
                      }
                    }
                  }
                }}>
                  <option value="">— None —</option>
                  {Object.keys(INCOTERM_TERMS).map(k => <option key={k} value={k}>{k}</option>)}
                </select>
              </div>
            </div>
            {/* Cargo indicators row */}
            <div style={{ display: 'flex', gap: 16, marginTop: 10, flexWrap: 'wrap' }}>
              {([
                { key: 'cargoHazardous', label: 'Hazardous' },
                { key: 'cargoControlledEnvironment', label: 'Controlled Environment' },
                { key: 'cargoEnvironmentalPollutant', label: 'Environmental Pollutant' },
                { key: 'cargoOutOfGauge', label: 'Out of Gauge' },
              ] as const).map(({ key, label }) => (
                <label key={key} style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 11, color: 'var(--text-secondary)', cursor: 'pointer' }}>
                  <input type="checkbox" checked={inttraField(key) === 'true'} onChange={e => setInttraField(key, e.target.checked ? 'true' : 'false')} />
                  {label}
                </label>
              ))}
            </div>
          </div>

          {/* ── Locations ── */}
          <div>
            <div style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', color: '#64748b', marginBottom: 8 }}>Locations</div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
              <div>
                <label style={{ fontSize: 11, fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 3, display: 'block' }}>Place of Receipt *</label>
                <input className="lt-input" style={{ width: '100%', fontSize: 12 }} value={inttraField('placeOfReceipt')} onChange={e => setInttraField('placeOfReceipt', e.target.value.toUpperCase())} placeholder="e.g. LKCMB" />
                {inttraField('receiptIdentifierType') === 'UNLOC' && inttraField('placeOfReceipt') && !UNLOC_RE.test(inttraField('placeOfReceipt')) && (
                  <div style={{ fontSize: 10, color: '#dc2626', marginTop: 2 }}>Must be 5-char UN/LOCODE (e.g. LKCMB)</div>
                )}
              </div>
              <div>
                <label style={{ fontSize: 11, fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 3, display: 'block' }}>Receipt Identifier Type *</label>
                <select className="lt-input" style={{ width: '100%', fontSize: 12 }} value={inttraField('receiptIdentifierType')} onChange={e => setInttraField('receiptIdentifierType', e.target.value)}>
                  <option value="UNLOC">UNLOC</option>
                  <option value="PartnerAlias">Partner Alias</option>
                </select>
              </div>
              <div>
                <label style={{ fontSize: 11, fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 3, display: 'block' }}>Place of Delivery *</label>
                <input className="lt-input" style={{ width: '100%', fontSize: 12 }} value={inttraField('placeOfDelivery')} onChange={e => setInttraField('placeOfDelivery', e.target.value.toUpperCase())} placeholder="e.g. NLRTM" />
                {inttraField('deliveryIdentifierType') === 'UNLOC' && inttraField('placeOfDelivery') && !UNLOC_RE.test(inttraField('placeOfDelivery')) && (
                  <div style={{ fontSize: 10, color: '#dc2626', marginTop: 2 }}>Must be 5-char UN/LOCODE (e.g. NLRTM)</div>
                )}
              </div>
              <div>
                <label style={{ fontSize: 11, fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 3, display: 'block' }}>Delivery Identifier Type *</label>
                <select className="lt-input" style={{ width: '100%', fontSize: 12 }} value={inttraField('deliveryIdentifierType')} onChange={e => setInttraField('deliveryIdentifierType', e.target.value)}>
                  <option value="UNLOC">UNLOC</option>
                  <option value="PartnerAlias">Partner Alias</option>
                </select>
              </div>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 8, marginTop: 8 }}>
              <div>
                <label style={{ fontSize: 11, fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 3, display: 'block' }}>Location Date Type</label>
                <select className="lt-input" style={{ width: '100%', fontSize: 12 }} value={inttraField('locationDateType')} onChange={e => setInttraField('locationDateType', e.target.value)}>
                  <option value="EarliestDepartureDate">Earliest Departure</option>
                  <option value="LatestDeliveryDate">Latest Delivery</option>
                  <option value="EstimatedDepartureDate">Estimated Departure</option>
                  <option value="EstimatedArrivalDate">Estimated Arrival</option>
                  <option value="BLReleaseDate">B/L Release</option>
                  <option value="AMSFilingDueDate">AMS Filing Due</option>
                  <option value="ClosingDate">Closing Date</option>
                </select>
              </div>
              <div>
                <label style={{ fontSize: 11, fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 3, display: 'block' }}>Date Value</label>
                <input className="lt-input" type="date" style={{ width: '100%', fontSize: 12 }} value={inttraField('earliestDepartureDate')} onChange={e => setInttraField('earliestDepartureDate', e.target.value)} />
              </div>
              <div>
                <label style={{ fontSize: 11, fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 3, display: 'block' }}>Date Format</label>
                <select className="lt-input" style={{ width: '100%', fontSize: 12 }} value={inttraField('locationDateFormat')} onChange={e => setInttraField('locationDateFormat', e.target.value)}>
                  <option value="CCYYMMDDHHMM">CCYYMMDDHHMM</option>
                  <option value="CCYYMMDD">CCYYMMDD</option>
                  <option value="CCYYMMDDHHMMSS">CCYYMMDDHHMMSS</option>
                  <option value="YYMMDDHHMM">YYMMDDHHMM</option>
                </select>
              </div>
            </div>
            <div style={{ fontSize: 10, color: 'var(--text-muted)', marginTop: 4 }}>Either a location date (e.g. EarliestDepartureDate) or vessel + voyage is required</div>
          </div>

          {/* ── Transport Legs (dynamic list) ── */}
          {(() => {
            const lc = parseInt(inttraField('legCount')) || 0
            const fl = { fontSize: 11, fontWeight: 600 as const, color: 'var(--text-secondary)', marginBottom: 3, display: 'block' as const }
            const modes = ['MaritimeTransport','RailTransport','RoadTransport','InlandWaterTransport','Rail_WaterTransport','Rail_RoadTransport','Road_WaterTransport']
            const means = ['OceanVessel','ContainerShip','BulkCarrier','FeederVessel','Ship','Rail','Road','RailOrRoad','Barge','Truck','Other','NotSpecified']
            const addLeg = () => { setInttraField('legCount', String(lc + 1)); setInttraField(`leg_${lc}_stage`, 'MainCarriage'); setInttraField(`leg_${lc}_scac`, ''); setInttraField(`leg_${lc}_vessel`, ''); setInttraField(`leg_${lc}_voyage`, ''); setInttraField(`leg_${lc}_mode`, 'MaritimeTransport'); setInttraField(`leg_${lc}_means`, 'OceanVessel'); setInttraField(`leg_${lc}_startLoc`, ''); setInttraField(`leg_${lc}_endLoc`, '') }
            const removeLeg = (idx: number) => { for (let i = idx; i < lc - 1; i++) { for (const k of ['stage','scac','vessel','voyage','mode','means','startLoc','endLoc']) setInttraField(`leg_${i}_${k}`, inttraField(`leg_${i+1}_${k}`)) } setInttraField('legCount', String(lc - 1)) }
            return (
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                  <div style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', color: '#64748b' }}>Transport Legs ({lc})</div>
                  <button type="button" onClick={addLeg} style={{ fontSize: 11, color: '#0891b2', background: 'none', border: 'none', cursor: 'pointer', fontWeight: 600 }}>+ Add Leg</button>
                </div>
                {Array.from({ length: lc }, (_, i) => (
                  <div key={i} style={{ border: '1px solid var(--border)', borderRadius: 6, padding: 10, marginBottom: 8, background: 'rgba(0,0,0,0.01)' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                      <span style={{ fontSize: 11, fontWeight: 700, color: '#64748b' }}>Leg {i + 1} — {inttraField(`leg_${i}_stage`)}</span>
                      <button type="button" onClick={() => removeLeg(i)} style={{ fontSize: 10, color: '#dc2626', background: 'none', border: 'none', cursor: 'pointer' }}>Remove</button>
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
                      <div><label style={fl}>Stage *</label><select className="lt-input" style={{ width: '100%', fontSize: 11 }} value={inttraField(`leg_${i}_stage`)} onChange={e => setInttraField(`leg_${i}_stage`, e.target.value)}><option value="MainCarriage">Main Carriage</option><option value="PreCarriage">Pre-Carriage</option><option value="OnCarriage">On-Carriage</option></select></div>
                      <div><label style={fl}>Carrier SCAC</label><input className="lt-input" style={{ width: '100%', fontSize: 11 }} maxLength={4} value={inttraField(`leg_${i}_scac`)} onChange={e => setInttraField(`leg_${i}_scac`, e.target.value)} /></div>
                      <div><label style={fl}>Vessel Name</label><input className="lt-input" style={{ width: '100%', fontSize: 11 }} maxLength={35} value={inttraField(`leg_${i}_vessel`)} onChange={e => setInttraField(`leg_${i}_vessel`, e.target.value)} /></div>
                      <div><label style={fl}>Voyage Number</label><input className="lt-input" style={{ width: '100%', fontSize: 11 }} maxLength={17} value={inttraField(`leg_${i}_voyage`)} onChange={e => setInttraField(`leg_${i}_voyage`, e.target.value)} /></div>
                      <div><label style={fl}>Mode</label><select className="lt-input" style={{ width: '100%', fontSize: 11 }} value={inttraField(`leg_${i}_mode`)} onChange={e => setInttraField(`leg_${i}_mode`, e.target.value)}>{modes.map(m => <option key={m} value={m}>{m}</option>)}</select></div>
                      <div><label style={fl}>Means</label><select className="lt-input" style={{ width: '100%', fontSize: 11 }} value={inttraField(`leg_${i}_means`)} onChange={e => setInttraField(`leg_${i}_means`, e.target.value)}>{means.map(m => <option key={m} value={m}>{m}</option>)}</select></div>
                      <div><label style={fl}>Load Port</label><PortCombobox value={inttraField(`leg_${i}_startLoc`) || inttraField('placeOfReceipt')} onChange={v => setInttraField(`leg_${i}_startLoc`, v)} placeholder="POL (default: Place of Receipt)" style={{ width: '100%', fontSize: 10 }} /></div>
                      <div><label style={fl}>Discharge Port</label><PortCombobox value={inttraField(`leg_${i}_endLoc`) || inttraField('placeOfDelivery')} onChange={v => setInttraField(`leg_${i}_endLoc`, v)} placeholder="POD (default: Place of Delivery)" style={{ width: '100%', fontSize: 10 }} /></div>
                    </div>
                  </div>
                ))}
              </div>
            )
          })()}

          {/* ── Parties (dynamic list) ── */}
          {(() => {
            const pc = parseInt(inttraField('partyCount')) || 0
            const fl = { fontSize: 11, fontWeight: 600 as const, color: 'var(--text-secondary)', marginBottom: 3, display: 'block' as const }
            const roles = ['Carrier','Booker','Shipper','Forwarder','Consignee','ContractParty','MainNotifyParty','FirstAdditionalNotifyParty','SecondAdditionalNotifyParty','MessageRecipient','BookingOffice','ShipFrom','ShipTo','CustomsBroker']
            const chTypes = ['OceanFreight','Additional','DestinationHaulage','DestinationTerminalHandling','OriginTerminalHandling','OriginHaulage']
            const pmTerms = ['Prepaid','Collect','PayableElsewhere']
            const addParty = () => { setInttraField('partyCount', String(pc + 1)); setInttraField(`party_${pc}_role`, ''); setInttraField(`party_${pc}_name`, ''); setInttraField(`party_${pc}_inttraId`, ''); setInttraField(`party_${pc}_alias`, ''); setInttraField(`party_${pc}_address`, ''); setInttraField(`party_${pc}_city`, ''); setInttraField(`party_${pc}_country`, ''); setInttraField(`party_${pc}_chargeCount`, '0') }
            const removeParty = (idx: number) => { for (let i = idx; i < pc - 1; i++) { for (const k of ['role','name','inttraId','alias','address','city','country','chargeCount']) setInttraField(`party_${i}_${k}`, inttraField(`party_${i+1}_${k}`)); const cc = parseInt(inttraField(`party_${i+1}_chargeCount`)) || 0; for (let c = 0; c < cc; c++) { setInttraField(`party_${i}_charge_${c}_type`, inttraField(`party_${i+1}_charge_${c}_type`)); setInttraField(`party_${i}_charge_${c}_term`, inttraField(`party_${i+1}_charge_${c}_term`)) } } setInttraField('partyCount', String(pc - 1)) }
            const addCharge = (pi: number) => { const cc = parseInt(inttraField(`party_${pi}_chargeCount`)) || 0; setInttraField(`party_${pi}_chargeCount`, String(cc + 1)); setInttraField(`party_${pi}_charge_${cc}_type`, 'OceanFreight'); setInttraField(`party_${pi}_charge_${cc}_term`, 'Prepaid'); setInttraField(`party_${pi}_charge_${cc}_locOverride`, '') }
            const removeCharge = (pi: number, ci: number) => { const cc = parseInt(inttraField(`party_${pi}_chargeCount`)) || 0; for (let c = ci; c < cc - 1; c++) { setInttraField(`party_${pi}_charge_${c}_type`, inttraField(`party_${pi}_charge_${c+1}_type`)); setInttraField(`party_${pi}_charge_${c}_term`, inttraField(`party_${pi}_charge_${c+1}_term`)); setInttraField(`party_${pi}_charge_${c}_locOverride`, inttraField(`party_${pi}_charge_${c+1}_locOverride`)) } setInttraField(`party_${pi}_chargeCount`, String(cc - 1)) }
            return (
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                  <div style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', color: '#64748b' }}>Parties ({pc})</div>
                  <button type="button" onClick={addParty} style={{ fontSize: 11, color: '#0891b2', background: 'none', border: 'none', cursor: 'pointer', fontWeight: 600 }}>+ Add Party</button>
                </div>
                <div style={{ fontSize: 10, color: 'var(--text-muted)', marginBottom: 8 }}>Requires Carrier + Booker. At least one Shipper or Forwarder must have an INTTRA Company ID or Alias.</div>
                {Array.from({ length: pc }, (_, i) => {
                  const cc = parseInt(inttraField(`party_${i}_chargeCount`)) || 0
                  return (
                    <div key={i} style={{ border: '1px solid var(--border)', borderRadius: 6, padding: 10, marginBottom: 8, background: 'rgba(0,0,0,0.01)' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                        <span style={{ fontSize: 11, fontWeight: 700, color: '#64748b' }}>{inttraField(`party_${i}_role`) || `Party ${i + 1}`}</span>
                        <button type="button" onClick={() => removeParty(i)} style={{ fontSize: 10, color: '#dc2626', background: 'none', border: 'none', cursor: 'pointer' }}>Remove</button>
                      </div>
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
                        <div>
                          <label style={fl}>Role *</label>
                          <select className="lt-input" style={{ width: '100%', fontSize: 11 }} value={inttraField(`party_${i}_role`)} onChange={e => {
                            const role = e.target.value
                            setInttraField(`party_${i}_role`, role)
                            if (role === 'Forwarder' || role === 'Booker') {
                              setInttraField(`party_${i}_name`, INTTRA_CLS_COMPANY.name)
                              setInttraField(`party_${i}_inttraId`, INTTRA_CLS_COMPANY.companyId)
                            }
                          }}>
                            <option value="">— Select —</option>
                            {roles.map(r => <option key={r} value={r}>{r}</option>)}
                          </select>
                        </div>
                        <div>
                          <label style={fl}>Name *</label>
                          {inttraField(`party_${i}_role`) === 'Carrier' ? (
                            <select aria-label="Carrier" className="lt-input" style={{ width: '100%', fontSize: 11 }}
                              value={inttraField(`party_${i}_name`)}
                              onChange={e => {
                                const carrier = linerList.find(liner => liner.name === e.target.value)
                                const scac = carrier?.scac?.trim().toUpperCase() ?? ''
                                setInttraField(`party_${i}_name`, carrier?.name ?? '')
                                setInttraField(`party_${i}_alias`, scac)
                                const legs = Number(inttraField('legCount'))
                                for (let leg = 0; leg < legs; leg++) {
                                  if (inttraField(`leg_${leg}_stage`) === 'MainCarriage') {
                                    setInttraField(`leg_${leg}_scac`, scac)
                                    break
                                  }
                                }
                              }}>
                              <option value="">Select carrier</option>
                              {linerList.map(liner => <option key={liner.lin_id} value={liner.name}>{linerDisplay(liner)}</option>)}
                            </select>
                          ) : (
                            <input className="lt-input" style={{ width: '100%', fontSize: 11 }} value={inttraField(`party_${i}_name`)} onChange={e => setInttraField(`party_${i}_name`, e.target.value)} />
                          )}
                        </div>
                        <div>
                          <label style={fl}>INTTRA Company ID</label>
                          <input className="lt-input" style={{ width: '100%', fontSize: 11 }} value={inttraField(`party_${i}_inttraId`)} onChange={e => setInttraField(`party_${i}_inttraId`, e.target.value)} placeholder="ID" />
                        </div>
                        <div>
                          <label style={fl}>Alias</label>
                          <input className="lt-input" style={{ width: '100%', fontSize: 11 }} value={inttraField(`party_${i}_alias`)} onChange={e => setInttraField(`party_${i}_alias`, e.target.value)} />
                        </div>
                        <div>
                          <label style={fl}>Address</label>
                          <input className="lt-input" style={{ width: '100%', fontSize: 11 }} value={inttraField(`party_${i}_address`)} onChange={e => setInttraField(`party_${i}_address`, e.target.value)} />
                        </div>
                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 60px', gap: 4 }}>
                          <div><label style={fl}>City</label><input className="lt-input" style={{ width: '100%', fontSize: 11 }} value={inttraField(`party_${i}_city`)} onChange={e => setInttraField(`party_${i}_city`, e.target.value)} /></div>
                          <div><label style={fl}>Ctry</label><input className="lt-input" style={{ width: '100%', fontSize: 11 }} maxLength={2} value={inttraField(`party_${i}_country`)} onChange={e => setInttraField(`party_${i}_country`, e.target.value)} /></div>
                        </div>
                      </div>
                      {/* Charges sub-list */}
                      <div style={{ marginTop: 6, borderTop: '1px solid var(--border)', paddingTop: 6 }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                          <span style={{ fontSize: 10, fontWeight: 600, color: '#94a3b8' }}>Charges ({cc})</span>
                          <button type="button" onClick={() => addCharge(i)} style={{ fontSize: 10, color: '#0891b2', background: 'none', border: 'none', cursor: 'pointer' }}>+ Add Charge</button>
                        </div>
                        {Array.from({ length: cc }, (_, c) => {
                          const cType = inttraField(`party_${i}_charge_${c}_type`)
                          const cTerm = inttraField(`party_${i}_charge_${c}_term`)
                          const payLoc = expectedPaymentUnloc(cType, cTerm, routeFromForm(inttraField))
                          return (
                            <div key={c} style={{ display: 'flex', gap: 4, alignItems: 'center', marginTop: 4 }}>
                              <select className="lt-input" style={{ flex: 1, fontSize: 10 }} value={cType} onChange={e => setInttraField(`party_${i}_charge_${c}_type`, e.target.value)}>
                                {chTypes.map(ct => <option key={ct} value={ct}>{ct}</option>)}
                              </select>
                              <select className="lt-input" style={{ flex: 1, fontSize: 10 }} value={cTerm} onChange={e => setInttraField(`party_${i}_charge_${c}_term`, e.target.value)}>
                                {pmTerms.map(pt => <option key={pt} value={pt}>{pt}</option>)}
                              </select>
                              <PortCombobox value={inttraField(`party_${i}_charge_${c}_locOverride`) || payLoc || ''} onChange={v => setInttraField(`party_${i}_charge_${c}_locOverride`, v)} placeholder={payLoc ? `Auto: ${payLoc}` : 'Location'} style={{ width: 90, fontSize: 10 }} />
                              <button type="button" onClick={() => removeCharge(i, c)} style={{ fontSize: 12, color: '#dc2626', background: 'none', border: 'none', cursor: 'pointer', lineHeight: 1 }}>×</button>
                            </div>
                          )
                        })}
                      </div>
                    </div>
                  )
                })}
              </div>
            )
          })()}

          {/* ── References (dynamic list) ── */}
          {(() => {
            const rc = parseInt(inttraField('refCount')) || 0
            const refTypes = ['ContractNumber','FreightTariffNumber','BookingNumber','BillOfLadingNumber','ShipperReferenceNumber','ConsigneeReferenceNumber','FreightForwarderRefNumber','PurchaseOrderNumber','ExportLicenseNumber','ContractPartyReferenceNumber','OutboundBookingAgentRefNumber','ContractLineItemNumber','InvoiceNumber','ShipmentID','INTTRAReferenceNumber','VehicleIdentificationNumber','CanadianCargoControlNumber','UniqueConsignmentNumber','ConsigneeOrderNumber','ExportersReferenceNumber','GovtAssignedIdentifier','InternalTransactionNumber']
            const addRef = () => { setInttraField('refCount', String(rc + 1)); setInttraField(`ref_${rc}_type`, 'ContractNumber'); setInttraField(`ref_${rc}_value`, '') }
            const removeRef = (idx: number) => { for (let i = idx; i < rc - 1; i++) { setInttraField(`ref_${i}_type`, inttraField(`ref_${i+1}_type`)); setInttraField(`ref_${i}_value`, inttraField(`ref_${i+1}_value`)) } setInttraField('refCount', String(rc - 1)) }
            return (
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                  <div style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', color: '#64748b' }}>References ({rc})</div>
                  <button type="button" onClick={addRef} style={{ fontSize: 11, color: '#0891b2', background: 'none', border: 'none', cursor: 'pointer', fontWeight: 600 }}>+ Add Reference</button>
                </div>
                <div style={{ fontSize: 10, color: 'var(--text-muted)', marginBottom: 8 }}>At least one ContractNumber or FreightTariffNumber is required.</div>
                {Array.from({ length: rc }, (_, i) => (
                  <div key={i} style={{ display: 'flex', gap: 4, alignItems: 'center', marginBottom: 4 }}>
                    <select className="lt-input" style={{ flex: 1, fontSize: 11 }} value={inttraField(`ref_${i}_type`)} onChange={e => setInttraField(`ref_${i}_type`, e.target.value)}>
                      {refTypes.map(rt => <option key={rt} value={rt}>{rt}</option>)}
                    </select>
                    <input className="lt-input" style={{ flex: 1, fontSize: 11 }} value={inttraField(`ref_${i}_value`)} onChange={e => setInttraField(`ref_${i}_value`, e.target.value)} placeholder="Value *" />
                    <button type="button" onClick={() => removeRef(i)} style={{ fontSize: 12, color: '#dc2626', background: 'none', border: 'none', cursor: 'pointer', lineHeight: 1 }}>×</button>
                  </div>
                ))}
              </div>
            )
          })()}

          {/* ── Package Details (dynamic list) ── */}
          {(() => {
            const pkc = parseInt(inttraField('pkgCount')) || 0
            const fl = { fontSize: 11, fontWeight: 600 as const, color: 'var(--text-secondary)', marginBottom: 3, display: 'block' as const }
            const addPkg = () => { setInttraField('pkgCount', String(pkc + 1)); setInttraField(`pkg_${pkc}_goodsDesc`, ''); setInttraField(`pkg_${pkc}_hsCode`, ''); setInttraField(`pkg_${pkc}_classType`, 'WCO'); setInttraField(`pkg_${pkc}_weight`, ''); setInttraField(`pkg_${pkc}_weightUnit`, 'KGM'); setInttraField(`pkg_${pkc}_volume`, ''); setInttraField(`pkg_${pkc}_volumeUnit`, 'MTQ'); setInttraField(`pkg_${pkc}_pkgCount`, ''); setInttraField(`pkg_${pkc}_pkgCode`, ''); setInttraField(`pkg_${pkc}_pkgDesc`, '') }
            const removePkg = (idx: number) => { for (let i = idx; i < pkc - 1; i++) { for (const k of ['goodsDesc','hsCode','classType','weight','weightUnit','volume','volumeUnit','pkgCount','pkgCode','pkgDesc']) setInttraField(`pkg_${i}_${k}`, inttraField(`pkg_${i+1}_${k}`)) } setInttraField('pkgCount', String(pkc - 1)) }
            return (
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                  <div style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', color: '#64748b' }}>Package Details ({pkc})</div>
                  <button type="button" onClick={addPkg} style={{ fontSize: 11, color: '#0891b2', background: 'none', border: 'none', cursor: 'pointer', fontWeight: 600 }}>+ Add Cargo Line</button>
                </div>
                {Array.from({ length: pkc }, (_, i) => (
                  <div key={i} style={{ border: '1px solid var(--border)', borderRadius: 6, padding: 10, marginBottom: 8, background: 'rgba(0,0,0,0.01)' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                      <span style={{ fontSize: 11, fontWeight: 700, color: '#64748b' }}>Line {i + 1}</span>
                      <button type="button" onClick={() => removePkg(i)} style={{ fontSize: 10, color: '#dc2626', background: 'none', border: 'none', cursor: 'pointer' }}>Remove</button>
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
                      <div style={{ gridColumn: '1 / -1' }}>
                        <label style={fl}>Goods Description *</label>
                        <input className="lt-input" style={{ width: '100%', fontSize: 11 }} value={inttraField(`pkg_${i}_goodsDesc`)} onChange={e => setInttraField(`pkg_${i}_goodsDesc`, e.target.value)} />
                      </div>
                      <div>
                        <label style={fl}>HS Code *</label>
                        <input className="lt-input" style={{ width: '100%', fontSize: 11 }} value={inttraField(`pkg_${i}_hsCode`)} onChange={e => setInttraField(`pkg_${i}_hsCode`, e.target.value)} placeholder="e.g. 6109.10" />
                      </div>
                      <div>
                        <label style={fl}>Classification Type *</label>
                        <select className="lt-input" style={{ width: '100%', fontSize: 11 }} value={inttraField(`pkg_${i}_classType`)} onChange={e => setInttraField(`pkg_${i}_classType`, e.target.value)}>
                          <option value="WCO">WCO (HS)</option>
                          <option value="SchedB">Schedule B</option>
                        </select>
                      </div>
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 70px', gap: 4 }}>
                        <div><label style={fl}>Gross Weight *</label><input className="lt-input" style={{ width: '100%', fontSize: 11 }} value={inttraField(`pkg_${i}_weight`)} onChange={e => setInttraField(`pkg_${i}_weight`, e.target.value)} placeholder="e.g. 15000" /></div>
                        <div><label style={fl}>Unit *</label><select className="lt-input" style={{ width: '100%', fontSize: 11 }} value={inttraField(`pkg_${i}_weightUnit`)} onChange={e => setInttraField(`pkg_${i}_weightUnit`, e.target.value)}><option value="KGM">KGM</option><option value="LBR">LBR</option></select></div>
                      </div>
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 70px', gap: 4 }}>
                        <div><label style={fl}>Volume</label><input className="lt-input" style={{ width: '100%', fontSize: 11 }} value={inttraField(`pkg_${i}_volume`)} onChange={e => setInttraField(`pkg_${i}_volume`, e.target.value)} /></div>
                        <div><label style={fl}>Unit</label><select className="lt-input" style={{ width: '100%', fontSize: 11 }} value={inttraField(`pkg_${i}_volumeUnit`)} onChange={e => setInttraField(`pkg_${i}_volumeUnit`, e.target.value)}><option value="MTQ">MTQ</option><option value="FTQ">FTQ</option><option value="GAL">GAL</option><option value="LTR">LTR</option></select></div>
                      </div>
                      <div><label style={fl}>Package Count</label><input className="lt-input" type="number" min="1" style={{ width: '100%', fontSize: 11 }} value={inttraField(`pkg_${i}_pkgCount`)} onChange={e => setInttraField(`pkg_${i}_pkgCount`, e.target.value)} /></div>
                      <div style={{ display: 'grid', gridTemplateColumns: '70px 1fr', gap: 4 }}>
                        <div><label style={fl}>Code</label><input className="lt-input" style={{ width: '100%', fontSize: 11 }} value={inttraField(`pkg_${i}_pkgCode`)} onChange={e => setInttraField(`pkg_${i}_pkgCode`, e.target.value)} placeholder="PK" /></div>
                        <div><label style={fl}>Pkg Description</label><input className="lt-input" style={{ width: '100%', fontSize: 11 }} value={inttraField(`pkg_${i}_pkgDesc`)} onChange={e => setInttraField(`pkg_${i}_pkgDesc`, e.target.value)} placeholder="e.g. CARTON" /></div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )
          })()}

          {/* ── Equipment (dynamic list) ── */}
          {(() => {
            const eqc = parseInt(inttraField('eqCount')) || 0
            const fl = { fontSize: 11, fontWeight: 600 as const, color: 'var(--text-secondary)', marginBottom: 3, display: 'block' as const }
            const isoOpts = [['22G1',"20' GP"],['42G1',"40' GP"],['45G1',"40' HC"],['22R1',"20' Reefer"],['42R1',"40' Reefer"],['22U1',"20' OT"],['42U1',"40' OT"],['22P1',"20' FR"],['42P1',"40' FR"]]
            const addEq = () => { setInttraField('eqCount', String(eqc + 1)); setInttraField(`eq_${eqc}_count`, '1'); setInttraField(`eq_${eqc}_sizeCode`, '22G1'); setInttraField(`eq_${eqc}_haulage`, 'CarrierCarrier'); setInttraField(`eq_${eqc}_supplier`, 'CarrierSupplied'); setInttraField(`eq_${eqc}_svcType`, ''); setInttraField(`eq_${eqc}_reeferTemp`, ''); setInttraField(`eq_${eqc}_reeferUnit`, 'CEL'); setInttraField(`eq_${eqc}_comments`, '') }
            const removeEq = (idx: number) => { for (let i = idx; i < eqc - 1; i++) { for (const k of ['count','sizeCode','haulage','supplier','svcType','reeferTemp','reeferUnit','comments']) setInttraField(`eq_${i}_${k}`, inttraField(`eq_${i+1}_${k}`)) } setInttraField('eqCount', String(eqc - 1)) }
            return (
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                  <div style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', color: '#64748b' }}>Equipment ({eqc})</div>
                  <button type="button" onClick={addEq} style={{ fontSize: 11, color: '#0891b2', background: 'none', border: 'none', cursor: 'pointer', fontWeight: 600 }}>+ Add Equipment</button>
                </div>
                {Array.from({ length: eqc }, (_, i) => (
                  <div key={i} style={{ border: '1px solid var(--border)', borderRadius: 6, padding: 10, marginBottom: 8, background: 'rgba(0,0,0,0.01)' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                      <span style={{ fontSize: 11, fontWeight: 700, color: '#64748b' }}>Equipment {i + 1} — {inttraField(`eq_${i}_count`)}× {inttraField(`eq_${i}_sizeCode`)}</span>
                      <button type="button" onClick={() => removeEq(i)} style={{ fontSize: 10, color: '#dc2626', background: 'none', border: 'none', cursor: 'pointer' }}>Remove</button>
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
                      <div><label style={fl}>Count *</label><input className="lt-input" type="number" min="1" style={{ width: '100%', fontSize: 11 }} value={inttraField(`eq_${i}_count`)} onChange={e => setInttraField(`eq_${i}_count`, e.target.value)} /></div>
                      <div><label style={fl}>ISO Size Code *</label><select className="lt-input" style={{ width: '100%', fontSize: 11 }} value={inttraField(`eq_${i}_sizeCode`)} onChange={e => setInttraField(`eq_${i}_sizeCode`, e.target.value)}>{isoOpts.map(([v,l]) => <option key={v} value={v}>{v} ({l})</option>)}</select></div>
                      <div><label style={fl}>Haulage *</label><select className="lt-input" style={{ width: '100%', fontSize: 11 }} value={inttraField(`eq_${i}_haulage`)} onChange={e => setInttraField(`eq_${i}_haulage`, e.target.value)}><option value="CarrierCarrier">Carrier/Carrier</option><option value="MerchantCarrier">Merchant/Carrier</option><option value="CarrierMerchant">Carrier/Merchant</option><option value="MerchantMerchant">Merchant/Merchant</option></select></div>
                      <div><label style={fl}>Supplier</label><select className="lt-input" style={{ width: '100%', fontSize: 11 }} value={inttraField(`eq_${i}_supplier`)} onChange={e => setInttraField(`eq_${i}_supplier`, e.target.value)}><option value="CarrierSupplied">Carrier Supplied</option><option value="ShipperSupplied">Shipper Supplied</option></select></div>
                      <div><label style={fl}>Service Type</label><select className="lt-input" style={{ width: '100%', fontSize: 11 }} value={inttraField(`eq_${i}_svcType`)} onChange={e => setInttraField(`eq_${i}_svcType`, e.target.value)}><option value="">— Auto —</option><option value="FCLFCL">FCL/FCL</option><option value="FCLLCL">FCL/LCL</option></select></div>
                      {/22R1|42R1/.test(inttraField(`eq_${i}_sizeCode`)) && (<>
                        <div><label style={fl}>Reefer Temp</label><input className="lt-input" style={{ width: '100%', fontSize: 11 }} maxLength={5} value={inttraField(`eq_${i}_reeferTemp`)} onChange={e => setInttraField(`eq_${i}_reeferTemp`, e.target.value)} placeholder="-18" /></div>
                        <div><label style={fl}>Temp Unit</label><select className="lt-input" style={{ width: '100%', fontSize: 11 }} value={inttraField(`eq_${i}_reeferUnit`)} onChange={e => setInttraField(`eq_${i}_reeferUnit`, e.target.value)}><option value="CEL">CEL</option><option value="FAH">FAH</option></select></div>
                      </>)}
                      <div style={{ gridColumn: '1 / -1' }}><label style={fl}>Comments</label><input className="lt-input" style={{ width: '100%', fontSize: 11 }} value={inttraField(`eq_${i}_comments`)} onChange={e => setInttraField(`eq_${i}_comments`, e.target.value)} /></div>
                    </div>
                  </div>
                ))}
              </div>
            )
          })()}

          {/* ── Flags ── */}
          <div>
            <label style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 11, color: 'var(--text-secondary)', cursor: 'pointer' }}>
              <input type="checkbox" checked={inttraField('perContainerReleaseFlag') === 'true'} onChange={e => setInttraField('perContainerReleaseFlag', e.target.checked ? 'true' : 'false')} />
              Per-container release flag
            </label>
          </div>

          {/* ── Other ── */}
          <div>
            <label style={{ fontSize: 11, fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 3, display: 'block' }}>General Comments</label>
            <textarea className="lt-input" rows={2} style={{ width: '100%', fontSize: 12, resize: 'vertical' }} value={inttraField('generalComments')} onChange={e => setInttraField('generalComments', e.target.value)} placeholder="Optional remarks..." />
            <label style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 11, color: 'var(--text-secondary)', cursor: 'pointer', marginTop: 8 }}>
              <input type="checkbox" checked={inttraField('notifyMe') === 'true'} onChange={e => setInttraField('notifyMe', e.target.checked ? 'true' : 'false')} />
              Notify me of booking updates
            </label>
          </div>

          {/* Submit button */}
          {(() => {
            // Validate dynamic lists
            const pc = parseInt(inttraField('partyCount')) || 0
            const hasCarrier = Array.from({ length: pc }, (_, i) => i).some(i => inttraField(`party_${i}_role`) === 'Carrier' && inttraField(`party_${i}_name`))
            const hasBooker = Array.from({ length: pc }, (_, i) => i).some(i => inttraField(`party_${i}_role`) === 'Booker' && inttraField(`party_${i}_name`))
            const hasInttraId = Array.from({ length: pc }, (_, i) => i).some(i => (inttraField(`party_${i}_role`) === 'Shipper' || inttraField(`party_${i}_role`) === 'Forwarder') && inttraField(`party_${i}_inttraId`))
            const rc = parseInt(inttraField('refCount')) || 0
            const hasRef = Array.from({ length: rc }, (_, i) => i).some(i => inttraField(`ref_${i}_type`) && inttraField(`ref_${i}_value`))
            const pkc = parseInt(inttraField('pkgCount')) || 0
            const hasPkg = pkc > 0 && inttraField('pkg_0_goodsDesc') && inttraField('pkg_0_hsCode') && inttraField('pkg_0_weight')
            const eqc = parseInt(inttraField('eqCount')) || 0
            const hasEq = eqc > 0 && inttraField('eq_0_count') && inttraField('eq_0_sizeCode') && inttraField('eq_0_haulage')
            const lc = parseInt(inttraField('legCount')) || 0
            const hasLeg = lc > 0 && inttraField('leg_0_scac')
            // Collect missing field names for user feedback
            const missing: string[] = []
            if (!inttraField('contactName')) missing.push('Contact Name')
            if (!(inttraField('contactEmail') || inttraField('contactPhone'))) missing.push('Contact Email or Phone')
            if (!inttraField('moveType')) missing.push('Move Type')
            if (!inttraField('placeOfReceipt')) missing.push('Place of Receipt')
            if (!inttraField('placeOfDelivery')) missing.push('Place of Delivery')
            if (!hasCarrier) missing.push('Carrier party')
            if (!hasBooker) missing.push('Booker party')
            if (!hasInttraId) missing.push('INTTRA Company ID on Shipper or Forwarder')
            if (!hasRef) missing.push('At least one Reference')
            if (!hasPkg) missing.push('Package Details (description, HS code, weight)')
            if (!hasEq) missing.push('Equipment (count, size, haulage)')
            if (!hasLeg) missing.push('Transport Leg (carrier SCAC)')
            const localIssues = computeAdvisories(inttraField)
            const backendIssues = backendValidation
              ? [...backendValidation.errors, ...backendValidation.warnings]
              : undefined
            const merged = mergeValidationIssues(localIssues, backendIssues)
            const errors = merged.filter(i => i.severity === 'error')
            const warnings = merged.filter(i => i.severity === 'warning')
            const hasBlockingErrors = errors.length > 0 || backendValidation?.can_submit === false
            const disabled = inttraLoading || missing.length > 0 || hasBlockingErrors
            return (
              <div style={{ marginTop: 4 }}>
                {/* Merged validation errors — BLOCKING */}
                {errors.length > 0 && (
                  <div style={{ fontSize: 11, color: '#dc2626', background: 'rgba(220,38,38,0.05)', border: '1px solid rgba(220,38,38,0.18)', borderRadius: 6, padding: '6px 10px', marginBottom: 8 }}>
                    <strong style={{ display: 'block', marginBottom: 3 }}>Validation Errors</strong>
                    {errors.map((e, idx) => (
                      <div key={idx} style={{ display: 'flex', gap: 4, alignItems: 'baseline' }}>
                        <span style={{ color: '#ef4444' }}>•</span>
                        <span>
                          {e.field && <span style={{ fontFamily: 'monospace', fontSize: 10, background: 'rgba(220,38,38,0.08)', padding: '1px 3px', borderRadius: 3, marginRight: 4 }}>{backendFieldToFormKey(e.field) ?? e.field}</span>}
                          {e.message}
                          {e.source !== 'LOCAL' && <span style={{ fontSize: 9, opacity: 0.6, marginLeft: 4 }}>[{e.source === 'PYDANTIC' ? 'Schema' : 'Backend'}]</span>}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
                {/* Merged warnings — NON-BLOCKING */}
                {warnings.length > 0 && (
                  <div style={{ fontSize: 11, color: '#a16207', background: 'rgba(234,179,8,0.05)', border: '1px solid rgba(234,179,8,0.15)', borderRadius: 6, padding: '6px 10px', marginBottom: 8 }}>
                    <strong style={{ display: 'block', marginBottom: 3 }}>Warnings</strong>
                    {warnings.map((w, idx) => (
                      <div key={idx} style={{ display: 'flex', gap: 4, alignItems: 'baseline' }}>
                        <span style={{ color: '#ca8a04' }}>•</span>
                        <span>
                          {w.field && <span style={{ fontFamily: 'monospace', fontSize: 10, background: 'rgba(234,179,8,0.08)', padding: '1px 3px', borderRadius: 3, marginRight: 4 }}>{backendFieldToFormKey(w.field) ?? w.field}</span>}
                          {w.message}
                          {w.source !== 'LOCAL' && <span style={{ fontSize: 9, opacity: 0.6, marginLeft: 4 }}>[{w.source === 'PYDANTIC' ? 'Schema' : 'Backend'}]</span>}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
                {missing.length > 0 && (
                  <div style={{ fontSize: 11, color: '#ca8a04', background: 'rgba(234,179,8,0.06)', border: '1px solid rgba(234,179,8,0.15)', borderRadius: 6, padding: '6px 10px', marginBottom: 8 }}>
                    <strong>Missing required fields:</strong> {missing.join(' · ')}
                  </div>
                )}
                {validationLoading && (
                  <div style={{ fontSize: 11, color: '#64748b', display: 'flex', alignItems: 'center', gap: 4, marginBottom: 8 }}>
                    <Loader2 size={12} className="animate-spin" /> Validating with backend...
                  </div>
                )}
                <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                  <button className="db-btn primary"
                    disabled={disabled}
                    style={{ background: '#0891b2', borderColor: '#0891b2', display: 'flex', alignItems: 'center', gap: 6, opacity: disabled ? 0.5 : 1 }}
                    onClick={onSubmitInttraBooking}>
                    {inttraLoading ? <><Loader2 size={14} className="animate-spin" /> Submitting...</> : <><Globe size={14} /> Submit INTTRA Booking</>}
                  </button>
                </div>
              </div>
            )
          })()}
        </div>
      )}
    </div>
  )
})() : selectedItem.actionKind === 'submit-si' && actionModal ? (() => {
  const siBkg = actionModal.sourceData.booking as Booking
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 0 }}>
      {/* Header */}
      <div style={{ padding: '8px 14px', background: '#0891b2', borderRadius: '8px 8px 0 0', marginBottom: 1 }}>
        <span style={{ fontSize: 12, fontWeight: 600, color: '#fff', letterSpacing: 0.5 }}>RECORD SHIPPING INSTRUCTIONS</span>
      </div>
      <div style={{ border: '1px solid var(--border)', borderRadius: '0 0 8px 8px', overflow: 'hidden' }}>
        {/* Booking summary */}
        <div style={{ padding: '10px 14px', background: 'rgba(8,145,178,0.04)', borderBottom: '1px solid var(--border)', fontSize: 12 }}>
          <strong>{siBkg.customer_name}</strong> — {siBkg.origin} → {siBkg.destination}
          <span style={{ color: 'var(--text-muted)', marginLeft: 8 }}>
            {siBkg.quantity}x {siBkg.container_type} · {siBkg.shipping_line || 'No liner'}
          </span>
        </div>

        {/* Cutoff dates */}
        {(siBkg.si_cutoff_date || siBkg.bl_cutoff_date || siBkg.vgm_cutoff_date) && (
          <div style={{ display: 'flex', gap: 0, borderBottom: '1px solid var(--border)' }}>
            {siBkg.si_cutoff_date && (
              <div style={{ flex: 1, padding: '6px 12px', background: 'rgba(8,145,178,0.04)', borderRight: '1px solid var(--border)', fontSize: 11 }}>
                <span style={{ color: 'var(--text-muted)' }}>SI Cutoff:</span> <strong>{siBkg.si_cutoff_date}</strong>
              </div>
            )}
            {siBkg.bl_cutoff_date && (
              <div style={{ flex: 1, padding: '6px 12px', background: 'rgba(217,119,6,0.04)', borderRight: '1px solid var(--border)', fontSize: 11 }}>
                <span style={{ color: 'var(--text-muted)' }}>BL Cutoff:</span> <strong>{siBkg.bl_cutoff_date}</strong>
              </div>
            )}
            {siBkg.vgm_cutoff_date && (
              <div style={{ flex: 1, padding: '6px 12px', background: 'rgba(168,85,247,0.04)', fontSize: 11 }}>
                <span style={{ color: 'var(--text-muted)' }}>VGM Cutoff:</span> <strong>{siBkg.vgm_cutoff_date}</strong>
              </div>
            )}
          </div>
        )}

        {/* Collapsible Release Order reference */}
        {siBkg.release_order_fields && (() => {
          const siRo = siBkg.release_order_fields!
          return (
            <div style={{ borderBottom: '1px solid var(--border)' }}>
              <button type="button" onClick={() => setRoRefCollapsed(!roRefCollapsed)}
                style={{ width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '8px 12px', background: 'rgba(124,58,237,0.06)', border: 'none', cursor: 'pointer', borderBottom: !roRefCollapsed ? '1px solid rgba(124,58,237,0.12)' : 'none' }}>
                <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <FileText size={12} style={{ color: '#7c3aed' }} />
                  <span style={{ fontSize: 11, fontWeight: 700, color: '#7c3aed', textTransform: 'uppercase' as const, letterSpacing: 0.4 }}>Release Order Reference</span>
                </span>
                <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <span style={{ fontSize: 10, color: 'var(--text-muted)', fontFamily: 'monospace' }}>{siRo.reference_nbr}</span>
                  <ChevronDown size={14} style={{ color: '#7c3aed', transform: roRefCollapsed ? 'rotate(-90deg)' : 'rotate(0deg)', transition: 'transform 0.2s' }} />
                </span>
              </button>
              {!roRefCollapsed && (
                <div style={{ fontSize: 11 }}>
                  {[
                    ['Reference No.', siRo.reference_nbr],
                    ['Pick Up Date', siRo.pickup_empty_date],
                    ['Valid Until', siRo.validity_expiration_date],
                    ['Depot', siRo.pickup_depot],
                    ['Depot Address', siRo.pickup_depot_address],
                    ['Vessel', siBkg.vessel_name],
                    ['Voyage', siBkg.voyage_number],
                    ['Cut-Off', siRo.cut_off_date],
                    ['ETD', siRo.etd],
                    ['ETA', siRo.eta],
                    ['Container', `${siBkg.quantity}x ${siBkg.container_type}`],
                    ['Cargo', siRo.cargo_description],
                    ['Weight', siRo.cargo_weight ? `${siRo.cargo_weight} kg` : undefined],
                  ].filter(([, v]) => v).map(([label, value]) => (
                    <div key={label} style={{ display: 'grid', gridTemplateColumns: '120px 1fr', borderBottom: '1px solid rgba(124,58,237,0.08)' }}>
                      <div style={{ padding: '4px 10px', background: 'rgba(124,58,237,0.04)', fontSize: 10, fontWeight: 600, color: '#7c3aed', display: 'flex', alignItems: 'center', borderRight: '1px solid rgba(124,58,237,0.08)' }}>{label}</div>
                      <div style={{ padding: '4px 10px', fontSize: 11, color: 'var(--text)' }}>{value}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )
        })()}

        {/* SI Document section */}
        <div style={{ padding: '10px 14px', borderBottom: '1px solid var(--border)' }}>
          <div style={{ fontSize: 11, fontWeight: 700, color: '#0891b2', marginBottom: 6 }}>SI DOCUMENT</div>
          <div style={{ display: 'flex', gap: 8, marginBottom: 8 }}>
            <button
              className={`db-btn ${siMode === 'paste' ? 'primary' : ''}`}
              style={siMode !== 'paste' ? { background: 'var(--bg-card)', border: '1px solid var(--border)', color: 'var(--text-secondary)', fontSize: 11 } : { fontSize: 11 }}
              onClick={() => setSiMode('paste')}
            >
              <ClipboardPaste size={12} style={{ marginRight: 4 }} /> Paste
            </button>
            <button
              className={`db-btn ${siMode === 'upload' ? 'primary' : ''}`}
              style={siMode !== 'upload' ? { background: 'var(--bg-card)', border: '1px solid var(--border)', color: 'var(--text-secondary)', fontSize: 11 } : { fontSize: 11 }}
              onClick={() => setSiMode('upload')}
            >
              <Paperclip size={12} style={{ marginRight: 4 }} /> Upload
            </button>
          </div>

          {siMode === 'paste' && (
            <textarea
              className="lt-input"
              style={{ width: '100%', minHeight: 90, fontFamily: 'monospace', fontSize: 11, lineHeight: 1.5, resize: 'vertical' }}
              value={siContent}
              onChange={e => setSiContent(e.target.value)}
              placeholder="Paste shipping instructions here..."
            />
          )}

          {siMode === 'upload' && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <label className="db-btn"
                style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 11, cursor: 'pointer', background: 'var(--bg-card)', border: '1px solid var(--border)', color: 'var(--text-secondary)' }}>
                <Paperclip size={12} />
                {siFileName ? 'Replace file' : 'Choose file'}
                <input type="file" accept=".pdf,.xlsx,.xls,.csv,.png,.jpg,.jpeg,.txt,.doc,.docx" style={{ display: 'none' }}
                  onChange={e => {
                    const file = e.target.files?.[0]
                    if (!file) return
                    setSiFileName(file.name)
                    const reader = new FileReader()
                    reader.onload = () => setSiContent(reader.result as string)
                    reader.readAsDataURL(file)
                    e.target.value = ''
                  }} />
              </label>
              {siFileName && (
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12 }}>
                  <FileText size={13} style={{ color: '#16a34a' }} />
                  <span style={{ fontWeight: 600 }}>{siFileName}</span>
                  <button style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 2, color: 'var(--text-muted)' }}
                    onClick={() => { setSiFileName(''); setSiContent('') }} title="Remove file"><X size={12} /></button>
                </div>
              )}
            </div>
          )}
        </div>

        {/* VGM Document section */}
        <div style={{ padding: '10px 14px', borderBottom: '1px solid var(--border)' }}>
          <div style={{ fontSize: 11, fontWeight: 700, color: '#7c3aed', marginBottom: 6 }}>VGM DOCUMENT <span style={{ fontWeight: 400, color: 'var(--text-muted)' }}>(optional)</span></div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <label className="db-btn"
              style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 11, cursor: 'pointer', background: 'var(--bg-card)', border: '1px solid var(--border)', color: 'var(--text-secondary)' }}>
              <Paperclip size={12} />
              {vgmCertFileName ? 'Replace file' : 'Upload VGM'}
              <input type="file" accept=".pdf,.xlsx,.xls,.csv,.png,.jpg,.jpeg,.doc,.docx" style={{ display: 'none' }}
                onChange={e => {
                  const f = e.target.files?.[0]
                  if (!f) return
                  setVgmCertFileName(f.name)
                  const r = new FileReader()
                  r.onload = () => setVgmCertContent(r.result as string)
                  r.readAsDataURL(f)
                  e.target.value = ''
                }} />
            </label>
            {vgmCertFileName && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12 }}>
                <FileText size={13} style={{ color: '#16a34a' }} />
                <span style={{ fontWeight: 600 }}>{vgmCertFileName}</span>
                <button style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 2, color: 'var(--text-muted)' }}
                  onClick={() => { setVgmCertFileName(''); setVgmCertContent('') }}><X size={12} /></button>
              </div>
            )}
          </div>
        </div>

        {/* Notes */}
        <div style={{ display: 'grid', gridTemplateColumns: '140px 1fr' }}>
          <div style={{ padding: '8px 12px', background: 'var(--bg-card)', borderRight: '1px solid var(--border)', fontSize: 11, fontWeight: 600, color: 'var(--text-secondary)', display: 'flex', alignItems: 'center' }}>Notes</div>
          <div style={{ padding: '4px 8px' }}>
            <input className="lt-input" style={{ width: '100%', border: 'none', background: 'transparent', padding: '4px 0' }}
              value={formNote} onChange={e => setFormNote(e.target.value)} placeholder="Any notes about the SI submission..." />
          </div>
        </div>
      </div>

      {/* Submit */}
      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 20 }}>
        <button className="db-btn primary"
          disabled={!siContent.trim() || inttraSiLoading}
          style={siContent.trim() ? { background: '#0891b2', borderColor: '#0891b2' } : { opacity: 0.4, cursor: 'not-allowed' }}
          onClick={handleModalSubmit}>
          <Globe size={12} /> Record SI{vgmCertFileName ? ' (VGM attached)' : ''}
        </button>
      </div>
    </div>
  )
})() : selectedItem.actionKind === 'generate-si' && actionModal ? (() => {
  const gsBkg = actionModal.sourceData.booking as Booking
  const gsInput = (label: string, key: string, opts?: { placeholder?: string; readOnly?: boolean; span2?: boolean; type?: string }) => (
    <div style={opts?.span2 ? { gridColumn: '1 / -1' } : {}}>
      <label className="lt-label">{label}</label>
      <input className="lt-input" style={{ width: '100%', ...(opts?.readOnly ? { background: 'rgba(0,0,0,0.03)' } : {}) }}
        type={opts?.type || 'text'}
        value={siField(key)} onChange={e => setSiField(key, e.target.value)}
        placeholder={opts?.placeholder || ''} readOnly={opts?.readOnly} />
    </div>
  )
  const gsTextarea = (label: string, key: string, placeholder?: string) => (
    <div style={{ gridColumn: '1 / -1' }}>
      <label className="lt-label">{label}</label>
      <textarea className="lt-input" rows={3} style={{ width: '100%', resize: 'vertical' as const, fontSize: 12 }}
        value={siField(key)} onChange={e => setSiField(key, e.target.value)}
        placeholder={placeholder || ''} />
    </div>
  )
  const gsSectionHeader = (title: string) => (
    <div style={{ padding: '6px 12px', background: 'rgba(8,145,178,0.08)', borderLeft: '3px solid #0891b2', borderRadius: '0 6px 6px 0', fontSize: 11, fontWeight: 700, textTransform: 'uppercase' as const, letterSpacing: '0.05em', color: '#0891b2', marginTop: 4 }}>{title}</div>
  )
  // Generate pre-filled email draft for NVOCC
  const generateEmailDraft = (): string => {
    const liner = siField('to_liner') || gsBkg.shipping_line || 'Liner'
    const lines = [
      `Subject: Shipping Instructions / Liner BL Instruction — ${siField('booking_ref')} — ${siField('pol')} → ${siField('pod')}`,
      '',
      `Dear ${liner},`,
      '',
      `Attn: ${siField('attn') || 'B/L Department'}`,
      '',
      `Please find below our Shipping Instructions for the above-referenced booking.`,
      '',
      '── BOOKING DETAILS ──────────────────────────',
      `Booking Ref:       ${siField('booking_ref')}`,
      siField('job_ref') ? `Job Ref:           ${siField('job_ref')}` : '',
      `BL Type:           ${siField('bl_type')}`,
      `Vessel / Voyage:   ${siField('vessel')} / ${siField('voyage')}`,
      `Delivery Type:     ${siField('delivery_type')}`,
      '',
      '── PARTIES ──────────────────────────────────',
      `Shipper:           ${siField('shipper_name')}`,
      siField('shipper_address') ? `                   ${siField('shipper_address').replace(/\n/g, '\n                   ')}` : '',
      `Consignee:         ${siField('consignee_name')}`,
      siField('consignee_address') ? `                   ${siField('consignee_address').replace(/\n/g, '\n                   ')}` : '',
      siField('notify_name') ? `Notify Party:      ${siField('notify_name')}` : '',
      '',
      '── ROUTING ──────────────────────────────────',
      `Place of Receipt:  ${siField('place_of_receipt')}`,
      `Port of Loading:   ${siField('pol')}`,
      `Port of Discharge: ${siField('pod')}`,
      siField('sob_date') ? `SOB Date:          ${siField('sob_date')}` : '',
      '',
      '── CONTAINER & CARGO ────────────────────────',
      `Container:         ${siField('container_no') || 'TBA'} (${siField('container_size')})`,
      siField('seal_no') ? `Seal No:           ${siField('seal_no')}` : '',
      `Description:       ${siField('description_of_goods')}`,
      `Weight:            ${siField('weight_kgs') || '—'} KGS`,
      siField('volume_m3') ? `Volume:            ${siField('volume_m3')} M3` : '',
      `Freight:           ${siField('freight')}`,
      `Total:             ${siField('total_containers')}`,
      '',
      'Please process the above instructions and issue the B/L accordingly.',
      '',
      'Thank you.',
      '',
      'Best regards,',
      `${activeEmployee.name || 'CS Team'}`,
      'Synergy Shipping & Logistics',
    ].filter(l => l !== '').join('\n')
    setSiEmailDraft(lines)
    setSiEmailShow(true)
    return lines
  }
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      {/* Header */}
      <div style={{ padding: '8px 14px', background: '#0891b2', borderRadius: 8, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <span style={{ fontSize: 12, fontWeight: 600, color: '#fff', letterSpacing: 0.5 }}>GENERATE SI</span>
        <span style={{ fontSize: 11, color: 'rgba(255,255,255,0.75)' }}>{gsBkg.customer_name}</span>
      </div>

      {/* Booking summary */}
      <div style={{ padding: '10px 14px', background: 'rgba(15,143,168,0.06)', border: '1px solid rgba(15,143,168,0.15)', borderRadius: 8, fontSize: 12 }}>
        <strong>{gsBkg.customer_name}</strong> — {gsBkg.origin} → {gsBkg.destination}
        <div style={{ color: 'var(--text-muted)', marginTop: 2 }}>
          {gsBkg.quantity}x {gsBkg.container_type} · {gsBkg.shipping_line || 'No liner'}
          {gsBkg.job_reference_number && <span style={{ marginLeft: 8 }}>· Job Ref: <strong>{gsBkg.job_reference_number}</strong></span>}
        </div>
      </div>

      {/* ══════ NON-NVOCC: Simple confirmation ══════ */}
      {!siIsNvocc && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div style={{ padding: '16px 18px', background: 'rgba(22,163,74,0.06)', border: '1px solid rgba(22,163,74,0.2)', borderRadius: 8 }}>
            <div style={{ fontSize: 13, fontWeight: 700, color: '#15803d', marginBottom: 8 }}>Confirm SI Submitted to Liner</div>
            <div style={{ fontSize: 12, color: 'var(--text-secondary)', lineHeight: 1.6 }}>
              For non-NVOCC shipments, the Shipping Instructions are submitted directly to the liner by the shipper or through the liner's portal.
              Please confirm that the SI has been submitted for this booking.
            </div>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            <div>
              <label className="lt-label">Shipping Line</label>
              <input className="lt-input" style={{ width: '100%', background: 'rgba(0,0,0,0.03)' }} value={gsBkg.shipping_line || ''} readOnly />
            </div>
            <div>
              <label className="lt-label">Booking Ref</label>
              <input className="lt-input" style={{ width: '100%', background: 'rgba(0,0,0,0.03)' }} value={gsBkg.id} readOnly />
            </div>
          </div>
          <div>
            <label className="lt-label">Notes (optional)</label>
            <input className="lt-input" style={{ width: '100%' }} value={formNote}
              onChange={e => setFormNote(e.target.value)} placeholder="e.g. SI submitted via INTTRA portal on..." />
          </div>
        </div>
      )}

      {/* ══════ NVOCC: Full SI Generation Form ══════ */}
      {siIsNvocc && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {/* ── HEADER INFO ── */}
          {gsSectionHeader('Addressed To')}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            {gsInput('To (Shipping Line)', 'to_liner', { placeholder: 'e.g. HAPAG LLOYD' })}
            {gsInput('Attn', 'attn', { placeholder: 'e.g. B/L DEPARTMENT' })}
            <div>
              <label className="lt-label">BL Type</label>
              <select className="lt-input" style={{ width: '100%' }} value={siField('bl_type')} onChange={e => setSiField('bl_type', e.target.value)}>
                <option value="ORIGINAL">ORIGINAL</option>
                <option value="SEAWAY BILL">SEAWAY BILL</option>
                <option value="TELEX RELEASE">TELEX RELEASE</option>
                <option value="EXPRESS RELEASE">EXPRESS RELEASE</option>
              </select>
            </div>
          </div>

          {/* ── REFERENCE ── */}
          {gsSectionHeader('Reference')}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            {gsInput('Booking Ref', 'booking_ref', { readOnly: true })}
            {gsInput('Job Ref', 'job_ref', { readOnly: true })}
          </div>

          {/* ── PARTIES ── */}
          {gsSectionHeader('Parties')}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: 10 }}>
            {gsInput('Shipper Name', 'shipper_name', { placeholder: 'Shipper company name' })}
            {gsTextarea('Shipper Address', 'shipper_address', 'Full shipper address...')}
            {gsInput('Consignee Name', 'consignee_name', { placeholder: 'Consignee company name' })}
            {gsTextarea('Consignee Address', 'consignee_address', 'Full consignee address...')}
            {gsInput('Notify Party Name', 'notify_name', { placeholder: 'Notify party name' })}
            {gsTextarea('Notify Party Address', 'notify_address', 'Notify party address...')}
          </div>

          {/* ── VESSEL & ROUTE ── */}
          {gsSectionHeader('Vessel & Route')}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            {gsInput('Vessel', 'vessel')}
            {gsInput('Voyage', 'voyage')}
            <div>
              <label className="lt-label">Delivery Type</label>
              <select className="lt-input" style={{ width: '100%' }} value={siField('delivery_type')} onChange={e => setSiField('delivery_type', e.target.value)}>
                <option value="CY/CY">CY/CY</option>
                <option value="CY/SD">CY/SD</option>
                <option value="SD/CY">SD/CY</option>
                <option value="SD/SD">SD/SD</option>
              </select>
            </div>
            {gsInput('Place of Receipt', 'place_of_receipt')}
            {gsInput('Port of Loading (POL)', 'pol')}
            {gsInput('Port of Discharge (POD)', 'pod')}
            {gsInput('SOB Date', 'sob_date', { type: 'date' })}
          </div>

          {/* ── CONTAINER DETAILS ── */}
          {gsSectionHeader('Container Details')}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            {gsInput('Container No', 'container_no', { placeholder: 'e.g. HLBU1234567' })}
            {gsInput('Seal No', 'seal_no', { placeholder: 'e.g. SL123456' })}
            {gsInput('Container Size/Type', 'container_size', { readOnly: true })}
          </div>

          {/* ── CARGO DETAILS ── */}
          {gsSectionHeader('Cargo Details')}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            {gsTextarea('Marks & Nos', 'marks_and_numbers', 'Marks and numbers...')}
            {gsTextarea('Description of Goods', 'description_of_goods', 'Commodity description...')}
            {gsInput('Weight (KGS)', 'weight_kgs', { placeholder: '0.00', type: 'number' })}
            {gsInput('Volume (M3)', 'volume_m3', { placeholder: '0.00', type: 'number' })}
          </div>

          {/* ── TERMS ── */}
          {gsSectionHeader('Terms')}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            <div>
              <label className="lt-label">Freight</label>
              <div style={{ display: 'flex', gap: 8, marginTop: 4 }}>
                {(['PREPAID', 'COLLECT'] as const).map(f => (
                  <button key={f}
                    className={`db-btn ${siField('freight') === f ? 'primary' : ''}`}
                    style={siField('freight') !== f ? { background: 'var(--bg-card)', border: '1px solid var(--border)', color: 'var(--text-secondary)' } : {}}
                    onClick={() => setSiField('freight', f)}>
                    {f}
                  </button>
                ))}
              </div>
            </div>
            {gsInput('Total Containers', 'total_containers', { readOnly: true })}
            <div>
              <label className="lt-label">Shipped on Board</label>
              <div style={{ display: 'flex', gap: 8, marginTop: 4 }}>
                {(['YES', 'NO'] as const).map(v => (
                  <button key={v}
                    className={`db-btn ${siField('shipped_on_board') === v ? 'primary' : ''}`}
                    style={siField('shipped_on_board') !== v ? { background: 'var(--bg-card)', border: '1px solid var(--border)', color: 'var(--text-secondary)' } : {}}
                    onClick={() => setSiField('shipped_on_board', v)}>
                    {v}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Notes */}
          <div>
            <label className="lt-label">Notes (optional)</label>
            <input className="lt-input" style={{ width: '100%' }} value={formNote}
              onChange={e => setFormNote(e.target.value)} placeholder="Internal notes..." />
          </div>

          {/* ── SEND TO LINER ── */}
          <div style={{ borderTop: '2px solid var(--border)', paddingTop: 14, marginTop: 4, display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div>
              <label className="lt-label">Liner Email Address <span style={{ color: '#dc2626' }}>*</span></label>
              <input className="lt-input" type="email" style={{ width: '100%', marginTop: 4 }}
                value={siLinerEmail} onChange={e => setSiLinerEmail(e.target.value)}
                placeholder="bl@hapag-lloyd.com" />
            </div>
            <button className="db-btn" type="button"
              disabled={!siLinerEmail.includes('@')}
              onClick={() => {
                const draft = siEmailDraft.trim() || generateEmailDraft()
                const lines = draft.split('\n')
                const subject = lines[0].replace(/^Subject:\s*/i, '').trim()
                const body = lines.slice(2).join('\n')
                openMailto(siLinerEmail, subject, body)
              }}
              style={siLinerEmail.includes('@')
                ? { background: '#0078d4', borderColor: '#0078d4', color: '#fff', width: '100%' }
                : { opacity: 0.4, cursor: 'not-allowed', width: '100%' }}>
              <Mail size={13} style={{ marginRight: 6 }} /> Open in Outlook
            </button>

            {/* Draft — collapsible, optional */}
            {!siEmailShow ? (
              <button
                className="db-btn"
                style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', color: '#0891b2', fontWeight: 600, fontSize: 12, width: '100%', padding: '10px 0' }}
                onClick={generateEmailDraft}>
                <ChevronDown size={13} style={{ marginRight: 6, transform: 'rotate(-90deg)' }} />
                View Email Draft
              </button>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <span style={{ fontSize: 11, fontWeight: 700, color: '#0891b2', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Email Draft to Liner</span>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <button className="db-btn" style={{ fontSize: 11, background: 'var(--bg-card)', border: '1px solid var(--border)', color: 'var(--text-secondary)' }}
                      onClick={() => { navigator.clipboard.writeText(siEmailDraft) }}>
                      <ClipboardPaste size={11} style={{ marginRight: 4 }} /> Copy
                    </button>
                    <button style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)', fontSize: 11 }}
                      onClick={() => setSiEmailShow(false)}>Collapse</button>
                  </div>
                </div>
                <textarea
                  className="lt-input mono"
                  rows={16}
                  style={{ width: '100%', resize: 'vertical', fontSize: 11, lineHeight: 1.6, fontFamily: 'ui-monospace, "Cascadia Code", monospace' }}
                  value={siEmailDraft}
                  onChange={e => setSiEmailDraft(e.target.value)}
                />
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
})() : selectedItem.actionKind === 'save-vessel-schedule' && actionModal ? (() => {
  const blBkg = actionModal.sourceData.booking as Booking
  const roBookings = bookings.filter(b => b.release_order_fields)
  const applyReleaseOrder = (roId: string) => {
    setSelectedReleaseOrderId(roId)
    const ro = bookings.find(b => b.id === roId)
    if (!ro) return
    setFormVessel(ro.vessel_name || '')
    setFormVoyage(ro.voyage_number || '')
    setVesselPol(ro.origin || '')
    setVesselFinalPod(ro.destination || '')
    if (ro.release_order_fields) {
      setVesselEtdPol(ro.release_order_fields.etd || '')
      setVesselEtaFpod(ro.release_order_fields.eta || '')
    }
  }
  const twoWeeksAgo = new Date(Date.now() - 14 * 24 * 60 * 60 * 1000).toISOString()
  const vesselMatches = formVessel.trim().length >= 2
    ? vesselSchedules
        .filter(vs => vs.created_at >= twoWeeksAgo && vs.vessel_name.toLowerCase().includes(formVessel.trim().toLowerCase()))
        .reduce<typeof vesselSchedules>((acc, vs) => {
          const key = `${vs.vessel_name.toLowerCase()}|${vs.voyage_number.toLowerCase()}`
          const existing = acc.findIndex(v => `${v.vessel_name.toLowerCase()}|${v.voyage_number.toLowerCase()}` === key)
          if (existing >= 0) { if (vs.created_at > acc[existing].created_at) acc[existing] = vs }
          else acc.push(vs)
          return acc
        }, [])
        .sort((a, b) => b.created_at.localeCompare(a.created_at))
        .slice(0, 5)
    : []
  const applyVesselSchedule = (vs: typeof vesselSchedules[number]) => {
    setFormVessel(vs.vessel_name); setFormVoyage(vs.voyage_number)
    setVesselScheduleType(vs.schedule_type); setVesselPol(vs.pol)
    setVesselEtaPol(vs.eta_pol); setVesselEtdPol(vs.etd_pol)
    setVesselRoutingType(vs.routing_type); setVesselFinalPod(vs.final_pod)
    setVesselEtaFpod(vs.eta_fpod); setVesselRemarks(vs.remarks)
    setVesselAgent(vs.agent); setShowVesselSuggestions(false)
  }
  const tabBtn = (label: string, val: typeof vesselScheduleType) => (
    <button key={val} onClick={() => setVesselScheduleType(val)} style={{ flex: 1, padding: '7px 0', fontSize: 12, fontWeight: 700, border: '1px solid var(--border)', cursor: 'pointer', borderRadius: 0, background: vesselScheduleType === val ? '#0891b2' : 'var(--bg-card)', color: vesselScheduleType === val ? '#fff' : 'var(--text-secondary)' }}>
      {label}
    </button>
  )
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div style={{ padding: '8px 14px', background: '#0891b2', borderRadius: 8, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <span style={{ fontSize: 12, fontWeight: 600, color: '#fff', letterSpacing: 0.5 }}>VESSEL SCHEDULE</span>
        <span style={{ fontSize: 11, color: 'rgba(255,255,255,0.75)' }}>{blBkg.customer_name} · {blBkg.origin} → {blBkg.destination}</span>
      </div>

      {roBookings.length > 0 && (
        <div>
          <label className="lt-label">Pre-fill from Release Order (optional)</label>
          <select className="lt-input" style={{ width: '100%' }} value={selectedReleaseOrderId} onChange={e => applyReleaseOrder(e.target.value)}>
            <option value="">— Select a release order —</option>
            {roBookings.map(b => (
              <option key={b.id} value={b.id}>{b.customer_name} · {b.vessel_name} / {b.voyage_number} ({b.origin} → {b.destination})</option>
            ))}
          </select>
        </div>
      )}

      <div>
        <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--text-muted)', marginBottom: 6 }}>Vessel Schedule Type</div>
        <div style={{ display: 'flex', borderRadius: 6, overflow: 'hidden', border: '1px solid var(--border)' }}>
          {tabBtn('FCL', 'FCL')}{tabBtn('CONSOL', 'CONSOL')}{tabBtn('BOTH', 'BOTH')}
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
        <div style={{ position: 'relative' }}>
          <label className="lt-label">Vessel</label>
          <input className="lt-input" style={{ width: '100%' }} value={formVessel}
            onChange={e => { setFormVessel(e.target.value); setShowVesselSuggestions(true) }}
            onFocus={() => setShowVesselSuggestions(true)}
            onBlur={() => setTimeout(() => setShowVesselSuggestions(false), 200)}
            placeholder="e.g. MSC America" autoComplete="off" />
          {showVesselSuggestions && vesselMatches.length > 0 && (
            <div style={{ position: 'absolute', top: '100%', left: 0, right: 0, zIndex: 20, background: 'var(--bg-card)', border: '1px solid var(--border)', borderRadius: 8, boxShadow: '0 4px 16px rgba(0,0,0,0.12)', maxHeight: 220, overflowY: 'auto', marginTop: 2 }}>
              <div style={{ padding: '6px 10px', fontSize: 10, fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em', borderBottom: '1px solid var(--border)' }}>Recent vessels (last 2 weeks)</div>
              {vesselMatches.map(vs => (
                <button key={vs.id} onMouseDown={e => { e.preventDefault(); applyVesselSchedule(vs) }}
                  style={{ display: 'block', width: '100%', padding: '8px 10px', border: 'none', background: 'none', cursor: 'pointer', textAlign: 'left', fontSize: 12, borderBottom: '1px solid var(--border)' }}
                  onMouseEnter={e => (e.currentTarget.style.background = 'rgba(8,145,178,0.06)')}
                  onMouseLeave={e => (e.currentTarget.style.background = 'none')}>
                  <div style={{ fontWeight: 600, color: 'var(--text)' }}>{vs.vessel_name} / {vs.voyage_number}</div>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>{vs.pol}{vs.final_pod ? ` → ${vs.final_pod}` : ''}{vs.etd_pol ? ` · ETD ${vs.etd_pol}` : ''} · {vs.schedule_type}</div>
                </button>
              ))}
            </div>
          )}
        </div>
        <div>
          <label className="lt-label">Voyage</label>
          <input className="lt-input" style={{ width: '100%' }} value={formVoyage} onChange={e => setFormVoyage(e.target.value)} placeholder="e.g. QB614W" />
        </div>
        <div>
          <label className="lt-label">Port of Loading</label>
          <input className="lt-input" style={{ width: '100%' }} value={vesselPol} onChange={e => setVesselPol(e.target.value)} placeholder="e.g. Colombo" />
        </div>
        <div>
          <label className="lt-label">ETD POL</label>
          <div style={{ display: 'flex', gap: 4 }}>
            <input type="date" className="lt-input" style={{ flex: 1 }} value={vesselEtdPol} onChange={e => setVesselEtdPol(e.target.value)} />
            {vesselEtdPol && <button style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)', padding: '0 4px' }} onClick={() => setVesselEtdPol('')}><X size={13} /></button>}
          </div>
        </div>
        <div>
          <label className="lt-label">ETA POL</label>
          <div style={{ display: 'flex', gap: 4 }}>
            <input type="date" className="lt-input" style={{ flex: 1 }} value={vesselEtaPol} onChange={e => setVesselEtaPol(e.target.value)} />
            {vesselEtaPol && <button style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)', padding: '0 4px' }} onClick={() => setVesselEtaPol('')}><X size={13} /></button>}
          </div>
        </div>
        <div>
          <label className="lt-label">Routing Type</label>
          <select className="lt-input" style={{ width: '100%' }} value={vesselRoutingType} onChange={e => setVesselRoutingType(e.target.value as 'DIRECT' | 'TRANSSHIPMENT')}>
            <option value="DIRECT">Direct</option>
            <option value="TRANSSHIPMENT">Transshipment</option>
          </select>
        </div>
        <div>
          <label className="lt-label">Final Port of Discharge</label>
          <input className="lt-input" style={{ width: '100%' }} value={vesselFinalPod} onChange={e => setVesselFinalPod(e.target.value)} placeholder="e.g. Felixstowe" />
        </div>
        <div>
          <label className="lt-label">ETA FPOD</label>
          <div style={{ display: 'flex', gap: 4 }}>
            <input type="date" className="lt-input" style={{ flex: 1 }} value={vesselEtaFpod} onChange={e => setVesselEtaFpod(e.target.value)} />
            {vesselEtaFpod && <button style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)', padding: '0 4px' }} onClick={() => setVesselEtaFpod('')}><X size={13} /></button>}
          </div>
        </div>
      </div>

      <div>
        <label className="lt-label">Remarks</label>
        <textarea className="lt-input" rows={2} style={{ width: '100%', resize: 'vertical' as const, fontSize: 13 }} value={vesselRemarks} onChange={e => setVesselRemarks(e.target.value)} placeholder="Any remarks about the vessel schedule..." />
      </div>
      <div>
        <label className="lt-label">Agent</label>
        <textarea className="lt-input" rows={2} style={{ width: '100%', resize: 'vertical' as const, fontSize: 13 }} value={vesselAgent} onChange={e => setVesselAgent(e.target.value)} placeholder="Agent details..." />
      </div>

      <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
        <button className="db-btn primary"
          disabled={!formVessel.trim() || !formVoyage.trim()}
          style={!formVessel.trim() || !formVoyage.trim() ? { opacity: 0.4, cursor: 'not-allowed' } : { background: '#0891b2', borderColor: '#0891b2' }}
          onClick={() => {
            onAddVesselSchedule({
              vessel_name: formVessel.trim(), voyage_number: formVoyage.trim(),
              schedule_type: vesselScheduleType, pol: vesselPol.trim(),
              eta_pol: vesselEtaPol, etd_pol: vesselEtdPol,
              routing_type: vesselRoutingType, final_pod: vesselFinalPod.trim(),
              eta_fpod: vesselEtaFpod, remarks: vesselRemarks.trim(),
              agent: vesselAgent.trim(), created_at: new Date().toISOString(),
              created_by: activeEmployee.id,
            })
            onMarkBlVesselConfirmed(blBkg.id)
            onLogActivity({
              actor_role: activeRole as UserRole, actor_id: activeEmployee.id,
              action: `Vessel schedule confirmed for ${blBkg.customer_name}: ${formVessel.trim()} / ${formVoyage.trim()}${vesselEtdPol ? ` · ETD ${vesselEtdPol}` : ''}`,
              ref_type: 'booking', ref_id: blBkg.id, customer_name: blBkg.customer_name, pushed_to: 'CS', notes: '',
            })
            onFlash(`Vessel schedule saved for ${blBkg.customer_name}`)
            setVesselCreatedPrompt({
              vesselName: formVessel.trim(), voyageNumber: formVoyage.trim(),
              pol: vesselPol.trim(), fpod: vesselFinalPod.trim(),
              etdPol: vesselEtdPol, etaFpod: vesselEtaFpod,
              bookingId: blBkg.id,
            })
            setActionModal(null)
          }}>
          Confirm Vessel Schedule →
        </button>
      </div>


    </div>
  )
})() : selectedItem.actionKind === 'create-vessel-booking' && actionModal ? (() => {
  const blBkg = actionModal.sourceData.booking as Booking
  const sectionHeader = (title: string) => (
    <div style={{ padding: '6px 12px', background: 'rgba(8,145,178,0.08)', borderLeft: '3px solid #0891b2', borderRadius: '0 6px 6px 0', fontSize: 11, fontWeight: 700, textTransform: 'uppercase' as const, letterSpacing: '0.05em', color: '#0891b2', marginTop: 4 }}>{title}</div>
  )
  const formInput = (label: string, key: string, opts?: { type?: string; placeholder?: string; span2?: boolean; readOnly?: boolean }) => (
    <div style={opts?.span2 ? { gridColumn: '1 / -1' } : {}}>
      <label className="lt-label">{label}</label>
      <input className="lt-input" style={{ width: '100%', ...(opts?.readOnly ? { background: 'rgba(0,0,0,0.03)' } : {}) }}
        type={opts?.type || 'text'} value={bkgField(key)} onChange={e => setBkgField(key, e.target.value)}
        placeholder={opts?.placeholder || ''} readOnly={opts?.readOnly} />
    </div>
  )
  const formSelect = (label: string, key: string, options: string[]) => (
    <div>
      <label className="lt-label">{label}</label>
      <select className="lt-input" style={{ width: '100%' }} value={bkgField(key)} onChange={e => setBkgField(key, e.target.value)}>
        {options.map(o => <option key={o} value={o}>{o}</option>)}
      </select>
    </div>
  )
  const formTextarea = (label: string, key: string, placeholder?: string) => (
    <div style={{ gridColumn: '1 / -1' }}>
      <label className="lt-label">{label}</label>
      <textarea className="lt-input" rows={2} style={{ width: '100%', resize: 'vertical' as const, fontSize: 12 }}
        value={bkgField(key)} onChange={e => setBkgField(key, e.target.value)} placeholder={placeholder || ''} />
    </div>
  )
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>

      {/* ── Unknown vessel / voyage warning modal ── */}
      {unknownVoyageWarning && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 500, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'rgba(0,0,0,0.45)' }}
          onClick={() => setUnknownVoyageWarning(null)}>
          <div style={{ background: 'var(--bg-card)', borderRadius: 12, padding: '24px 28px', maxWidth: 420, width: '90%', boxShadow: '0 8px 32px rgba(0,0,0,0.22)', border: '1px solid var(--border)' }}
            onClick={e => e.stopPropagation()}>
            <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12, marginBottom: 14 }}>
              <div style={{ flexShrink: 0, width: 36, height: 36, borderRadius: 8, background: 'rgba(217,119,6,0.12)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <AlertTriangle size={18} style={{ color: '#d97706' }} />
              </div>
              <div>
                <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--text)', marginBottom: 4 }}>
                  {unknownVoyageWarning.field === 'vessel' ? 'Vessel Not Found' : 'Voyage Not Found'}
                </div>
                <div style={{ fontSize: 12, color: 'var(--text-secondary)', lineHeight: 1.55 }}>
                  <strong style={{ color: 'var(--text)' }}>"{unknownVoyageWarning.value}"</strong> does not match any open {unknownVoyageWarning.field} record.
                  <br /><br />
                  Please verify that you typed it correctly, or go to the <strong>Vessel step (Step 11)</strong> to add this {unknownVoyageWarning.field} as a new open voyage first.
                </div>
              </div>
            </div>
            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 6 }}>
              <button className="db-btn"
                style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', color: 'var(--text-secondary)' }}
                onClick={() => setUnknownVoyageWarning(null)}>
                Keep Editing
              </button>
              <button className="db-btn"
                style={{ background: '#d97706', borderColor: '#d97706', color: '#fff' }}
                onClick={() => { setUnknownVoyageWarning(null); setActionModal(null); setActiveStep('cs-bl-vessel') }}>
                Go to Vessel Step
              </button>
            </div>
          </div>
        </div>
      )}

      <div style={{ padding: '8px 14px', background: '#0891b2', borderRadius: 8, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <span style={{ fontSize: 12, fontWeight: 600, color: '#fff', letterSpacing: 0.5 }}>BOOKING</span>
        <span style={{ fontSize: 11, color: 'rgba(255,255,255,0.75)' }}>{blBkg.customer_name} · {blBkg.origin} → {blBkg.destination}</span>
      </div>

      {(formVessel || formVoyage) && (
        <div style={{ padding: '8px 12px', background: 'rgba(8,145,178,0.06)', border: '1px solid rgba(8,145,178,0.15)', borderRadius: 8, fontSize: 12, display: 'flex', flexWrap: 'wrap', gap: '4px 16px' }}>
          {formVessel && <span><span style={{ color: 'var(--text-muted)' }}>Vessel:</span> <strong>{formVessel}</strong></span>}
          {formVoyage && <span><span style={{ color: 'var(--text-muted)' }}>Voyage:</span> <strong>{formVoyage}</strong></span>}
          {vesselPol && <span><span style={{ color: 'var(--text-muted)' }}>POL:</span> {vesselPol}</span>}
          {vesselFinalPod && <span><span style={{ color: 'var(--text-muted)' }}>FPOD:</span> {vesselFinalPod}</span>}
          {vesselEtdPol && <span><span style={{ color: 'var(--text-muted)' }}>ETD:</span> {vesselEtdPol}</span>}
          {vesselEtaFpod && <span><span style={{ color: 'var(--text-muted)' }}>ETA:</span> {vesselEtaFpod}</span>}
        </div>
      )}

      {sectionHeader('Vessel Details')}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
        {/* Vessel combobox */}
        <div style={{ position: 'relative' }}>
          <label className="lt-label">Vessel</label>
          <input className="lt-input" style={{ width: '100%' }}
            value={formVessel}
            onChange={e => { setFormVessel(e.target.value); setVesselDropOpen(true) }}
            onFocus={() => setVesselDropOpen(true)}
            onBlur={() => setTimeout(() => {
              setVesselDropOpen(false)
              if (vesselPickedRef.current) { vesselPickedRef.current = false; return }
              const v = formVessel.trim()
              if (v && !MOCK_OPEN_VOYAGES.some(o => o.vesselName.toLowerCase() === v.toLowerCase()))
                setUnknownVoyageWarning({ field: 'vessel', value: v })
            }, 150)}
            placeholder="Search vessel name…" />
          {vesselDropOpen && (() => {
            const q = formVessel.toLowerCase()
            const uniqueVessels = MOCK_OPEN_VOYAGES
              .filter(v => v.vesselName.toLowerCase().includes(q))
              .filter((v, i, arr) => arr.findIndex(x => x.vesselName === v.vesselName) === i)
            return uniqueVessels.length > 0 ? (
              <div style={{ position: 'absolute', zIndex: 200, top: 'calc(100% + 2px)', left: 0, right: 0, background: 'var(--bg-card)', border: '1px solid var(--border)', borderRadius: 6, boxShadow: '0 4px 16px rgba(0,0,0,0.14)', maxHeight: 180, overflowY: 'auto' as const }}>
                {uniqueVessels.map(v => (
                  <div key={v.vesselName}
                    onMouseDown={() => { vesselPickedRef.current = true; setFormVessel(v.vesselName); setVesselDropOpen(false) }}
                    style={{ padding: '7px 10px', cursor: 'pointer', fontSize: 12, borderBottom: '1px solid var(--border)' }}
                    onMouseEnter={e => (e.currentTarget.style.background = 'rgba(8,145,178,0.08)')}
                    onMouseLeave={e => (e.currentTarget.style.background = 'transparent')}>
                    <strong>{v.vesselName}</strong>
                    <span style={{ color: 'var(--text-muted)', marginLeft: 8, fontSize: 11 }}>{v.shippingLine}</span>
                  </div>
                ))}
              </div>
            ) : null
          })()}
        </div>

        {/* Voyage combobox — selecting a voyage auto-fills all vessel fields */}
        <div style={{ position: 'relative' }}>
          <label className="lt-label">Voyage</label>
          <input className="lt-input" style={{ width: '100%' }}
            value={formVoyage}
            onChange={e => { setFormVoyage(e.target.value); setVoyageDropOpen(true) }}
            onFocus={() => setVoyageDropOpen(true)}
            onBlur={() => setTimeout(() => {
              setVoyageDropOpen(false)
              if (voyagePickedRef.current) { voyagePickedRef.current = false; return }
              const v = formVoyage.trim()
              if (v && !MOCK_OPEN_VOYAGES.some(o => o.voyageNumber.toLowerCase() === v.toLowerCase()))
                setUnknownVoyageWarning({ field: 'voyage', value: v })
            }, 150)}
            placeholder="Search voyage number…" />
          {voyageDropOpen && (() => {
            const q = formVoyage.toLowerCase()
            const vesselQ = formVessel.trim().toLowerCase()
            const matches = MOCK_OPEN_VOYAGES.filter(v =>
              (v.voyageNumber.toLowerCase().includes(q) || v.vesselName.toLowerCase().includes(q)) &&
              (!vesselQ || v.vesselName.toLowerCase().includes(vesselQ))
            )
            return matches.length > 0 ? (
              <div style={{ position: 'absolute', zIndex: 200, top: 'calc(100% + 2px)', left: 0, right: 0, background: 'var(--bg-card)', border: '1px solid var(--border)', borderRadius: 6, boxShadow: '0 4px 16px rgba(0,0,0,0.14)', maxHeight: 220, overflowY: 'auto' as const }}>
                {matches.map(v => (
                  <div key={v.id}
                    onMouseDown={() => {
                      voyagePickedRef.current = true
                      setFormVessel(v.vesselName)
                      setFormVoyage(v.voyageNumber)
                      setVesselPol(v.pol)
                      setVesselFinalPod(v.fpod)
                      setVesselEtdPol(v.etdPol)
                      setVesselEtaFpod(v.etaFpod)
                      setVoyageDropOpen(false)
                    }}
                    style={{ padding: '7px 10px', cursor: 'pointer', borderBottom: '1px solid var(--border)' }}
                    onMouseEnter={e => (e.currentTarget.style.background = 'rgba(8,145,178,0.08)')}
                    onMouseLeave={e => (e.currentTarget.style.background = 'transparent')}>
                    <div style={{ fontSize: 12 }}><strong>{v.voyageNumber}</strong> <span style={{ color: 'var(--text-muted)', marginLeft: 6, fontSize: 11 }}>{v.vesselName} · {v.shippingLine}</span></div>
                    <div style={{ fontSize: 10, color: 'var(--text-muted)', marginTop: 2 }}>{v.pol} → {v.fpod} &nbsp;·&nbsp; ETD {v.etdPol} &nbsp;·&nbsp; ETA {v.etaFpod}</div>
                  </div>
                ))}
              </div>
            ) : null
          })()}
        </div>
        <div><label className="lt-label">Port of Loading</label><input className="lt-input" style={{ width: '100%', background: 'rgba(0,0,0,0.03)' }} value={vesselPol} readOnly /></div>
        <div><label className="lt-label">Port of Discharge</label><input className="lt-input" style={{ width: '100%', background: 'rgba(0,0,0,0.03)' }} value={vesselFinalPod} readOnly /></div>
        <div><label className="lt-label">ETD POL</label><input className="lt-input" style={{ width: '100%', background: 'rgba(0,0,0,0.03)' }} value={vesselEtdPol} readOnly /></div>
        <div><label className="lt-label">ETA FPOD</label><input className="lt-input" style={{ width: '100%', background: 'rgba(0,0,0,0.03)' }} value={vesselEtaFpod} readOnly /></div>
        {formInput('SOB Date', 'sob_date', { type: 'date' })}
        <div><label className="lt-label">Routing Type</label><input className="lt-input" style={{ width: '100%', background: 'rgba(0,0,0,0.03)' }} value={vesselRoutingType} readOnly /></div>
      </div>

      {sectionHeader('Business Details')}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
        {formInput('Inquiry Ref No', 'inquiry_ref')}
        {formInput('Quotation Ref No', 'quotation_ref')}
        {formSelect('Customer Category', 'customer_category', ['CUSTOMER', 'FORWARDER'])}
        {formSelect('Business Type', 'business_type', ['SALES NOMINATION', 'AGENT NOMINATION', 'FREE HAND'])}
        {formSelect('Revenue Type', 'revenue_type', ['FREIGHT FORWARDING', 'FREIGHT BROKERING'])}
        {formInput('Customer', 'customer')}
        {formInput('Billing Party', 'billing_party')}
        {formInput('Sales Person', 'sales_person')}
        {formInput('CS Executive', 'cs_executive')}
        {formInput('Documentation By', 'documentation_by')}
        {formInput('FCL Cutoff Date', 'fcl_cutoff_date', { type: 'date' })}
        {formInput('LCL Cutoff Date', 'lcl_cutoff_date', { type: 'date' })}
      </div>

      {sectionHeader('Shipping Details')}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
        {formInput('Shipper Name (Booking Party)', 'shipper_name', { span2: true })}
        {formTextarea('Shipper Address', 'shipper_address')}
        {formInput('Actual Shipper', 'actual_shipper', { span2: true })}
        {formInput('Contact Person', 'contact_person')}
        {formInput('Telephone', 'telephone')}
        {formInput('Email Address', 'email_address', { type: 'email', span2: true })}
        {formInput('Consignee', 'consignee', { span2: true })}
        {formTextarea('Consignee Address', 'consignee_address')}
        {formInput('Notify', 'notify', { span2: true })}
        {formTextarea('Notify Address', 'notify_address')}
      </div>

      {sectionHeader('Cargo & Container')}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
        {formInput('Commodity', 'commodity', { span2: true })}
        {formInput('Receiving Terminal', 'receiving_terminal')}
        {formInput('Final Destination', 'final_destination')}
        {formInput('Transit Days', 'transit_days', { type: 'number' })}
        {formInput('ETA Final Destination', 'eta_final_destination', { type: 'date' })}
        {formInput('Place of Delivery', 'place_of_delivery')}
        {formInput('ETA Place of Delivery', 'eta_place_of_delivery', { type: 'date' })}
        {formInput('Carrier', 'carrier')}
        {formInput('Booking Carrier Ref', 'booking_carrier_ref')}
        {formInput('INTRA Booking No', 'intra_booking_no')}
        {formInput('PO No', 'po_no')}
        {formInput('Email Ref', 'email_ref')}
        {formSelect('Cargo Type', 'cargo_type', ['GENERAL', 'DG'])}
        {formSelect('Freight Term', 'freight_term', ['PREPAID', 'COLLECT'])}
        {formSelect('MB/L Term', 'mbl_term', ['PREPAID', 'COLLECT'])}
        {formInput('No of Packages', 'no_of_packages', { type: 'number' })}
        {formInput('Package Type', 'package_type', { placeholder: 'e.g. Pallets, Cartons' })}
        {formInput('Gross Weight (KG)', 'gross_weight', { type: 'number' })}
        {formInput('Net Weight (KG)', 'net_weight', { type: 'number' })}
        {formInput('Volume (CBM)', 'volume_cbm', { type: 'number' })}
        {formInput('Weight/Measurement Ratio', 'weight_measurement_ratio')}
      </div>

      <div style={{ padding: '8px 12px', background: 'rgba(217,119,6,0.06)', border: '1px solid rgba(217,119,6,0.15)', borderRadius: 8, fontSize: 12 }}>
        <strong>Container:</strong> {bkgField('container_count')}x {bkgField('container_size')}
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
        {formSelect('Delivery Type', 'delivery_type_bkg', ['CFS/DOOR', 'DOOR/CFS', 'DOOR/DOOR', 'DOOR/CY', 'CY/DOOR', 'CY/CY', 'CY/CFS', 'CY/RR', 'CFS/CY', 'CFS/CFS', 'DOOR/PORT', 'PORT/DOOR', 'PORT/PORT', 'TILLING TITE', 'CHECK'])}
        {formInput('Incoterm', 'incoterm', { placeholder: 'e.g. FOB, CIF, EXW, DDP' })}
        {formInput('Pickup Type', 'pickup_type')}
        {formInput('Inland Haulage Type', 'inland_haulage_type')}
      </div>

      {sectionHeader('B/L Details')}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
        {formSelect('B/L Issue Type', 'bl_issue_type', ['OWN', 'THROUGH', 'CARRIER BL', 'RMAT', 'SWITCH BL', 'AGENT BL'])}
        {formSelect('HB/L Issue Term', 'hbl_issue_term', ['', 'COPY', 'DRAFT', 'NON-NEGO', 'ORIGINAL', 'SEAWAY', 'SURRENDER', 'AS PER B/L INSTRUCTIONS'])}
        {formSelect('MB/L Issue Term', 'mbl_issue_term', ['', 'COPY', 'DRAFT', 'NON-NEGO', 'ORIGINAL', 'SEAWAY', 'SURRENDER', 'AS PER B/L INSTRUCTIONS'])}
        {formSelect('B/L Format', 'bl_format', ['SELECT HBL FORMAT', 'CLS', 'CLS BDT', 'CLS NONE-NEGO', 'CLS LIGENTIA', 'CLS LOGFRET', 'CLS_FMC', 'CLS_BDT(SW)', 'TRANSMODAL', 'TRANSMODAL(SW)'])}
        {formInput('B/L Number', 'bl_number')}
        {formInput('Shipping Bill No', 'shipping_bill_no')}
        {formInput('B/L Cutoff Date', 'bl_cutoff_date', { type: 'date' })}
        {formInput('B/L Cutoff Time', 'bl_cutoff_time', { type: 'time' })}
        {formInput('VGM Cutoff Date', 'vgm_cutoff_date', { type: 'date' })}
        {formInput('VGM Cutoff Time', 'vgm_cutoff_time', { type: 'time' })}
        {formSelect('Destination Charges', 'destination_charges', ['COLLECT', 'PREPAID'])}
        {formInput('Permit No', 'permit_no')}
      </div>

      {sectionHeader('Remarks')}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: 10 }}>
        {formTextarea('Marks and Numbers', 'marks_and_numbers', 'Marks, numbers, container numbers...')}
        {formTextarea('Description of Goods', 'description_of_goods', 'Goods description for B/L...')}
        {formTextarea('B/L Instructions', 'bl_instructions', 'Special B/L instructions...')}
        {formTextarea('Remarks (Customer)', 'remarks_customer', 'Customer-facing remarks...')}
        {formTextarea('Remarks (Internal)', 'remarks_internal', 'Internal notes...')}
      </div>

      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 4 }}>
        <button className="db-btn primary"
          style={{ background: '#0891b2', borderColor: '#0891b2' }}
          onClick={() => {
            onMarkBlBookingCreated(blBkg.id)
            onLogActivity({
              actor_role: activeRole as UserRole, actor_id: activeEmployee.id,
              action: `Vessel booking created in Gensoft for ${blBkg.customer_name}.`,
              ref_type: 'booking', ref_id: blBkg.id, customer_name: blBkg.customer_name, pushed_to: 'CS',
              notes: `Customer: ${bkgField('customer')} | Carrier: ${bkgField('carrier')} | Incoterm: ${bkgField('incoterm')}`,
            })
            onFlash(`Vessel booking saved for ${blBkg.customer_name}`)
            setActionModal(null)
          }}>
          Save Booking →
        </button>
      </div>
    </div>
  )
})() : selectedItem.actionKind === 'create-hbl' && actionModal ? (() => {
  const chblBkg = actionModal.sourceData.booking as Booking
  // Helper: input field
  const hInput = (label: string, key: string, opts?: { placeholder?: string; readOnly?: boolean; span2?: boolean; type?: string }) => (
    <div style={opts?.span2 ? { gridColumn: '1 / -1' } : {}}>
      <label className="lt-label">{label}</label>
      <input className="lt-input" style={{ width: '100%', ...(opts?.readOnly ? { background: 'rgba(0,0,0,0.03)' } : {}) }}
        type={opts?.type || 'text'}
        value={hblField(key)}
        onChange={e => setHblField(key, e.target.value)}
        placeholder={opts?.placeholder || ''} readOnly={opts?.readOnly} />
    </div>
  )
  const hTextarea = (label: string, key: string, rows: number, placeholder?: string) => (
    <div style={{ gridColumn: '1 / -1' }}>
      <label className="lt-label">{label}</label>
      <textarea className="lt-input" rows={rows} style={{ width: '100%', resize: 'vertical' as const, fontSize: 12 }}
        value={hblField(key)}
        onChange={e => setHblField(key, e.target.value)}
        placeholder={placeholder || ''} />
    </div>
  )
  const hSelect = (label: string, key: string, options: string[]) => (
    <div>
      <label className="lt-label">{label}</label>
      <select className="lt-input" style={{ width: '100%' }}
        value={hblField(key)}
        onChange={e => setHblField(key, e.target.value)}>
        {options.map(o => <option key={o} value={o}>{o || '—'}</option>)}
      </select>
    </div>
  )
  const hCheck = (label: string, key: string) => (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
      <input type="checkbox" checked={hblField(key) === '1'}
        onChange={e => setHblField(key, e.target.checked ? '1' : '0')} />
      <label className="lt-label" style={{ margin: 0 }}>{label}</label>
    </div>
  )
  const hSection = (sectionId: string, title: string, hint?: string) => (
    <div onClick={() => toggleHblSection(sectionId)} style={{
      padding: '8px 12px', background: 'rgba(217,119,6,0.08)',
      borderLeft: '3px solid #d97706', borderRadius: '0 6px 6px 0',
      fontSize: 11, fontWeight: 700, textTransform: 'uppercase' as const,
      letterSpacing: '0.05em', color: '#d97706', marginTop: 4,
      cursor: 'pointer', display: 'flex', justifyContent: 'space-between', alignItems: 'center',
    }}>
      <span>{title}{hint ? <span style={{ fontWeight: 400, textTransform: 'none' as const, marginLeft: 8, fontSize: 10, color: '#64748b' }}>{hint}</span> : null}</span>
      <span style={{ fontSize: 14, lineHeight: 1 }}>{hblCollapsed[sectionId] ? '+' : '−'}</span>
    </div>
  )

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      {/* Header banner */}
      <div style={{ padding: '8px 14px', background: '#d97706', borderRadius: 8, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <span style={{ fontSize: 12, fontWeight: 600, color: '#fff', letterSpacing: 0.5 }}>HOUSE BILL OF LADING</span>
        <span style={{ fontSize: 11, color: 'rgba(255,255,255,0.8)' }}>{chblBkg.customer_name} · {chblBkg.origin} → {chblBkg.destination}</span>
      </div>

      {/* Booking summary strip */}
      <div style={{ padding: '10px 14px', background: 'rgba(217,119,6,0.06)', border: '1px solid rgba(217,119,6,0.15)', borderRadius: 8, fontSize: 12 }}>
        <strong>{chblBkg.customer_name}</strong> — {chblBkg.origin} → {chblBkg.destination}
        <div style={{ color: 'var(--text-muted)', marginTop: 2 }}>
          {chblBkg.quantity}x {chblBkg.container_type} · {chblBkg.shipping_line || 'No liner'} · Job Ref: {chblBkg.job_reference_number || 'N/A'}
        </div>
      </div>

      {/* Section 1: Job & Header Information */}
      {hSection('hbl-jobheader', 'Job & Header Information', 'Voyage & schedule details')}
      {!hblCollapsed['hbl-jobheader'] && (
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 8, padding: '8px 0' }}>
          {hInput('Job #', 'jobNumber')}
          {hInput('Vessel / Voyage', 'vesselVoyage', { readOnly: true })}
          {hInput('ETA Colombo, Sri Lanka', 'etaColombo', { type: 'date' })}
          {hInput('SOB Date Colombo, Sri Lanka', 'sobDate', { type: 'date' })}
          {hInput('Warehouse', 'warehouse')}
          {hInput('Yard / Depot', 'yardDepot')}
          {hInput('FCL Cut Off', 'fclCutOff', { type: 'date' })}
          {hInput('No. of CNTR & Type', 'noOfCntrType', { readOnly: true })}
          {hInput('Remarks', 'hdrRemarks')}
          {hInput('Destination', 'hdrDestination')}
          {hInput('ETA Destination', 'etaDestination', { type: 'date' })}
          {hInput('Destination Agent', 'destinationAgent')}
          {hInput('Carrier', 'carrier', { readOnly: true })}
          {hInput('Carrier Ref #', 'carrierRef')}
          {hInput('Exchange Rate', 'exchangeRate')}
          {hSelect('Container Type', 'containerTypeDropdown', ["20'GP", "40'GP", "40'HC", "20'RF", "40'RF", "20'OT", "40'OT", "45'HC"])}
        </div>
      )}

      {/* Section 2: B/L Details */}
      {hSection('hbl-bl', 'B/L Details', 'Identifiers')}
      {!hblCollapsed['hbl-bl'] && (
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 8, padding: '8px 0' }}>
          {hSelect('Branch', 'branch', ['COLOMBO', 'GALLE', 'HAMBANTOTA'])}
          {hInput('Booking No.', 'bookingNo', { readOnly: true })}
          {hSelect('Shipment Category', 'shipmentCategory', ['LOCAL EXPORT', 'RE-EXPORT', 'TRANSHIPMENT', 'CROSS TRADE'])}
          {hSelect('B/L Type', 'blType', ['OWN', 'THROUGH', 'CARRIER BL', 'RMAT', 'SWITCH BL', 'AGENT BL'])}
          {hInput('Sub Job / House BL #', 'houseBlNo', { placeholder: 'System-generated' })}
          {hInput('Custom BL #', 'customBlNo')}
          {hInput('STT #', 'sttNo', { placeholder: 'Transhipment only' })}
          {hInput('HS Code', 'hsCode', { placeholder: 'e.g. 2009.89' })}
        </div>
      )}

      {/* Section 3: Shipper / Consignee / Notify */}
      {hSection('hbl-parties', 'Shipper, Consignee & Notify', 'Shipper, consignee, notify party')}
      {!hblCollapsed['hbl-parties'] && (
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, padding: '8px 0' }}>
          {hInput('Shipper Name *', 'shipperName', { span2: true })}
          {hTextarea('Shipper Address', 'shipperAddress', 3)}
          {hInput('Shipper Reference (PO#)', 'shipperRef')}
          {hCheck('Display on Shipper Invoice', 'displayOnShipperInvoice')}
          {hInput('Email Reference', 'emailRef', { span2: true })}
          {hInput('Consignee Name *', 'consigneeName', { span2: true })}
          {hTextarea('Consignee Address', 'consigneeAddress', 3)}
          {hSelect('Notify Type', 'notifyType', ['', 'NONE', 'SAME AS CONSIGNEE'])}
          {hInput('Notify Name', 'notifyName')}
          {hTextarea('Notify Address', 'notifyAddress', 3)}
          {hInput('Also Notify', 'alsoNotify', { span2: true })}
        </div>
      )}

      {/* Section 4: Operational & Customer Metadata */}
      {hSection('hbl-operational', 'Operational & Customer Metadata')}
      {!hblCollapsed['hbl-operational'] && (
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 8, padding: '8px 0' }}>
          {hSelect('Customer Category', 'customerCategory', ['CUSTOMER', 'FORWARDER'])}
          {hSelect('Business Type', 'businessType', ['SALES NOMINATION', 'AGENT NOMINATION', 'FREE HAND'])}
          {hInput('Customer / Shipper', 'customerShipper')}
          {hInput('Billing Party', 'billingParty')}
          {hInput('Sales Person', 'salesPerson')}
          {hInput('CS Executive', 'csExecutive')}
          {hInput('Documentation By', 'documentationBy')}
          {hInput('Introduce By', 'introducedBy')}
          {hSelect('Cargo Type', 'cargoType', ['GENERAL', 'DG'])}
          {hInput('Commodity', 'commodity')}
          {hCheck('Show Containers on Attachment', 'showContainersOnAttachment')}
          {hInput('No. of Containers on BL', 'noOfContainersOnBl', { type: 'number' })}
        </div>
      )}

      {/* Section 5: Containers & Package Details */}
      {hSection('hbl-containers', 'Containers & Package Details', `${hblContainers.length} row(s)`)}
      {!hblCollapsed['hbl-containers'] && (
        <div style={{ padding: '8px 0' }}>
          {/* Container rows table */}
          <div style={{ overflowX: 'auto', marginBottom: 12 }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 11 }}>
              <thead>
                <tr style={{ background: 'rgba(217,119,6,0.06)' }}>
                  {['Container #', 'Size', 'Type', 'SHP Type', 'Seal No', 'Pkgs', 'Pkg Type', 'G/W', 'CBM', ''].map(h => (
                    <th key={h} style={{ padding: '6px 4px', textAlign: 'left', fontWeight: 600, borderBottom: '1px solid var(--border)' }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {hblContainers.map((row, idx) => (
                  <tr key={idx}>
                    <td style={{ padding: '3px 2px' }}><input className="lt-input" style={{ width: 100 }} value={row.containerNo} onChange={e => { const u = [...hblContainers]; u[idx] = { ...u[idx], containerNo: e.target.value }; setHblContainers(u) }} /></td>
                    <td style={{ padding: '3px 2px' }}><input className="lt-input" style={{ width: 40 }} value={row.size} onChange={e => { const u = [...hblContainers]; u[idx] = { ...u[idx], size: e.target.value }; setHblContainers(u) }} /></td>
                    <td style={{ padding: '3px 2px' }}><input className="lt-input" style={{ width: 50 }} value={row.type} onChange={e => { const u = [...hblContainers]; u[idx] = { ...u[idx], type: e.target.value }; setHblContainers(u) }} /></td>
                    <td style={{ padding: '3px 2px' }}><input className="lt-input" style={{ width: 60 }} value={row.shipmentType} onChange={e => { const u = [...hblContainers]; u[idx] = { ...u[idx], shipmentType: e.target.value }; setHblContainers(u) }} /></td>
                    <td style={{ padding: '3px 2px' }}><input className="lt-input" style={{ width: 70 }} value={row.sealNo} onChange={e => { const u = [...hblContainers]; u[idx] = { ...u[idx], sealNo: e.target.value }; setHblContainers(u) }} /></td>
                    <td style={{ padding: '3px 2px' }}><input className="lt-input" style={{ width: 40 }} type="number" value={row.packages} onChange={e => { const u = [...hblContainers]; u[idx] = { ...u[idx], packages: e.target.value }; setHblContainers(u) }} /></td>
                    <td style={{ padding: '3px 2px' }}><input className="lt-input" style={{ width: 60 }} value={row.packageType} onChange={e => { const u = [...hblContainers]; u[idx] = { ...u[idx], packageType: e.target.value }; setHblContainers(u) }} /></td>
                    <td style={{ padding: '3px 2px' }}><input className="lt-input" style={{ width: 55 }} type="number" value={row.grossWeight} onChange={e => { const u = [...hblContainers]; u[idx] = { ...u[idx], grossWeight: e.target.value }; setHblContainers(u) }} /></td>
                    <td style={{ padding: '3px 2px' }}><input className="lt-input" style={{ width: 50 }} type="number" value={row.cbm} onChange={e => { const u = [...hblContainers]; u[idx] = { ...u[idx], cbm: e.target.value }; setHblContainers(u) }} /></td>
                    <td style={{ padding: '3px 2px' }}>
                      {hblContainers.length > 1 && <button className="lt-icon-btn" onClick={() => setHblContainers(hblContainers.filter((_, i) => i !== idx))} title="Remove">×</button>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <button className="db-btn" style={{ marginTop: 4, fontSize: 11, padding: '4px 10px' }}
              onClick={() => setHblContainers([...hblContainers, { containerNo: '', size: '20', type: 'GP', shipmentType: 'FCL/FCL', sealNo: '', packages: '', packageType: '', grossWeight: '', cbm: '' }])}>
              + Add Container
            </button>
          </div>

          {/* Package summary */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 8 }}>
            {hInput('No. of Packages in Figures', 'totalPackages', { type: 'number' })}
            {hSelect('Package Type', 'packageType', ['', 'PALLETS', 'CARTONS', 'BAGS', 'DRUMS', 'BALES', 'PIECES'])}
            {hSelect('Print Details', 'printDetails', ['PACKAGE DETAILS', 'CONTAINER DETAILS', 'BOTH', 'NONE'])}
            {hInput('Gross Weight', 'grossWeight', { type: 'number' })}
            {hSelect('Print With (Decimals)', 'printGrossDecimals', ['0', '1', '2', '3'])}
            {hSelect('Print With (Unit)', 'printGrossUnit', ['KGS', 'LBS', 'MT'])}
            {hInput('Net Weight', 'netWeight', { type: 'number' })}
            {hSelect('Print With (Weight)', 'printNetWith', ['BOTH', 'GROSS ONLY', 'NET ONLY', 'NONE'])}
            {hInput('CBM (Volume)', 'cbm', { type: 'number' })}
            {hSelect('Print Decimals', 'printCbmDecimals', ['0', '1', '2', '3'])}
            {hInput('Weight / Measurement Ratio', 'wmRatio', { type: 'number' })}
          </div>
          {hTextarea('Marks & Numbers', 'marksNumbers', 4, 'CONTAINER AND SEAL DETAILS AS PER ATTACHED SHEET')}
        </div>
      )}

      {/* Section 6: Goods Description & Routing */}
      {hSection('hbl-goods', 'Goods Description & Routing')}
      {!hblCollapsed['hbl-goods'] && (
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 8, padding: '8px 0' }}>
          {hTextarea('Description Prefix (Top)', 'descriptionPrefixTop', 3)}
          {hTextarea('Description of Goods *', 'descriptionOfGoods', 5, 'e.g. 06X20GP CONTAINERS FCL/FCL...')}
          {hTextarea('Description Prefix (Bottom)', 'descriptionPrefixBottom', 3)}
          {hTextarea('Liner B/L Description', 'linerBlDescription', 4, 'What goes to the carrier for the master bill')}
          {hCheck("Print to B/L Shipper's Load Count & Seal", 'printToBlShipperSeal')}
          {hSelect('Attach Sheet', 'attachSheet', ['', 'NONE', 'PAGE 1', 'PAGE 2', 'ALL PAGES'])}
          {hSelect('Delivery Type', 'deliveryType', ['CFS/DOOR', 'DOOR/CFS', 'DOOR/DOOR', 'DOOR/CY', 'CY/DOOR', 'CY/CY', 'CY/CFS', 'CY/RR', 'CFS/CY', 'CFS/CFS', 'DOOR/PORT', 'PORT/DOOR', 'PORT/PORT'])}
          {hSelect('Incoterm', 'incoterm', ['', 'EXW', 'FCA', 'FAS', 'FOB', 'CFR', 'CIF', 'CPT', 'CIP', 'DAP', 'DPU', 'DDP'])}
          {hSelect('Country of Origin', 'countryOfOrigin', ['SRI LANKA', 'INDIA', 'CHINA', 'BANGLADESH', 'VIETNAM', 'THAILAND', 'PAKISTAN'])}
          {hInput('Port of Loading', 'portOfLoading')}
          {hInput('Port of Discharge', 'portOfDischarge')}
          {hInput('Port of Discharge ETA', 'podEta', { type: 'date' })}
          {hInput('Port of Discharge ATA', 'podAta', { type: 'date' })}
          {hInput('Final Destination', 'finalDestination')}
          {hInput('Final Destination ETA', 'fdEta', { type: 'date' })}
          {hInput('Final Destination ATA', 'fdAta', { type: 'date' })}
          {hInput('Place of Delivery', 'placeOfDelivery')}
          {hInput('Place of Delivery ETA', 'podelEta', { type: 'date' })}
          {hInput('Place of Delivery ATA', 'podelAta', { type: 'date' })}
          {hInput('Transit Time', 'transitTime', { type: 'number' })}
          {hTextarea('SAP Description', 'sapDescription', 3)}
        </div>
      )}

      {/* Section 7: Freight & Financials */}
      {hSection('hbl-freight', 'Freight & Financials')}
      {!hblCollapsed['hbl-freight'] && (
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 8, padding: '8px 0' }}>
          {hInput('Delivery No', 'deliveryNo')}
          {hInput('Place of BL Issued', 'placeOfBlIssued')}
          {hInput('Date of BL Issued', 'dateOfBlIssued', { type: 'date' })}
          {hInput('Place of Receipt', 'placeOfReceipt')}
          {hInput('Shipped on Board Date', 'shippedOnBoardDate', { type: 'date' })}
          {hSelect('Freight Term', 'freightTerm', ['PREPAID', 'COLLECT'])}
          {hInput('Freight Amount', 'freightAmount', { type: 'number' })}
          {hTextarea('Freight Payable At', 'freightPayableAt', 2)}
          {hTextarea('Freight Term Details', 'freightTermDetails', 2)}
          {hSelect('Destination Charges', 'destinationCharges', ['COLLECT', 'PREPAID'])}
          {hSelect('Origin Charges', 'originCharges', ['PREPAID', 'COLLECT'])}
          {hSelect('Received for Shipment', 'receivedForShipment', ['NO', 'YES'])}
          {hTextarea('Remarks', 'remarks', 3)}
          {hInput('POD Agent', 'podAgent')}
        </div>
      )}

      {/* Section 8: POD Agent, B/L Terms & Manifest */}
      {hSection('hbl-terms', 'POD Agent, B/L Terms & Manifest')}
      {!hblCollapsed['hbl-terms'] && (
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 8, padding: '8px 0' }}>
          {hTextarea('POD Agent Address', 'podAgentAddress', 3)}
          {hInput('Contact Person', 'contactPerson')}
          {hInput('B/L Term', 'blTerm')}
          {hSelect('No. of Original BLs', 'noOfOriginalBls', ['ZERO (0)', 'ONE (1)', 'TWO (2)', 'THREE (3)'])}
          {hSelect('BL Status', 'blStatus', ['', 'ORIGINAL', 'SURRENDERED', 'SEAWAY', 'EXPRESS'])}
          {hCheck('Hold Cargo', 'holdCargo')}
          {hCheck('Email Surrender Letter', 'emailSurrenderLetter')}
          {hInput('Permit No', 'permitNo')}
          {hInput('Agent for Carrier', 'agentForCarrier')}
          {hCheck('Print Agent for Carrier', 'printAgentForCarrier')}
          {hInput('Detention Days', 'detentionDays', { placeholder: 'e.g. 14 DAYS FREE DETENTION & DEMURRAGE AT DESTINATION' })}
          {hCheck('Display on Carrier Draft', 'displayOnCarrierDraft')}
          {hCheck('Display Tariff Charges', 'displayTariffCharges')}
          {hCheck('Display Additional Text', 'displayAdditionalText')}
          {hSelect('B/L Format', 'blFormat', ['SELECT HBL FORMAT', 'CLS', 'CLS BDT', 'CLS NONE-NEGO', 'CLS LIGENTIA', 'CLS LOGFRET', 'CLS_FMC', 'CLS_BDT(SW)', 'TRANSMODAL', 'TRANSMODAL(SW)'])}
          {hCheck('Draft Confirmed', 'draftConfirmed')}
        </div>
      )}

      {/* Manifest Charges Table */}
      {hSection('hbl-manifest', 'Manifest Charges', 'Freight charges breakdown')}
      {!hblCollapsed['hbl-manifest'] && (
        <div style={{ padding: '8px 0', fontSize: 11, color: 'var(--text-muted)', fontStyle: 'italic' }}>
          Manifest charges will be managed via the Gensoft integration. Enter charges in Gensoft after saving the HBL.
        </div>
      )}

      {/* Notes */}
      <div>
        <label className="lt-label">Notes (optional)</label>
        <input className="lt-input" style={{ width: '100%' }} value={formNote}
          onChange={e => setFormNote(e.target.value)} placeholder="Internal notes..." />
      </div>
    </div>
  )
})() : selectedItem.actionKind === 'create-bl' && actionModal ? (() => {
  // Helper: input field
  const cbInput = (form: 'mbl' | 'hbl', label: string, key: string, opts?: { placeholder?: string; readOnly?: boolean; span2?: boolean; type?: string }) => (
    <div style={opts?.span2 ? { gridColumn: '1 / -1' } : {}}>
      <label className="lt-label">{label}</label>
      <input className="lt-input" style={{ width: '100%', ...(opts?.readOnly ? { background: 'rgba(0,0,0,0.03)' } : {}) }}
        type={opts?.type || 'text'}
        value={form === 'mbl' ? mblField(key) : hblField(key)}
        onChange={e => form === 'mbl' ? setMblField(key, e.target.value) : setHblField(key, e.target.value)}
        placeholder={opts?.placeholder || ''} readOnly={opts?.readOnly} />
    </div>
  )
  // Helper: textarea field
  const cbTextarea = (form: 'mbl' | 'hbl', label: string, key: string, rows: number, placeholder?: string) => (
    <div style={{ gridColumn: '1 / -1' }}>
      <label className="lt-label">{label}</label>
      <textarea className="lt-input" rows={rows} style={{ width: '100%', resize: 'vertical' as const, fontSize: 12 }}
        value={form === 'mbl' ? mblField(key) : hblField(key)}
        onChange={e => form === 'mbl' ? setMblField(key, e.target.value) : setHblField(key, e.target.value)}
        placeholder={placeholder || ''} />
    </div>
  )
  // Helper: select field
  const cbSelect = (form: 'mbl' | 'hbl', label: string, key: string, options: string[]) => (
    <div>
      <label className="lt-label">{label}</label>
      <select className="lt-input" style={{ width: '100%' }}
        value={form === 'mbl' ? mblField(key) : hblField(key)}
        onChange={e => form === 'mbl' ? setMblField(key, e.target.value) : setHblField(key, e.target.value)}>
        {options.map(o => <option key={o} value={o}>{o || '—'}</option>)}
      </select>
    </div>
  )
  // Helper: accordion section header
  const cbSection = (sectionId: string, title: string, hint?: string) => (
    <div onClick={() => toggleHblSection(sectionId)} style={{
      padding: '8px 12px', background: 'rgba(8,145,178,0.08)',
      borderLeft: '3px solid #0891b2', borderRadius: '0 6px 6px 0',
      fontSize: 11, fontWeight: 700, textTransform: 'uppercase' as const,
      letterSpacing: '0.05em', color: '#0891b2', marginTop: 4,
      cursor: 'pointer', display: 'flex', justifyContent: 'space-between', alignItems: 'center',
    }}>
      <span>{title}{hint ? <span style={{ fontWeight: 400, textTransform: 'none' as const, marginLeft: 8, fontSize: 10, color: '#64748b' }}>{hint}</span> : null}</span>
      <span style={{ fontSize: 14, lineHeight: 1 }}>{hblCollapsed[sectionId] ? '+' : '−'}</span>
    </div>
  )

  // Gather all bookings with HBLs that don't yet have an MBL
  const availableHblBookings = bookings.filter(b =>
    b.house_bl_created && !b.master_bl_recorded &&
    hasReceivedReleaseOrder(b.status)
  )
  const searchLower = mblHblSearch.toLowerCase()
  const filteredHblBookings = mblHblSearch
    ? availableHblBookings.filter(b =>
        b.customer_name.toLowerCase().includes(searchLower) ||
        (b.house_bl_number || '').toLowerCase().includes(searchLower) ||
        b.id.toLowerCase().includes(searchLower) ||
        b.destination.toLowerCase().includes(searchLower) ||
        b.origin.toLowerCase().includes(searchLower)
      )
    : availableHblBookings
  const selectedHblBookings = bookings.filter(b => mblSelectedHblIds.includes(b.id))

  const toggleHblSelection = (bookingId: string) => {
    setMblSelectedHblIds(prev => {
      const next = prev.includes(bookingId)
        ? prev.filter(id => id !== bookingId)
        : [...prev, bookingId]
      // Rebuild B/L table from newly selected bookings
      const selectedBkgs = bookings.filter(b => next.includes(b.id))
      if (selectedBkgs.length > 0) {
        setMblContainers(selectedBkgs.map(b => ({
          containerNo: b.house_bl_number || '',
          containerType: 'GENERAL',
          sealNo: '',
          poNumber: String(b.quantity || 1),
          hsCode: b.destination || '',
          description: b.house_bl_shipper || b.customer_name || '',
          grossWeight: '',
          cbm: '',
        })))
      } else {
        setMblContainers([{ containerNo: '', containerType: 'GENERAL', sealNo: '', poNumber: '', hsCode: '', description: '', grossWeight: '', cbm: '' }])
      }
      return next
    })
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      {/* Header banner */}
      <div style={{ padding: '8px 14px', background: '#0d9488', borderRadius: 8, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <span style={{ fontSize: 12, fontWeight: 600, color: '#fff', letterSpacing: 0.5 }}>MASTER BILL OF LADING</span>
        <span style={{ fontSize: 11, color: 'rgba(255,255,255,0.8)' }}>{mblSelectedHblIds.length} HBL(s) selected</span>
      </div>

      {/* HBL Search & Select Panel */}
      <div style={{ border: '1px solid rgba(13,148,136,0.25)', borderRadius: 8, overflow: 'hidden' }}>
        <div style={{ padding: '8px 12px', background: 'rgba(13,148,136,0.06)', borderBottom: '1px solid rgba(13,148,136,0.15)', display: 'flex', alignItems: 'center', gap: 8 }}>
          <Search size={14} style={{ color: '#0d9488', flexShrink: 0 }} />
          <input className="lt-input" style={{ width: '100%', border: 'none', background: 'transparent', fontSize: 12, padding: '4px 0' }}
            value={mblHblSearch} onChange={e => setMblHblSearch(e.target.value)}
            placeholder="Search HBLs by customer, BL number, booking ID, origin, destination..." />
          {mblHblSearch && (
            <button type="button" onClick={() => setMblHblSearch('')}
              style={{ border: 'none', background: 'none', cursor: 'pointer', color: '#94a3b8', fontSize: 14, padding: 0, lineHeight: 1 }}>×</button>
          )}
        </div>
        <div style={{ maxHeight: 200, overflowY: 'auto' as const }}>
          {filteredHblBookings.length === 0 ? (
            <div style={{ padding: '16px 12px', fontSize: 11, color: 'var(--text-muted)', textAlign: 'center' as const }}>
              {mblHblSearch ? 'No HBLs match your search.' : 'No HBLs available for MBL assignment.'}
            </div>
          ) : filteredHblBookings.map(hb => {
            const isSelected = mblSelectedHblIds.includes(hb.id)
            return (
              <div key={hb.id} onClick={() => toggleHblSelection(hb.id)} style={{
                padding: '8px 12px', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 10,
                borderBottom: '1px solid var(--border)',
                background: isSelected ? 'rgba(13,148,136,0.08)' : 'transparent',
              }}>
                <div style={{
                  width: 16, height: 16, borderRadius: 3, border: isSelected ? '2px solid #0d9488' : '2px solid #cbd5e1',
                  background: isSelected ? '#0d9488' : 'transparent', display: 'flex', alignItems: 'center', justifyContent: 'center',
                  flexShrink: 0,
                }}>
                  {isSelected && <Check size={10} style={{ color: '#fff' }} />}
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 12, fontWeight: 600, color: isSelected ? '#0d9488' : 'var(--text)' }}>
                    {hb.house_bl_number || hb.id} — {hb.customer_name}
                  </div>
                  <div style={{ fontSize: 10, color: 'var(--text-muted)', marginTop: 1 }}>
                    {hb.origin} → {hb.destination} · {hb.quantity}x {hb.container_type} · {hb.shipping_line || 'No liner'}
                  </div>
                </div>
              </div>
            )
          })}
        </div>
        {selectedHblBookings.length > 0 && (
          <div style={{ padding: '6px 12px', background: 'rgba(13,148,136,0.04)', borderTop: '1px solid rgba(13,148,136,0.15)', fontSize: 10, color: '#0d9488', fontWeight: 600 }}>
            Selected: {selectedHblBookings.map(b => b.house_bl_number || b.id).join(', ')}
          </div>
        )}
      </div>

      {/* ===== MBL FORM — 3 Sections ===== */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>

          {/* Section 1: Job Header & Routing Information */}
          {cbSection('mbl-jobheader', 'Job Header & Routing', 'Job, vessel & routing details')}
          {!hblCollapsed['mbl-jobheader'] && (
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, padding: '8px 0' }}>
              {cbInput('mbl', 'Job #', 'jobNumber', { placeholder: 'Job reference number' })}
              {cbInput('mbl', 'Vessel / Voy', 'vesselVoyage', { placeholder: 'e.g. EVER GIVEN / 1234N' })}
              {cbInput('mbl', 'ETA LKCMB (POL)', 'etaPol', { type: 'date' })}
              {cbInput('mbl', 'SOB Colombo, Sri Lanka', 'sobDate', { type: 'date' })}
              {cbInput('mbl', 'Warehouse', 'warehouse')}
              {cbInput('mbl', 'Yard / Depot', 'yardDepot')}
              {cbInput('mbl', 'FCL Cut Off', 'fclCutOff', { type: 'date' })}
              {cbInput('mbl', 'No. of CNTR & Type', 'noOfCntrType', { placeholder: 'e.g. 2x 40HC' })}
              {cbInput('mbl', 'Remarks', 'remarks', { span2: true })}
              {cbInput('mbl', 'Destination', 'destination')}
              {cbInput('mbl', 'ETA Destination', 'etaDestination', { type: 'date' })}
              {cbInput('mbl', 'Destination Agent', 'destinationAgent')}
              {cbInput('mbl', 'Carrier', 'carrier')}
              {cbInput('mbl', 'Carrier Ref #', 'carrierRef')}
              {cbInput('mbl', 'Exchange Rate', 'exchangeRate', { type: 'number', placeholder: '0.00' })}
              {cbSelect('mbl', 'Type', 'mblType', ['', 'FCL', 'LCL', 'BREAK BULK', 'RORO'])}
              {cbInput('mbl', 'ETD Date', 'etdDate', { type: 'date' })}
            </div>
          )}

          {/* Section 2: B/L Table (auto-populated from selected HBLs) */}
          {cbSection('mbl-bltable', 'B/L Table', `${selectedHblBookings.length} HBL(s)`)}
          {!hblCollapsed['mbl-bltable'] && (
            <div style={{ padding: '8px 0' }}>
              {selectedHblBookings.length === 0 ? (
                <div style={{ padding: '16px 12px', fontSize: 11, color: 'var(--text-muted)', textAlign: 'center' as const, background: 'rgba(0,0,0,0.02)', borderRadius: 6, border: '1px dashed var(--border)' }}>
                  Select one or more HBLs above to populate this table.
                </div>
              ) : (
                <div style={{ overflowX: 'auto' as const }}>
                  <div style={{ display: 'grid', gridTemplateColumns: '100px 120px 90px 80px 70px 70px 70px 60px 1fr', gap: 4, fontSize: 10, fontWeight: 600, color: 'var(--text-muted)', marginBottom: 4, paddingLeft: 2, minWidth: 700 }}>
                    <span>BL No.</span><span>Shipper</span><span>Final Dest</span><span>Cargo Type</span><span>No. of Pkgs</span><span>Pkg Type</span><span>GW (kg)</span><span>CBM</span><span>Container / Seal</span>
                  </div>
                  {selectedHblBookings.map((hb) => (
                    <div key={hb.id} style={{ display: 'grid', gridTemplateColumns: '100px 120px 90px 80px 70px 70px 70px 60px 1fr', gap: 4, marginBottom: 3, minWidth: 700, fontSize: 11 }}>
                      <div className="lt-input" style={{ width: '100%', padding: '3px 4px', background: 'rgba(0,0,0,0.03)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' as const }} title={hb.house_bl_number || hb.id}>
                        {hb.house_bl_number || hb.id}
                      </div>
                      <div className="lt-input" style={{ width: '100%', padding: '3px 4px', background: 'rgba(0,0,0,0.03)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' as const }} title={hb.house_bl_shipper || hb.customer_name}>
                        {hb.house_bl_shipper || hb.customer_name}
                      </div>
                      <div className="lt-input" style={{ width: '100%', padding: '3px 4px', background: 'rgba(0,0,0,0.03)' }}>{hb.destination}</div>
                      <div className="lt-input" style={{ width: '100%', padding: '3px 4px', background: 'rgba(0,0,0,0.03)' }}>General</div>
                      <div className="lt-input" style={{ width: '100%', padding: '3px 4px', background: 'rgba(0,0,0,0.03)' }}>{hb.quantity || 1}</div>
                      <div className="lt-input" style={{ width: '100%', padding: '3px 4px', background: 'rgba(0,0,0,0.03)' }}>{hb.container_type}</div>
                      <div className="lt-input" style={{ width: '100%', padding: '3px 4px', background: 'rgba(0,0,0,0.03)' }}>—</div>
                      <div className="lt-input" style={{ width: '100%', padding: '3px 4px', background: 'rgba(0,0,0,0.03)' }}>—</div>
                      <div className="lt-input" style={{ width: '100%', padding: '3px 4px', background: 'rgba(0,0,0,0.03)' }}>—</div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Section 3: Carrier B/L Instructions */}
          {cbSection('mbl-carrierins', 'Carrier B/L Instructions', 'Carrier draft details')}
          {!hblCollapsed['mbl-carrierins'] && (
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, padding: '8px 0' }}>
              {cbInput('mbl', 'Carrier BL Ins. Reference', 'carrierBlInsRef')}
              {cbSelect('mbl', 'Category', 'category', ['', 'CUSTOMER', 'FORWARDER'])}
              {cbSelect('mbl', 'Master B/L Type', 'masterBlType', ['', 'ORIGINAL', 'SEAWAY BILL', 'EXPRESS RELEASE', 'TELEX RELEASE'])}
              {cbInput('mbl', 'Shipper Name *', 'shipperName')}
              {cbTextarea('mbl', 'Shipper Address (incl. Tel & Fax)', 'shipperAddress', 3, 'Full address with telephone and fax')}
              {cbInput('mbl', 'Consignee Name *', 'consigneeName')}
              {cbTextarea('mbl', 'Consignee Address (incl. Tel & Fax)', 'consigneeAddress', 3, 'Full address with telephone and fax')}
              {cbInput('mbl', 'Notify Party', 'notifyParty')}
              {cbTextarea('mbl', 'Notify Address (incl. Tel & Fax)', 'notifyAddress', 3, 'Full address with telephone and fax')}
              {cbInput('mbl', 'Detention Days', 'detentionDays')}
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, gridColumn: '1 / -1' }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, cursor: 'pointer' }}>
                  <input type="checkbox" checked={mblField('displayOnCarrierDraft') === 'true'}
                    onChange={e => setMblField('displayOnCarrierDraft', e.target.checked ? 'true' : '')} />
                  Display on Carrier Draft
                </label>
                <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, cursor: 'pointer', marginLeft: 16 }}>
                  <input type="checkbox" checked={mblField('displayContainerNumbers') === 'true'}
                    onChange={e => setMblField('displayContainerNumbers', e.target.checked ? 'true' : '')} />
                  Display Container Numbers
                </label>
              </div>
            </div>
          )}
        </div>

      {/* Notes */}
      <div>
        <label className="lt-label">Notes (optional)</label>
        <input className="lt-input" style={{ width: '100%' }} value={formNote}
          onChange={e => setFormNote(e.target.value)} placeholder="Internal notes..." />
      </div>
    </div>
  )
})() : (selectedItem.actionKind === 'booking-request' || selectedItem.actionKind === 'review-booking-request') && actionModal ? (() => {
  const isCS = selectedItem.actionKind === 'booking-request'
  const isReefer = bkContainers.some(c => c.type.includes('RF'))
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 0 }}>
      {/* Form header */}
      <div style={{ padding: '8px 14px', background: 'var(--accent)', borderRadius: '8px 8px 0 0', marginBottom: 1 }}>
        <span style={{ fontSize: 12, fontWeight: 600, color: '#fff', letterSpacing: 0.5 }}>BOOKING FORMAT REQUEST</span>
        {!isCS && <span style={{ fontSize: 11, color: 'rgba(255,255,255,0.7)', marginLeft: 10 }}>Submitted by CS — review and add RA number</span>}
      </div>
      {/* Fields table */}
      <div style={{ border: '1px solid var(--border)', borderRadius: '0 0 8px 8px', overflow: 'hidden' }}>
        {/* Carrier */}
        <div style={{ display: 'grid', gridTemplateColumns: '140px 1fr', borderBottom: '1px solid var(--border)' }}>
          <div style={{ padding: '8px 12px', background: 'var(--bg-card)', borderRight: '1px solid var(--border)', fontSize: 11, fontWeight: 600, color: 'var(--text-secondary)', display: 'flex', alignItems: 'center' }}>Carrier<span style={{ color: '#ef4444', marginLeft: 2 }}>*</span></div>
          <div style={{ padding: '4px 8px' }}>
            {actionModal?.sourceData?.acceptedQuotation?.lin_id && bkShippingLine ? (
              <span style={{ display: 'block', padding: '4px 0', fontSize: 12, fontWeight: 600, color: 'var(--text-primary)' }}>{bkShippingLine}</span>
            ) : (
              <select className="lt-input" style={{ width: '100%', border: 'none', background: 'transparent', padding: '4px 0' }}
                value={bkShippingLine} onChange={e => setBkShippingLine(e.target.value)}>
                <option value="">— Select carrier —</option>
                {linerList.map(l => <option key={l.lin_id} value={l.name}>{linerDisplay(l)}</option>)}
              </select>
            )}
          </div>
        </div>
        {/* Containers (dynamic list) */}
        <div style={{ display: 'grid', gridTemplateColumns: '140px 1fr', borderBottom: '1px solid var(--border)' }}>
          <div style={{ padding: '8px 12px', background: 'var(--bg-card)', borderRight: '1px solid var(--border)', fontSize: 11, fontWeight: 600, color: 'var(--text-secondary)', display: 'flex', alignItems: 'flex-start', paddingTop: 10 }}>
            Containers<span style={{ color: '#ef4444', marginLeft: 2 }}>*</span>
            <span style={{ fontSize: 9, color: 'var(--text-muted)', marginLeft: 4 }}>({bkContainers.reduce((s, c) => s + c.qty, 0)})</span>
          </div>
          <div style={{ padding: '4px 8px', display: 'flex', flexDirection: 'column', gap: 4 }}>
            {bkContainers.map((ctn, ci) => (
              <div key={ci} style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                <input className="lt-input" style={{ width: 48, border: '1px solid var(--border)', borderRadius: 4, background: 'transparent', padding: '3px 4px', textAlign: 'center' }}
                  type="number" min={1} value={ctn.qty}
                  onChange={e => setBkContainers((prev: {type: string; qty: number}[]) => prev.map((c: {type: string; qty: number}, i: number) => i === ci ? { ...c, qty: Math.max(1, parseInt(e.target.value) || 1) } : c))} />
                <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>×</span>
                <select className="lt-input" style={{ flex: 1, border: '1px solid var(--border)', borderRadius: 4, background: 'transparent', padding: '3px 4px', fontSize: 12 }}
                  value={ctn.type} onChange={e => setBkContainers((prev: {type: string; qty: number}[]) => prev.map((c: {type: string; qty: number}, i: number) => i === ci ? { ...c, type: e.target.value } : c))}>
                  <option value="20'GP">20' GP</option><option value="40'GP">40' GP</option>
                  <option value="40'HC">40' HC</option><option value="20'RF">20' RF (Reefer)</option>
                  <option value="40'RF">40' RF (Reefer)</option><option value="20'OT">20' OT (Open Top)</option>
                  <option value="40'OT">40' OT (Open Top)</option><option value="20'FR">20' FR (Flat Rack)</option>
                  <option value="40'FR">40' FR (Flat Rack)</option>
                </select>
                {bkContainers.length > 1 && (
                  <button type="button" onClick={() => setBkContainers((prev: {type: string; qty: number}[]) => prev.filter((_: {type: string; qty: number}, i: number) => i !== ci))}
                    style={{ border: 'none', background: 'none', cursor: 'pointer', color: '#ef4444', fontSize: 14, padding: '0 2px', lineHeight: 1 }}
                    title="Remove">×</button>
                )}
              </div>
            ))}
            <button type="button" onClick={() => setBkContainers((prev: {type: string; qty: number}[]) => [...prev, { type: "20'GP", qty: 1 }])}
              style={{ border: '1px dashed var(--border)', borderRadius: 4, background: 'transparent', cursor: 'pointer', padding: '3px 8px', fontSize: 11, color: 'var(--accent)', fontWeight: 600, alignSelf: 'flex-start', marginTop: 2 }}>
              + Add Container
            </button>
          </div>
        </div>
        {/* Commodity */}
        <div style={{ display: 'grid', gridTemplateColumns: '140px 1fr', borderBottom: '1px solid var(--border)' }}>
          <div style={{ padding: '8px 12px', background: 'var(--bg-card)', borderRight: '1px solid var(--border)', fontSize: 11, fontWeight: 600, color: 'var(--text-secondary)', display: 'flex', alignItems: 'center' }}>Commodity</div>
          <div style={{ padding: '4px 8px' }}>
            <input className="lt-input" style={{ width: '100%', border: 'none', background: 'transparent', padding: '4px 0' }}
              value={bkCommodity} onChange={e => setBkCommodity(e.target.value)} placeholder="e.g. Coconut Milk, Garments" />
          </div>
        </div>
        {/* Cargo Ready Date */}
        <div style={{ display: 'grid', gridTemplateColumns: '140px 1fr', borderBottom: '1px solid var(--border)' }}>
          <div style={{ padding: '8px 12px', background: 'var(--bg-card)', borderRight: '1px solid var(--border)', fontSize: 11, fontWeight: 600, color: 'var(--text-secondary)', display: 'flex', alignItems: 'center' }}>Cargo Ready Date<span style={{ color: '#ef4444', marginLeft: 2 }}>*</span></div>
          <div style={{ padding: '4px 8px' }}>
            <input className="lt-input" type="date" style={{ width: '100%', border: 'none', background: 'transparent', padding: '4px 0' }}
              value={bkCargoReadyDate} onChange={e => setBkCargoReadyDate(e.target.value)} />
          </div>
        </div>
        {/* Vessel + Vessel ETD */}
        <div style={{ display: 'grid', gridTemplateColumns: '140px 1fr 90px 1fr', borderBottom: '1px solid var(--border)' }}>
          <div style={{ padding: '8px 12px', background: 'var(--bg-card)', borderRight: '1px solid var(--border)', fontSize: 11, fontWeight: 600, color: 'var(--text-secondary)', display: 'flex', alignItems: 'center' }}>Vessel<span style={{ color: '#ef4444', marginLeft: 2 }}>*</span></div>
          <div style={{ padding: '4px 8px', borderRight: '1px solid var(--border)' }}>
            <input className="lt-input" style={{ width: '100%', border: 'none', background: 'transparent', padding: '4px 0' }}
              value={bkVessel} onChange={e => setBkVessel(e.target.value)} placeholder="e.g. MSC Asya" />
          </div>
          <div style={{ padding: '8px 8px', background: 'var(--bg-card)', borderRight: '1px solid var(--border)', fontSize: 11, fontWeight: 600, color: 'var(--text-secondary)', display: 'flex', alignItems: 'center' }}>ETD<span style={{ color: '#ef4444', marginLeft: 2 }}>*</span></div>
          <div style={{ padding: '4px 8px' }}>
            <input className="lt-input" type="date" style={{ width: '100%', border: 'none', background: 'transparent', padding: '4px 0' }}
              value={bkVesselEtd} onChange={e => setBkVesselEtd(e.target.value)} />
          </div>
        </div>
        {/* Voyage */}
        <div style={{ display: 'grid', gridTemplateColumns: '140px 1fr', borderBottom: '1px solid var(--border)' }}>
          <div style={{ padding: '8px 12px', background: 'var(--bg-card)', borderRight: '1px solid var(--border)', fontSize: 11, fontWeight: 600, color: 'var(--text-secondary)', display: 'flex', alignItems: 'center' }}>Voyage<span style={{ color: '#ef4444', marginLeft: 2 }}>*</span></div>
          <div style={{ padding: '4px 8px' }}>
            <input className="lt-input" style={{ width: '100%', border: 'none', background: 'transparent', padding: '4px 0' }}
              value={bkVoyage} onChange={e => setBkVoyage(e.target.value)} placeholder="e.g. MA622R" />
          </div>
        </div>
        {/* POD */}
        <div style={{ display: 'grid', gridTemplateColumns: '140px 1fr', borderBottom: '1px solid var(--border)' }}>
          <div style={{ padding: '8px 12px', background: 'var(--bg-card)', borderRight: '1px solid var(--border)', fontSize: 11, fontWeight: 600, color: 'var(--text-secondary)', display: 'flex', alignItems: 'center' }}>POD</div>
          <div style={{ padding: '4px 8px' }}>
            <input className="lt-input" style={{ width: '100%', border: 'none', background: 'transparent', padding: '4px 0' }}
              value={bkPod} onChange={e => setBkPod(e.target.value)} placeholder="Port of Discharge" />
          </div>
        </div>
        {/* Customer */}
        <div style={{ display: 'grid', gridTemplateColumns: '140px 1fr', borderBottom: '1px solid var(--border)' }}>
          <div style={{ padding: '8px 12px', background: 'var(--bg-card)', borderRight: '1px solid var(--border)', fontSize: 11, fontWeight: 600, color: 'var(--text-secondary)', display: 'flex', alignItems: 'center' }}>Customer</div>
          <div style={{ padding: '8px 10px', fontSize: 12, fontWeight: 600, color: 'var(--text)' }}>{selectedItem.customerName}</div>
        </div>
        {/* Agreed Rate + Rate Remark */}
        <div style={{ display: 'grid', gridTemplateColumns: '140px 1fr 100px 1fr', borderBottom: '1px solid var(--border)' }}>
          <div style={{ padding: '8px 12px', background: 'var(--bg-card)', borderRight: '1px solid var(--border)', fontSize: 11, fontWeight: 600, color: 'var(--text-secondary)', display: 'flex', alignItems: 'center' }}>Agreed Rate<span style={{ color: '#ef4444', marginLeft: 2 }}>*</span></div>
          <div style={{ padding: '4px 8px', borderRight: '1px solid var(--border)', display: 'flex', alignItems: 'center', gap: 4 }}>
            <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>$</span>
            <input className="lt-input" type="number" min={0} step="any" style={{ width: '100%', border: 'none', background: 'transparent', padding: '4px 0' }}
              value={bkAgreedRate} onChange={e => { const v = e.target.value; if (v === '' || /^\d*\.?\d*$/.test(v)) setBkAgreedRate(v) }} placeholder="e.g. 1200" />
          </div>
          <div style={{ padding: '8px 8px', background: 'var(--bg-card)', borderRight: '1px solid var(--border)', fontSize: 11, fontWeight: 600, color: 'var(--text-secondary)', display: 'flex', alignItems: 'center' }}>Rate Remark</div>
          <div style={{ padding: '4px 8px' }}>
            <input className="lt-input" style={{ width: '100%', border: 'none', background: 'transparent', padding: '4px 0' }}
              value={bkRateRemark} onChange={e => setBkRateRemark(e.target.value)} placeholder="e.g. As per contract, TBD" />
          </div>
        </div>
        {/* Delivery Term */}
        <div style={{ display: 'grid', gridTemplateColumns: '140px 1fr', borderBottom: '1px solid var(--border)' }}>
          <div style={{ padding: '8px 12px', background: 'var(--bg-card)', borderRight: '1px solid var(--border)', fontSize: 11, fontWeight: 600, color: 'var(--text-secondary)', display: 'flex', alignItems: 'center' }}>Delivery Term<span style={{ color: '#ef4444', marginLeft: 2 }}>*</span></div>
          <div style={{ padding: '4px 8px' }}>
            <input className="lt-input" style={{ width: '100%', border: 'none', background: 'transparent', padding: '4px 0' }}
              value={bkDeliveryTerm} onChange={e => setBkDeliveryTerm(e.target.value)} placeholder="CY/CY" />
          </div>
        </div>
        {/* HS Code */}
        <div style={{ display: 'grid', gridTemplateColumns: '140px 1fr', borderBottom: '1px solid var(--border)' }}>
          <div style={{ padding: '8px 12px', background: 'var(--bg-card)', borderRight: '1px solid var(--border)', fontSize: 11, fontWeight: 600, color: 'var(--text-secondary)', display: 'flex', alignItems: 'center' }}>HS Code<span style={{ color: '#ef4444', marginLeft: 2 }}>*</span></div>
          <div style={{ padding: '4px 8px' }}>
            <input className="lt-input" style={{ width: '100%', border: 'none', background: 'transparent', padding: '4px 0' }}
              value={bkHsCode} onChange={e => setBkHsCode(e.target.value)} placeholder="Harmonized System code" />
          </div>
        </div>
        {/* Special Instructions header */}
        <div style={{ padding: '7px 12px', background: 'rgba(15,143,168,0.12)', borderBottom: '1px solid var(--border)' }}>
          <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--accent)', letterSpacing: 0.4 }}>SPECIAL INSTRUCTIONS</span>
        </div>
        {/* Contract No + RA No (mutually exclusive) */}
        <div style={{ display: 'grid', gridTemplateColumns: '140px 1fr 90px 1fr', borderBottom: '1px solid var(--border)' }}>
          <div style={{ padding: '8px 12px', background: 'var(--bg-card)', borderRight: '1px solid var(--border)', fontSize: 11, fontWeight: 600, color: bkRaNumber ? 'var(--text-muted)' : 'var(--text-secondary)', display: 'flex', alignItems: 'center' }}>Contract No</div>
          <div style={{ padding: '4px 8px', borderRight: '1px solid var(--border)', opacity: bkRaNumber ? 0.4 : 1 }}>
            <input className="lt-input" style={{ width: '100%', border: 'none', background: 'transparent', padding: '4px 0' }}
              value={bkContractNo} onChange={e => { setBkContractNo(e.target.value); if (e.target.value) setBkRaNumber('') }}
              disabled={!!bkRaNumber} placeholder={bkRaNumber ? 'N/A (RA No is set)' : 'e.g. 26-751GAC'} />
          </div>
          <div style={{ padding: '8px 8px', background: bkContractNo ? 'var(--bg-card)' : 'rgba(22,163,74,0.06)', borderRight: '1px solid var(--border)', fontSize: 11, fontWeight: 600, color: bkContractNo ? 'var(--text-muted)' : '#16a34a', display: 'flex', alignItems: 'center' }}>RA No</div>
          <div style={{ padding: '4px 8px', opacity: bkContractNo ? 0.4 : 1 }}>
            <input className="lt-input" style={{ width: '100%', border: 'none', background: 'transparent', padding: '4px 0', fontWeight: 600 }}
              value={bkRaNumber} onChange={e => { setBkRaNumber(e.target.value); if (e.target.value) setBkContractNo('') }}
              disabled={!!bkContractNo} placeholder={bkContractNo ? 'N/A (Contract is set)' : 'Liner booking ref'} />
          </div>
        </div>
        {bkContractNo && bkRaNumber && (
          <div style={{ padding: '6px 12px', background: '#fef2f2', color: '#dc2626', fontSize: 11, fontWeight: 600 }}>
            A customer cannot have both Contract No and RA No. Please clear one.
          </div>
        )}
        {/* Specific Routing */}
        <div style={{ display: 'grid', gridTemplateColumns: '140px 1fr', borderBottom: '1px solid var(--border)' }}>
          <div style={{ padding: '8px 12px', background: 'var(--bg-card)', borderRight: '1px solid var(--border)', fontSize: 11, fontWeight: 600, color: 'var(--text-secondary)', display: 'flex', alignItems: 'center' }}>Specific Routing</div>
          <div style={{ padding: '4px 8px' }}>
            <input className="lt-input" style={{ width: '100%', border: 'none', background: 'transparent', padding: '4px 0' }}
              value={bkSpecificRouting} onChange={e => setBkSpecificRouting(e.target.value)} placeholder="e.g. via Singapore, avoid Suez" />
          </div>
        </div>
        {/* BL Type */}
        <div style={{ display: 'grid', gridTemplateColumns: '140px 1fr', borderBottom: '1px solid var(--border)' }}>
          <div style={{ padding: '8px 12px', background: 'var(--bg-card)', borderRight: '1px solid var(--border)', fontSize: 11, fontWeight: 600, color: 'var(--text-secondary)', display: 'flex', alignItems: 'center' }}>BL Type<span style={{ color: '#ef4444', marginLeft: 2 }}>*</span></div>
          <div style={{ padding: '6px 10px', display: 'flex', gap: 16, alignItems: 'center' }}>
            {(['OBL', 'Seaway Bill'] as const).map(t => (
              <label key={t} style={{ display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer', fontSize: 12, color: 'var(--text-secondary)' }}>
                <input type="radio" name="rp-bk-bl-type" checked={bkBlType === t} onChange={() => setBkBlType(t)} />{t}
              </label>
            ))}
          </div>
        </div>
        {/* Booking Type */}
        <div style={{ display: 'grid', gridTemplateColumns: '140px 1fr', borderBottom: '1px solid var(--border)' }}>
          <div style={{ padding: '8px 12px', background: 'var(--bg-card)', borderRight: '1px solid var(--border)', fontSize: 11, fontWeight: 600, color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', lineHeight: 1.3 }}>If MKL/SAF<br /><span style={{ fontWeight: 400 }}>(Spot/FAK)</span></div>
          <div style={{ padding: '6px 10px', display: 'flex', gap: 16, alignItems: 'center' }}>
            {(['Spot', 'FAK'] as const).map(t => (
              <label key={t} style={{ display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer', fontSize: 12, color: 'var(--text-secondary)' }}>
                <input type="radio" name="rp-bk-booking-type" checked={bkBookingType === t} onChange={() => setBkBookingType(t)} />{t} Booking
              </label>
            ))}
          </div>
        </div>
        {/* Reefer Temp / PTI */}
        <div style={{ display: 'grid', gridTemplateColumns: '140px 1fr', borderBottom: '1px solid var(--border)' }}>
          <div style={{ padding: '8px 12px', background: isReefer ? 'rgba(14,165,233,0.08)' : 'var(--bg-card)', borderRight: '1px solid var(--border)', fontSize: 11, fontWeight: 600, color: isReefer ? '#0ea5e9' : 'var(--text-muted)', display: 'flex', alignItems: 'center' }}>Reefer/PTI</div>
          <div style={{ padding: '4px 8px' }}>
            <input className="lt-input" style={{ width: '100%', border: 'none', background: 'transparent', padding: '4px 0' }}
              value={bkReeferTemp} onChange={e => setBkReeferTemp(e.target.value)}
              placeholder={isReefer ? 'e.g. -18°C, PTI required' : 'N/A'} />
          </div>
        </div>
        {/* Delivery Agent */}
        <div style={{ display: 'grid', gridTemplateColumns: '140px 1fr' }}>
          <div style={{ padding: '8px 12px', background: 'var(--bg-card)', borderRight: '1px solid var(--border)', fontSize: 11, fontWeight: 600, color: 'var(--text-secondary)', display: 'flex', alignItems: 'center' }}>Delivery Agent</div>
          <div style={{ padding: '4px 8px' }}>
            <input className="lt-input" style={{ width: '100%', border: 'none', background: 'transparent', padding: '4px 0' }}
              value={bkDeliveryAgent} onChange={e => setBkDeliveryAgent(e.target.value)} placeholder="Will advise / agent name" />
          </div>
        </div>
      </div>
      {/* Submit */}
      {(() => {
        const missingFields: string[] = []
        if (!bkShippingLine) missingFields.push('Carrier')
        if (!bkContainers.length) missingFields.push('Containers')
        if (!bkVessel) missingFields.push('Vessel')
        if (!bkVesselEtd) missingFields.push('ETD')
        if (!bkVoyage) missingFields.push('Voyage')
        if (!bkCargoReadyDate) missingFields.push('Cargo Ready Date')
        if (!bkAgreedRate) missingFields.push('Agreed Rate')
        if (!bkDeliveryTerm) missingFields.push('Delivery Term')
        if (!bkHsCode) missingFields.push('HS Code')
        if (!bkBlType) missingFields.push('BL Type')
        const bookingDisabled = missingFields.length > 0
        return (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 20 }}>
            {bookingDisabled && (
              <div style={{ fontSize: 11, color: '#dc2626', padding: '0 2px' }}>
                Missing required fields: {missingFields.join(', ')}
              </div>
            )}
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
              <button className="db-btn primary" onClick={handleModalSubmit} disabled={bookingDisabled}
                style={bookingDisabled ? { opacity: 0.4, cursor: 'not-allowed' } : {}}>
                {isCS
                  ? <><Ship size={12} /> Create Booking &amp; Send to Procurement</>
                  : <><Ship size={12} /> Assign RA Number &amp; Move to Booking</>
                }
              </button>
            </div>
          </div>
        )
      })()}
    </div>
  )
})() : selectedItem.actionKind === 'send-to-customer' && actionModal ? (() => {
  const ctx = actionModal.previousContext
  const quotationFromLog = ctx?.notes?.match(/Quotation:\n([\s\S]+)/)?.[1] ?? ''
  const stcInquiry = actionModal.sourceData.inquiry as Inquiry
  // Fallback: extract plain text from backend body_html if no local quotation content
  const unsentQuote = unsentQuotations.find(q => q.inq_id === stcInquiry.inq_id)
  let quotationText = quotationContent || quotationFromLog
  if (!quotationText && unsentQuote?.body_html) {
    const tmp = document.createElement('div')
    tmp.innerHTML = unsentQuote.body_html
    quotationText = (tmp.textContent || tmp.innerText || '').replace(/\n{3,}/g, '\n\n').trim()
  }
  const stcContainer = actionModal.sourceData.container as ContainerLine | undefined
  const stcRr = actionModal.sourceData.rateRequest as CompletedRateRequest | undefined
  const stcOptions = stcRr?.options?.filter(o => o.rate && selectedRateOptionIds.has(o.option_id)) ?? []
  const canAttachQuotation = stcOptions.length > 0
  const computeFinal = (optId: number, baseRate: number) => {
    const ovr = optionOverrides[optId]
    if (!ovr) return baseRate
    return ovr.isPercentage ? baseRate * (1 + ovr.margin / 100) : baseRate + ovr.margin
  }
  const emailSubject = `Quotation for ${stcInquiry.customer_name} — ${stcInquiry.id}`

  // Resolve quote_id for fetching the saved PDF from S3
  const resolvedQuoteId = lastQuotationId ?? lookupQuotationId(stcInquiry.inq_id) ?? unsentQuote?.quote_id ?? (stcInquiry as any).quotation_id ?? null

  const handleOpenOutlook = () => {
    openMailto(customerContactEmail, emailSubject, quotationText)
  }
  const handleDownloadPdf = () => {
    if (!resolvedQuoteId) return
    setPdfDownloading(true)
    apiGetQuotationFile(resolvedQuoteId)
      .then(res => {
        window.open(res.download_url, '_blank')
        setPdfDownloaded(true)
      })
      .catch(err => {
        console.error('[Workspace] Failed to fetch quotation file:', err)
        alert('Could not download the quotation file. It may not have been saved yet.')
      })
      .finally(() => setPdfDownloading(false))
  }

  const stcDisabled =
    (sendMethod === 'email' && (!customerContactEmail.trim() || !customerContactEmail.includes('@') || !emailConfirmed)) ||
    (sendMethod === 'whatsapp' && !waConfirmed)

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      {ctx && (
        <div className="ws-context-card" style={{ marginTop: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 4 }}>
            <User size={11} style={{ color: 'var(--text-muted)' }} />
            <span style={{ fontSize: 11, fontWeight: 600, color: 'var(--text-secondary)' }}>
              {empName(ctx.actor_id)} ({ROLE_LABELS[ctx.actor_role]})
            </span>
          </div>
          <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{ctx.action}</div>
        </div>
      )}

      {/* Quotation preview — collapsible, plain text only */}
      {quotationText && (
        <div style={{ border: '1px solid var(--border)', borderRadius: 8, overflow: 'hidden' }}>
          <button type="button" onClick={() => setDraftCollapsed(c => !c)}
            style={{ width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '8px 12px', background: 'var(--bg-card)', border: 'none', cursor: 'pointer' }}>
            <span style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11, fontWeight: 700, color: '#0f8fa8', textTransform: 'uppercase' as const, letterSpacing: '0.05em' }}>
              <FileText size={12} /> Quotation Preview
            </span>
            <ChevronDown size={13} style={{ color: 'var(--text-muted)', transform: draftCollapsed ? 'rotate(-90deg)' : 'rotate(0deg)', transition: 'transform 0.15s' }} />
          </button>
          {!draftCollapsed && (
            <div className="ws-doc-body" style={{ whiteSpace: 'pre-wrap', fontSize: 11, lineHeight: 1.5, maxHeight: 240, overflowY: 'auto', padding: '10px 12px', borderTop: '1px solid var(--border)' }}>
              {quotationText}
            </div>
          )}
        </div>
      )}

      {/* Send method toggle */}
      <div>
        <label className="lt-label">Send Method</label>
        <div style={{ display: 'flex', gap: 8, marginTop: 4 }}>
          <button
            className={`db-btn ${sendMethod === 'email' ? 'primary' : ''}`}
            style={sendMethod !== 'email' ? { background: 'var(--bg-card)', border: '1px solid var(--border)', color: 'var(--text-secondary)' } : {}}
            onClick={() => { setSendMethod('email'); setEmailConfirmed(false) }}
          >
            <Mail size={13} style={{ marginRight: 4 }} /> Email
          </button>
          <button
            className={`db-btn ${sendMethod === 'whatsapp' ? 'primary' : ''}`}
            style={sendMethod === 'whatsapp' ? { background: '#25d366', borderColor: '#25d366' } : { background: 'var(--bg-card)', border: '1px solid var(--border)', color: 'var(--text-secondary)' }}
            onClick={() => { setSendMethod('whatsapp'); setEmailConfirmed(false) }}
          >
            <MessageCircle size={13} style={{ marginRight: 4 }} /> WhatsApp
          </button>
        </div>
      </div>

      {/* Email fields */}
      {sendMethod === 'email' && (
        <>
          <div>
            <label className="lt-label">Customer Email <span style={{ color: '#dc2626' }}>*</span></label>
            <input className="lt-input" style={{ width: '100%' }} type="email"
              value={customerContactEmail} onChange={e => setCustomerContactEmail(e.target.value)}
              placeholder="customer@example.com" autoFocus />
          </div>
          {customerContactEmail.includes('@') && (
            <>
              {/* Download quotation PDF from S3 */}
              {resolvedQuoteId && (
                <button className="db-btn" type="button" onClick={handleDownloadPdf} disabled={pdfDownloading}
                  style={{ background: pdfDownloaded ? '#16a34a' : 'var(--bg-card)', border: `1px solid ${pdfDownloaded ? '#16a34a' : 'var(--border)'}`, color: pdfDownloaded ? '#fff' : 'var(--text-secondary)', width: '100%' }}>
                  {pdfDownloading
                    ? <><FileText size={13} style={{ marginRight: 6 }} /> Downloading...</>
                    : pdfDownloaded
                      ? <><FileText size={13} style={{ marginRight: 6 }} /> Downloaded — attach to email</>
                      : <><FileText size={13} style={{ marginRight: 6 }} /> Download Quotation PDF</>
                  }
                </button>
              )}
              {/* Open Outlook compose with quotation text in body */}
              <button className="db-btn" type="button" onClick={handleOpenOutlook}
                style={{ background: '#0078d4', borderColor: '#0078d4', color: '#fff', width: '100%' }}>
                <Mail size={13} style={{ marginRight: 6 }} /> Open in Outlook
              </button>
              <div style={{ fontSize: 11, color: 'var(--text-muted)', padding: '0 2px', lineHeight: 1.4 }}>
                {resolvedQuoteId
                  ? 'Download the PDF first, then open Outlook and attach it to the email before sending.'
                  : 'Opens Outlook with the quotation text. Attach any files manually if needed.'}
              </div>
              <div style={{ padding: '10px 14px', background: 'rgba(0,120,212,0.06)', border: '1px solid rgba(0,120,212,0.2)', borderRadius: 8 }}>
                <label style={{ display: 'flex', alignItems: 'flex-start', gap: 8, cursor: 'pointer', fontSize: 12, color: 'var(--text-secondary)' }}>
                  <input type="checkbox" checked={emailConfirmed} onChange={e => setEmailConfirmed(e.target.checked)} style={{ marginTop: 2 }} />
                  <span>
                    I confirm that I have sent this quotation to the customer via email.
                    <span style={{ display: 'block', fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>
                      Download the PDF, open Outlook, attach the file, verify the content, send it, then check this box.
                    </span>
                  </span>
                </label>
              </div>
            </>
          )}
        </>
      )}

      {/* WhatsApp fields */}
      {sendMethod === 'whatsapp' && (
        <>
          <div>
            <label className="lt-label">Customer WhatsApp Number <span style={{ color: '#dc2626' }}>*</span></label>
            <input className="lt-input" style={{ width: '100%' }}
              value={customerContactPhone} onChange={e => setCustomerContactPhone(e.target.value)}
              placeholder="+94 7X XXX XXXX" autoFocus />
          </div>
          {customerContactPhone.replace(/\s/g, '').length >= 8 && (
            <>
              {/* Download quotation PDF for WhatsApp attachment */}
              {resolvedQuoteId && (
                <button className="db-btn" type="button" onClick={handleDownloadPdf} disabled={pdfDownloading}
                  style={{ background: pdfDownloaded ? '#16a34a' : 'var(--bg-card)', border: `1px solid ${pdfDownloaded ? '#16a34a' : 'var(--border)'}`, color: pdfDownloaded ? '#fff' : 'var(--text-secondary)', width: '100%' }}>
                  {pdfDownloading
                    ? <><FileText size={13} style={{ marginRight: 6 }} /> Downloading...</>
                    : pdfDownloaded
                      ? <><FileText size={13} style={{ marginRight: 6 }} /> Downloaded — attach to WhatsApp</>
                      : <><FileText size={13} style={{ marginRight: 6 }} /> Download Quotation PDF</>
                  }
                </button>
              )}
              {/* Open WhatsApp with pre-filled message */}
              <button className="db-btn" type="button"
                onClick={() => {
                  const phone = customerContactPhone.replace(/[\s\-()]/g, '').replace(/^\+/, '')
                  const waUrl = `https://web.whatsapp.com/send?phone=${phone}&text=${encodeURIComponent(quotationText)}`
                  window.open(waUrl, '_blank')
                }}
                style={{ background: '#25d366', borderColor: '#25d366', color: '#fff', width: '100%' }}>
                <MessageCircle size={13} style={{ marginRight: 6 }} /> Open in WhatsApp
              </button>
              <div style={{ fontSize: 11, color: 'var(--text-muted)', padding: '0 2px', lineHeight: 1.4 }}>
                {resolvedQuoteId
                  ? 'Download the PDF first, then open WhatsApp and attach it to the chat before sending.'
                  : 'Opens WhatsApp Web with the quotation text pre-filled.'}
              </div>
              <div style={{ padding: '10px 14px', background: 'rgba(37,211,102,0.06)', border: '1px solid rgba(37,211,102,0.2)', borderRadius: 8 }}>
                <label style={{ display: 'flex', alignItems: 'flex-start', gap: 8, cursor: 'pointer', fontSize: 12, color: 'var(--text-secondary)' }}>
                  <input type="checkbox" checked={waConfirmed} onChange={e => setWaConfirmed(e.target.checked)} style={{ marginTop: 2 }} />
                  <span>
                    I confirm that I have sent this quotation to the customer via WhatsApp.
                    <span style={{ display: 'block', fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>
                      Download the PDF, open WhatsApp, attach the file, verify the content, send it, then check this box.
                    </span>
                  </span>
                </label>
              </div>
            </>
          )}
        </>
      )}

      <div>
        <label className="lt-label">Notes (optional)</label>
        <input className="lt-input" style={{ width: '100%' }} value={formNote}
          onChange={e => setFormNote(e.target.value)}
          placeholder="Any additional notes..." />
      </div>

      {/* Submit */}
      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, paddingTop: 18, borderTop: '1px solid #eef2f6' }}>
        <button
          className="db-btn primary"
          disabled={stcDisabled}
          style={
            sendMethod === 'whatsapp' && waConfirmed ? { background: '#25d366', borderColor: '#25d366' } :
            sendMethod === 'email' && customerContactEmail.includes('@') && emailConfirmed ? {} :
            stcDisabled ? { opacity: 0.4, cursor: 'not-allowed' } : {}
          }
          onClick={handleModalSubmit}
        >
          {sendMethod === 'email' ? <><Mail size={12} /> Send via Email</> : <><MessageCircle size={12} /> Confirm WhatsApp Sent</>}
        </button>
      </div>
    </div>
  )
})() : (
  // Default fallback — safety net for unknown/future action kinds.
  // For action kinds that already fire immediately when the card is clicked
  // (navigate-away, modal-open, or workflow-advance), skip the button entirely
  // so the right panel just shows item context without a redundant intermediary.
  (() => {
    const IMMEDIATE_KINDS = new Set([
      'check-rates', 'check-inttra-rates',
      'confirm-booking', 'bl-approval',
      'verify-kyc', 'approve-quote', 'record-master-bl', 'create-house-bl',
      'acknowledge-procurement', 'advance-workflow',
    ])
    const isImmediate = IMMEDIATE_KINDS.has(selectedItem.actionKind)
    return (
      <div style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: 14, padding: 24, boxShadow: '0 1px 2px rgba(15,23,42,0.03)' }}>
        <div style={{ fontSize: 16, fontWeight: 700, marginBottom: 18, color: 'var(--text)' }}>{selectedItem.actionLabel}</div>
        <div style={{ fontSize: 13, color: '#64748b', marginBottom: 18 }}>{selectedItem.subtitle}</div>
        {!isImmediate && (
          <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', paddingTop: 18, borderTop: '1px solid #eef2f6' }}>
            <button
              className="db-btn primary"
              style={{ display: 'flex', alignItems: 'center', gap: 6 }}
              onClick={() => handleAction(selectedItem)}
            >
              {selectedItem.actionLabel} <ChevronRight size={13} />
            </button>
          </div>
        )}
      </div>
    )
  })()
)}
    </>
  )
}
