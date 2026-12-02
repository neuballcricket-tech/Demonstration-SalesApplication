import { lazy, Suspense, useState, useEffect, useRef, useCallback, type ComponentType } from 'react'
import { Navigate, Route, Routes, useLocation, useNavigate, useSearchParams } from 'react-router'
import { SearchX } from 'lucide-react'
import TopBar from './components/layout/TopBar'
import Sidebar from './components/layout/Sidebar'
import { Button, ButtonLink, EmptyState, ErrorState, LoadingState, Modal, Toast, type ToastMessage } from './components/ui'
import Login from './components/pages/Login'
import { CS_STEPS, ROLE_STEP_MAP } from './components/pages/workspace/steps'
import {
  PAGE_IDS, PAGE_LABELS, pagePath, nowStamp,
  EMPLOYEES, EMPLOYEE_ROLE_MAP, ROLE_ACTIONS, ROLE_LABELS,
  WORKFLOW_STAGES, COMMODITY_TYPES,
  BE_TO_FE_BOOKING_STATUS,
  type BackendBookingStatus,
  type PageId, type Inquiry, type Task, type Followup, type Customer,
  type Quote, type QuoteStatus, type Shipment, type ShipmentStatus, type Booking,
  type MissingItem, type UserRole, type WorkflowStage, type ActivityEntry, type ContainerLine,
  type ClientRecord, type ContactPersonRecord, type ReleaseOrderFields, type VesselSchedule,
  type BackendReleaseOrderPayload, type LinerRecord, type CompletedRateRequest,
} from './types'
import { RoleContext, type RoleContextValue } from './RoleContext'
// Mock data removed - all state is now driven by the backend API
import {
  apiCreateFollowup,
  apiCreateInquiry, apiCreateInquiryOldNew, apiCreateInquiryOldOld, apiFetchAllInquiries,
  apiGetClientsDb, apiGetKycPendingClients, type KycPendingClient,
  apiGetKycRequests, type KycRequestRecord,
  type InquiryRow,
  apiCreateActivity,
  apiUpdateClient, apiAdvanceWorkflow, apiGetInquiry,
  apiPatchInquiry, apiPatchCommodity, apiPatchContainer, apiDeleteInquiry,
  BE_STAGE_TO_FE,
  apiSwitchUser,
  apiCreateBookingRequest, apiPatchBookingRequest, apiReviewBookingRequest,
  apiConfirmBookingRequest, apiCreateReleaseOrder, apiPatchReleaseOrder,
  apiGetBookingRequests, apiGetReviewedBookingRequests, apiFetchPendingReleaseOrders, apiGetLiners,
  apiGetPendingConfirmationBookings, type PendingConfirmationBooking,
  apiFetchCompletedRateRequests, apiGetUnsentQuotations, apiGetSentQuotations, apiGetAcceptedQuotations,
  type BackendBookingRecord, type BackendReleaseOrderRecord,
  type UnsentQuotation, type SentQuotationRow, type AcceptedQuotationRow,
  BACKEND_ACTOR_ID,
} from './api'

// Pages load on first visit. The menu and top bar stay usable when a page file cannot be fetched
// (offline, or an old file removed by a new deploy).
function PageLoadError() {
  return <ErrorState message="This page could not be loaded. Check your connection, then retry." onRetry={() => window.location.reload()} />
}
const lazyPage = <P,>(load: () => Promise<{ default: ComponentType<P> }>) =>
  lazy<ComponentType<P>>(() => load().catch(err => {
    console.error('Page load failed:', err)
    return { default: PageLoadError }
  }))

const Dashboard = lazyPage(() => import('./components/pages/Dashboard'))
const ChatAssistant = lazyPage(() => import('./components/pages/ChatAssistant'))
const InquiryList = lazyPage(() => import('./components/pages/InquiryList'))
const RateList = lazyPage(() => import('./components/pages/RateList'))
const Followups = lazyPage(() => import('./components/pages/Followups'))
const Customers = lazyPage(() => import('./components/pages/Customers'))
const Quotations = lazyPage(() => import('./components/pages/Quotations'))
const Shipments = lazyPage(() => import('./components/pages/Shipments'))
const KYCForm = lazyPage(() => import('./components/pages/KYCForm'))
const Workspace = lazyPage(() => import('./components/pages/Workspace'))
const BookingList = lazyPage(() => import('./components/pages/BookingList'))
const NewInquiry = lazyPage(() => import('./components/pages/NewInquiry'))
const RfqNew = lazyPage(() => import('./components/pages/RfqNew'))
const RecordRate = lazyPage(() => import('./components/pages/RecordRate'))
const RateCheck = lazyPage(() => import('./components/pages/RateCheck'))
const Schedules = lazyPage(() => import('./components/pages/Schedules'))
const TrackAndTrace = lazyPage(() => import('./components/pages/TrackAndTrace'))
const Profile = lazyPage(() => import('./components/pages/Profile'))

type RateCheckContext = { inquiry: Inquiry; container?: ContainerLine; variant: 'procurement' | 'cs-sales' }

// The stage an inquiry is in while each kind of rate check is open on it
const RATE_CHECK_STAGE: Record<RateCheckContext['variant'], WorkflowStage> = { 'cs-sales': 'rate-check', procurement: 'procurement-request' }

function PageNotFound() {
  return (
    <EmptyState
      icon={<SearchX size={24} />}
      title="Page not found"
      description="There is no page at this address."
      action={<ButtonLink to={pagePath('workspace')} variant="primary">Go to Workspace</ButtonLink>}
    />
  )
}

function NoRateCheck() {
  return (
    <EmptyState
      title="No rate check is open"
      description="A rate check opens from a work item in the Workspace. This one is closed, or its inquiry has moved on."
      action={<ButtonLink to={pagePath('workspace')} variant="primary">Go to Workspace</ButtonLink>}
    />
  )
}

// crypto.randomUUID() requires HTTPS (secure context). Fall back for plain HTTP deployments.
const uuid = (): string =>
  typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => {
        const r = (Math.random() * 16) | 0
        return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16)
      })

// Container type codes - frontend now uses the same codes as the backend, so this is identity.
const BE_CONTAINER_TYPE: Record<string, string> = {
  '20GP': '20GP', '40GP': '40GP', '40HC': '40HC',
  '20RF': '20RF', '40RF': '40RF',
  '20OT': '20OT', '40OT': '40OT',
  '20FR': '20FR', '40FR': '40FR',
  'TANKER': 'TANKER',
}
// Priority codes from backend → frontend InquiryPriority labels
const BE_PRIORITY: Record<string, Inquiry['priority']> = {
  LOW: 'Low', MEDIUM: 'Medium', HIGH: 'High', URGENT: 'Urgent',
}
// Commodity type name normalisation (backend may use singular form)
const BE_COM_TYPE: Record<string, string> = {
  Textile: 'Textiles', Textiles: 'Textiles',
  General: 'General', Food: 'Food', Hazardous: 'Hazardous',
  Pharmaceuticals: 'Pharmaceuticals', Electronics: 'Electronics',
  Chemicals: 'Chemicals', Other: 'Other',
}

// Old records hold an earlier spelling of a commodity type. Only a value that becomes one of
// COMMODITY_TYPES changes; any other text stays as stored.
const currentCommodityType = (stored: string): string => {
  const current = stored.replace(/\u2014/g, '-')
  return COMMODITY_TYPES.some(t => t === current) ? current : stored
}

/**
 * Converts the flat InquiryRow[] from GET /inquiries/inquiries into Inquiry[]
 * by grouping rows on inq_id (one row per container in the backend join).
 */
function mapInquiryRows(rows: InquiryRow[]): Inquiry[] {
  const grouped = new Map<number, InquiryRow[]>()
  for (const r of rows) {
    if (!grouped.has(r.inq_id)) grouped.set(r.inq_id, [])
    grouped.get(r.inq_id)!.push(r)
  }

  const result: Inquiry[] = []
  for (const [inq_id, group] of grouped) {
    const h = group[0]
    // The backend join currently returns some inquiries' container rows more than once
    // (identical rows); keep one row per container so work items aren't duplicated.
    const uniqueRows = group.filter((r, i) => r.cont_id == null || group.findIndex(x => x.cont_id === r.cont_id) === i)
    const containers: ContainerLine[] = uniqueRows.map(r => ({
      containerType: (BE_CONTAINER_TYPE[r.container_type ?? ''] ?? r.container_type ?? '20GP') as ContainerLine['containerType'],
      quantity: r.qty ?? 1,
      weight: r.commodity_weight ?? '',
      commodityType: (BE_COM_TYPE[r.commodity_type ?? ''] ?? currentCommodityType(r.commodity_type ?? 'Miscellaneous manufactured articles - furniture, toys')) as ContainerLine['commodityType'],
      commodityName: r.commodity_name ?? '',
      destination: r.destination,
      isFcl: r.is_fully_loaded,
      zipCode: r.zip_code ?? '',
      doorAgents: [],
      freeTime: r.free_time ? (parseInt(r.free_time, 10) || '') : '',
      temperature: r.temperature ?? undefined,
      address: r.address ?? undefined,
      hs_code: r.hs_code ?? undefined,
      com_id: r.com_id,
      cont_id: r.cont_id,
    }))

    result.push({
      id: String(inq_id),
      inq_id,
      cli_id: h.cli_id,
      rfq_ref: h.rfq_ref ?? undefined,
      customer_name: h.name,
      employee_id: 0, // not returned by list endpoint; overwritten when activeEmployeeId is known
      origin: h.origin,
      destination: group[0]?.destination ?? '',
      status: 'pending',
      created_at: h.cargo_ready_date ?? '',
      sbu: (h.sbu as Inquiry['sbu']) ?? 'Ocean Exports',
      priority: h.priority ? (BE_PRIORITY[h.priority] ?? undefined) : undefined,
      delivery_type: h.service_mode === 'DOOR_TO_DOOR' ? 'door-to-door'
        : h.service_mode === 'PORT_TO_DOOR' ? 'port-to-door'
        : h.service_mode === 'DOOR_TO_PORT' ? 'door-to-port'
        : 'port-to-port',
      preferred_liners: h.preferred_liners
        ? h.preferred_liners.split(',').map(s => s.trim()).filter(Boolean)
        : undefined,
      incoterm: h.incoterm ?? undefined,
      cargo_ready_date: h.cargo_ready_date ?? undefined,
      preferred_rate: h.preferred_rate ?? undefined,
      containers,
      workflow_stage: (h.workflow_stage ? BE_STAGE_TO_FE[h.workflow_stage] : 'rate-check') as WorkflowStage | undefined,
      kyc_completed: h.kyc_completed ?? undefined,
    })
  }
  return result
}

// Delivery type: backend uppercase → frontend hyphenated
const BE_DELIVERY_TYPE: Record<string, Booking['delivery_type']> = {
  DOOR_TO_DOOR: 'door-to-door',
  PORT_TO_DOOR: 'port-to-door',
  DOOR_TO_PORT: 'door-to-port',
  PORT_TO_PORT: 'port-to-port',
}

// The booking form and the INTTRA size codes use 20'GP; the backend sends 20GP
const normaliseContainer = (type: string | null | undefined): string =>
  (type ?? '').replace(/^(\d{2})([A-Z]{2})$/, "$1'$2")

/**
 * Maps a single GET /booking-requests record to the frontend Booking shape.
 * Client and liner lists are passed in so names can be resolved without
 * waiting for component state to settle.
 */
function mapBackendBooking(
  r: BackendBookingRecord,
  clients: ClientRecord[],
  liners: LinerRecord[],
): Booking {
  const feStatus = BE_TO_FE_BOOKING_STATUS[r.status as BackendBookingStatus] ?? 'Pending Liner'
  const client = clients.find(c => c.cli_id === r.cli_id)
  const liner  = liners.find(l => l.lin_id === r.lin_id)
  return {
    id:                   `BKG-${r.booking_id}`,
    quote_id:             '',
    customer_name:        r.client_name ?? client?.name ?? `Client #${r.cli_id}`,
    origin:               r.origin,
    destination:          r.destination,
    shipping_line:        liner?.name ?? (r.lin_id != null ? `Liner #${r.lin_id}` : ''),
    vessel_name:          r.vessel ?? '',
    voyage_number:        r.voyage ?? '',
    container_type:       normaliseContainer(r.container_type),
    quantity:             r.qty ?? 1,
    status:               feStatus,
    is_urgent:            false,
    booked_by:            r.emp_id_cs,
    confirmed_by:         feStatus !== 'Pending Liner' ? (r.emp_id_proc ?? 0) : null,
    released_by:          feStatus === 'Released' ? 0 : null,
    created_at:           r.created_at,
    confirmed_at:         feStatus === 'Booking Request Successful' ? (r.updated_at ?? r.created_at) : null,
    released_at:          feStatus === 'Released' ? (r.updated_at ?? r.created_at) : null,
    procurement_notified: feStatus !== 'Pending Liner',
    notes:                r.notes ?? '',
    delivery_type:        r.delivery_type ? BE_DELIVERY_TYPE[r.delivery_type] : undefined,
    // backend IDs - stored for subsequent API calls, never displayed
    booking_id:           r.booking_id,
    inq_id:               r.inq_id,
    cli_id:               r.cli_id,
    lin_id:               r.lin_id ?? undefined,
    // structured booking fields
    vessel_etd:           r.vessel_etd ?? undefined,
    agreed_rate:          r.agreed_rate ?? undefined,
    rate_remark:          r.rate_remark ?? undefined,
    delivery_term:        r.delivery_term ?? undefined,
    commodity:            r.commodity != null ? String(r.commodity) : undefined,
    hs_code:              r.hs_code != null ? String(r.hs_code) : undefined,
    bl_type:              r.bl_type ?? undefined,
    booking_type:         r.booking_type ?? undefined,
    ra_number:            r.ra_number ?? undefined,
    specific_routing:     r.specific_routing ?? undefined,
    reefer_temp:          r.reefer_temp ?? undefined,
    delivery_agent:       r.delivery_agent ?? undefined,
    cargo_ready_date:     r.cargo_ready_date ?? undefined,
    contract_no:          r.contract_no ?? undefined,
  }
}

/**
 * Maps a release order record from the backend into frontend ReleaseOrderFields
 * and merges it onto the matching Booking.
 */
function applyReleaseOrder(
  booking: Booking,
  ro: BackendReleaseOrderRecord,
): Booking {
  const fields: ReleaseOrderFields = {
    reference_nbr:          ro.liner_ref         ?? '',
    pickup_empty_date:      ro.empty_pickup       ?? '',
    validity_expiration_date: ro.validity_exp     ?? '',
    pickup_depot:           ro.depot_name         ?? '',
    pickup_depot_address:   ro.depot_addr         ?? '',
    cargo_description:      ro.cargo_desc         ?? '',
    cargo_weight:           ro.cargo_weight != null ? String(ro.cargo_weight) : '',
    cut_off_date:           ro.vessel_cutoff      ?? '',
    etd:                    ro.etd               ?? '',
    eta:                    ro.eta_destination   ?? '',
    next_port_of_discharge: ro.next_port,
  }
  return { ...booking, status: booking.status === 'Released' ? 'Released' : 'Release Order Received', release_order_attached: true, release_order_fields: fields, ro_id: ro.ro_id }
}

/**
 * Loads the made and reviewed booking queues plus the pending release orders, with the names of the
 * queues that failed. `merge` puts them by booking_id onto a booking list; it is called with the list
 * current when the answers arrive (setBookings(prev => ...)), not one captured at the request.
 * Rejects only when all three requests fail.
 */
async function fetchWorkspaceBookings(): Promise<{
  merge: (previous: Booking[], clients: ClientRecord[], liners: LinerRecord[]) => Booking[]
  failed: string[]
}> {
  const [made, reviewed, orders] = await Promise.allSettled([
    apiGetBookingRequests(), apiGetReviewedBookingRequests(), apiFetchPendingReleaseOrders(),
  ])
  if ([made, reviewed, orders].every(result => result.status === 'rejected')) {
    throw new Error('Booking queues could not be loaded')
  }
  const failed = ([[made, 'new booking requests'], [reviewed, 'reviewed bookings'], [orders, 'release orders']] as const)
    .filter(([result]) => result.status === 'rejected').map(([, label]) => label)

  const merge = (previous: Booking[], clients: ClientRecord[], liners: LinerRecord[]): Booking[] => {
    const previousById = new Map(previous.map(booking => [booking.booking_id, booking]))
    const byId = new Map<number, Booking>()
    const loadRows = (rows: BackendBookingRecord[]) => {
      const seen = new Set<number>()
      for (const row of rows) {
        if (seen.has(row.booking_id)) continue
        seen.add(row.booking_id)
        const mapped = mapBackendBooking(row, clients, liners)
        byId.set(row.booking_id, { ...previousById.get(row.booking_id), ...mapped })
      }
    }
    if (made.status === 'fulfilled') loadRows(made.value)
    if (reviewed.status === 'fulfilled') loadRows(reviewed.value)
    // Other booking statuses are available only after local writes or from the release-order queue.
    for (const booking of previous) {
      if (booking.booking_id && !byId.has(booking.booking_id) &&
          (booking.status !== 'Pending Liner' || made.status === 'rejected')) {
        byId.set(booking.booking_id, booking)
      }
    }

    if (orders.status === 'fulfilled') {
      for (const order of orders.value) {
        const prior = byId.get(order.booking_id) ?? previousById.get(order.booking_id)
        const booking: Booking = prior ?? {
          id: `BKG-${order.booking_id}`,
          booking_id: order.booking_id,
          inq_id: order.inq_id,
          cli_id: order.cli_id,
          quote_id: '',
          customer_name: order.client_name ?? clients.find(c => c.cli_id === order.cli_id)?.name ?? `Client #${order.cli_id}`,
          origin: order.origin ?? '',
          destination: order.destination ?? '',
          shipping_line: '',
          vessel_name: '',
          voyage_number: '',
          container_type: normaliseContainer(order.container_type),
          quantity: order.qty ?? 1,
          status: 'Release Order Received',
          booked_by: order.emp_id ?? 0,
          confirmed_by: null,
          released_by: null,
          is_urgent: false,
          procurement_notified: true,
          created_at: order.created_at ?? '',
          confirmed_at: null,
          released_at: null,
          notes: order.remark ?? '',
        }
        byId.set(order.booking_id, applyReleaseOrder(booking, order))
      }
    }
    return [...byId.values()]
  }
  return { merge, failed }
}

/** Rejection handler for a load: logs the failure and gives its label. */
const loadFailed = (caller: string, label: string) => (err: unknown): string[] => {
  console.warn(`[${caller}] Could not load ${label}:`, err)
  return [label]
}

/** Resolves to [] when the load succeeds, or to [label] after logging the failure. */
const tryLoad = (caller: string, label: string, load: Promise<unknown>): Promise<string[]> =>
  load.then(() => [], loadFailed(caller, label))

export default function App() {
  // Valid employee IDs the backend accepts - stale sessionStorage values must be rejected
  const validEmpIds = EMPLOYEES.map(e => e.id)

  const [loggedInEmployeeId, setLoggedInEmployeeId] = useState<number | null>(
    () => {
      const stored = sessionStorage.getItem('loggedInEmployeeId')
      if (!stored) return null
      const id = Number(stored)
      if (!validEmpIds.includes(id)) {
        // Stale session from old employee IDs - clear and force re-login
        sessionStorage.removeItem('loggedInEmployeeId')
        return null
      }
      return id
    }
  )

  const loadAppData = () => {
    // Load clients + liners in parallel, then use both to map booking records
    const clientsAndBookings = Promise.all([apiGetClientsDb(), apiGetLiners()])
      .then(([cl, liners]) => {
        setClientList(cl)
        setLinerList(liners)
        setLinersLoaded(true)
        setCustomers(cl.map(r => ({
          id:            String(r.cli_id),
          name:          r.name,
          location:      r.city ?? '',
          tier:          'Regular'     as const,
          payment_terms: 'Pay Upfront' as const,
          blacklisted:   false,
          credit_hold:   false,
          min_margin_pct: 0,
          kyc_status:    r.kyc_completed ? 'approved' as const : 'not_started' as const,
        })))

        return fetchWorkspaceBookings().then(
          ({ merge, failed }) => { setBookings(merge([], cl, liners)); return failed },
          loadFailed('loadAppData', 'bookings'),
        )
      }, loadFailed('loadAppData', 'clients and carriers'))

    const inquiriesLoad = tryLoad('loadAppData', 'inquiries', apiFetchAllInquiries().then(rows => setInquiries(mapInquiryRows(rows))))
    void inquiriesLoad.then(() => setInitState('ready'))

    reportLoadFailures([
      clientsAndBookings,
      tryLoad('loadAppData', 'the KYC queue', apiGetKycPendingClients().then(setKycPendingClients)),
      tryLoad('loadAppData', 'KYC requests', apiGetKycRequests().then(setKycRequests)),
      inquiriesLoad,
      // Workspace lists - fetched here (after apiSwitchUser) so the backend has the user context for
      // employee-scoped endpoints
      loadWorkspaceLists('loadAppData', false),
    ], loadAppData)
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
  const loadWorkspaceLists = (caller: string, report = true): Promise<string[]> => {
    const failed = Promise.all([
      tryLoad(caller, 'completed rate requests', apiFetchCompletedRateRequests().then(res => setCompletedRateRequests(res.requests))),
      tryLoad(caller, 'unsent quotations', apiGetUnsentQuotations().then(setUnsentQuotations)),
      tryLoad(caller, 'sent quotations', apiGetSentQuotations().then(setSentQuotations)),
      tryLoad(caller, 'accepted quotations', apiGetAcceptedQuotations().then(setAcceptedQuotations)),
    ]).then(results => results.flat())
    if (report) reportLoadFailures([failed], () => { void loadWorkspaceLists(caller) })
    return failed
  }

  const handleLogin = (empId: number) => {
    sessionStorage.setItem('loggedInEmployeeId', String(empId))
    setLoggedInEmployeeId(empId)
    setActiveEmployeeId(empId)
    // Switch backend user context, then re-fetch all employee-scoped data. Load even when switch-user fails
    // (the current backend has no /auth/switch-user), as startup does.
    apiSwitchUser(empId)
      .catch(err => console.warn('Failed to switch user on backend:', err))
      .then(() => loadAppData())
  }

  const handleLogout = () => {
    pendingConfirmationRequest.current++
    setPendingConfirmationBookings([])
    setPendingConfirmationLoading(false)
    setPendingConfirmationError(null)
    sessionStorage.removeItem('loggedInEmployeeId')
    setLoggedInEmployeeId(null)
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

  // Sign Out in the sidebar and on the Profile page both ask here first
  const [confirmingSignOut, setConfirmingSignOut] = useState(false)

  const location = useLocation()
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  // The page of the current route: null on '/' (about to redirect) and on an address that is no page
  const currentPage = PAGE_IDS.find(page => pagePath(page) === location.pathname.replace(/(.)\/+$/, '$1')) ?? null
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false)

  // ---- Role-based access control ----
  const [activeEmployeeId, setActiveEmployeeId] = useState<number>(() => {
    const stored = sessionStorage.getItem('loggedInEmployeeId')
    if (stored && validEmpIds.includes(Number(stored))) return Number(stored)
    return EMPLOYEES[0].id
  })
  const activeEmployee = EMPLOYEES.find(e => e.id === activeEmployeeId) ?? EMPLOYEES[0]
  const activeRole: UserRole = EMPLOYEE_ROLE_MAP[activeEmployeeId] ?? 'CS'

  // TEST BRANCH: all pages accessible regardless of role
  const canAccessPage = (_page: PageId) => true

  const navigateTo = (page: PageId) => {
    if (canAccessPage(page)) {
      navigate(pagePath(page))
    } else {
      navigate(pagePath('dashboard'))
      flash(`Access denied: ${PAGE_LABELS[page]} requires ${ROLE_LABELS[activeRole]} does not have access`)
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
  const contactPersonList: ContactPersonRecord[] = []  // disabled until backend provides bulk endpoint
  const [kycPendingClients, setKycPendingClients] = useState<KycPendingClient[]>([])
  const [kycRequests, setKycRequests] = useState<KycRequestRecord[]>([])
  const [initState, setInitState] = useState<'loading' | 'ready' | 'error'>('loading')
  // Workspace lists - fetched after apiSwitchUser so the backend has the right user context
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
  useEffect(() => {
    // Only load data on startup if user is already logged in (valid session).
    // If not logged in, Login screen is shown and handleLogin will call loadAppData after switch-user.
    if (!loggedInEmployeeId) {
      setInitState('ready')
      return
    }
    apiSwitchUser(loggedInEmployeeId)
      .catch(() => console.warn('[startup] switch-user failed'))
      .then(() => loadAppData())
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  // Read when the answers arrive: a Retry runs a refreshData from an earlier render
  const referenceLists = useRef({ clientList, linerList })
  useEffect(() => { referenceLists.current = { clientList, linerList } }, [clientList, linerList])
  const refreshBookings = (): Promise<string[]> =>
    fetchWorkspaceBookings().then(
      ({ merge, failed }) => {
        setBookings(prev => merge(prev, referenceLists.current.clientList, referenceLists.current.linerList))
        return failed
      },
      loadFailed('refreshData', 'bookings'),
    )

  const refreshData = () => {
    reportLoadFailures([
      tryLoad('refreshData', 'inquiries', apiFetchAllInquiries().then(rows => setInquiries(mapInquiryRows(rows)))),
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

  const addFollowup = (
    customerName: string,
    note: string,
    completionFlag: boolean,
    employeeId: number = 1,
  ) => {
    const target = inquiries.find(
      i => i.customer_name.toLowerCase() === customerName.toLowerCase() &&
        (completionFlag ? i.status === 'pending' : true),
    )
    const stamp = nowStamp()
    const newFup: Followup = {
      id: `FUP-${uuid()}`,
      inquiry_id: target?.id,
      customer_name: customerName,
      note: note || (completionFlag ? 'Completed' : 'Follow-up logged'),
      employee_id: employeeId,
      created_at: stamp,
      completion_flag: completionFlag,
    }
    setFollowups(prev => [newFup, ...prev])
    // Persist to backend
    apiCreateFollowup({
      customer_name: customerName,
      note: newFup.note,
      completion_flag: completionFlag,
      employee_id: BACKEND_ACTOR_ID,
    }).then(created => {
      setFollowups(prev => prev.map(f => f.id === newFup.id ? created : f))
    }).catch(err => console.error('Create followup failed:', err))

    if (completionFlag && target) {
      setInquiries(prev =>
        prev.map(i =>
          i.id === target.id
            ? { ...i, status: 'completed', completed_at: stamp, followup_note: newFup.note }
            : i,
        ),
      )
      flash(`Marked ${customerName} as completed`)
    } else if (completionFlag && !target) {
      flash(`Logged follow-up - no pending inquiry found for "${customerName}"`)
    } else {
      flash(`Follow-up logged for ${customerName}`)
    }
  }

  const completeInquiryById = (id: string) => {
    const target = inquiries.find(i => i.id === id)
    if (!target || target.status === 'completed') return
    addFollowup(target.customer_name, 'Marked complete from list', true, target.employee_id)
  }

  // Adds a quote and auto-routes to 'Awaiting Approval' when margin is under
  // the customer's min_margin_pct floor. Kept in this session only: the backend has no /quotes route
  // (workflow quotations go through POST /quotations/ in Workspace).
  const addQuote = (q: Omit<Quote, 'id' | 'created_at' | 'status' | 'approval_reason'>): Quote => {
    const cust = customers.find(c => c.name.toLowerCase() === q.customer_name.toLowerCase())
    const needsApproval = !!cust && q.margin_pct < cust.min_margin_pct
    const newQ: Quote = {
      ...q,
      id: `QUO-${uuid()}`,
      created_at: nowStamp(),
      status: needsApproval ? 'Awaiting Approval' : 'Draft',
      approval_reason: needsApproval ? `margin ${q.margin_pct}% < min ${cust!.min_margin_pct}%` : undefined,
    }
    setQuotes(prev => [newQ, ...prev])
    flash(needsApproval ? `Quote pending approval (${cust!.name} floor ${cust!.min_margin_pct}%)` : `Quote saved as ${newQ.status}`)
    return newQ
  }

  const setQuoteStatus = (id: string, status: QuoteStatus) => {
    setQuotes(prev => prev.map(q => q.id === id ? { ...q, status } : q))
    const q = quotes.find(x => x.id === id)
    if (status === 'Sent' && q) {
      // Advance the linked inquiry to quotation-sent stage
      if (q.inquiry_id) {
        setInquiries(prev => prev.map(i =>
          i.id === q.inquiry_id ? { ...i, workflow_stage: 'quotation-sent' as WorkflowStage } : i
        ))
        const inqId = inquiries.find(i => i.id === q.inquiry_id)?.inq_id
        apiAdvanceWorkflow(q.inquiry_id, 'quotation-sent', inqId)
          .catch(() => console.warn('API: advance workflow to quotation-sent failed'))
      }
      flash(`Quote ${id} → Sent · Quotation shared with ${q.customer_name}`)
    }
    else if (status === 'Approved') flash(`Quote ${id} → Approved · ready to send`)
    else if (status === 'Confirmed' && q) flash(`Quote ${id} → Confirmed`)
    else flash(`Quote ${id} → ${status}`)
  }

  const recordShipmentPOD = (id: string) => {
    const s = shipments.find(x => x.id === id)
    setShipments(prev => prev.map(x =>
      x.id === id ? { ...x, status: 'Delivered', pod_received: nowStamp() } : x,
    ))
    if (s) flash(`POD recorded for ${id} · Delivery confirmation emailed to ${s.customer_name}`)
  }

  const advanceShipmentLeg = (shipmentId: string, legId: string) => {
    setShipments(prev => prev.map(s => {
      if (s.id !== shipmentId) return s
      const legs = s.legs.map(leg => {
        if (leg.id !== legId) return leg
        // Cycle Pending → Arrived → Departed; Destination stops at Arrived.
        if (leg.status === 'Pending') return { ...leg, status: 'Arrived' as const, actual_at: nowStamp().slice(0, 10) }
        if (leg.status === 'Arrived' && leg.type !== 'Destination') return { ...leg, status: 'Departed' as const }
        return leg
      })
      // Compute aggregate shipment status from leg progress.
      const allDelivered = legs.every(l => l.type !== 'Destination' || l.status === 'Arrived')
      const transshipmentArrived = legs.some(l => l.type === 'Transshipment' && l.status === 'Arrived' && !legs.some(x => x.type === 'Transshipment' && x.id !== l.id && x.status === 'Departed'))
      let status: ShipmentStatus = s.status
      if (allDelivered) status = 'Delivered'
      else if (transshipmentArrived) status = 'At Transshipment'
      else status = 'In Transit'
      return { ...s, legs, status }
    }))
  }

  // Tasks are kept in this session only: the backend has no /tasks route
  const addTask = (customerName: string, taskText: string, dueDate: string, employeeId: number) => {
    const newTask: Task = {
      id: `TSK-${uuid()}`,
      customer_name: customerName,
      task: taskText,
      status: 'pending',
      due_date: dueDate,
      employee_id: employeeId,
    }
    setTasks(prev => [newTask, ...prev])
    flash(`Task added for ${customerName}`)
  }

  const completeTask = (id: string) => {
    setTasks(prev => prev.map(t => (t.id === id ? { ...t, status: 'completed' } : t)))
  }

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

  const confirmBooking = async (bookingId: string, vesselName: string, voyageNumber: string, skipApi = false) => {
    const booking = bookings.find(b => b.id === bookingId)
    if (!booking?.booking_id) throw new Error('Booking has not been saved')
    if (!skipApi) await apiConfirmBookingRequest(booking.booking_id)
    setBookings(prev => prev.map(b =>
      b.id === bookingId
        ? { ...b, status: 'Booking Request Successful' as const, vessel_name: vesselName, voyage_number: voyageNumber, confirmed_by: activeEmployeeId, confirmed_at: nowStamp() }
        : b
    ))
    void refreshPendingConfirmation()
  }

  const markRaAssigned = async (bookingId: string, raNumber: string, vessel: string, carrier: string) => {
    const booking = bookings.find(b => b.id === bookingId)
    if (!booking?.booking_id) throw new Error('Booking has not been saved')
    await apiReviewBookingRequest(booking.booking_id, {
      inq_id: booking.inq_id,
      cli_id: booking.cli_id,
      bl_type: booking.bl_type || 'OBL',
      ra_number: raNumber || undefined,
      vessel: vessel || undefined,
    })
    setBookings(prev => prev.map(b => b.id === bookingId
      ? { ...b, status: 'RA Assigned' as const, voyage_number: raNumber, vessel_name: vessel, shipping_line: carrier || b.shipping_line, ra_number: raNumber }
      : b))
  }

  const revertBookingRequest = (bookingId: string) => {
    setBookings(prev => {
      const bkg = prev.find(b => b.id === bookingId)
      if (bkg?.booking_id) {
        // No dedicated revert endpoint - clear fields via PATCH
        apiPatchBookingRequest(bkg.booking_id, {
          inq_id: bkg.inq_id,
          cli_id: bkg.cli_id,
          bl_type: bkg.bl_type || 'OBL',
          ra_number: '', vessel: '',
        }).catch(err => console.error('[revertBookingRequest] API failed:', err))
      }
      return prev.map(b =>
        b.id === bookingId
          ? { ...b, status: 'Pending Liner' as const, voyage_number: '', vessel_name: '' }
          : b
      )
    })
  }

  // Takes the booking itself: a queue row from pending-confirmation may not be in `bookings` yet
  const attachReleaseOrder = async (bkg: Booking, fields: ReleaseOrderFields) => {
    if (!bkg?.booking_id || !bkg.inq_id || !bkg.cli_id) throw new Error('Booking has not been saved')
    const roPayload: BackendReleaseOrderPayload = {
      inq_id: bkg.inq_id,
      booking_id: bkg.booking_id,
      cli_id: bkg.cli_id,
      liner_ref: fields.reference_nbr || undefined,
      empty_pickup: fields.pickup_empty_date || undefined,
      validity_exp: fields.validity_expiration_date || undefined,
      depot_name: fields.pickup_depot || undefined,
      depot_addr: fields.pickup_depot_address || undefined,
      vessel_cutoff: fields.cut_off_date || undefined,
      etd: fields.etd || undefined,
      eta_destination: fields.eta || undefined,
      next_port: fields.next_port_of_discharge || undefined,
      remark: [fields.transport_mode, fields.transport_carrier].filter(Boolean).join(' / ') || undefined,
      cargo_weight: fields.cargo_weight ? parseFloat(fields.cargo_weight) : undefined,
      cargo_desc: fields.cargo_description || undefined,
    }
    const result = await apiCreateReleaseOrder(roPayload)
    setBookings(prev => {
      const existing = prev.find(b => b.booking_id === bkg.booking_id)
      const updated: Booking = {
        ...(existing ?? bkg),
        status: 'Release Order Received', release_order_attached: true, release_order_fields: fields,
        ro_id: typeof result.ro_id === 'number' ? result.ro_id : existing?.ro_id,
      }
      return existing ? prev.map(b => b === existing ? updated : b) : [updated, ...prev]
    })
    setPendingConfirmationBookings(prev => prev.filter(b => b.booking_id !== bkg.booking_id))
    void refreshPendingConfirmation()
    // Inquiry ids are String(inq_id) (mapInquiryRows); the backend has already moved the stage
    advanceWorkflow(String(bkg.inq_id), 'release-order-received', true)
  }

  const releaseBooking = async (bookingId: string, note: string) => {
    const booking = bookings.find(b => b.id === bookingId)
    if (!booking?.release_order_attached || booking.status !== 'Release Order Received') {
      throw new Error('A received release order is required')
    }
    if (booking.ro_id && note) await apiPatchReleaseOrder(booking.ro_id, { remark: note })

    // Record the existing UI handoff separately from the server-provided status.
    setBookings(prev => prev.map(b => b.id === bookingId
      ? { ...b, released_by: activeEmployee.id, released_at: nowStamp(), notes: note || b.notes }
      : b))
  }

  const acknowledgeProcurement = (bookingId: string) => {
    setBookings(prev => prev.map(b =>
      b.id === bookingId ? { ...b, procurement_notified: true } : b
    ))
    flash(`${bookingId} → Procurement acknowledged`)
  }

  const setBookingSiCutoff = (bookingId: string, date: string) => {
    setBookings(prev => prev.map(b =>
      b.id === bookingId ? { ...b, si_cutoff_date: date } : b
    ))
  }

  const markSiRequested = (bookingId: string) => {
    setBookings(prev => prev.map(b =>
      b.id === bookingId ? { ...b, si_requested: true } : b
    ))
  }

  const setBookingBlCutoff = (bookingId: string, date: string) => {
    setBookings(prev => prev.map(b =>
      b.id === bookingId ? { ...b, bl_cutoff_date: date } : b
    ))
  }

  const setBookingVgmCutoff = (bookingId: string, date: string) => {
    setBookings(prev => prev.map(b =>
      b.id === bookingId ? { ...b, vgm_cutoff_date: date } : b
    ))
  }

  const setBookingFilingCutoff = (bookingId: string, date: string) => {
    setBookings(prev => prev.map(b =>
      b.id === bookingId ? { ...b, filing_cutoff_date: date } : b
    ))
  }

  const markSiSubmitted = (bookingId: string) => {
    setBookings(prev => prev.map(b =>
      b.id === bookingId ? { ...b, si_submitted: true } : b
    ))
  }

  const addVesselSchedule = (vs: Omit<VesselSchedule, 'id'>) => {
    const id = `VS-${Date.now()}`
    setVesselSchedules(prev => [...prev, { ...vs, id }])
  }

  const markBlVesselConfirmed = (bookingId: string) => {
    setBookings(prev => prev.map(b =>
      b.id === bookingId ? { ...b, bl_vessel_confirmed: true } : b
    ))
  }

  const markBlBookingCreated = (bookingId: string) => {
    setBookings(prev => prev.map(b =>
      b.id === bookingId ? { ...b, bl_booking_created: true } : b
    ))
  }

  const markDraftBlSent = (bookingId: string, jobReferenceNumber?: string) => {
    setBookings(prev => prev.map(b =>
      b.id === bookingId ? { ...b, draft_bl_sent: true, ...(jobReferenceNumber ? { job_reference_number: jobReferenceNumber } : {}) } : b
    ))
  }

  const markLinerBlGenerated = (bookingId: string) => {
    setBookings(prev => prev.map(b =>
      b.id === bookingId ? { ...b, liner_bl_instruction_generated: true } : b
    ))
  }

  const markPreAdviceSent = (bookingId: string) => {
    setBookings(prev => prev.map(b =>
      b.id === bookingId ? { ...b, pre_advice_sent: true } : b
    ))
  }

  const markPreAlertSent = (bookingId: string) => {
    setBookings(prev => prev.map(b =>
      b.id === bookingId ? { ...b, pre_alert_sent: true } : b
    ))
  }

  const setBlStatus = (bookingId: string, status: 'pending' | 'approved' | 'changes-requested') => {
    setBookings(prev => prev.map(b =>
      b.id === bookingId ? { ...b, bl_status: status } : b
    ))
  }

  const recordMasterBl = (bookingId: string, data: { master_bl_number: string; shipper: string; consignee: string }) => {
    setBookings(prev => prev.map(b =>
      b.id === bookingId ? { ...b, master_bl_number: data.master_bl_number, master_bl_shipper: data.shipper, master_bl_consignee: data.consignee, master_bl_recorded: true } : b
    ))
  }

  const createHouseBl = (bookingId: string, data: { house_bl_number: string; shipper: string; consignee: string }) => {
    setBookings(prev => prev.map(b =>
      b.id === bookingId ? { ...b, house_bl_number: data.house_bl_number, house_bl_shipper: data.shipper, house_bl_consignee: data.consignee, house_bl_created: true } : b
    ))
  }

  const createBooking = async (payload: {
    customer_name: string; quote_id: string; shipping_line: string;
    container_type: string; quantity: number; origin: string; destination: string;
    is_urgent: boolean; booked_by: number; notes: string; delivery_type?: 'port-to-port' | 'door-to-door';
    // Backend integration fields (internal, never shown to user)
    inq_id?: number; cli_id?: number; lin_id?: number; commodity_id?: number;
    vessel_etd?: string; agreed_rate?: number; delivery_term?: string;
    hs_code?: string; bl_type?: string; cargo_ready_date?: string;
    contract_no?: string; ra_number?: string; specific_routing?: string;
    booking_type?: string; reefer_temp?: string; delivery_agent?: string;
    vessel?: string; voyage?: string; rate_remark?: string;
    containers?: { type: string; qty: number }[];
  }) => {
    const stamp = nowStamp()
    const newBooking: Booking = {
      id: '',
      quote_id: payload.quote_id,
      customer_name: payload.customer_name,
      origin: payload.origin,
      destination: payload.destination,
      shipping_line: payload.shipping_line,
      vessel_name: payload.vessel || '',
      voyage_number: payload.voyage || '',
      container_type: payload.container_type,
      quantity: payload.quantity,
      status: 'Pending Liner',
      is_urgent: payload.is_urgent,
      booked_by: payload.booked_by,
      confirmed_by: null,
      released_by: null,
      created_at: stamp,
      confirmed_at: null,
      released_at: null,
      procurement_notified: false,
      notes: payload.notes,
      delivery_type: payload.delivery_type,
      // Store backend IDs for subsequent API calls
      inq_id: payload.inq_id,
      cli_id: payload.cli_id,
      lin_id: payload.lin_id,
      commodity_id: payload.commodity_id,
      vessel_etd: payload.vessel_etd,
      agreed_rate: payload.agreed_rate,
      delivery_term: payload.delivery_term,
      contract_no: payload.contract_no,
      hs_code: payload.hs_code,
      bl_type: payload.bl_type === 'Seaway Bill' ? 'SEAWAY_BILL' : 'OBL',
      cargo_ready_date: payload.cargo_ready_date,
      ra_number: payload.ra_number,
      specific_routing: payload.specific_routing,
      booking_type: payload.booking_type,
      reefer_temp: payload.reefer_temp,
      delivery_agent: payload.delivery_agent,
    }
    if (!payload.inq_id || !payload.cli_id || !payload.lin_id) {
      throw new Error('Select a carrier and a saved inquiry before creating the booking')
    }
    const deliveryTypeMap: Record<string, string> = {
      'port-to-port': 'PORT_TO_PORT', 'door-to-door': 'DOOR_TO_DOOR',
      'port-to-door': 'PORT_TO_DOOR', 'door-to-port': 'DOOR_TO_PORT',
    }
    // Strip apostrophes from container types: "20'GP" → "20GP"
    const backendContainers = (payload.containers ?? [{ type: payload.container_type, qty: payload.quantity }])
      .map(c => ({ container_type: c.type.replace(/'/g, ''), qty: c.qty }))
    const result = await apiCreateBookingRequest({
      inq_id: payload.inq_id,
      cli_id: payload.cli_id,
      lin_id: payload.lin_id,
      origin: payload.origin,
      destination: payload.destination,
      vessel: payload.vessel || '',
      vessel_etd: payload.vessel_etd || new Date().toISOString(),
      voyage: payload.voyage || '',
      cargo_ready_date: payload.cargo_ready_date || new Date().toISOString().slice(0, 10),
      delivery_type: deliveryTypeMap[payload.delivery_type || 'port-to-port'] || 'PORT_TO_PORT',
      agreed_rate: payload.agreed_rate || 0,
      delivery_term: payload.delivery_term || 'FOB',
      commodity: payload.commodity_id || 0,
      hs_code: payload.hs_code || '',
      bl_type: payload.bl_type === 'Seaway Bill' ? 'SEAWAY_BILL' : 'OBL',
      notes: payload.notes,
      containers: backendContainers,
      rate_remark: payload.rate_remark,
      contract_no: payload.contract_no,
      ra_number: payload.ra_number,
      specific_routing: payload.specific_routing,
      booking_type: payload.booking_type,
      reefer_temp: payload.reefer_temp,
      delivery_agent: payload.delivery_agent,
    })
    const newId = `BKG-${result.booking_id}`
    setBookings(prev => [{ ...newBooking, id: newId, booking_id: result.booking_id }, ...prev.filter(b => b.booking_id !== result.booking_id)])
    setAcceptedQuotations(prev => prev.filter(quote => quote.inq_id !== payload.inq_id))
    return newId
  }


  // Resolves once the backend has saved the inquiry; rejects (after removing the optimistic row
  // and showing the error) if it fails, so callers can keep the user's input on failure.
  const addInquiry = (data: Omit<Inquiry, 'id' | 'created_at' | 'status' | 'completed_at' | 'followup_note' | 'inquiry_text'>): Promise<Inquiry> => {
    const tempId = `INQ-${uuid()}`
    const stamp = nowStamp()
    const tempInq: Inquiry = {
      ...data,
      id: tempId,
      inquiry_text: data.request,
      status: 'pending',
      created_at: stamp,
      workflow_stage: 'rate-check',   // backend auto-creates workflow at rate_check_in_progress
      recorded_by: activeEmployeeId,
    }
    setInquiries(prev => [tempInq, ...prev])
    // Route to the correct create endpoint based on client / contact identity.
    const sharedFields = {
      origin:           data.origin,
      destination:      data.destination,
      delivery_type:    data.delivery_type,
      sbu:              data.sbu,
      priority:         data.priority,
      incoterm:         data.incoterm,
      cargo_ready_date: data.cargo_ready_date,
      preferred_rate:   data.preferred_rate,
      remark:           data.remark,
      preferred_liners: data.preferred_liners,
      containers:       data.containers,
    }
    const apiCall = (data.cli_id && data.cpid)
      // Case 3 - existing client + existing contact
      ? apiCreateInquiryOldOld({ cli_id: data.cli_id, cp_id: data.cpid, ...sharedFields })
      : data.cli_id
        // Case 2 - existing client + new contact
        ? apiCreateInquiryOldNew({
            cli_id:              data.cli_id,
            channel:             data.channel,
            contact_person:      data.contact_person,
            contact_designation: data.contact_designation,
            contact_channel_id:  data.contact_channel_id,
            ...sharedFields,
          })
        // Case 1 - new client + new contact (original path)
        : apiCreateInquiry({
            customer_name:       data.customer_name,
            request:             data.request,
            channel:             data.channel,
            employee_id:         data.employee_id,
            commodity_type:      data.commodity_type,
            container_type:      data.container_type,
            container_qty:       data.container_qty,
            cargo_weight:        data.cargo_weight,
            is_fcl:              data.is_fcl,
            contact_person:      data.contact_person,
            contact_designation: data.contact_designation,
            contact_channel_id:  data.contact_channel_id,
            ...sharedFields,
          })
    return apiCall.then(created => {
      // Replace temp UUID with backend IDs; keep all optimistic fields intact
      setInquiries(prev => prev.map(i =>
        i.id === tempId
          ? {
              ...i,
              id:       String(created.inq_id),
              inq_id:   created.inq_id,
              cli_id:   created.cli_id,
              cpid:     created.cpid,
              com_ids:  created.com_ids,
              cont_ids: created.cont_ids,
            }
          : i
      ))
      // Workflow is auto-created at rate_check_in_progress by the backend inquiry endpoint.
      // No manual apiCreateWorkflowEntry call needed.
      // If this was a new client (Case 1), add them to the client and customer lists and the KYC pending
      // queue immediately. In the client list, the next inquiry for this name goes to the existing client
      // instead of creating a duplicate one.
      if (!data.cli_id && created.cli_id) {
        setClientList(prev => prev.some(c => c.cli_id === created.cli_id) ? prev : [...prev, {
          cli_id: created.cli_id, name: data.customer_name, vat_no: null, credit_limit: null, kyc_completed: false, city: null,
        }])
        setCustomers(prev => {
          if (prev.some(c => c.name.toLowerCase() === data.customer_name.toLowerCase())) return prev
          return [...prev, {
            id:            String(created.cli_id),
            name:          data.customer_name,
            location:      '',
            tier:          'Regular'     as const,
            payment_terms: 'Pay Upfront' as const,
            blacklisted:   false,
            credit_hold:   false,
            min_margin_pct: 0,
            kyc_status:    'not_started' as const,
          }]
        })
        // Also add to KYC pending queue so CS's KYC tab shows this client without re-login
        setKycPendingClients(prev => {
          if (prev.some(c => c.cli_id === created.cli_id)) return prev
          return [...prev, { cli_id: created.cli_id, name: data.customer_name }]
        })
      }
      flash(`Inquiry created for ${data.customer_name}`)
      return { ...tempInq, id: String(created.inq_id), inq_id: created.inq_id, cli_id: created.cli_id, cpid: created.cpid }
    }).catch(err => {
      console.error('Create inquiry failed:', err)
      // Remove the optimistic temp item so it doesn't linger as a duplicate
      setInquiries(prev => prev.filter(i => i.id !== tempId))
      flash(`ERROR saving inquiry: ${(err as Error).message}`)
      throw err
    })
  }

  // Of the edited fields only the location has a backend client field (addr_city), saved with
  // PATCH /clients/clients/{cli_id}; the rest stay in this session. Resolves once saved; on failure
  // the edit is undone, the error shown, and the promise rejects. The dialog closes on Save, so a
  // newer edit can land while this save runs: the undo touches only the fields that still hold the
  // values this edit set.
  const updateCustomer = (customerName: string, patch: Partial<Omit<Customer, 'id'>>): Promise<void> => {
    const before = customers.find(c => c.name === customerName)
    if (!before) return Promise.resolve()
    setCustomers(prev => prev.map(c =>
      c.name === customerName ? { ...c, ...patch } : c
    ))
    const location = patch.location?.trim()
    const cliId = Number(before.id)
    if (!location || location === before.location || !Number.isInteger(cliId) || cliId <= 0) return Promise.resolve()
    return apiUpdateClient(cliId, { addr_city: location }).then(() => {}, (err: Error) => {
      const changed = (Object.keys(patch) as Array<keyof typeof patch>).filter(key => patch[key] !== before[key])
      setCustomers(prev => prev.map(c => {
        if (c.name !== customerName) return c
        const undone: Record<string, unknown> = { ...c }
        for (const key of changed) if (c[key] === patch[key]) undone[key] = before[key]
        return undone as unknown as Customer
      }))
      flash(`Could not update customer ${customerName}: ${err.message}`)
      throw err
    })
  }

  // Local only: the KYC steps already saved the KYC stage on the backend
  const updateCustomerKyc = (customerName: string, kycStatus: 'not_started' | 'pending_customer' | 'approved') => {
    setCustomers(prev => prev.map(c =>
      c.name === customerName ? { ...c, kyc_status: kycStatus } : c
    ))
  }

  const autoAdvanceForCustomer = (customerName: string, targetStage: WorkflowStage) => {
    setInquiries(prev => prev.map(inq => {
      if (inq.customer_name.toLowerCase() !== customerName.toLowerCase()) return inq
      if (inq.status === 'completed') return inq
      // Only advance inquiries that are actually in KYC stages
      const kycStages = ['kyc-pending', 'kyc-verification']
      if (inq.workflow_stage && kycStages.includes(inq.workflow_stage)) {
        apiAdvanceWorkflow(inq.id, targetStage, inq.inq_id).catch(err => console.error('Auto-advance workflow failed:', err))
        return { ...inq, workflow_stage: targetStage }
      }
      return inq
    }))
  }

  // Rate Check keeps its inquiry in memory, which a reload loses. The address names the inquiry, so it opens again while
  // the inquiry still waits for that rate check; otherwise /rate-check shows that none is open. A rate check left any
  // other way (browser Back, a menu link) is dropped, so Forward checks the stage again.
  // Relies on useTransitions={false} in main.tsx: setRateCheckContext and navigate in one handler commit together.
  // Never while signed out: the inquiries are still the last user's.
  if (currentPage !== 'rate-check') {
    if (rateCheckContext) setRateCheckContext(null)
  } else if (loggedInEmployeeId && rateCheckContext?.inquiry.id !== searchParams.get('inq')) {
    const inquiry = inquiries.find(i => i.id === searchParams.get('inq'))
    const variant: RateCheckContext['variant'] = searchParams.get('variant') === 'procurement' ? 'procurement' : 'cs-sales'
    const reopened = inquiry && inquiry.workflow_stage === RATE_CHECK_STAGE[variant]
      ? { inquiry, container: inquiry.containers?.[0], variant }
      : null
    if (reopened || rateCheckContext) setRateCheckContext(reopened)
  }

  const quotationStep = (ROLE_STEP_MAP[activeRole] ?? CS_STEPS).find(step => step.actionKinds.includes('prepare-quotation'))?.key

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
        return <Customers inquiries={inquiries} customers={customers} onUpdateCustomer={updateCustomer} onFlash={flash} />
      case 'kyc':
        return <KYCForm customers={customers} onFlash={flash} />
      case 'schedules':
        return <Schedules onFlash={flash} linerList={linerList} linersLoaded={linersLoaded} />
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
          />
        )
      case 'new-inquiry':
        return (
          <NewInquiry
            clientList={clientList}
            linerList={linerList}
            contactPersonList={contactPersonList}
            activeEmployee={activeEmployee}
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
            onFlash={flash}
            onGoBack={() => navigateTo('workspace')}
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
    }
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
    hasPermission: (action) => ROLE_ACTIONS[activeRole].includes(action),
    canAccessPage,
  }

  if (!loggedInEmployeeId) {
    return <Login onLogin={handleLogin} />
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
          <Sidebar current={currentPage} activeRole={activeRole} collapsed={sidebarCollapsed} onToggleCollapse={() => setSidebarCollapsed(c => !c)} onSignOut={() => setConfirmingSignOut(true)} />
          <main className={`min-w-0 flex-1 bg-canvas print:overflow-visible print:p-0 ${currentPage === 'workspace' ? 'overflow-hidden' : 'overflow-y-auto px-8.5 py-7'}`}>
            {/* Keyed so that leaving a page unmounts it at once, also while the next one is loading */}
            <Suspense key={currentPage} fallback={<LoadingState />}>
              {/* One route per page at /<page id>; a page the role cannot open goes to the Dashboard */}
              <Routes>
                <Route path="/" element={<Navigate to={pagePath('workspace')} replace />} />
                {PAGE_IDS.map(page => (
                  <Route
                    key={page}
                    path={pagePath(page)}
                    caseSensitive
                    element={canAccessPage(page) ? renderPage(page) : <Navigate to={pagePath('dashboard')} replace />}
                  />
                ))}
                <Route path="*" element={<PageNotFound />} />
              </Routes>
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
