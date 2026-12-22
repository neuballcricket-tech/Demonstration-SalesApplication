import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useLocation, useNavigate } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useState } from 'react'
import App from './App'
import { renderWithRouter } from './test/router'
import type { Booking, Inquiry } from './types'
import { ALL_FEATURES, CS_LIKE, FIN_LIKE, PR_LIKE, SE_LIKE } from './test/personas'

/** Shows the address and steps back in history, as the browser's Back button does. */
function HistoryProbe() {
  const location = useLocation()
  const navigate = useNavigate()
  return (
    <>
      <p data-testid="address">{location.pathname + location.search}</p>
      <button type="button" onClick={() => navigate(-1)}>History back</button>
      <button type="button" onClick={() => navigate(1)}>History forward</button>
    </>
  )
}

// The session App finds on start (refresh cookie, then /auth/me); null shows the sign-in screen
const authStub = vi.hoisted(() => ({ me: null as null | { emp_id: number; name: string; dept: string; roles: string[]; primary_role: string | null; features: Record<string, { level: number; scope: string }>; permissions: string[] } }))
const authMock = vi.hoisted(() => ({
  refreshSession: vi.fn(async () => authStub.me !== null),
  apiMe: vi.fn(async () => authStub.me),
  apiLogout: vi.fn(async () => {}),
  apiAuthOptions: vi.fn(async () => ({ sso: true, dev_login: true })),
}))
vi.mock('./api/auth', async importOriginal => ({ ...await importOriginal<typeof import('./api/auth')>(), ...authMock }))
const ME: Record<string, NonNullable<typeof authStub.me>> = {
  '7': { emp_id: 7, name: 'cs-test', dept: 'cs', roles: ['CS'], primary_role: 'CS', features: CS_LIKE, permissions: [] },
  '8': { emp_id: 8, name: 'sales-test', dept: 'sales', roles: ['SE'], primary_role: 'SE', features: SE_LIKE, permissions: [] },
  // The Admin view holding every feature: most tests here are about pages and flows; 'App access' tests access itself
  '9': { emp_id: 9, name: 'IT-AD', dept: 'IT', roles: ['SADM'], primary_role: 'SADM', features: ALL_FEATURES, permissions: [] },
  // the primary role decides, even when another role would rank higher
  '10': { emp_id: 10, name: 'proc-test', dept: 'procurement', roles: ['PR', 'CS'], primary_role: 'PR', features: PR_LIKE, permissions: [] },
  '11': { emp_id: 11, name: 'mgt-test', dept: 'BC', roles: ['MGT', 'SE'], primary_role: 'MGT', features: SE_LIKE, permissions: [] },
  '12': { emp_id: 12, name: 'fin-test', dept: 'finance', roles: ['FIN'], primary_role: 'FIN', features: FIN_LIKE, permissions: [] },
  // signed in, but no role yet: holds no feature at all
  '13': { emp_id: 13, name: 'new-starter', dept: 'finance', roles: [], primary_role: null, features: {}, permissions: [] },
}
const signInAs = (employee: string) => { authStub.me = ME[employee] }
const signedOut = () => { authStub.me = null; vi.clearAllMocks() }

// Opens on /workspace, the page App opened on before it had routes
const renderApp = (route = '/workspace') => renderWithRouter(<><App /><HistoryProbe /></>, { route })
const address = () => screen.getByTestId('address')
const emptyApiBody = (url: string) => {
  const path = new URL(url, 'http://localhost').pathname
  // A test account's sign-in: the backend employee, with no role (so the test account's own view applies) but every feature
  const switchUser = path.match(/\/auth\/switch-user\/(\d+)$/)
  if (switchUser) return { emp_id: Number(switchUser[1]), name: `Employee ${switchUser[1]}`, dept: 'test', roles: [], primary_role: null, features: ALL_FEATURES, permissions: [], access_token: 'tok' }
  return path.endsWith('/rate-requests/completed-for-quoting') ? { requests: [] } : []
}
const emptyApiResponse = (url: string) => Response.json(emptyApiBody(url))
// Both Sign Out buttons (sidebar, Profile page) ask first; this answers the dialog
const confirmSignOut = async (user: ReturnType<typeof userEvent.setup>) => {
  await user.click(await screen.findByRole('button', { name: 'Sign out' }))
}

const customersFile = vi.hoisted(() => {
  let arrive = () => {}
  const arrived = new Promise<void>(resolve => { arrive = resolve })
  return { arrive, arrived }
})

const toastAction = vi.hoisted(() => vi.fn())

vi.mock('./components/pages/Workspace', async () => {
  const { useState } = await import('react')
  const { Modal } = await import('./components/ui')
  interface Props {
    inquiries: Inquiry[]
    bookings: Booking[]
    completedRateRequests: unknown[]
    unsentQuotations: unknown[]
    sentQuotations: unknown[]
    acceptedQuotations: unknown[]
    addressStep?: string
    onStepChange?: (step: string | null) => void
    onFlash: (msg: string, action?: { label: string; onClick: () => void }, isError?: boolean) => void
    onStartRateCheck: (inquiry: object, container: undefined, variant: string) => void
    onCreateBooking: (payload: object) => Promise<string>
    onAttachReleaseOrder: (booking: Booking, fields: object) => Promise<void>
    onReleaseBooking: (bookingId: string, note: string) => Promise<void>
    onConfirmBooking: (bookingId: string, vesselName: string, voyageNumber: string) => Promise<void>
    pendingConfirmationBookings: { booking_id: number }[]
    pendingConfirmationLoading: boolean
    pendingConfirmationError: string | null
    onRefreshPendingConfirmation: () => Promise<void>
  }
  // A release-order queue row that is not in the bookings list
  const queueBooking = {
    id: 'BKG-8', booking_id: 8, inq_id: 42, cli_id: 5, customer_name: 'Queue Co', origin: 'LKCMB', destination: 'DEHAM',
    shipping_line: 'MSC', container_type: '20GP', quantity: 1, status: 'Booking Request Successful', release_order_attached: false,
  } as unknown as Booking
  const bookingPayload = {
    customer_name: 'Acme', quote_id: '40', shipping_line: 'MSC', container_type: "20'GP", quantity: 1,
    origin: 'LKCMB', destination: 'DEHAM', is_urgent: false, booked_by: 9, notes: '', inq_id: 40, cli_id: 3, bl_type: 'Seaway Bill',
  }
  return {
    default: function Workspace({
      inquiries, bookings, addressStep, onStepChange, onFlash, onStartRateCheck, onCreateBooking, onAttachReleaseOrder, onReleaseBooking, onConfirmBooking,
      pendingConfirmationBookings, pendingConfirmationLoading, pendingConfirmationError, onRefreshPendingConfirmation, ...lists
    }: Props) {
      const [dialogOpen, setDialogOpen] = useState(false)
      const [result, setResult] = useState('')
      const report = (p: Promise<unknown>) => p.then(r => setResult(`ok ${r ?? ''}`), (e: Error) => setResult(`error: ${e.message}`))
      const step = addressStep ?? 'first'
      return (
        <>
          <input aria-label="Workspace note" />
          <p>Step: {step}</p>
          <button onClick={() => onStepChange?.('cs-kyc')}>Pick KYC step</button>
          <p>Lists: {[lists.completedRateRequests, lists.unsentQuotations, lists.sentQuotations, lists.acceptedQuotations].map(l => l?.length ?? 0).join('/')}</p>
          <pre data-testid="bookings">{JSON.stringify(bookings)}</pre>
          <p data-testid="stages">{inquiries.map(i => i.workflow_stage ?? 'none').join(',')}</p>
          <ul>{inquiries.flatMap(i => i.containers ?? []).map((c, i) => <li key={i}>{c.commodityType}</li>)}</ul>
          <button onClick={() => setDialogOpen(true)}>Open dialog</button>
          <Modal isOpen={dialogOpen} onClose={() => setDialogOpen(false)} title="Note">
            <input aria-label="Draft" />
            <button onClick={() => onFlash('Save failed', { label: 'Go to notes', onClick: toastAction })}>Save</button>
          </Modal>
          <button onClick={() => onStartRateCheck({ id: '1' }, undefined, 'cs-sales')}>Check rates</button>
          <button onClick={() => onStartRateCheck({ id: '2' }, undefined, 'cs-sales')}>Check rates of inquiry 2</button>
          <button onClick={() => onFlash('Note saved')}>Flash info</button>
          <button onClick={() => onFlash('Could not save the note')}>Flash error</button>
          <button onClick={() => onFlash('Booking has not been saved', undefined, true)}>Flash flagged error</button>
          <button onClick={() => report(onCreateBooking({ ...bookingPayload, lin_id: 2 }))}>Create booking</button>
          <button onClick={() => report(onCreateBooking(bookingPayload))}>Create booking without carrier</button>
          <button onClick={() => report(onAttachReleaseOrder(bookings[0], { reference_nbr: 'REF-1', cargo_weight: '12.5' }))}>Attach release order</button>
          <button onClick={() => report(onAttachReleaseOrder(queueBooking, { reference_nbr: 'REF-8' }))}>Attach queue release order</button>
          <button onClick={() => void onRefreshPendingConfirmation()}>Load release queue</button>
          <p>Queue: {pendingConfirmationBookings.map(b => b.booking_id).join(',') || 'empty'}{pendingConfirmationLoading ? ' (loading)' : ''}{pendingConfirmationError ? ` (error: ${pendingConfirmationError})` : ''}</p>
          <button onClick={() => report(onConfirmBooking(bookings[0]?.id ?? '', 'MV Test', '001E'))}>Confirm booking</button>
          <button onClick={() => report(onReleaseBooking(bookings[0]?.id ?? '', 'Sent by email'))}>Release booking</button>
          <p data-testid="action-result">{result}</p>
        </>
      )
    },
  }
})
vi.mock('./components/pages/RateCheck', () => ({
  default: ({ onGoToQuotations }: { onGoToQuotations: () => void }) => <button onClick={onGoToQuotations}>Proceed</button>,
}))
vi.mock('./components/pages/Schedules', () => ({
  default: ({ linerList, linersLoaded }: { linerList: { name: string }[]; linersLoaded: boolean }) =>
    <p>Schedules liners: {linerList.map(l => l.name).join(', ') || 'none'} ({linersLoaded ? 'loaded' : 'not loaded'})</p>,
}))
vi.mock('./components/pages/Customers', async () => {
  await customersFile.arrived
  interface Props {
    customers: { name: string; location: string; tier: string }[]
    onUpdateCustomer: (name: string, patch: object) => Promise<void>
  }
  return {
    default: function Customers({ customers, onUpdateCustomer }: Props) {
      const [saved, setSaved] = useState('')
      const save = (patch: object) => onUpdateCustomer('Acme', patch).then(() => setSaved('saved'), () => setSaved('not saved'))
      return (
        <>
          <p>Customers page</p>
          <p data-testid="customers">{customers.map(c => `${c.name}: ${c.location || '-'} ${c.tier}`).join('; ')}</p>
          <button onClick={() => save({ location: 'Colombo, LK' })}>Move Acme</button>
          <button onClick={() => save({ location: '', tier: 'Key Account' })}>Make Acme key account</button>
          <button onClick={() => save({ location: 'Colombo, LK', tier: 'Key Account' })}>Save Acme form as key account</button>
          <p data-testid="customer-save">{saved}</p>
        </>
      )
    },
  }
})
vi.mock('./components/pages/Dashboard', () => { throw new Error('file not found') })
vi.mock('./components/pages/Quotations', () => ({ default: () => <p>Quotations page</p> }))

describe('App page loading', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn(async (url: string) => emptyApiResponse(url)))
    signInAs('9')
  })
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
    signedOut()
  })
  const menuItem = (name: string) => screen.getByRole('link', { name })

  it('shows a loading state until a page has arrived, and unmounts the page being left', async () => {
    const user = userEvent.setup()
    renderApp()
    await user.type(await screen.findByRole('textbox', { name: 'Workspace note' }), 'draft')

    await user.click(menuItem('Customers'))
    expect(screen.getByText('Loading…')).toBeInTheDocument()
    expect(screen.queryByLabelText('Workspace note')).not.toBeInTheDocument()
    expect(menuItem('Customers')).toHaveFocus()

    // Back before it arrived: a fresh page, as on every other switch
    await user.click(menuItem('Workspace'))
    expect(screen.getByRole('textbox', { name: 'Workspace note' })).toHaveValue('')

    await user.click(menuItem('Customers'))
    customersFile.arrive()
    expect(await screen.findByText('Customers page')).toBeInTheDocument()
    expect(menuItem('Customers')).toHaveFocus()
  })

  it('keeps the menu usable when a page file cannot be fetched', async () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {})
    const user = userEvent.setup()
    renderApp('/dashboard')   // the Dashboard file fails (mocked above); the Dashboard is not in the menu
    expect(await screen.findByRole('alert')).toHaveTextContent('This page could not be loaded.')
    expect(consoleError.mock.calls).toEqual([['Page load failed:', expect.any(Error)]])
    expect(screen.getByRole('button', { name: 'Retry' })).toBeInTheDocument()

    await user.click(menuItem('Workspace'))
    expect(await screen.findByRole('textbox', { name: 'Workspace note' })).toBeInTheDocument()
  })

  it('opens Workspace on the quotation step after a rate check, once', async () => {
    const user = userEvent.setup()
    renderApp()
    expect(await screen.findByText('Step: first')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Check rates' }))
    await user.click(await screen.findByRole('button', { name: 'Proceed' }))
    expect(screen.getByText('Step: adm-quotation')).toBeInTheDocument() // Admin's Prepare Quotation step

    await user.click(menuItem('Customers'))
    await user.click(menuItem('Workspace'))
    expect(screen.getByText('Step: first')).toBeInTheDocument()
  })

  it('reloads the Workspace lists when a rate check ends, since Workspace was not mounted to see the stage change', async () => {
    const user = userEvent.setup()
    renderApp()
    await screen.findByText('Step: first')
    const listCalls = () => vi.mocked(fetch).mock.calls.filter(([url]) => String(url).includes('/rate-requests/completed-for-quoting')).length
    await waitFor(() => expect(listCalls()).toBe(1))

    await user.click(screen.getByRole('button', { name: 'Check rates' }))
    await user.click(await screen.findByRole('button', { name: 'Proceed' }))
    expect(listCalls()).toBe(2)
  })
})

describe('App toast over a dialog', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn(async (url: string) => emptyApiResponse(url)))
    signInAs('9')
    toastAction.mockReset()
  })
  afterEach(() => {
    vi.unstubAllGlobals()
    signedOut()
  })

  async function openDialogWithToast() {
    const user = userEvent.setup()
    renderApp()
    await user.click(await screen.findByRole('button', { name: 'Open dialog' }))
    await user.type(screen.getByRole('textbox', { name: 'Draft' }), 'unsaved')
    await user.click(screen.getByRole('button', { name: 'Save' }))
    return user
  }

  it('is announced: the region is not hidden with the rest of the page', async () => {
    await openDialogWithToast()
    const dialog = screen.getByRole('dialog', { name: 'Note' })
    const region = screen.getByRole('alert') // an error; a hidden region has no role
    expect(region).toHaveTextContent('Save failed')
    expect(dialog).not.toContainElement(region)
    expect(region.closest('[inert]')).toBeNull()
    expect(screen.queryByRole('textbox', { name: 'Workspace note' })).not.toBeInTheDocument() // the page is hidden
  })

  it('keeps the dialog, its text and its focus when the toast or its action is clicked', async () => {
    const user = await openDialogWithToast()
    await user.click(screen.getByRole('textbox', { name: 'Draft' }))
    await user.click(screen.getByText('Save failed'))
    expect(screen.getByRole('textbox', { name: 'Draft' })).toHaveValue('unsaved')

    await user.click(screen.getByRole('textbox', { name: 'Draft' }))
    const action = screen.getByRole('button', { name: /Go to notes/ })
    expect(action).toHaveAttribute('type', 'button')
    expect(action.className).not.toMatch(/cursor-/)
    await user.click(action)
    expect(toastAction).toHaveBeenCalledTimes(1)
    expect(screen.queryByText('Save failed')).not.toBeInTheDocument()
    expect(screen.getByRole('textbox', { name: 'Draft' })).toHaveValue('unsaved')
    expect(screen.getByRole('textbox', { name: 'Draft' })).toHaveFocus()

    await user.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })
})

describe('App inquiry mapping', () => {
  const MISC = 'Miscellaneous manufactured articles - furniture, toys'
  const OLD_MISC = MISC.replace(' - ', ` ${String.fromCharCode(0x2014)} `)
  const row = (inq_id: number, commodity_type: string | null, commodity_name: string | null = null) => ({
    inq_id, cli_id: 1, rfq_ref: null, workflow_stage: 'quotation_prep', kyc_completed: true, name: `Client ${inq_id}`, sbu: 'Ocean Exports',
    origin: 'LKCMB', service_mode: 'PORT_TO_PORT',
    commodities: [{
      com_id: inq_id * 10, commodity_type, commodity_name, hs_code: null, commodity_weight: null,
      containers: [{ cont_id: inq_id * 100, container_type: '20GP', qty: 1, destination: 'DEHAM', is_fully_loaded: true, temperature: null, zip_code: null, address: null, free_time: null, internal_reference: null }],
    }],
  })
  const writes: Array<{ method?: string; path: string; body: Record<string, unknown> }> = []

  beforeEach(() => {
    writes.length = 0
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    const free = `Own words ${String.fromCharCode(0x2014)} typed by hand`
    const rows = [row(1, OLD_MISC, free), row(2, MISC), row(3, free), row(4, 'General'), row(5, null), row(6, 'Textile')]
    vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
      const path = new URL(url, 'http://localhost').pathname
      if (init?.method && init.method !== 'GET') writes.push({ method: init.method, path, body: JSON.parse(String(init.body ?? '{}')) })
      const body = path.endsWith('/inquiries/inquiries') ? rows : emptyApiBody(url)
      return new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } })
    }))
    signInAs('9')
  })
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
    signedOut()
  })

  it('gives an old commodity type its current spelling, and leaves every other value as it is', async () => {
    renderApp()
    await waitFor(() => expect(screen.getAllByRole('listitem')).toHaveLength(6))
    expect(screen.getAllByRole('listitem').map(li => li.textContent)).toEqual([
      MISC, MISC, `Own words ${String.fromCharCode(0x2014)} typed by hand`, 'General', '', 'Textiles',
    ])
  })

  it('shows an old commodity type as a known option in Edit Inquiry, and an untouched save sends the current spelling', async () => {
    const user = userEvent.setup({ delay: null })
    renderApp()
    await waitFor(() => expect(screen.getAllByRole('listitem')).toHaveLength(6))
    await user.click(screen.getByRole('link', { name: 'Inquiry List' }))
    const tableRow = await screen.findByRole('row', { name: /Client 1/ })
    await user.click(within(tableRow).getByRole('button', { name: 'Edit Inquiry' }))
    const dialog = within(screen.getByRole('dialog', { name: 'Edit Inquiry' }))
    expect(dialog.getByRole('combobox', { name: 'Commodity Type' })).toHaveValue(MISC)

    writes.length = 0
    await user.click(dialog.getByRole('button', { name: 'Save Changes' }))
    await waitFor(() => expect(writes).toHaveLength(3))
    expect(writes.filter(w => w.path.endsWith('/inquiries/inquiries/1/commodities/10'))).toEqual([
      expect.objectContaining({ method: 'PATCH', body: { com_type: MISC } }),
    ])
  })
})

// Keep above 'App toast timing': after its fake timers, React Aria no longer restores focus to the opener
describe('App sign-out confirmation', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn(async (url: string) => emptyApiResponse(url)))
    signInAs('9')
  })
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
    signedOut()
  })
  const sidebarSignOut = () => within(screen.getByRole('navigation', { name: 'Main menu' })).getByRole('button', { name: 'Sign Out' })
  const dialog = () => screen.getByRole('dialog', { name: 'Sign out?' })

  it('asks before the sidebar Sign Out signs out, with focus on Cancel', async () => {
    const user = userEvent.setup({ delay: null })
    renderApp()
    await screen.findByText('Step: first')
    await user.click(sidebarSignOut())

    expect(dialog()).toHaveTextContent("You will need to sign in again. Anything you haven't saved will be lost.")
    expect(within(dialog()).getByRole('button', { name: 'Cancel' })).toHaveFocus()
    expect(authMock.apiLogout).not.toHaveBeenCalled()
    expect(screen.queryByLabelText('Password')).not.toBeInTheDocument()
  })

  it('Cancel keeps you signed in and returns focus to the button that opened it', async () => {
    const user = userEvent.setup({ delay: null })
    renderApp()
    await screen.findByText('Step: first')
    await user.click(sidebarSignOut())
    await user.click(within(dialog()).getByRole('button', { name: 'Cancel' }))

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(authMock.apiLogout).not.toHaveBeenCalled()
    await waitFor(() => expect(sidebarSignOut()).toHaveFocus())
  })

  it('Escape closes it without signing out', async () => {
    const user = userEvent.setup({ delay: null })
    renderApp()
    await screen.findByText('Step: first')
    await user.click(sidebarSignOut())
    await user.keyboard('{Escape}')

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(authMock.apiLogout).not.toHaveBeenCalled()
    await waitFor(() => expect(sidebarSignOut()).toHaveFocus())
  })

  it('Sign out signs out and shows the login page', async () => {
    const user = userEvent.setup({ delay: null })
    renderApp()
    await screen.findByText('Step: first')
    await user.click(sidebarSignOut())
    await user.click(within(dialog()).getByRole('button', { name: 'Sign out' }))

    expect(await screen.findByRole('button', { name: /^IT-AD/ })).toBeInTheDocument()
    expect(authMock.apiLogout).toHaveBeenCalledTimes(1)
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('the Profile page button opens the same dialog', async () => {
    const user = userEvent.setup({ delay: null })
    renderApp()
    await user.click(await screen.findByRole('link', { name: /IT-AD.*Admin/ }))
    await screen.findByText('Department')
    await user.click(screen.getAllByRole('button', { name: 'Sign Out' }).find(b => !b.closest('nav'))!)

    expect(screen.getAllByRole('dialog')).toHaveLength(1)
    expect(within(dialog()).getByRole('button', { name: 'Cancel' })).toHaveFocus()
    expect(authMock.apiLogout).not.toHaveBeenCalled()
  })
})

describe('App toast timing', () => {
  beforeEach(() => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    vi.stubGlobal('fetch', vi.fn(async (url: string) => emptyApiResponse(url)))
    signInAs('9')
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
    signedOut()
  })

  it('closes an info toast after 3.5s, and a replaced toast does not close the newer one early', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    renderApp()
    await user.click(await screen.findByRole('button', { name: 'Flash info' }))
    expect(screen.getByRole('status')).toHaveTextContent('Note saved')
    expect(screen.queryByRole('button', { name: 'Dismiss' })).not.toBeInTheDocument()
    act(() => { vi.advanceTimersByTime(2000) })
    await user.click(screen.getByRole('button', { name: 'Flash info' }))
    act(() => { vi.advanceTimersByTime(2000) }) // the first toast's timer has run out
    expect(screen.getByRole('status')).toHaveTextContent('Note saved')
    act(() => { vi.advanceTimersByTime(1600) })
    expect(screen.getByRole('status')).toBeEmptyDOMElement()
  })

  it('shows a message flagged as an error as one, whatever its wording', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    renderApp()
    await user.click(await screen.findByRole('button', { name: 'Flash flagged error' }))
    act(() => { vi.advanceTimersByTime(10000) })
    expect(screen.getByRole('alert')).toHaveTextContent('Booking has not been saved')
  })

  it('keeps an error toast until it is dismissed', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    renderApp()
    await user.click(await screen.findByRole('button', { name: 'Flash error' }))
    act(() => { vi.advanceTimersByTime(10000) })
    expect(screen.getByRole('alert')).toHaveTextContent('Could not save the note')
    await user.click(screen.getByRole('button', { name: 'Dismiss' }))
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })
})

describe('App booking mapping', () => {
  const record = (booking_id: number, over: object = {}) => ({
    booking_id, inq_id: 40, cli_id: 3, emp_id_cs: 7, emp_id_proc: 5, lin_id: 2, origin: 'LKCMB', destination: 'DEHAM',
    vessel: null, vessel_etd: null, voyage: null, cargo_ready_date: '2026-12-20', delivery_type: 'PORT_TO_PORT', agreed_rate: '1500',
    rate_remark: 'All in', delivery_term: 'FOB', commodity: 'Frozen fish', hs_code: '0303', contract_no: null, ra_number: null,
    specific_routing: null, bl_type: 'OBL', booking_type: null, reefer_temp: '-18', delivery_agent: null, status: 'request_reviewed',
    notes: null, created_at: '2026-12-01T08:00:00', reviewed_at: '2026-12-02T09:30:00', updated_at: null, updated_by: null,
    client_name: 'TEST-AUDIT-FIX Client (delete me)', inq_origin: 'LKCMB', cont_destination: 'DEHAM', qty: 2, container_type: '40RF',
    ...over,
  })

  beforeEach(() => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    const body: Record<string, unknown> = {
      '/booking-requests/made': [record(1), record(2, { lin_id: null, container_type: 'TANKER', qty: null, client_name: null, commodity: null })],
      '/liners': [{ lin_id: 2, name: 'MSC' }],
    }
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      const path = new URL(url, 'http://localhost').pathname
      const hit = Object.keys(body).find(k => path.endsWith(k))
      return new Response(JSON.stringify(hit ? body[hit] : emptyApiBody(url)), { status: 200, headers: { 'Content-Type': 'application/json' } })
    }))
    signInAs('9')
  })
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
    signedOut()
  })

  it('fills the joined client, container, quantity, commodity, remark and actor fields', async () => {
    renderApp()
    const output = await screen.findByTestId('bookings')
    await waitFor(() => expect(JSON.parse(output.textContent ?? '[]')).toHaveLength(2))
    const [full, sparse] = JSON.parse(output.textContent!) as Booking[]
    expect(full).toMatchObject({
      customer_name: 'TEST-AUDIT-FIX Client (delete me)', shipping_line: 'MSC', container_type: "40'RF", quantity: 2,
      commodity: 'Frozen fish', rate_remark: 'All in', booked_by: 7, confirmed_by: 5, status: 'RA Assigned',
    })
    // confirmed_at is set only once the liner booking succeeded
    expect(full.confirmed_at).toBeNull()
    // No liner: blank, so screens show their own "No liner" text instead of "Liner #null"
    expect(sparse).toMatchObject({ customer_name: 'Client #3', shipping_line: '', container_type: 'TANKER', quantity: 1 })
    expect(sparse.commodity).toBeUndefined()
  })
})

describe('App booking queues and saves', () => {
  type Call = { method: string; path: string; body: unknown }
  let calls: Call[]
  let body: Record<string, unknown>
  const record = (booking_id: number, status: string, over: object = {}) => ({
    booking_id, inq_id: 40, cli_id: 3, emp_id_cs: 7, emp_id_proc: 5, lin_id: 2, origin: 'LKCMB', destination: 'DEHAM',
    status, created_at: '2026-12-01T08:00:00', reviewed_at: null, updated_at: '2026-12-02T10:00:00', client_name: 'Acme',
    qty: 1, container_type: '20GP', ...over,
  })

  beforeEach(() => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    calls = []
    body = {
      'GET /booking-requests/made': [record(1, 'request_initiated'), record(1, 'request_initiated')],
      'GET /booking-requests/reviewed': [record(2, 'request_reviewed')],
      'GET /booking-requests/release-orders': [
        { ro_id: 9, booking_id: 3, inq_id: 41, cli_id: 4, client_name: 'Beta', origin: 'LKCMB', destination: 'NLRTM', qty: 2, container_type: '40HC', liner_ref: 'LR-3', cargo_weight: 8 },
      ],
      'GET /liners': [{ lin_id: 2, name: 'MSC' }],
      'GET /quotations/accepted': [{ inq_id: 40 }, { inq_id: 41 }],
      'POST /booking-requests': { booking_id: 77 },
      'POST /booking-requests/release-orders': { ro_id: 12 },
    }
    vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
      const method = init?.method ?? 'GET'
      const path = new URL(url, 'http://localhost').pathname.replace(/^\/api/, '')
      calls.push({ method, path, body: init?.body ? JSON.parse(String(init.body)) : undefined })
      const key = Object.keys(body).find(k => k === `${method} ${path}`)
      const raw = key ? body[key] : emptyApiBody(url)
      const value = typeof raw === 'function' ? raw() : raw
      if (value instanceof Response || value instanceof Promise) return value
      return new Response(JSON.stringify(value), { status: 200, headers: { 'Content-Type': 'application/json' } })
    }))
    signInAs('9')
  })
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
    signedOut()
  })
  const shownBookings = async (count: number) => {
    const output = await screen.findByTestId('bookings')
    await waitFor(() => expect(JSON.parse(output.textContent ?? '[]')).toHaveLength(count))
    return JSON.parse(output.textContent!) as Booking[]
  }

  it('merges the made and reviewed queues once each and adds a booking known only from its release order', async () => {
    renderApp()
    const [made, reviewed, fromOrder] = await shownBookings(3)
    expect(made).toMatchObject({ id: 'BKG-1', status: 'Pending Liner' })
    expect(reviewed).toMatchObject({ id: 'BKG-2', status: 'RA Assigned', shipping_line: 'MSC' })
    expect(fromOrder).toMatchObject({
      id: 'BKG-3', booking_id: 3, inq_id: 41, customer_name: 'Beta', origin: 'LKCMB', destination: 'NLRTM', quantity: 2,
      container_type: "40'HC", status: 'Release Order Received', release_order_attached: true, ro_id: 9,
    })
    expect(fromOrder.release_order_fields).toMatchObject({ reference_nbr: 'LR-3', cargo_weight: '8' })
  })

  it('names a booking known only from its release order from the client list when the order has no client name', async () => {
    body['GET /booking-requests/release-orders'] = [{ ro_id: 9, booking_id: 3, inq_id: 41, cli_id: 4, client_name: null, qty: 1, container_type: '20GP' }]
    body['GET /clients/clients'] = [{ cli_id: 4, name: 'Beta Traders', vat_no: null, credit_limit: null, kyc_completed: true, city: null }]
    renderApp()
    const [, , fromOrder] = await shownBookings(3)
    expect(fromOrder).toMatchObject({ id: 'BKG-3', customer_name: 'Beta Traders', container_type: "20'GP" })
  })

  it('maps the new backend workflow stages; an unknown stage is left unset instead of becoming rate-check', async () => {
    const inq = (inq_id: number, workflow_stage: string) => ({ inq_id, cli_id: 3, name: 'Acme', origin: 'LKCMB', workflow_stage, commodities: [] as never[] })
    body['GET /inquiries/inquiries'] = [inq(1, 'booking_confirmed'), inq(2, 'release_order_received'), inq(3, 'pre_alert_sent'), inq(4, 'stage_from_the_future')]
    renderApp()
    await waitFor(() => expect(screen.getByTestId('stages')).toHaveTextContent('booking-confirmed,release-order-received,pre-alert-sent,none'))
  })

  it('keeps the queues that loaded when another fails, and warns only when all three fail', async () => {
    body['GET /booking-requests/made'] = new Response('{}', { status: 500 })
    const { unmount } = renderApp()
    const [reviewed] = await shownBookings(2)
    expect(reviewed.id).toBe('BKG-2')
    // The failed queue is named, so an empty step does not read as "nothing to do"
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not load new booking requests from the server')
    unmount()

    body['GET /booking-requests/reviewed'] = new Response('{}', { status: 500 })
    body['GET /booking-requests/release-orders'] = new Response('{}', { status: 500 })
    renderApp()
    await waitFor(() => expect(console.warn).toHaveBeenCalledWith('[loadAppData] Could not load bookings:', expect.objectContaining({ message: 'Booking queues could not be loaded' })))
    expect(JSON.parse(screen.getByTestId('bookings').textContent!)).toEqual([])
  })

  it('creates a booking only after the backend saved it, with its id, and drops its accepted quotation', async () => {
    const user = userEvent.setup()
    renderApp()
    await shownBookings(3)
    await waitFor(() => expect(screen.getByText(/^Lists:/)).toHaveTextContent('0/0/0/2'))

    await user.click(screen.getByRole('button', { name: 'Create booking without carrier' }))
    expect(await screen.findByTestId('action-result')).toHaveTextContent('error: Select a carrier and a saved inquiry before creating the booking')
    expect(calls.some(c => c.method === 'POST' && c.path === '/booking-requests')).toBe(false)

    await user.click(screen.getByRole('button', { name: 'Create booking' }))
    await waitFor(() => expect(screen.getByTestId('action-result')).toHaveTextContent('ok BKG-77'))
    expect(calls.find(c => c.method === 'POST' && c.path === '/booking-requests')?.body).toMatchObject({ inq_id: 40, lin_id: 2, bl_type: 'SEAWAY_BILL' })
    const [created] = await shownBookings(4)
    expect(created).toMatchObject({ id: 'BKG-77', booking_id: 77, status: 'Pending Liner', bl_type: 'SEAWAY_BILL' })
    expect(screen.getByText(/^Lists:/)).toHaveTextContent('0/0/0/1')
  })

  it('attaches a release order after the backend saved it, and refuses the customer handoff before one exists', async () => {
    const user = userEvent.setup()
    body['GET /inquiries/inquiries'] = [{ inq_id: 40, cli_id: 3, name: 'Acme', origin: 'LKCMB', workflow_stage: 'booking_request', commodities: [] as never[] }]
    body['GET /inquiries/inquiries/40'] = [{ inq_id: 40, origin: 'LKCMB', workflow_stage: 'release_order_received', commodities: [] as never[] }]
    renderApp()
    await shownBookings(3)

    await user.click(screen.getByRole('button', { name: 'Release booking' }))
    expect(await screen.findByTestId('action-result')).toHaveTextContent('error: A received release order is required')

    await user.click(screen.getByRole('button', { name: 'Attach release order' }))
    await waitFor(() => expect(screen.getByTestId('action-result')).toHaveTextContent('ok'))
    expect(calls.find(c => c.method === 'POST' && c.path === '/booking-requests/release-orders')?.body).toMatchObject({ booking_id: 1, inq_id: 40, liner_ref: 'REF-1', cargo_weight: 12.5 })
    const [withOrder] = await shownBookings(3)
    expect(withOrder).toMatchObject({ id: 'BKG-1', status: 'Release Order Received', release_order_attached: true, ro_id: 12 })
    // The inquiry is re-read to pick up the stage the backend set (no workflow PATCH)
    await waitFor(() => expect(calls.some(c => c.method === 'GET' && c.path === '/inquiries/inquiries/40')).toBe(true))
    expect(calls.some(c => c.path.includes('/workflow'))).toBe(false)

    await user.click(screen.getByRole('button', { name: 'Release booking' }))
    await waitFor(() => expect(screen.getByTestId('action-result')).toHaveTextContent(/^ok/))
    const [released] = await shownBookings(3)
    expect(released).toMatchObject({ status: 'Release Order Received', released_by: 9, notes: 'Sent by email' })
  })

  it('loads the release-order queue from /booking-requests/pending-confirmation and shows a failed load', async () => {
    const user = userEvent.setup()
    body['GET /booking-requests/pending-confirmation'] = [{ booking_id: 8 }, { booking_id: 9 }]
    renderApp()
    await shownBookings(3)
    expect(screen.getByText(/^Queue:/)).toHaveTextContent('Queue: empty')
    await user.click(screen.getByRole('button', { name: 'Load release queue' }))
    await waitFor(() => expect(screen.getByText(/^Queue:/)).toHaveTextContent('Queue: 8,9'))

    body['GET /booking-requests/pending-confirmation'] = new Response(JSON.stringify({ detail: 'Queue down' }), { status: 500 })
    await user.click(screen.getByRole('button', { name: 'Load release queue' }))
    // The rows already shown stay; the error is passed to the Workspace
    await waitFor(() => expect(screen.getByText(/^Queue:/)).toHaveTextContent('Queue: 8,9 (error: Queue down)'))
  })

  it('ignores an older queue response that arrives after a newer one', async () => {
    const user = userEvent.setup()
    let arriveOld = (_rows: unknown[]) => {}
    const older = new Promise<Response>(resolve => {
      arriveOld = rows => resolve(new Response(JSON.stringify(rows), { status: 200, headers: { 'Content-Type': 'application/json' } }))
    })
    body['GET /booking-requests/pending-confirmation'] = older
    renderApp()
    await shownBookings(3)
    await user.click(screen.getByRole('button', { name: 'Load release queue' }))
    await waitFor(() => expect(screen.getByText(/^Queue:/)).toHaveTextContent('Queue: empty (loading)'))

    body['GET /booking-requests/pending-confirmation'] = [{ booking_id: 9 }]
    await user.click(screen.getByRole('button', { name: 'Load release queue' }))
    await waitFor(() => expect(screen.getByText(/^Queue:/)).toHaveTextContent(/^Queue: 9$/))

    // The first load answers last: its rows (and its end) must not replace the newer ones
    await act(async () => { arriveOld([{ booking_id: 8 }]) })
    expect(calls.filter(c => c.path === '/booking-requests/pending-confirmation')).toHaveLength(2)
    expect(screen.getByText(/^Queue:/)).toHaveTextContent(/^Queue: 9$/)
  })

  it('reloads the release-order queue after a booking is confirmed', async () => {
    const user = userEvent.setup()
    body['GET /booking-requests/pending-confirmation'] = [{ booking_id: 1 }]
    renderApp()
    await shownBookings(3)
    const queueCalls = () => calls.filter(c => c.path === '/booking-requests/pending-confirmation').length
    expect(queueCalls()).toBe(0)

    await user.click(screen.getByRole('button', { name: 'Confirm booking' }))
    await waitFor(() => expect(screen.getByTestId('action-result')).toHaveTextContent(/^ok/))
    expect(calls.some(c => c.method === 'PATCH' && c.path === '/booking-requests/1/confirm')).toBe(true)
    await waitFor(() => expect(queueCalls()).toBe(1))
    await waitFor(() => expect(screen.getByText(/^Queue:/)).toHaveTextContent(/^Queue: 1$/))
  })

  it('attaches a release order to a queue booking not in the list: adds it as received, drops it from the queue and reloads the queue', async () => {
    const user = userEvent.setup()
    body['GET /booking-requests/pending-confirmation'] = [{ booking_id: 8 }]
    renderApp()
    await shownBookings(3)
    await user.click(screen.getByRole('button', { name: 'Load release queue' }))
    await waitFor(() => expect(screen.getByText(/^Queue:/)).toHaveTextContent('Queue: 8'))

    body['GET /booking-requests/pending-confirmation'] = new Promise<Response>(() => {}) as unknown as Response
    await user.click(screen.getByRole('button', { name: 'Attach queue release order' }))
    await waitFor(() => expect(screen.getByTestId('action-result')).toHaveTextContent(/^ok/))
    expect(calls.find(c => c.method === 'POST' && c.path === '/booking-requests/release-orders')?.body).toMatchObject({ booking_id: 8, inq_id: 42, cli_id: 5, liner_ref: 'REF-8' })
    const [added] = await shownBookings(4)
    expect(added).toMatchObject({ id: 'BKG-8', customer_name: 'Queue Co', status: 'Release Order Received', release_order_attached: true, ro_id: 12 })
    // Dropped at once, and reloaded (the reload is still running here)
    expect(screen.getByText(/^Queue:/)).toHaveTextContent('Queue: empty (loading)')
    expect(calls.filter(c => c.path === '/booking-requests/pending-confirmation')).toHaveLength(2)
  })
})

describe('App refresh Retry', () => {
  let body: Record<string, unknown>
  const order = (liner_ref: string) => ({ ro_id: 9, booking_id: 3, inq_id: 41, cli_id: 4, client_name: 'Beta', origin: 'LKCMB', destination: 'NLRTM', qty: 2, container_type: '40HC', liner_ref })
  beforeEach(() => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    vi.spyOn(console, 'error').mockImplementation(() => {})
    body = { 'GET /booking-requests/release-orders': [order('LR-3')] }
    vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
      const method = init?.method ?? 'GET'
      const path = new URL(url, 'http://localhost').pathname.replace(/^\/api/, '')
      const raw = body[`${method} ${path}`] ?? emptyApiBody(url)
      const value = typeof raw === 'function' ? raw() : raw
      if (value instanceof Response) return value
      return new Response(JSON.stringify(value), { status: 200, headers: { 'Content-Type': 'application/json' } })
    }))
    signInAs('9')
  })
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
    signedOut()
  })

  it('merges a retried refresh onto the bookings as they are then, not as they were when it first failed', async () => {
    const user = userEvent.setup({ delay: null })
    renderApp('/rfq-new')
    // Leaving New RFQ refreshes the data; the inquiries fail
    body['GET /inquiries/inquiries'] = () => new Response('{"detail":"warming up"}', { status: 503, headers: { 'Content-Type': 'application/json' } })
    await user.click(await screen.findByRole('button', { name: 'Cancel' }, { timeout: 10_000 }))
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('Could not load inquiries from the server')

    // Meanwhile the booking is handed to the customer (a local field the queues do not carry)
    await user.click(screen.getByRole('button', { name: 'Release booking' }))
    await waitFor(() => expect(screen.getByTestId('action-result')).toHaveTextContent(/^ok/))

    delete body['GET /inquiries/inquiries']
    body['GET /booking-requests/release-orders'] = [order('LR-3b')]
    await user.click(within(alert).getByRole('button', { name: /Retry/ }))
    const output = screen.getByTestId('bookings')
    await waitFor(() => expect((JSON.parse(output.textContent!) as Booking[])[0].release_order_fields?.reference_nbr).toBe('LR-3b'))
    expect((JSON.parse(output.textContent!) as Booking[])[0]).toMatchObject({ id: 'BKG-3', released_by: 9, notes: 'Sent by email' })
  })
})

describe('App sign-in', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
    signedOut()
  })

  const rows = [{ inq_id: 1, cli_id: 1, name: 'Client 1', origin: 'LKCMB', service_mode: 'PORT_TO_PORT', commodities: [{ com_id: 10, commodity_type: 'General', commodity_name: null, hs_code: null, commodity_weight: null, containers: [{ cont_id: 100, container_type: '20GP', qty: 1, destination: 'DEHAM', is_fully_loaded: true, temperature: null, zip_code: null, address: null, free_time: null, internal_reference: null }] }] }]
  const stubBackend = (overrides: Record<string, () => Response> = {}) => {
    const fetchMock = vi.fn(async (url: string) => {
      const path = new URL(url, 'http://localhost').pathname
      const override = Object.entries(overrides).find(([suffix]) => path.endsWith(suffix))
      if (override) return override[1]()
      if (path.includes('/auth/switch-user/')) {
        return Response.json({ emp_id: 3, name: 'Carol CS', dept: 'cs', access_token: 'tok-3', roles: ['CS'], primary_role: 'CS', features: CS_LIKE, permissions: [] })
      }
      const body = path.endsWith('/inquiries/inquiries') ? rows : emptyApiBody(url)
      return new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } })
    })
    vi.stubGlobal('fetch', fetchMock)
    return fetchMock
  }
  const switchUserCalls = (fetchMock: ReturnType<typeof stubBackend>) =>
    fetchMock.mock.calls.map(([url]) => String(url)).filter(url => url.includes('/auth/switch-user'))

  it('App signs in silently when refresh succeeds', async () => {
    signInAs('8')
    const fetchMock = stubBackend()
    renderApp()
    expect(await screen.findByRole('listitem')).toHaveTextContent('General')
    expect(authMock.refreshSession).toHaveBeenCalled()
    expect(authMock.apiMe).toHaveBeenCalled()
    expect(switchUserCalls(fetchMock)).toHaveLength(0)
  })

  it.each([['10', 'Procurement'], ['8', 'Sales Executive'], ['11', 'Sales Executive'], ['7', 'Customer Service']])(
    'takes the view from the backend role codes (employee %s → %s)', async (employee, label) => {
      signInAs(employee)
      stubBackend()
      renderApp()
      expect(await screen.findByRole('link', { name: new RegExp(ME[employee].name) })).toHaveTextContent(label)
    })

  it('shows the sign-in screen when there is no session to renew', async () => {
    stubBackend()
    renderApp()
    expect(await screen.findByRole('button', { name: 'Sign in with Microsoft' })).toBeInTheDocument()
    expect(authMock.apiMe).not.toHaveBeenCalled()
  })

  it('a test account signs in to the backend as the mapped employee, takes its role from the backend, and loads the data', async () => {
    const fetchMock = stubBackend()
    const user = userEvent.setup({ delay: null })
    renderApp()
    await user.click(await screen.findByRole('button', { name: /^cs-test/ }))
    expect(await screen.findByRole('listitem')).toHaveTextContent('General')
    expect(switchUserCalls(fetchMock)).toEqual([expect.stringMatching(/\/auth\/switch-user\/3$/)])
  })

  it('IT-AD has no backend employee: it signs in locally without a token, and holds no access', async () => {
    const fetchMock = stubBackend()
    const user = userEvent.setup({ delay: null })
    renderApp()
    await user.click(await screen.findByRole('button', { name: /^IT-AD/ }))
    expect(await screen.findByText('Your account has no access yet. Ask your administrator to give you a role.')).toBeInTheDocument()
    expect(switchUserCalls(fetchMock)).toHaveLength(0)
  })

  it('returns to the sign-in screen with a message when the session ends', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    signInAs('9')
    stubBackend({
      '/inquiries/inquiries': () => Response.json({ detail: 'Token expired' }, { status: 401 }),
      '/auth/refresh': () => Response.json({ detail: { error: 'session_expired' } }, { status: 401 }),
    })
    renderApp()
    expect(await screen.findByRole('alert')).toHaveTextContent('Your session ended. Sign in again.')
    expect(await screen.findByRole('button', { name: 'Sign in with Microsoft' })).toBeInTheDocument()
  })

  it('finishes a Microsoft sign-in on /auth/callback and drops the code from the address', async () => {
    stubBackend({ '/auth/session': () => Response.json({ access_token: 'tok-9', token_type: 'bearer', expires_in: 900 }) })
    authStub.me = ME['9']
    renderApp('/auth/callback?code=one-time')
    expect(await screen.findByText('Step: first')).toBeInTheDocument()
    expect(address()).toHaveTextContent(/^\/workspace$/)
    expect(authMock.refreshSession).not.toHaveBeenCalled()
  })

  it('shows the callback error on the sign-in screen', async () => {
    stubBackend()
    renderApp('/auth/callback?error=no_employee')
    expect(await screen.findByRole('alert')).toHaveTextContent("Your Microsoft account isn't set up in FreightOS yet.")
    expect(address()).toHaveTextContent(/^\/$/)
  })
})

describe('App liner list', () => {
  const stubLiners = (liners: Response) => vi.stubGlobal('fetch', vi.fn(async (url: string) => {
    if (new URL(url, 'http://localhost').pathname.endsWith('/liners')) return liners.clone()
    return emptyApiResponse(url)
  }))
  beforeEach(() => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    signInAs('9')
  })
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
    signedOut()
  })

  it('gives Schedules the liners App fetched once, marked as loaded', async () => {
    stubLiners(new Response('[{"lin_id":2,"name":"MSC","scac":"MSCU"}]', { status: 200, headers: { 'Content-Type': 'application/json' } }))
    const user = userEvent.setup({ delay: null })
    renderApp()
    await screen.findByText('Step: first')
    await waitFor(() => expect(vi.mocked(fetch).mock.calls.filter(([url]) => String(url).endsWith('/liners'))).toHaveLength(1))
    await user.click(screen.getByRole('link', { name: 'Schedules' }))
    expect(await screen.findByText('Schedules liners: MSC (loaded)')).toBeInTheDocument()
  })

  it('tells Schedules the liners are not loaded when GET /liners fails', async () => {
    stubLiners(new Response('{"detail":"down"}', { status: 500, headers: { 'Content-Type': 'application/json' } }))
    const user = userEvent.setup({ delay: null })
    renderApp()
    await screen.findByText('Step: first')
    await waitFor(() => expect(vi.mocked(fetch).mock.calls.some(([url]) => String(url).endsWith('/liners'))).toBe(true))
    await user.click(screen.getByRole('link', { name: 'Schedules' }))
    expect(await screen.findByText('Schedules liners: none (not loaded)')).toBeInTheDocument()
  })
})

describe('App sign-out', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
    signedOut()
  })

  it("clears the Workspace lists, so the next user does not see the last user's lists while theirs load", async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    let listsHang = false
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      const path = new URL(url, 'http://localhost').pathname
      const isList = /\/(rate-requests\/completed-for-quoting|quotations\/(unsent|sent|accepted)|booking-requests\/pending-confirmation)$/.test(path)
      if (isList && listsHang) return new Promise<Response>(() => {})
      const body = path.endsWith('/completed-for-quoting') ? { requests: [{}] } : path.endsWith('/pending-confirmation') ? [{ booking_id: 0 }] : isList ? [{}] : emptyApiBody(url)
      return new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } })
    }))
    signInAs('9')
    const user = userEvent.setup({ delay: null })
    renderApp()
    expect(await screen.findByText('Lists: 1/1/1/1')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Load release queue' }))
    expect(await screen.findByText('Queue: 0')).toBeInTheDocument()

    listsHang = true
    await user.click(screen.getByRole('link', { name: /IT-AD.*Admin/ }))
    await screen.findByText('Department')
    await user.click(screen.getAllByRole('button', { name: 'Sign Out' }).find(b => !b.closest('nav'))!)
    await confirmSignOut(user)
    await user.click(await screen.findByRole('button', { name: /^cs-test/ }))
    await user.click(await screen.findByRole('link', { name: 'Workspace' }))
    expect(await screen.findByText('Lists: 0/0/0/0')).toBeInTheDocument()
    // The release-order queue is cleared too
    expect(screen.getByText(/^Queue:/)).toHaveTextContent('Queue: empty')
  })

  it("does not show the last user's error message to the next user", async () => {
    vi.stubGlobal('fetch', vi.fn(async (url: string) => emptyApiResponse(url)))
    signInAs('9')
    const user = userEvent.setup({ delay: null })
    renderApp()
    await user.click(await screen.findByRole('button', { name: 'Flash error' }))
    expect(screen.getByRole('alert')).toHaveTextContent('Could not save the note')

    await user.click(screen.getByRole('link', { name: /IT-AD.*Admin/ }))
    await screen.findByText('Department')
    await user.click(screen.getAllByRole('button', { name: 'Sign Out' }).find(b => !b.closest('nav'))!)
    await confirmSignOut(user)
    await user.click(await screen.findByRole('button', { name: /^cs-test/ }))
    await screen.findByRole('navigation', { name: 'Main menu' })
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })
})

describe('App routes', () => {
  const row = (inq_id: number, workflow_stage: string) => ({
    inq_id, cli_id: 1, name: `Client ${inq_id}`, origin: 'LKCMB', service_mode: 'PORT_TO_PORT', workflow_stage,
    commodities: [{
      com_id: inq_id * 10, commodity_type: 'General', commodity_name: null, hs_code: null, commodity_weight: null,
      containers: [{ cont_id: inq_id * 100, container_type: '20GP', qty: 1, destination: 'DEHAM', is_fully_loaded: true, temperature: null, zip_code: null, address: null, free_time: null, internal_reference: null }],
    }],
  })
  beforeEach(() => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    const rows = [row(1, 'rate_check_in_progress'), row(2, 'quotation_prep')]
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      const body = new URL(url, 'http://localhost').pathname.endsWith('/inquiries/inquiries') ? rows : emptyApiBody(url)
      return new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } })
    }))
    signInAs('9')
  })
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
    signedOut()
  })

  it('opens Workspace at /', async () => {
    renderApp('/')
    expect(await screen.findByText('Step: first')).toBeInTheDocument()
    expect(address()).toHaveTextContent(/^\/workspace$/)
  })

  it('opens the page a deep link names, with its menu item marked', async () => {
    renderApp('/schedules')
    expect(await screen.findByText(/^Schedules liners:/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Schedules' })).toHaveAttribute('aria-current', 'page')
    expect(screen.getByRole('link', { name: 'Workspace' })).not.toHaveAttribute('aria-current')
  })

  it('Back returns to the previous page', async () => {
    const user = userEvent.setup({ delay: null })
    renderApp('/workspace')
    await screen.findByText('Step: first')
    await user.click(screen.getByRole('link', { name: 'Schedules' }))
    expect(await screen.findByText(/^Schedules liners:/)).toBeInTheDocument()
    expect(address()).toHaveTextContent('/schedules')

    await user.click(screen.getByRole('button', { name: 'History back' }))
    expect(await screen.findByText('Step: first')).toBeInTheDocument()
    expect(address()).toHaveTextContent(/^\/workspace$/)
    expect(screen.getByRole('link', { name: 'Workspace' })).toHaveAttribute('aria-current', 'page')
  })

  it('shows a not-found state with a link back on an address that is no page', async () => {
    const user = userEvent.setup({ delay: null })
    renderApp('/no-such-page')
    expect(await within(await screen.findByRole('main')).findByText('Page not found')).toBeInTheDocument()
    expect(within(screen.getByRole('banner')).getByText('Page not found')).toBeInTheDocument()
    expect(screen.getByRole('navigation', { name: 'Main menu' }).querySelector('[aria-current]')).toBeNull()
    const back = screen.getByRole('link', { name: 'Go to Workspace' })
    expect(back).toHaveAttribute('href', '/workspace')
    await user.click(back)
    expect(await screen.findByText('Step: first')).toBeInTheDocument()
  })

  it('leaves a page nobody may open yet out of the menu, even with every feature', async () => {
    renderApp('/workspace')
    await screen.findByText('Step: first')
    const menu = screen.getByRole('navigation', { name: 'Main menu' })
    expect(within(menu).queryByRole('link', { name: 'Quotations' })).not.toBeInTheDocument()
    expect(within(menu).queryByRole('button', { name: 'Quotations' })).not.toBeInTheDocument()
  })

  it('sends its address to the dashboard and says why, without showing the page', async () => {
    renderApp('/quotations')
    expect(await screen.findByText("You don't have access to Quotations.")).toBeInTheDocument()
    await waitFor(() => expect(address()).toHaveTextContent('/dashboard'))
    expect(screen.queryByText('Quotations page')).not.toBeInTheDocument()
  })

  it('shows Login on any address while signed out, and opens that address after sign-in', async () => {
    signedOut()
    const user = userEvent.setup({ delay: null })
    renderApp('/schedules')
    const csTest = await screen.findByRole('button', { name: /^cs-test/ })
    expect(screen.queryByRole('navigation', { name: 'Main menu' })).not.toBeInTheDocument()
    expect(address()).toHaveTextContent('/schedules')
    await user.click(csTest)
    expect(await screen.findByText(/^Schedules liners:/)).toBeInTheDocument()
    expect(address()).toHaveTextContent('/schedules')
  })

  it('keeps the Workspace step in the address, so a reload opens the same step', async () => {
    const user = userEvent.setup({ delay: null })
    renderApp('/workspace?step=sales-prep-quote')
    expect(await screen.findByText('Step: sales-prep-quote')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Pick KYC step' }))
    expect(address()).toHaveTextContent('/workspace?step=cs-kyc')
  })

  it('shows that no rate check is open at /rate-check without one, with a link to the Workspace', async () => {
    const user = userEvent.setup({ delay: null })
    renderApp('/rate-check')
    expect(await screen.findByText('No rate check is open')).toBeInTheDocument()
    await user.click(screen.getByRole('link', { name: 'Go to Workspace' }))
    expect(await screen.findByText('Step: first')).toBeInTheDocument()
  })

  it('opens a rate check again from its address after a reload, only while the inquiry still waits for it', async () => {
    const first = renderApp('/rate-check?inq=1&variant=cs-sales')
    expect(await screen.findByRole('button', { name: 'Proceed' })).toBeInTheDocument()
    first.unmount()

    renderApp('/rate-check?inq=2&variant=cs-sales') // at quotation prep: its rate check has ended
    expect(await screen.findByText('No rate check is open')).toBeInTheDocument()
  })

  it('names the inquiry in the address, and leaving the rate check replaces its history entry', async () => {
    const user = userEvent.setup({ delay: null })
    renderApp('/workspace')
    await user.click(await screen.findByRole('button', { name: 'Check rates' }))
    await screen.findByRole('button', { name: 'Proceed' })
    expect(address()).toHaveTextContent('/rate-check?inq=1&variant=cs-sales')

    await user.click(screen.getByRole('button', { name: 'Proceed' }))
    expect(screen.getByText('Step: adm-quotation')).toBeInTheDocument()
    expect(address()).toHaveTextContent('/workspace?step=adm-quotation')
    await user.click(screen.getByRole('button', { name: 'History back' }))
    expect(await screen.findByText('Step: first')).toBeInTheDocument()
    expect(address()).toHaveTextContent(/^\/workspace$/)
  })
  it.each([['7', 'CS', 'cs-prep-quote'], ['8', 'Sales', 'sales-prep-quote'], ['9', 'Admin', 'adm-quotation']])(
    'Proceed opens the Prepare Quotation step of the role (employee %s, %s)', async (employee, _role, step) => {
      signInAs(employee)
      const user = userEvent.setup({ delay: null })
      renderApp('/workspace')
      await user.click(await screen.findByRole('button', { name: 'Check rates' }))
      await user.click(await screen.findByRole('button', { name: 'Proceed' }))
      expect(address()).toHaveTextContent(`/workspace?step=${step}`)
    })

  it('drops a rate check left with Back, so Forward checks the stage again', async () => {
    const user = userEvent.setup({ delay: null })
    renderApp('/workspace')
    await user.click(await screen.findByRole('button', { name: 'Check rates of inquiry 2' }))
    expect(await screen.findByRole('button', { name: 'Proceed' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'History back' }))
    expect(await screen.findByText('Step: first')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'History forward' }))
    expect(address()).toHaveTextContent('/rate-check?inq=2&variant=cs-sales')
    expect(await screen.findByText('No rate check is open')).toBeInTheDocument() // inquiry 2 is at quotation prep
    expect(screen.queryByRole('button', { name: 'Proceed' })).not.toBeInTheDocument()
  })

  it("does not give the next user the last user's open rate check", async () => {
    const user = userEvent.setup({ delay: null })
    renderApp('/workspace')
    await user.click(await screen.findByRole('button', { name: 'Check rates of inquiry 2' }))
    await screen.findByRole('button', { name: 'Proceed' })

    await user.click(within(screen.getByRole('navigation', { name: 'Main menu' })).getByRole('button', { name: 'Sign Out' }))
    await confirmSignOut(user)
    await user.click(await screen.findByRole('button', { name: /^cs-test/ }))
    expect(address()).toHaveTextContent('/rate-check?inq=2&variant=cs-sales')
    expect(await screen.findByText('No rate check is open')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Proceed' })).not.toBeInTheDocument()
  })

  it("never rebuilds a rate check from the last user's inquiries, while signed out or before the next user's arrive", async () => {
    let stage = 'rate_check_in_progress'
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      const body = new URL(url, 'http://localhost').pathname.endsWith('/inquiries/inquiries') ? [row(1, stage)] : emptyApiBody(url)
      return new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } })
    }))
    const user = userEvent.setup({ delay: null })
    renderApp('/workspace')
    await user.click(await screen.findByRole('button', { name: 'Check rates' }))
    await screen.findByRole('button', { name: 'Proceed' })

    await user.click(within(screen.getByRole('navigation', { name: 'Main menu' })).getByRole('button', { name: 'Sign Out' }))
    await confirmSignOut(user)
    stage = 'quotation_prep' // what the next user's fresh list says
    await user.click(await screen.findByRole('button', { name: /^cs-test/ }))
    expect(address()).toHaveTextContent('/rate-check?inq=1&variant=cs-sales')
    expect(await screen.findByText('No rate check is open')).toBeInTheDocument()
    await waitFor(() => expect(vi.mocked(fetch).mock.calls.filter(([u]) => String(u).endsWith('/inquiries/inquiries')).length).toBeGreaterThan(1))
    expect(screen.queryByRole('button', { name: 'Proceed' })).not.toBeInTheDocument()
  })
})

describe('App customer updates', () => {
  let calls: Array<{ method: string; path: string; body: unknown }>
  let patchResponse: () => Response | Promise<Response>
  beforeEach(() => {
    customersFile.arrive()
    calls = []
    patchResponse = () => new Response('{}', { status: 200, headers: { 'Content-Type': 'application/json' } })
    vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
      const method = init?.method ?? 'GET'
      const path = new URL(url, 'http://localhost').pathname.replace(/^\/api/, '')
      calls.push({ method, path, body: init?.body ? JSON.parse(String(init.body)) : undefined })
      if (method === 'PATCH') return patchResponse()
      const body = path === '/clients/clients' ? [{ cli_id: 3, name: 'Acme', vat_no: null, credit_limit: null, kyc_completed: false, city: null }] : []
      return new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } })
    }))
    signInAs('9')
  })
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
    signedOut()
  })
  const openCustomers = async () => {
    const user = userEvent.setup({ delay: null })
    renderApp()
    await screen.findByText('Step: first')
    await user.click(screen.getByRole('link', { name: 'Customers' }))
    await waitFor(() => expect(screen.getByTestId('customers')).toHaveTextContent('Acme: - Regular'))
    return user
  }

  it('saves a new location to the backend client by id, and keeps fields without a backend column local', async () => {
    const user = await openCustomers()
    await user.click(screen.getByRole('button', { name: 'Move Acme' }))
    await waitFor(() => expect(screen.getByTestId('customer-save')).toHaveTextContent('saved'))
    expect(calls.filter(c => c.method === 'PATCH')).toEqual([{ method: 'PATCH', path: '/clients/clients/3', body: { addr_city: 'Colombo, LK' } }])
    expect(calls.some(c => c.path.startsWith('/customers'))).toBe(false)
    expect(screen.getByTestId('customers')).toHaveTextContent('Acme: Colombo, LK Regular')

    calls.length = 0
    await user.click(screen.getByRole('button', { name: 'Make Acme key account' }))
    await waitFor(() => expect(screen.getByTestId('customers')).toHaveTextContent('Key Account'))
    expect(calls.filter(c => c.method !== 'GET')).toEqual([])
  })

  it('a failed save undoes only its own fields, keeping a newer edit made while it ran', async () => {
    let fail!: () => void
    patchResponse = () => new Promise<Response>(resolve => {
      fail = () => resolve(new Response('{"detail":"down"}', { status: 500, headers: { 'Content-Type': 'application/json' } }))
    })
    const user = await openCustomers()
    await user.click(screen.getByRole('button', { name: 'Move Acme' }))
    await waitFor(() => expect(calls.filter(c => c.method === 'PATCH')).toHaveLength(1))
    // The dialog closed on Save; the user reopens it and saves the whole form again with a new tier
    await user.click(screen.getByRole('button', { name: 'Save Acme form as key account' }))
    await waitFor(() => expect(screen.getByTestId('customer-save')).toHaveTextContent('saved'))
    expect(calls.filter(c => c.method === 'PATCH')).toHaveLength(1) // the location had not changed again

    fail()
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('Could not update customer Acme: down'))
    expect(screen.getByTestId('customers')).toHaveTextContent('Acme: - Key Account')
  })

  it('undoes the edit and shows an error when the backend refuses it, so no Updated message follows', async () => {
    patchResponse = () => new Response('{"detail":"Client not found"}', { status: 404, headers: { 'Content-Type': 'application/json' } })
    const user = await openCustomers()
    await user.click(screen.getByRole('button', { name: 'Move Acme' }))
    await waitFor(() => expect(screen.getByTestId('customer-save')).toHaveTextContent('not saved'))
    expect(screen.getByRole('alert')).toHaveTextContent('Could not update customer Acme: Client not found')
    expect(screen.getByTestId('customers')).toHaveTextContent('Acme: - Regular')
  })
})

describe('App load failures', () => {
  let failing: Set<string>
  beforeEach(() => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    vi.spyOn(console, 'error').mockImplementation(() => {})
    failing = new Set(['/inquiries/inquiries', '/quotations/sent'])
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      const path = new URL(url, 'http://localhost').pathname.replace(/^\/api/, '')
      if (failing.has(path)) return new Response('{"detail":"warming up"}', { status: 503, headers: { 'Content-Type': 'application/json' } })
      const body = path === '/inquiries/inquiries'
        ? [{ inq_id: 1, cli_id: 1, name: 'Client 1', origin: 'LKCMB', workflow_stage: 'rate_check_in_progress', commodities: [] as never[] }]
        : path.endsWith('/completed-for-quoting') ? { requests: [] } : []
      return new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } })
    }))
    signInAs('9')
  })
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
    signedOut()
  })

  it('names the lists that failed in one error with Retry, and Retry loads them again', async () => {
    const user = userEvent.setup({ delay: null })
    renderApp()
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('Could not load inquiries, sent quotations from the server')
    expect(screen.getByTestId('stages')).toBeEmptyDOMElement()

    failing.clear()
    await user.click(within(alert).getByRole('button', { name: /Retry/ }))
    await waitFor(() => expect(screen.getByTestId('stages')).toHaveTextContent('rate-check'))
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('reports a failed Workspace list refresh too', async () => {
    failing = new Set()
    const user = userEvent.setup({ delay: null })
    renderApp()
    await screen.findByText('Step: first')
    await waitFor(() => expect(screen.getByTestId('stages')).toHaveTextContent('rate-check'))
    failing = new Set(['/quotations/accepted'])
    await user.click(screen.getByRole('button', { name: 'Check rates' }))
    await user.click(await screen.findByRole('button', { name: 'Proceed' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not load accepted quotations from the server')
  })
})

describe('App new client inquiries', () => {
  let calls: Array<{ method: string; path: string; body: unknown }>
  beforeEach(() => {
    calls = []
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    const replies: Record<string, unknown> = {
      'POST /inquiries/inquiries-new-new/validate': { can_submit: true, issues: [] },
      'POST /inquiries/inquiries-old-new/validate': { can_submit: true, issues: [] },
      'POST /inquiries/inquiries-new-new': { inq_id: 50, logged_inq_id: 50, cli_id: 60, cpid: 70, com_ids: [500], cont_ids: [5000] },
      'POST /inquiries/inquiries-old-new': { inq_id: 51, cli_id: 60, cpid: 71, com_ids: [501], cont_ids: [5001] },
    }
    vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
      const method = init?.method ?? 'GET'
      const parsed = new URL(url, 'http://localhost')
      const path = parsed.pathname.replace(/^\/api/, '')
      calls.push({ method, path, body: init?.body ? JSON.parse(String(init.body)) : undefined })
      const q = parsed.searchParams.get('q') ?? ''
      const body = path === '/liners/ports/validate'
        ? { status: 'valid', port: { port_code: q.toUpperCase(), port_name: q.toUpperCase(), country: '', country_code: '' } }
        : replies[`${method} ${path}`] ?? emptyApiBody(url)
      return new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } })
    }))
    signInAs('9')
  })
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
    signedOut()
  })

  it('files the next inquiry for a client created a moment ago under that client, not as a new one', async () => {
    const user = userEvent.setup({ delay: null })
    renderApp('/new-inquiry')
    const fill = async () => {
      // The page file loads lazily, which can take over a second on a busy machine
      await user.type(await screen.findByRole('combobox', { name: 'Customer' }, { timeout: 10_000 }), 'Gamma Exports')
      await user.keyboard('{Escape}')
      for (const [name, code] of [['Origin', 'LKCMB'], ['Destination', 'DEHAM']]) {
        const input = screen.getByRole('combobox', { name })
        await user.type(input, `${code}{Enter}`)
        await waitFor(() => expect(input).toHaveValue(code))
        await user.keyboard('{Escape}')
      }
      await user.click(screen.getByRole('button', { name: 'Save Inquiry' }))
    }
    const inquiryPosts = () => calls.filter(c => c.method === 'POST' && c.path.startsWith('/inquiries/inquiries-'))
    const creates = () => inquiryPosts().filter(c => !c.path.endsWith('/validate'))

    await fill()
    await waitFor(() => expect(creates()).toHaveLength(1))
    expect(creates()[0].path).toBe('/inquiries/inquiries-new-new')
    await waitFor(() => expect(screen.getByRole('combobox', { name: 'Customer' })).toHaveValue(''))

    await fill()
    await waitFor(() => expect(creates()).toHaveLength(2))
    expect(creates()[1]).toMatchObject({ path: '/inquiries/inquiries-old-new', body: expect.objectContaining({ cli_id: 60 }) })
    expect(inquiryPosts()).toEqual(creates().flatMap(create => [
      { ...create, path: `${create.path}/validate` },
      create,
    ]))
  })
})

describe('App access', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn(async (url: string) => emptyApiResponse(url)))
  })
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
    signedOut()
  })

  it('sends a Sales Executive away from Record Rate to the dashboard, and says why', async () => {
    signInAs('8')
    renderApp('/record-rate')
    expect(await screen.findByText("You don't have access to Record Rate.")).toBeInTheDocument()
    await waitFor(() => expect(address()).toHaveTextContent('/dashboard'))
  })

  // What the server answers a user who lacks the feature
  const forbidding = (paths: string[]) => vi.fn(async (url: string) => {
    const path = new URL(url, 'http://localhost').pathname
    return paths.some(p => path.endsWith(p))
      ? Response.json({ detail: { error: 'forbidden', message: 'Your access does not include it' } }, { status: 403 })
      : emptyApiResponse(url)
  })
  const requested = () => vi.mocked(fetch).mock.calls.map(([url]) => new URL(String(url), 'http://localhost').pathname.replace(/^\/api/, ''))
  const DATA_PATHS = ['/inquiries/inquiries', '/rate-requests/completed-for-quoting', '/quotations/unsent', '/clients/clients', '/kyc/kyc-requests/pending']

  it('loads only what Finance may see, so nothing is reported as failed', async () => {
    vi.stubGlobal('fetch', forbidding(['/inquiries/inquiries', '/rate-requests/completed-for-quoting']))
    signInAs('12')
    renderApp('/dashboard')
    await screen.findByRole('link', { name: new RegExp(ME['12'].name) })
    await waitFor(() => expect(requested()).toContain('/quotations/unsent'))
    expect(requested()).not.toContain('/inquiries/inquiries')
    expect(requested()).not.toContain('/rate-requests/completed-for-quoting')
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 20)) })
    expect(screen.queryByText(/Could not load/)).not.toBeInTheDocument()
  })

  it('shows a signed-in user with no role that they have no access yet, and asks for no data', async () => {
    const user = userEvent.setup({ delay: null })
    signInAs('13')
    renderApp('/workspace')
    expect(await screen.findByText('Your account has no access yet. Ask your administrator to give you a role.')).toBeInTheDocument()
    expect(screen.getByText('new-starter')).toBeInTheDocument()
    expect(screen.queryByRole('navigation', { name: 'Main menu' })).not.toBeInTheDocument()
    expect(requested().filter(path => DATA_PATHS.some(p => path.endsWith(p)))).toEqual([])

    await user.click(screen.getByRole('button', { name: 'Sign out' }))
    expect(authMock.apiLogout).toHaveBeenCalled()
    expect(await screen.findByRole('button', { name: /^cs-test/ })).toBeInTheDocument()
  })

  it('loads inquiries for a Sales Executive as before', async () => {
    signInAs('8')
    renderApp('/workspace')
    await screen.findByText('Step: first')
    expect(requested()).toContain('/inquiries/inquiries')
    expect(requested()).toContain('/rate-requests/completed-for-quoting')
  })

  it('opens Record Rate for Procurement', async () => {
    signInAs('10')
    renderApp('/record-rate')
    await screen.findByRole('link', { name: new RegExp(ME['10'].name) })
    expect(address()).toHaveTextContent('/record-rate')
    expect(screen.queryByText("You don't have access to Record Rate.")).not.toBeInTheDocument()
  })
})

