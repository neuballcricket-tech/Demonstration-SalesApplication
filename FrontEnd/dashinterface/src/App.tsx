import { Suspense, useState, useEffect, useRef, useCallback, useMemo } from 'react'
import { useLocation, useNavigate, useSearchParams } from 'react-router'
import TopBar from './components/layout/TopBar'
import Sidebar from './components/layout/Sidebar'
import { Button, LoadingState, Modal, Toast, type ToastMessage } from './components/ui'
import Login from './components/pages/Login'
import { loginErrorMessage } from './components/pages/loginMessages'
import AuthCallback from './components/pages/AuthCallback'
import NoAccess from './components/pages/NoAccess'
import { CS_STEPS, ROLE_STEP_MAP } from './components/pages/workspace/steps'
import {
  PAGE_IDS, PAGE_LABELS, pagePath, nowStamp,
  EMPLOYEES, EMPLOYEE_ROLE_MAP, BACKEND_EMPLOYEE_ID, ROLE_LABELS,
  WORKFLOW_STAGES,
  type PageId, type Inquiry, type Task, type Followup, type Customer,
  type Quote, type Shipment, type Booking,
  type Employee, type MissingItem, type UserRole, type WorkflowStage, type ActivityEntry, type ContainerLine,
  type ClientRecord, type ContactPersonRecord, type VesselSchedule,
  type LinerRecord, type CompletedRateRequest,
} from './types'
import { RoleContext, type RoleContextValue } from './RoleContext'
import { ACTION_NEEDS, LOAD_NEEDS, PAGE_NEEDS, allows, can, hasAnyAccess, type Features } from './lib/access'
// Mock data removed - all state is now driven by the backend API
import {
  apiGetClientsDb, apiGetKycPendingClients, type KycPendingClient,
  apiGetKycRequests, type KycRequestRecord,
  apiFetchAllInquiries,
  apiCreateActivity,
  apiAdvanceWorkflow, apiGetInquiry,
  apiPatchInquiry, apiPatchCommodity, apiPatchContainer, apiDeleteInquiry,
  BE_STAGE_TO_FE,
  apiGetLiners,
  apiGetPendingConfirmationBookings, type PendingConfirmationBooking,
  apiFetchCompletedRateRequests, apiGetUnsentQuotations, apiGetSentQuotations, apiGetAcceptedQuotations,
  type UnsentQuotation, type SentQuotationRow, type AcceptedQuotationRow,
  apiSwitchUser, apiSignOut, apiLogout, apiMe, refreshSession, onSignedOut, type Me,
  apiGetHsCodes, type HsCodeRecord,
  apiGetPackageTypes, type PackageTypeRecord,
} from './api'
import { mapInquiryResponses, mapInquiryRows } from './app/mappers'
import { fetchWorkspaceBookings, loadFailed, tryLoad } from './app/loaders'
import { createSalesRecordActions } from './app/actions/salesRecords'
import { createBookingActions } from './app/actions/bookings'
import { createInquiryActions } from './app/actions/inquiries'
import { renderRoutes, type RoutesContext } from './app/routes'
import type { RateCheckContext } from './app/types'
import { useApprovalCount } from './lib/useApprovalCount'

// The stage an inquiry is in while each kind of rate check is open on it
const RATE_CHECK_STAGE: Record<RateCheckContext['variant'], WorkflowStage> = { 'cs-sales': 'rate-check', procurement: 'procurement-request' }

// CL Synergy role codes → the app's views (labels, Workspace steps), in priority order. What the user may do
// comes from the features in /auth/me (src/lib/access.ts), not from the view. MGT has no view of its own yet.
const BACKEND_ROLE_ORDER: [string, UserRole][] = [
  ['SADM', 'Admin'], ['ADM', 'Admin'],
  ['PRH', 'Procurement'], ['PRL', 'Procurement'], ['PR', 'Procurement'],
  ['FH', 'Finance'], ['FINM', 'Finance'], ['FIN', 'Finance'],
  ['SH', 'Sales'], ['SM', 'Sales'], ['SE', 'Sales'],
  ['CSH', 'CS'], ['CSL', 'CS'], ['CS', 'CS'], ['DOCL', 'CS'], ['DOC', 'CS'],
]
const VIEW_OF_ROLE = new Map(BACKEND_ROLE_ORDER)

/** The primary role decides when it has a view; otherwise the highest-ranked role held. */
function roleFromBackend(primary: string | null | undefined, roles: string[] | undefined): UserRole | undefined {
  return (primary ? VIEW_OF_ROLE.get(primary) : undefined)
    ?? BACKEND_ROLE_ORDER.find(([backend]) => roles?.includes(backend))?.[1]
}

interface Session {
  employee: Employee
  role: UserRole
  features: Features
}

/** The signed-in employee as the rest of the app sees them; no matching role falls back to CS, as before. */
function sessionFromMe(me: Me, fallbackRole: UserRole = 'CS'): Session {
  const role = roleFromBackend(me.primary_role, me.roles) ?? fallbackRole
  return { employee: { id: me.emp_id, name: me.name, role: ROLE_LABELS[role] }, role, features: me.features }
}

export default function App() {
  // Who is signed in: found from the refresh cookie on start, or set by a sign-in. Never stored by the app.
  const [session, setSession] = useState<Session | null>(null)
  const [loginMessage, setLoginMessage] = useState<string | null>(null)
  const features: Features = session?.features ?? {}
  const approvalCount = useApprovalCount(features)

  // Runs a load only when the user may see its list; a skipped one is left empty and is not a failure.
  const loadIf = (f: Features, need: string, load: () => Promise<string[]>, empty: () => void): Promise<string[]> => {
    if (allows(f, need)) return load()
    empty()
    return Promise.resolve([])
  }

  // Takes the user's features: called as a session starts, before the render that holds it
  const loadAppData = (f: Features) => {
    // Load clients + liners in parallel, then use both to map booking records
    const noClients: Awaited<ReturnType<typeof apiGetClientsDb>> = []
    const clientsAndBookings = Promise.all([allows(f, LOAD_NEEDS.clients) ? apiGetClientsDb() : Promise.resolve(noClients), apiGetLiners()])
      .then(([cl, liners]) => {
        setClientList(cl)
        setLinerList(liners)
        setLinersLoaded(true)
        setCustomers(cl.map(r => {
          const primary = r.contacts?.[0] ?? null
          return {
            id:            String(r.cli_id),
            name:          r.name,
            location:      r.addr_city ?? '',
            tier:          'Regular'     as const,
            payment_terms: 'Pay Upfront' as const,
            blacklisted:   false,
            credit_hold:   false,
            min_margin_pct: 0,
            kyc_status:    r.kyc_completed ? 'approved' as const : 'not_started' as const,
            customer_type: (r.client_type as Customer['customer_type']) ?? undefined,
            assigned_salesperson_id: r.assigned_to ?? undefined,
            contact_person: primary?.name ?? undefined,
            contact_email:  primary?.email ?? undefined,
            contact_phone:  primary?.phone ?? primary?.whatsapp ?? undefined,
          }
        }))

        return loadIf(f, LOAD_NEEDS.bookings, () => fetchWorkspaceBookings().then(
          ({ merge, failed }) => { setBookings(merge([], cl, liners)); return failed },
          loadFailed('loadAppData', 'bookings'),
        ), () => setBookings([]))
      }, loadFailed('loadAppData', 'clients and carriers'))

    const inquiriesLoad = loadIf(f, LOAD_NEEDS.inquiries, () => tryLoad('loadAppData', 'inquiries', apiFetchAllInquiries().then(rows => {
      // The backend may return the nested format (InquiryDetailResponse[]) or the legacy flat format (InquiryRow[]).
      // Detect by checking whether the first item has a commodities array.
      const mapped = (rows.length > 0 && 'commodities' in rows[0]) ? mapInquiryResponses(rows) : mapInquiryRows(rows as unknown as Parameters<typeof mapInquiryRows>[0])
      setInquiries(mapped)
    })), () => setInquiries([]))
    void inquiriesLoad.then(() => setInitState('ready'))

    reportLoadFailures([
      clientsAndBookings,
      loadIf(f, LOAD_NEEDS.kycPending, () => tryLoad('loadAppData', 'the KYC queue', apiGetKycPendingClients().then(setKycPendingClients)), () => setKycPendingClients([])),
      loadIf(f, LOAD_NEEDS.kycRequests, () => tryLoad('loadAppData', 'KYC requests', apiGetKycRequests().then(setKycRequests)), () => setKycRequests([])),
      loadIf(f, LOAD_NEEDS.hsCodes, () => tryLoad('loadAppData', 'HS codes', apiGetHsCodes().then(setHsCodes)), () => setHsCodes([])),
      loadIf(f, LOAD_NEEDS.packageTypes, () => tryLoad('loadAppData', 'package types', apiGetPackageTypes().then(setPackageTypes)), () => setPackageTypes([])),
      inquiriesLoad,
      // Workspace lists (employee-scoped endpoints)
      loadWorkspaceLists('loadAppData', false, f),
    ], () => loadAppData(f))
  }

  // A failed load must not look like an empty list (APP-05): once the loads settle, one error toast
  // names what failed and offers Retry.
  const reportLoadFailures = (loads: Promise<string[]>[], retry: () => void) => {
    void Promise.all(loads).then(results => {
      const failed = results.flat()
      if (failed.length === 0) return
      flash(failed.length > 3 ? 'Could not load data from the server' : `Could not load ${failed.join(', ')} from the server`,
        { label: 'Retry', onClick: retry })
    })
  }

  // Completed rate requests and quotations for the Workspace steps. App keeps them, so they survive leaving Workspace.
  // Resolves to the names of the lists that failed; reports them itself unless the caller does.
  const loadWorkspaceLists = (caller: string, report = true, f: Features = features): Promise<string[]> => {
    const failed = Promise.all([
      loadIf(f, LOAD_NEEDS.completedRateRequests, () => tryLoad(caller, 'completed rate requests', apiFetchCompletedRateRequests().then(res => setCompletedRateRequests(res.requests))), () => setCompletedRateRequests([])),
      loadIf(f, LOAD_NEEDS.unsentQuotations, () => tryLoad(caller, 'unsent quotations', apiGetUnsentQuotations().then(setUnsentQuotations)), () => setUnsentQuotations([])),
      loadIf(f, LOAD_NEEDS.sentQuotations, () => tryLoad(caller, 'sent quotations', apiGetSentQuotations().then(setSentQuotations)), () => setSentQuotations([])),
      loadIf(f, LOAD_NEEDS.acceptedQuotations, () => tryLoad(caller, 'accepted quotations', apiGetAcceptedQuotations().then(setAcceptedQuotations)), () => setAcceptedQuotations([])),
    ]).then(results => results.flat())
    if (report) reportLoadFailures([failed], () => { void loadWorkspaceLists(caller, true, f) })
    return failed
  }

  const startSession = (next: Session) => {
    setSession(next)
    setLoginMessage(null)
    // shows the app once the inquiries arrive; a user with no access gets the no-access screen and loads nothing
    if (hasAnyAccess(next.features)) loadAppData(next.features)
    else setInitState('ready')
  }

  // Dev login (test accounts, AUTH_MODE=dev-bypass): signs in to the backend as the employee the test
  // account stands for. IT-AD has no backend employee: it signs in here only, without a token.
  const handleDevLogin = async (empId: number) => {
    const backendId = BACKEND_EMPLOYEE_ID[empId]
    const testRole = EMPLOYEE_ROLE_MAP[empId] ?? 'CS'
    if (backendId === undefined) {
      apiSignOut()
      startSession({ employee: EMPLOYEES.find(e => e.id === empId) ?? EMPLOYEES[0], role: testRole, features: {} })
      return
    }
    try {
      const me = await apiSwitchUser(backendId)
      if (me) startSession(sessionFromMe(me, testRole))
      else setLoginMessage('Test accounts are turned off on this server.')
    } catch {
      setLoginMessage(loginErrorMessage('sso_failed'))
    }
  }

  // Microsoft sign-in came back with a session: load who it is
  const finishSso = () => {
    apiMe().then(me => startSession(sessionFromMe(me)), () => showLogin(loginErrorMessage('sso_failed')))
  }

  const showLogin = (message: string | null) => {
    setLoginMessage(message)
    setInitState('ready')
  }

  // Forgets the signed-in user and everything loaded for them
  const endSession = () => {
    pendingConfirmationRequest.current++
    setPendingConfirmationBookings([])
    setPendingConfirmationLoading(false)
    setPendingConfirmationError(null)
    setSession(null)
    // The next user must not see this user's Workspace lists while theirs load
    setCompletedRateRequests([])
    setUnsentQuotations([])
    setSentQuotations([])
    setAcceptedQuotations([])
    // The next user must not get this user's open rate check either, nor one rebuilt from this user's inquiries
    setRateCheckContext(null)
    setInquiries([])
    // ...nor this user's last message, e.g. a "Could not load" error
    setToast(null)
  }

  const handleLogout = () => {
    endSession()
    void apiLogout()
  }

  // Sign Out in the sidebar and on the Profile page both ask here first
  const [confirmingSignOut, setConfirmingSignOut] = useState(false)

  const location = useLocation()
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  // The page of the current route: null on '/' (about to redirect) and on an address that is no page
  const currentPage = PAGE_IDS.find(page => pagePath(page) === location.pathname.replace(/(.)\/+$/, '$1')) ?? null
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false)

  // ---- Role-based access control ----
  const activeEmployee = session?.employee ?? EMPLOYEES[0]
  const activeEmployeeId = activeEmployee.id
  const activeRole: UserRole = session?.role ?? 'CS'

  const canAccessPage = (page: PageId) => allows(features, PAGE_NEEDS[page])

  const navigateTo = (page: PageId) => {
    if (canAccessPage(page)) {
      navigate(pagePath(page))
    } else {
      navigate(pagePath('dashboard'))
      flash(`You don't have access to ${PAGE_LABELS[page]}.`)
    }
  }

  // The address names the inquiry, so a reload or Back can open the same rate check again (see below)
  const startRateCheck = (inquiry: Inquiry, container?: ContainerLine, variant: 'procurement' | 'cs-sales' = 'procurement') => {
    setRateCheckContext({ inquiry, container, variant })
    navigate(`${pagePath('rate-check')}?${new URLSearchParams({ inq: inquiry.id, variant })}`)
  }

  // Leaving Rate Check replaces its history entry, so Back does not return to a rate check that has ended
  const leaveRateCheck = (step?: string) => {
    setRateCheckContext(null)
    // Workspace was unmounted during the rate check, so it missed the stage change: reload its lists
    loadWorkspaceLists('rate-check')
    navigate(step ? `${pagePath('workspace')}?${new URLSearchParams({ step })}` : pagePath('workspace'), { replace: true })
  }

  // Workspace's step is kept in the address (?step=), so a reload opens the same step
  const keepWorkspaceStep = (step: string | null) => {
    if (step === searchParams.get('step')) return
    setSearchParams(step ? { step } : {}, { replace: true })
  }

  // skipApi: set to true when the backend already auto-advanced the workflow
  // as a side effect of another API call (e.g. POST /rate-requests, POST .../options,
  // PATCH /quotations/.../send, PATCH .../response). In that case we only update
  // local React state - no redundant PATCH to the workflow endpoint.
  // Either way, we re-fetch the inquiry from the backend after the update so the
  // displayed stage always reflects the backend's actual state.
  const advanceWorkflow = (inquiryId: string, nextStage: WorkflowStage, skipApi = false) => {
    setInquiries(prev => prev.map(i =>
      i.id === inquiryId ? { ...i, workflow_stage: nextStage } : i
    ))
    const inqId = inquiries.find(i => i.id === inquiryId)?.inq_id
    // Advance on backend, then re-fetch to confirm actual stage.
    // Chained sequentially to avoid race condition (re-fetch reading old stage before PATCH completes).
    const advancePromise = (!skipApi && inqId)
      ? apiAdvanceWorkflow(inquiryId, nextStage, inqId).catch(() => console.warn('API: advance workflow failed'))
      : Promise.resolve()
    if (inqId) {
      advancePromise.then(() =>
        apiGetInquiry(inqId).then(rows => {
          if (rows.length === 0) return
          const beStage = BE_STAGE_TO_FE[rows[0].workflow_stage ?? ''] as WorkflowStage | undefined
          setInquiries(prev => prev.map(i =>
            i.id === inquiryId ? { ...i, workflow_stage: beStage } : i
          ))
        }).catch(() => {/* silent - local optimistic state is acceptable fallback */})
      )
    }
    const stageLabel = WORKFLOW_STAGES.find(s => s.id === nextStage)?.label ?? nextStage
    flash(`${inquiryId} → ${stageLabel}`)
  }

  const [linerList, setLinerList] = useState<LinerRecord[]>([])
  const [linersLoaded, setLinersLoaded] = useState(false)
  const [inquiries, setInquiries] = useState<Inquiry[]>([])
  const [tasks, setTasks] = useState<Task[]>([])
  const [missingItems, _setMissingItems] = useState<MissingItem[]>([])
  const [followups, setFollowups] = useState<Followup[]>([])
  const [customers, setCustomers] = useState<Customer[]>([])
  const [quotes, setQuotes] = useState<Quote[]>([])
  const [shipments, setShipments] = useState<Shipment[]>([])
  const [bookings, setBookings] = useState<Booking[]>([])
  // Procurement's release-order queue (GET /booking-requests/pending-confirmation). Only the newest request may write it.
  const [pendingConfirmationBookings, setPendingConfirmationBookings] = useState<PendingConfirmationBooking[]>([])
  const [pendingConfirmationLoading, setPendingConfirmationLoading] = useState(false)
  const [pendingConfirmationError, setPendingConfirmationError] = useState<string | null>(null)
  const pendingConfirmationRequest = useRef(0)
  const refreshPendingConfirmation = useCallback(async () => {
    const request = ++pendingConfirmationRequest.current
    setPendingConfirmationLoading(true)
    setPendingConfirmationError(null)
    try {
      const rows = await apiGetPendingConfirmationBookings()
      if (request === pendingConfirmationRequest.current) setPendingConfirmationBookings(rows)
    } catch (err) {
      if (request === pendingConfirmationRequest.current) {
        setPendingConfirmationError(err instanceof Error ? err.message : 'Could not load pending bookings')
      }
    } finally {
      if (request === pendingConfirmationRequest.current) setPendingConfirmationLoading(false)
    }
  }, [])
  const [vesselSchedules, setVesselSchedules] = useState<VesselSchedule[]>([])
  const [activityLog, setActivityLog] = useState<ActivityEntry[]>([])
  // Reference data - fetched once at startup and cached for the session
  const [clientList, setClientList] = useState<ClientRecord[]>([])
  const contactPersonList: ContactPersonRecord[] = useMemo(
    () => clientList.flatMap(cl =>
      (cl.contacts ?? []).map(c => ({
        cp_id: c.cpid, name: c.name, email: c.email, whatsapp: c.whatsapp,
        wechat: c.wechat, designation: c.designation, phone: c.phone,
        cli_id: cl.cli_id, client_name: cl.name,
      })),
    ),
    [clientList],
  )
  const [hsCodes, setHsCodes] = useState<HsCodeRecord[]>([])
  const [packageTypes, setPackageTypes] = useState<PackageTypeRecord[]>([])
  const [kycPendingClients, setKycPendingClients] = useState<KycPendingClient[]>([])
  const [kycRequests, setKycRequests] = useState<KycRequestRecord[]>([])
  const [initState, setInitState] = useState<'loading' | 'ready' | 'error'>('loading')
  // Workspace lists (employee-scoped endpoints)
  const [completedRateRequests, setCompletedRateRequests] = useState<CompletedRateRequest[]>([])
  const [unsentQuotations, setUnsentQuotations] = useState<UnsentQuotation[]>([])
  const [sentQuotations, setSentQuotations] = useState<SentQuotationRow[]>([])
  const [acceptedQuotations, setAcceptedQuotations] = useState<AcceptedQuotationRow[]>([])
  // Lets the chat tell the Quotations page to open its builder pre-filled with a customer.
  const [quotePrefillCustomer, setQuotePrefillCustomer] = useState<string | null>(null)
  const [rateCheckContext, setRateCheckContext] = useState<RateCheckContext | null>(null)
  const [toast, setToast] = useState<ToastMessage | null>(null)
  const toastIdRef = useRef(0)

  // ---- Initialise app state ----
  // A session that cannot be renewed (cookie gone, expired or revoked) sends the user back to sign in
  useEffect(() => onSignedOut(() => {
    endSession()
    showLogin('Your session ended. Sign in again.')
  }), [])

  useEffect(() => {
    // Microsoft sign-in coming back: AuthCallback opens the session
    if (location.pathname === '/auth/callback') return
    // Otherwise sign in silently from the refresh cookie, or show the sign-in screen
    let cancelled = false
    refreshSession()
      .then(ok => (ok ? apiMe() : null))
      .then(me => { if (!cancelled) { if (me) startSession(sessionFromMe(me)); else showLogin(null) } })
      .catch(() => { if (!cancelled) showLogin(null) })
    return () => { cancelled = true }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  // Read when the answers arrive: a Retry runs a refreshData from an earlier render
  const referenceLists = useRef({ clientList, linerList })
  useEffect(() => { referenceLists.current = { clientList, linerList } }, [clientList, linerList])
  const refreshBookings = (): Promise<string[]> =>
    loadIf(features, LOAD_NEEDS.bookings, () => fetchWorkspaceBookings().then(
      ({ merge, failed }) => {
        setBookings(prev => merge(prev, referenceLists.current.clientList, referenceLists.current.linerList))
        return failed
      },
      loadFailed('refreshData', 'bookings'),
    ), () => setBookings([]))

  const refreshData = () => {
    reportLoadFailures([
      loadIf(features, LOAD_NEEDS.inquiries, () => tryLoad('refreshData', 'inquiries', apiFetchAllInquiries().then(rows => {
        const mapped = (rows.length > 0 && 'commodities' in rows[0]) ? mapInquiryResponses(rows) : mapInquiryRows(rows as unknown as Parameters<typeof mapInquiryRows>[0])
        setInquiries(mapped)
      })), () => setInquiries([])),
      refreshBookings(),
      loadWorkspaceLists('refreshData', false),
    ], refreshData)
  }

  const handlePatchInquiry = (
    inq_id: number,
    data: Parameters<typeof apiPatchInquiry>[1],
    commodityPatches?: Array<{ com_id: number; data: Parameters<typeof apiPatchCommodity>[2] }>,
    containerPatches?: Array<{ cont_id: number; data: Parameters<typeof apiPatchContainer>[2] }>
  ): Promise<void> => {
    const calls: Promise<unknown>[] = [
      apiPatchInquiry(inq_id, data),
      ...(commodityPatches ?? []).map(cp => apiPatchCommodity(inq_id, cp.com_id, cp.data)),
      ...(containerPatches ?? []).map(cp => apiPatchContainer(inq_id, cp.cont_id, cp.data)),
    ]
    // Resolves when every patch is saved; rejects (after showing the error) so the caller keeps the form open
    return Promise.all(calls)
      .then(() => { refreshData(); flash(`Inquiry #${inq_id} updated`) })
      .catch(e => { flash(`Failed to save inquiry: ${(e as Error).message}`); throw e })
  }

  const handleDeleteInquiry = (inq_id: number) => {
    apiDeleteInquiry(inq_id)
      .then(() => {
        setInquiries(prev => prev.filter(i => i.inq_id !== inq_id))
        flash(`Inquiry #${inq_id} deleted`)
      })
      .catch(e => flash(`Failed to delete inquiry: ${(e as Error).message}`))
  }

  // Errors stay until dismissed; other toasts close after 3.5s (8s with an action) unless a newer one replaced them.
  // A caller that knows the message is an error says so; otherwise its wording decides.
  const flash = (msg: string, action?: { label: string; onClick: () => void }, error?: boolean) => {
    const isError = error ?? /error|failed|could not|cannot|unavailable|violation|duplicate|denied/i.test(msg)
    const id = ++toastIdRef.current
    setToast({ message: msg, action, isError })
    if (!isError) {
      setTimeout(() => { if (toastIdRef.current === id) setToast(null) }, action ? 8000 : 3500)
    }
  }

  const {
    addFollowup, completeInquiryById, addQuote, setQuoteStatus, recordShipmentPOD, advanceShipmentLeg, addTask, completeTask,
  } = createSalesRecordActions({ inquiries, customers, quotes, shipments, setFollowups, setInquiries, setQuotes, setShipments, setTasks, flash })

  // ---- Workspace handlers ----
  const logActivity = (entry: Omit<ActivityEntry, 'id' | 'timestamp'>) => {
    const newEntry: ActivityEntry = {
      ...entry,
      id: `ACT-${Date.now()}`,
      timestamp: nowStamp(),
    }
    setActivityLog(prev => [newEntry, ...prev])
    apiCreateActivity({
      actor_role: entry.actor_role,
      actor_id: entry.actor_id,
      action: entry.action,
      ref_type: entry.ref_type,
      ref_id: entry.ref_id,
      customer_name: entry.customer_name,
      pushed_to: entry.pushed_to,
      notes: entry.notes,
    }).catch(err => console.error('Create activity failed:', err))
  }

  const {
    confirmBooking, markRaAssigned, revertBookingRequest, attachReleaseOrder, releaseBooking, acknowledgeProcurement,
    setBookingSiCutoff, markSiRequested, setBookingBlCutoff, setBookingVgmCutoff, setBookingFilingCutoff, markSiSubmitted,
    addVesselSchedule, markBlVesselConfirmed, markBlBookingCreated, markDraftBlSent, markLinerBlGenerated,
    markPreAdviceSent, markPreAlertSent, setBlStatus, recordMasterBl, createHouseBl, createBooking,
  } = createBookingActions({
    bookings, setBookings, activeEmployeeId, activeEmployee, refreshPendingConfirmation,
    setPendingConfirmationBookings, advanceWorkflow, flash, setVesselSchedules, setAcceptedQuotations,
  })

  const { addInquiry, updateClient, updateCustomer, updateCustomerKyc, autoAdvanceForCustomer } = createInquiryActions({
    activeEmployeeId, customers, setInquiries, setClientList, setCustomers, setKycPendingClients, flash,
  })

  // Rate Check keeps its inquiry in memory, which a reload loses. The address names the inquiry, so it opens again while
  // the inquiry still waits for that rate check; otherwise /rate-check shows that none is open. A rate check left any
  // other way (browser Back, a menu link) is dropped, so Forward checks the stage again.
  // Relies on useTransitions={false} in main.tsx: setRateCheckContext and navigate in one handler commit together.
  // Never while signed out: the inquiries are still the last user's.
  if (currentPage !== 'rate-check') {
    if (rateCheckContext) setRateCheckContext(null)
  } else if (session && rateCheckContext?.inquiry.id !== searchParams.get('inq')) {
    const inquiry = inquiries.find(i => i.id === searchParams.get('inq'))
    const variant: RateCheckContext['variant'] = searchParams.get('variant') === 'procurement' ? 'procurement' : 'cs-sales'
    const reopened = inquiry && inquiry.workflow_stage === RATE_CHECK_STAGE[variant]
      ? { inquiry, container: inquiry.containers?.[0], variant }
      : null
    if (reopened || rateCheckContext) setRateCheckContext(reopened)
  }

  const quotationStep = (ROLE_STEP_MAP[activeRole] ?? CS_STEPS).find(step => step.actionKinds.includes('prepare-quotation'))?.key

  const routesCtx: RoutesContext = {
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
    setKycPendingClients, kycRequests, setKycRequests, completedRateRequests, unsentQuotations, sentQuotations,
    acceptedQuotations, loadWorkspaceLists, searchParams, keepWorkspaceStep, contactPersonList, activeEmployee,
    addInquiry, rateCheckContext, leaveRateCheck, quotationStep, setConfirmingSignOut, canAccessPage, can: (feature, level) => can(features, feature, level),
    hsCodes, packageTypes,
  }

  if (location.pathname === '/auth/callback' && !session) {
    return <AuthCallback onSignedIn={finishSso} onError={code => showLogin(loginErrorMessage(code))} />
  }

  if (initState === 'loading') {
    return (
      <div className="flex h-screen items-center justify-center">
        <LoadingState label="Connecting to backend..." />
      </div>
    )
  }

  if (initState === 'error') {
    return (
      <div role="alert" className="flex h-screen flex-col items-center justify-center gap-3">
        <span className="text-body font-semibold text-danger">Unable to connect to the backend</span>
        <span className="text-control text-fg-muted">Please ensure the API server is running and refresh the page.</span>
        <Button variant="primary" className="mt-2" onClick={() => setInitState('ready')}>
          Retry
        </Button>
      </div>
    )
  }

  const roleCtx: RoleContextValue = {
    activeEmployee,
    activeRole,
    features,
    can: (feature, level) => can(features, feature, level),
    hasPermission: (action) => allows(features, ACTION_NEEDS[action]),
    canAccessPage,
  }

  if (!session) {
    return <Login onDevLogin={handleDevLogin} message={loginMessage} />
  }

  if (!hasAnyAccess(features)) {
    return <NoAccess name={activeEmployee.name} onSignOut={handleLogout} />
  }

  return (
    <RoleContext.Provider value={roleCtx}>
      <div className="flex h-screen flex-col overflow-hidden print:h-auto print:overflow-visible">
        <TopBar
          currentPageLabel={currentPage ? PAGE_LABELS[currentPage] : location.pathname === '/' ? '' : 'Page not found'}
          activeEmployee={activeEmployee}
          activeRole={activeRole}
        />

        <div className="flex flex-1 overflow-hidden print:block">
          <Sidebar current={currentPage} features={features} counts={{ approvals: approvalCount }} collapsed={sidebarCollapsed} onToggleCollapse={() => setSidebarCollapsed(c => !c)} onSignOut={() => setConfirmingSignOut(true)} />
          <main className={`min-w-0 flex-1 bg-canvas print:overflow-visible print:p-0 ${currentPage === 'workspace' ? 'overflow-hidden' : 'overflow-y-auto px-8.5 py-7'}`}>
            {/* Keyed so that leaving a page unmounts it at once, also while the next one is loading */}
            <Suspense key={currentPage} fallback={<LoadingState />}>
              {/* One route per page at /<page id>; a page the role cannot open goes to the Dashboard */}
              {renderRoutes(routesCtx)}
            </Suspense>
          </main>
        </div>

        <Toast toast={toast} onDismiss={() => setToast(null)} />

        <Modal
          isOpen={confirmingSignOut}
          onClose={() => setConfirmingSignOut(false)}
          title="Sign out?"
          size="sm"
          footer={
            <>
              <Button autoFocus onClick={() => setConfirmingSignOut(false)}>Cancel</Button>
              <Button variant="danger" onClick={() => { setConfirmingSignOut(false); handleLogout() }}>Sign out</Button>
            </>
          }
        >
          <p className="m-0 text-body text-fg">You will need to sign in again. Anything you haven't saved will be lost.</p>
        </Modal>
      </div>
    </RoleContext.Provider>
  )
}
