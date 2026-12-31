import type { Dispatch, SetStateAction } from 'react'
import { Navigate, Route, Routes } from 'react-router'
import {
  PAGE_IDS, pagePath,
  type PageId, type Inquiry, type Task, type Followup, type Customer, type Quote, type Shipment, type Booking,
  type MissingItem, type WorkflowStage, type ActivityEntry, type ContainerLine, type ClientRecord,
  type ContactPersonRecord, type VesselSchedule, type LinerRecord, type CompletedRateRequest, type Employee,
} from '../types'
import {
  apiGetKycRequests,
  type apiPatchInquiry, type apiPatchCommodity, type apiPatchContainer,
  type KycPendingClient, type KycRequestRecord, type PendingConfirmationBooking,
  type UnsentQuotation, type SentQuotationRow, type AcceptedQuotationRow,
  type HsCodeRecord, type PackageTypeRecord,
} from '../api'
import {
  Dashboard, ChatAssistant, InquiryList, RateList, Followups, Customers, Quotations, Shipments, KYCForm,
  Workspace, BookingList, NewInquiry, RfqNew, RecordRate, RateCheck, Schedules, TrackAndTrace, Profile, RateAccess,
  Approvals, MarginLimits,
} from './pages'
import { AccessRefused, PageNotFound, NoRateCheck } from './fallbacks'
import type { Flash, RateCheckContext } from './types'
import type { Level } from '../lib/access'
import type { SalesRecordActions } from './actions/salesRecords'
import type { BookingActions } from './actions/bookings'
import type { InquiryActions } from './actions/inquiries'

// What the routes read from App's render. Built once per render in App.tsx.
export type RoutesContext = SalesRecordActions & BookingActions & InquiryActions & {
  inquiries: Inquiry[]
  tasks: Task[]
  followups: Followup[]
  missingItems: MissingItem[]
  quotes: Quote[]
  customers: Customer[]
  linerList: LinerRecord[]
  linersLoaded: boolean
  quotePrefillCustomer: string | null
  shipments: Shipment[]
  bookings: Booking[]
  activityLog: ActivityEntry[]
  pendingConfirmationBookings: PendingConfirmationBooking[]
  pendingConfirmationLoading: boolean
  pendingConfirmationError: string | null
  clientList: ClientRecord[]
  vesselSchedules: VesselSchedule[]
  kycPendingClients: KycPendingClient[]
  kycRequests: KycRequestRecord[]
  hsCodes: HsCodeRecord[]
  packageTypes: PackageTypeRecord[]
  completedRateRequests: CompletedRateRequest[]
  unsentQuotations: UnsentQuotation[]
  sentQuotations: SentQuotationRow[]
  acceptedQuotations: AcceptedQuotationRow[]
  searchParams: URLSearchParams
  contactPersonList: ContactPersonRecord[]
  activeEmployee: Employee
  rateCheckContext: RateCheckContext | null
  quotationStep: string | undefined
  navigateTo: (page: PageId) => void
  refreshData: () => void
  flash: Flash
  setQuotePrefillCustomer: Dispatch<SetStateAction<string | null>>
  advanceWorkflow: (inquiryId: string, nextStage: WorkflowStage, skipApi?: boolean) => void
  handlePatchInquiry: (
    inq_id: number,
    data: Parameters<typeof apiPatchInquiry>[1],
    commodityPatches?: Array<{ com_id: number; data: Parameters<typeof apiPatchCommodity>[2] }>,
    containerPatches?: Array<{ cont_id: number; data: Parameters<typeof apiPatchContainer>[2] }>
  ) => Promise<void>
  handleDeleteInquiry: (inq_id: number) => void
  refreshPendingConfirmation: () => Promise<void>
  logActivity: (entry: Omit<ActivityEntry, 'id' | 'timestamp'>) => void
  startRateCheck: (inquiry: Inquiry, container?: ContainerLine, variant?: 'procurement' | 'cs-sales') => void
  setKycPendingClients: Dispatch<SetStateAction<KycPendingClient[]>>
  setKycRequests: Dispatch<SetStateAction<KycRequestRecord[]>>
  loadWorkspaceLists: (caller: string, report?: boolean) => Promise<string[]>
  keepWorkspaceStep: (step: string | null) => void
  leaveRateCheck: (step?: string) => void
  setConfirmingSignOut: Dispatch<SetStateAction<boolean>>
  canAccessPage: (page: PageId) => boolean
  can: (feature: string, level: Level) => boolean
}

// The <Routes> in App's <main>: one route per page at /<page id>. A plain function called in App's
// render (no hooks), so the elements are the ones App built before.
export function renderRoutes(ctx: RoutesContext) {
  const {
    inquiries, tasks, followups, missingItems, quotes, navigateTo, customers, linerList, refreshData, addQuote,
    setQuoteStatus, flash, quotePrefillCustomer, setQuotePrefillCustomer, shipments, bookings, advanceShipmentLeg,
    recordShipmentPOD, completeInquiryById, advanceWorkflow, updateClient, updateCustomer, addFollowup, handlePatchInquiry,
    handleDeleteInquiry, activityLog, addTask, completeTask, linersLoaded, pendingConfirmationBookings,
    pendingConfirmationLoading, pendingConfirmationError, refreshPendingConfirmation, clientList, confirmBooking,
    markRaAssigned, revertBookingRequest, attachReleaseOrder, releaseBooking, acknowledgeProcurement, createBooking,
    setBookingSiCutoff, setBookingBlCutoff, setBookingVgmCutoff, setBookingFilingCutoff, markSiRequested,
    markSiSubmitted, vesselSchedules, addVesselSchedule, markBlVesselConfirmed, markBlBookingCreated,
    markDraftBlSent, markLinerBlGenerated, markPreAdviceSent, markPreAlertSent, setBlStatus, recordMasterBl,
    createHouseBl, updateCustomerKyc, autoAdvanceForCustomer, logActivity, startRateCheck, kycPendingClients,
    setKycPendingClients, kycRequests, setKycRequests, hsCodes, packageTypes,
    completedRateRequests, unsentQuotations, sentQuotations,
    acceptedQuotations, loadWorkspaceLists, searchParams, keepWorkspaceStep, contactPersonList, activeEmployee,
    addInquiry, rateCheckContext, leaveRateCheck, quotationStep, setConfirmingSignOut, canAccessPage, can,
  } = ctx

  const renderPage = (page: PageId) => {
    switch (page) {
      case 'dashboard':
        return (
          <Dashboard
            inquiries={inquiries}
            tasks={tasks}
            followups={followups}
            missingItems={missingItems}
            quotes={quotes}
            onGoTo={navigateTo}
            canGoTo={canAccessPage}
          />
        )
      case 'chat':
        return (
          <ChatAssistant
            inquiries={inquiries}
            customers={customers}
            linerList={linerList}
            onRefreshData={refreshData}
          />
        )
      case 'quotations':
        return (
          <Quotations
            quotes={quotes}
            customers={customers}
            inquiries={inquiries}
            onAddQuote={addQuote}
            onSetQuoteStatus={setQuoteStatus}
            onFlash={flash}
            preFillCustomer={quotePrefillCustomer ?? undefined}
            onPreFillConsumed={() => setQuotePrefillCustomer(null)}
          />
        )
      case 'shipments':
        return (
          <Shipments
            shipments={shipments}
            bookings={bookings}
            onAdvanceLeg={advanceShipmentLeg}
            onRecordPOD={recordShipmentPOD}
          />
        )
      case 'inquiry-list':
        return (
          <InquiryList
            inquiries={inquiries}
            followups={followups}
            customers={customers}
            linerList={linerList}
            quotes={quotes}
            hsCodes={hsCodes}
            onCompleteById={completeInquiryById}
            onAdvanceWorkflow={advanceWorkflow}
            onUpdateCustomer={updateCustomer}
            onAddFollowup={addFollowup}
            onFlash={flash}
            onPatchInquiry={handlePatchInquiry}
            onDeleteInquiry={handleDeleteInquiry}
          />
        )
      case 'rate-list':
        return <RateList onFlash={flash} linerList={linerList} />
      case 'booking-list':
        return <BookingList bookings={bookings} activityLog={activityLog} />
      case 'followups':
        return (
          <Followups
            inquiries={inquiries}
            tasks={tasks}
            missingItems={missingItems}
            followups={followups}
            onAddFollowup={addFollowup}
            onAddTask={addTask}
            onCompleteTask={completeTask}
          />
        )
      case 'customers':
        return <Customers inquiries={inquiries} clientList={clientList} onUpdateCustomer={updateClient} onFlash={flash} canEdit={can('customer.edit', 'E')}
          canAssignSales={can('customer.assign_sales', 'A')} canAssignCs={can('customer.assign_cs', 'E')} />
      case 'kyc':
        return <KYCForm customers={customers} onFlash={flash} />
      case 'schedules':
        return (
          <Schedules
            onFlash={flash} linerList={linerList} linersLoaded={linersLoaded}
            canSaveSchedules={can('inquiry.capture', 'E') || can('rate.spot', 'E')}
            canEditAdhocRates={can('rate.manage', 'E')}
          />
        )
      case 'tracking':
        return <TrackAndTrace onFlash={flash} />
      case 'workspace':
        return (
          <Workspace
            inquiries={inquiries}
            bookings={bookings}
            pendingConfirmationBookings={pendingConfirmationBookings}
            pendingConfirmationLoading={pendingConfirmationLoading}
            pendingConfirmationError={pendingConfirmationError}
            onRefreshPendingConfirmation={refreshPendingConfirmation}
            quotes={quotes}
            customers={customers}
            clientList={clientList}
            linerList={linerList}
            activityLog={activityLog}
            onGoTo={navigateTo}
            onAdvanceWorkflow={advanceWorkflow}
            onConfirmBooking={confirmBooking}
            onMarkRaAssigned={markRaAssigned}
            onRevertBookingRequest={revertBookingRequest}
            onAttachReleaseOrder={attachReleaseOrder}
            onReleaseBooking={releaseBooking}
            onAcknowledgeProcurement={acknowledgeProcurement}
            onCreateBooking={createBooking}
            onSetBookingSiCutoff={setBookingSiCutoff}
            onSetBookingBlCutoff={setBookingBlCutoff}
            onSetBookingVgmCutoff={setBookingVgmCutoff}
            onSetBookingFilingCutoff={setBookingFilingCutoff}
            onMarkSiRequested={markSiRequested}
            onMarkSiSubmitted={markSiSubmitted}
            vesselSchedules={vesselSchedules}
            onAddVesselSchedule={addVesselSchedule}
            onMarkBlVesselConfirmed={markBlVesselConfirmed}
            onMarkBlBookingCreated={markBlBookingCreated}
            onMarkDraftBlSent={markDraftBlSent}
            onMarkLinerBlGenerated={markLinerBlGenerated}
            onMarkPreAdviceSent={markPreAdviceSent}
            onMarkPreAlertSent={markPreAlertSent}
            onSetBlStatus={setBlStatus}
            onRecordMasterBl={recordMasterBl}
            onCreateHouseBl={createHouseBl}
            onSetQuoteStatus={setQuoteStatus}
            onUpdateCustomerKyc={updateCustomerKyc}
            onAutoAdvanceForCustomer={autoAdvanceForCustomer}
            onLogActivity={logActivity}
            onFlash={flash}
            onStartRateCheck={startRateCheck}
            kycPendingClients={kycPendingClients}
            onSetKycPendingClients={setKycPendingClients}
            kycRequests={kycRequests}
            onSetKycRequests={setKycRequests}
            onRefreshKycRequests={() =>
              apiGetKycRequests().then(setKycRequests).catch(() => {})
            }
            completedRateRequests={completedRateRequests}
            unsentQuotations={unsentQuotations}
            sentQuotations={sentQuotations}
            acceptedQuotations={acceptedQuotations}
            onRefreshWorkspaceData={() => loadWorkspaceLists('workspace')}
            addressStep={searchParams.get('step') ?? undefined}
            onStepChange={keepWorkspaceStep}
            hsCodes={hsCodes}
            packageTypes={packageTypes}
          />
        )
      case 'new-inquiry':
        return (
          <NewInquiry
            clientList={clientList}
            linerList={linerList}
            contactPersonList={contactPersonList}
            activeEmployee={activeEmployee}
            hsCodes={hsCodes}
            onCreateInquiry={addInquiry}
            onFlash={flash}
            onGoBack={() => navigateTo('workspace')}
          />
        )
        case 'rfq-new':
        return (
          <RfqNew
            clientList={clientList}
            onFlash={flash}
            onGoBack={() => { refreshData(); navigateTo('workspace') }}
          />
        )
      case 'record-rate':
        return (
          <RecordRate
            linerList={linerList}
            clientList={clientList}
            openUploadId={Number(searchParams.get('upload')) || undefined}
            onFlash={flash}
            onGoBack={() => navigateTo('workspace')}
            canRecordNac={can('rate.nac', 'E')}
          />
        )
      case 'rate-check':
        return rateCheckContext ? (
          <RateCheck
            key={`${rateCheckContext.inquiry.id}-${rateCheckContext.variant}`}
            inquiry={rateCheckContext.inquiry}
            container={rateCheckContext.container}
            customers={customers}
            linerList={linerList}
            variant={rateCheckContext.variant}
            onAdvanceWorkflow={advanceWorkflow}
            onLogActivity={logActivity}
            onFlash={flash}
            onGoBack={() => leaveRateCheck()}
            // After rate-check, always go to Workspace.
            // For Sales/CS doing their own check, jump straight to the role's Prepare Quotation step.
            onGoToQuotations={() => leaveRateCheck(rateCheckContext.variant !== 'procurement' ? quotationStep : undefined)}
          />
        ) : <NoRateCheck />
      case 'profile':
        return <Profile onLogout={() => setConfirmingSignOut(true)} />
      case 'rate-access':
        return <RateAccess onFlash={flash} />
      case 'approvals':
        return <Approvals onFlash={flash} />
      case 'margin-limits':
        return <MarginLimits onFlash={flash} />
    }
  }

  return (
              <Routes>
                <Route path="/" element={<Navigate to={pagePath('workspace')} replace />} />
                {PAGE_IDS.map(page => (
                  <Route
                    key={page}
                    path={pagePath(page)}
                    caseSensitive
                    element={canAccessPage(page) ? renderPage(page) : <AccessRefused page={page} flash={flash} />}
                  />
                ))}
                <Route path="*" element={<PageNotFound />} />
              </Routes>
  )
}
