// InlineStepForms -- extracted from Workspace.tsx ternary chain
import React from "react"
import { ChevronRight } from "lucide-react"
import type { Booking, LinerRecord, ReleaseOrderFields } from "../../../types"
import type { QuotationOptionRow, UnsentQuotation, HsCodeRecord, PackageTypeRecord } from "../../../api"
import type { CompletedRateRequest, BackendValidationResult } from "../../../types"
import type { WorkspaceItem, BlContainerRow, MblContainerRow, QuotationOptionOverride, AdditionalCharge } from "./types"
import { buildRateSection } from "./utils"
import { Button } from "../../ui"
import { renderSendKycStep } from "./steps/SendKyc"
import { renderPrepareQuotationStep } from "./steps/PrepareQuotation"
import { renderCustomerResponseStep } from "./steps/CustomerResponse"
import { renderRecordCutoffStep } from "./steps/RecordCutoff"
import { renderRequestSiStep } from "./steps/RequestSi"
import { renderSendPreAdviceStep } from "./steps/SendPreAdvice"
import { renderSendPreAlertStep } from "./steps/SendPreAlert"
import { renderReleaseBookingStep } from "./steps/ReleaseBooking"
import { renderAttachReleaseOrderStep } from "./steps/AttachReleaseOrder"
import { renderConfirmLinerBookingStep } from "./steps/ConfirmLinerBooking"
import { renderSubmitSiStep } from "./steps/SubmitSi"
import { renderGenerateSiStep } from "./steps/GenerateSi"
import { renderSaveVesselScheduleStep } from "./steps/SaveVesselSchedule"
import { renderCreateVesselBookingStep } from "./steps/CreateVesselBooking"
import { renderCreateHblStep } from "./steps/CreateHbl"
import { renderCreateBlStep } from "./steps/CreateBl"
import { renderBookingRequestStep } from "./steps/BookingRequest"
import { renderSendToCustomerStep } from "./steps/SendToCustomer"
import type { StepContext } from "./steps/context"

export { ConfirmCheck, ContextCard, DraftPanel, SendMethodToggle } from "./shared/components"
export { SELECTED_DANGER, SELECTED_SUCCESS } from "./shared/styles"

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
  kycAddrLine1: string; setKycAddrLine1: (v: string) => void
  kycAddrLine2: string; setKycAddrLine2: (v: string) => void
  kycCountryCode: string; setKycCountryCode: (v: string) => void
  kycPostalCode: string; setKycPostalCode: (v: string) => void
  kycInttraCompanyId: string; setKycInttraCompanyId: (v: string) => void
  customerDecision: "accepted" | "rejected"; setCustomerDecision: (v: "accepted" | "rejected") => void
  quotationOptions: QuotationOptionRow[]; quotationOptionsLoading: boolean
  acceptedOptionIds: Record<number, number>; setAcceptedOptionIds: React.Dispatch<React.SetStateAction<Record<number, number>>>
  selectedRateOptionIds: Set<number>; setSelectedRateOptionIds: React.Dispatch<React.SetStateAction<Set<number>>>
  bestRateOptionId: number | null; setBestRateOptionId: (v: number | null) => void
  optionOverrides: Record<number, QuotationOptionOverride>; setOptionOverrides: React.Dispatch<React.SetStateAction<Record<number, QuotationOptionOverride>>>
  globalAdditionalCharges: AdditionalCharge[]; setGlobalAdditionalCharges: React.Dispatch<React.SetStateAction<AdditionalCharge[]>>
  quotationContent: string; setQuotationContent: React.Dispatch<React.SetStateAction<string>>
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
  hsCodes: HsCodeRecord[]
  packageTypes: PackageTypeRecord[]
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

export default function InlineStepForms(props: InlineStepFormsProps) {
  const {
    selectedItem, actionModal, handleAction,
    selectedRateOptionIds, bestRateOptionId, linerList, optionOverrides, setQuotationContent, setQuoteCopied,
    globalAdditionalCharges,
  } = props
  // PDF download state for send-to-customer step
  const [pdfDownloading, setPdfDownloading] = React.useState(false)
  const [pdfDownloaded, setPdfDownloaded] = React.useState(false)
  // Prepare Quotation: the Final amount being typed (shown as typed until the field loses focus)
  const [finalAmountDraft, setFinalAmountDraft] = React.useState<{ optionId: number; value: string } | null>(null)
  // Prepare Quotation: which option rows have expanded surcharge/additional-charges panels
  const [expandedOptionIds, setExpandedOptionIds] = React.useState<Set<number>>(new Set())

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
    const globalChargesTotal = globalAdditionalCharges.reduce((s, c) => s + c.amount, 0)
    const rateSection = buildRateSection(rr, selectedArr, bestRateOptionId, linerList, actionModal.previousContext, optionOverrides, globalChargesTotal)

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
  }, [selectedRateOptionIds, bestRateOptionId, optionOverrides, globalAdditionalCharges]) // eslint-disable-line react-hooks/exhaustive-deps

  const stepCtx: StepContext = { ...props, pdfDownloading, setPdfDownloading, pdfDownloaded, setPdfDownloaded, finalAmountDraft, setFinalAmountDraft, expandedOptionIds, setExpandedOptionIds }

  return (
    <>
{selectedItem.actionKind === 'send-kyc' && actionModal ? renderSendKycStep(stepCtx, actionModal)
: selectedItem.actionKind === 'prepare-quotation' && actionModal ? renderPrepareQuotationStep(stepCtx, actionModal)
: selectedItem.actionKind === 'customer-response' && actionModal ? renderCustomerResponseStep(stepCtx, actionModal)
: selectedItem.actionKind === 'record-cutoff' && actionModal ? renderRecordCutoffStep(stepCtx, actionModal)
: selectedItem.actionKind === 'request-si' && actionModal ? renderRequestSiStep(stepCtx, actionModal)
: selectedItem.actionKind === 'send-pre-advice' && actionModal ? renderSendPreAdviceStep(stepCtx, actionModal)
: selectedItem.actionKind === 'send-pre-alert' && actionModal ? renderSendPreAlertStep(stepCtx, actionModal)
: selectedItem.actionKind === 'release-booking' && actionModal ? renderReleaseBookingStep(stepCtx, actionModal)
: selectedItem.actionKind === 'attach-release-order' ? renderAttachReleaseOrderStep(stepCtx)
: selectedItem.actionKind === 'confirm-liner-booking' && actionModal ? renderConfirmLinerBookingStep(stepCtx, actionModal)
: selectedItem.actionKind === 'submit-si' && actionModal ? renderSubmitSiStep(stepCtx, actionModal)
: selectedItem.actionKind === 'generate-si' && actionModal ? renderGenerateSiStep(stepCtx, actionModal)
: selectedItem.actionKind === 'save-vessel-schedule' && actionModal ? renderSaveVesselScheduleStep(stepCtx, actionModal)
: selectedItem.actionKind === 'create-vessel-booking' && actionModal ? renderCreateVesselBookingStep(stepCtx, actionModal)
: selectedItem.actionKind === 'create-hbl' && actionModal ? renderCreateHblStep(stepCtx, actionModal)
: selectedItem.actionKind === 'create-bl' && actionModal ? renderCreateBlStep(stepCtx)
: (selectedItem.actionKind === 'booking-request' || selectedItem.actionKind === 'review-booking-request') && actionModal ? renderBookingRequestStep(stepCtx, actionModal)
: selectedItem.actionKind === 'send-to-customer' && actionModal ? renderSendToCustomerStep(stepCtx, actionModal)
: (
  // Default fallback - safety net for unknown/future action kinds.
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
      <div className="rounded-card border border-line-soft bg-surface p-6">
        <div className="mb-4 text-title font-bold text-fg">{selectedItem.actionLabel}</div>
        <div className="mb-4 text-control text-fg-muted">{selectedItem.subtitle}</div>
        {!isImmediate && (
          <div className="flex justify-end gap-2.5 border-t border-line-soft pt-4">
            <Button variant="primary" onClick={() => handleAction(selectedItem)}>
              {selectedItem.actionLabel} <ChevronRight size={14} aria-hidden="true" />
            </Button>
          </div>
        )}
      </div>
    )
  })()
)}
    </>
  )
}
