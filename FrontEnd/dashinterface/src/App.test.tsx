import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from './App'
import type { Booking, Inquiry } from './types'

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
    initialStep?: string
    onFlash: (msg: string, action?: { label: string; onClick: () => void }) => void
    onStartRateCheck: (inquiry: object, container: undefined, variant: string) => void
  }
  return {
    default: function Workspace({ inquiries, bookings, initialStep, onFlash, onStartRateCheck, ...lists }: Props) {
      const [dialogOpen, setDialogOpen] = useState(false)
      const [step] = useState(initialStep ?? 'first') // read once, as the real page does
      return (
        <>
          <input aria-label="Workspace note" />
          <p>Step: {step}</p>
          <p>Lists: {[lists.completedRateRequests, lists.unsentQuotations, lists.sentQuotations, lists.acceptedQuotations].map(l => l?.length ?? 0).join('/')}</p>
          <pre data-testid="bookings">{JSON.stringify(bookings)}</pre>
          <ul>{inquiries.flatMap(i => i.containers ?? []).map((c, i) => <li key={i}>{c.commodityType}</li>)}</ul>
          <button onClick={() => setDialogOpen(true)}>Open dialog</button>
          <Modal isOpen={dialogOpen} onClose={() => setDialogOpen(false)} title="Note">
            <input aria-label="Draft" />
            <button onClick={() => onFlash('Save failed', { label: 'Go to notes', onClick: toastAction })}>Save</button>
          </Modal>
          <button onClick={() => onStartRateCheck({ id: '1' }, undefined, 'cs-sales')}>Check rates</button>
          <button onClick={() => onFlash('Note saved')}>Flash info</button>
          <button onClick={() => onFlash('Could not save the note')}>Flash error</button>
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
  return { default: () => <p>Customers page</p> }
})
vi.mock('./components/pages/Dashboard', () => { throw new Error('file not found') })

describe('App page loading', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('[]', { status: 200, headers: { 'Content-Type': 'application/json' } })))
    sessionStorage.setItem('loggedInEmployeeId', '9')
  })
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
    sessionStorage.clear()
  })
  const menuItem = (name: string) => screen.getByRole('button', { name })

  it('shows a loading state until a page has arrived, and unmounts the page being left', async () => {
    const user = userEvent.setup()
    render(<App />)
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
    render(<App />)
    await screen.findByRole('textbox', { name: 'Workspace note' })

    await user.click(menuItem('Dashboard'))
    expect(await screen.findByRole('alert')).toHaveTextContent('This page could not be loaded.')
    expect(consoleError.mock.calls).toEqual([['Page load failed:', expect.any(Error)]])
    expect(screen.getByRole('button', { name: 'Retry' })).toBeInTheDocument()

    await user.click(menuItem('Workspace'))
    expect(screen.getByRole('textbox', { name: 'Workspace note' })).toBeInTheDocument()
  })

  it('opens Workspace on the quotation step after a rate check, once', async () => {
    const user = userEvent.setup()
    render(<App />)
    expect(await screen.findByText('Step: first')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Check rates' }))
    await user.click(await screen.findByRole('button', { name: 'Proceed' }))
    expect(screen.getByText('Step: sales-prep-quote')).toBeInTheDocument()

    await user.click(menuItem('Customers'))
    await user.click(menuItem('Workspace'))
    expect(screen.getByText('Step: first')).toBeInTheDocument()
  })

  it('reloads the Workspace lists when a rate check ends, since Workspace was not mounted to see the stage change', async () => {
    const user = userEvent.setup()
    render(<App />)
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
    vi.stubGlobal('fetch', vi.fn(async () => new Response('[]', { status: 200, headers: { 'Content-Type': 'application/json' } })))
    sessionStorage.setItem('loggedInEmployeeId', '9')
    toastAction.mockReset()
  })
  afterEach(() => {
    vi.unstubAllGlobals()
    sessionStorage.clear()
  })

  async function openDialogWithToast() {
    const user = userEvent.setup()
    render(<App />)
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
  const row = (inq_id: number, commodity_type: string | null, over: object = {}) => ({
    inq_id, cli_id: 1, rfq_ref: null, workflow_stage: 'quotation_prep', kyc_completed: true, name: `Client ${inq_id}`, sbu: 'Ocean Exports',
    origin: 'LKCMB', destination: 'DEHAM', service_mode: 'PORT_TO_PORT', com_id: inq_id * 10, cont_id: inq_id * 100, commodity_type,
    container_type: '20GP', qty: 1, is_fully_loaded: true, ...over,
  })
  const writes: Array<{ method?: string; path: string; body: Record<string, unknown> }> = []

  beforeEach(() => {
    writes.length = 0
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    const free = `Own words ${String.fromCharCode(0x2014)} typed by hand`
    const rows = [row(1, OLD_MISC, { commodity_name: free }), row(2, MISC), row(3, free), row(4, 'General'), row(5, null), row(6, 'Textile')]
    vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
      const path = new URL(url, 'http://localhost').pathname
      if (init?.method && init.method !== 'GET') writes.push({ method: init.method, path, body: JSON.parse(String(init.body ?? '{}')) })
      const body = path.endsWith('/inquiries/inquiries') ? rows : []
      return new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } })
    }))
    sessionStorage.setItem('loggedInEmployeeId', '9')
  })
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
    sessionStorage.clear()
  })

  it('gives an old commodity type its current spelling, and leaves every other value as it is', async () => {
    render(<App />)
    await waitFor(() => expect(screen.getAllByRole('listitem')).toHaveLength(6))
    expect(screen.getAllByRole('listitem').map(li => li.textContent)).toEqual([
      MISC, MISC, `Own words ${String.fromCharCode(0x2014)} typed by hand`, 'General', MISC, 'Textiles',
    ])
  })

  it('shows an old commodity type as a known option in Edit Inquiry, and an untouched save sends the current spelling', async () => {
    const user = userEvent.setup({ delay: null })
    render(<App />)
    await waitFor(() => expect(screen.getAllByRole('listitem')).toHaveLength(6))
    await user.click(screen.getByRole('button', { name: 'Inquiry List' }))
    const tableRow = await screen.findByRole('row', { name: /Client 1/ })
    await user.click(within(tableRow).getByRole('button', { name: 'Edit Inquiry' }))
    const dialog = within(screen.getByRole('dialog', { name: 'Edit Inquiry' }))
    const select = dialog.getByRole('button', { name: / Commodity Type$/ })
    expect(select).toHaveTextContent(MISC)
    await user.click(select)
    expect(screen.getByRole('option', { name: MISC })).toHaveAttribute('aria-selected', 'true')
    await user.keyboard('{Escape}')

    writes.length = 0
    await user.click(dialog.getByRole('button', { name: 'Save Changes' }))
    await waitFor(() => expect(writes).toHaveLength(3))
    expect(writes.filter(w => w.path.endsWith('/inquiries/inquiries/1/commodities/10'))).toEqual([
      expect.objectContaining({ method: 'PATCH', body: { com_type: MISC } }),
    ])
  })
})

describe('App toast timing', () => {
  beforeEach(() => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    vi.stubGlobal('fetch', vi.fn(async () => new Response('[]', { status: 200, headers: { 'Content-Type': 'application/json' } })))
    sessionStorage.setItem('loggedInEmployeeId', '9')
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
    sessionStorage.clear()
  })

  it('closes an info toast after 3.5s, and a replaced toast does not close the newer one early', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    render(<App />)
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

  it('keeps an error toast until it is dismissed', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    render(<App />)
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
    vessel: null, vessel_etd: null, voyage: null, cargo_ready_date: '2026-12-20', delivery_type: 'PORT_TO_PORT', agreed_rate: 1500,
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
      return new Response(JSON.stringify(hit ? body[hit] : []), { status: 200, headers: { 'Content-Type': 'application/json' } })
    }))
    sessionStorage.setItem('loggedInEmployeeId', '9')
  })
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
    sessionStorage.clear()
  })

  it('fills the joined client, container, quantity, commodity, remark and actor fields', async () => {
    render(<App />)
    const output = await screen.findByTestId('bookings')
    await waitFor(() => expect(JSON.parse(output.textContent ?? '[]')).toHaveLength(2))
    const [full, sparse] = JSON.parse(output.textContent!) as Booking[]
    expect(full).toMatchObject({
      customer_name: 'TEST-AUDIT-FIX Client (delete me)', shipping_line: 'MSC', container_type: "40'RF", quantity: 2,
      commodity: 'Frozen fish', rate_remark: 'All in', booked_by: 7, confirmed_by: 5, confirmed_at: '2026-12-02T09:30:00',
    })
    // No liner: blank, so screens show their own "No liner" text instead of "Liner #null"
    expect(sparse).toMatchObject({ customer_name: 'Client #3', shipping_line: '', container_type: 'TANKER', quantity: 1 })
    expect(sparse.commodity).toBeUndefined()
  })
})

describe('App sign-in', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
    sessionStorage.clear()
  })

  it('loads the data after sign-in even when the backend has no switch-user endpoint', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    const rows = [{ inq_id: 1, cli_id: 1, name: 'Client 1', origin: 'LKCMB', destination: 'DEHAM', service_mode: 'PORT_TO_PORT', com_id: 10, cont_id: 100, commodity_type: 'General', container_type: '20GP', qty: 1, is_fully_loaded: true }]
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      const path = new URL(url, 'http://localhost').pathname
      if (path.includes('/auth/switch-user/')) return new Response('{"detail":"Not Found"}', { status: 404, headers: { 'Content-Type': 'application/json' } })
      const body = path.endsWith('/inquiries/inquiries') ? rows : []
      return new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } })
    }))
    const user = userEvent.setup({ delay: null })
    render(<App />)
    await user.click(await screen.findByRole('button', { name: /^IT-AD/ }))
    await user.type(screen.getByLabelText('Password'), 'it-ad-9x')
    await user.click(screen.getByRole('button', { name: 'Sign In' }))
    expect(await screen.findByRole('listitem')).toHaveTextContent('General')
  })
})

describe('App liner list', () => {
  const stubLiners = (liners: Response) => vi.stubGlobal('fetch', vi.fn(async (url: string) => {
    if (new URL(url, 'http://localhost').pathname.endsWith('/liners')) return liners.clone()
    return new Response('[]', { status: 200, headers: { 'Content-Type': 'application/json' } })
  }))
  beforeEach(() => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    sessionStorage.setItem('loggedInEmployeeId', '9')
  })
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
    sessionStorage.clear()
  })

  it('gives Schedules the liners App fetched once, marked as loaded', async () => {
    stubLiners(new Response('[{"lin_id":2,"name":"MSC","scac":"MSCU"}]', { status: 200, headers: { 'Content-Type': 'application/json' } }))
    const user = userEvent.setup({ delay: null })
    render(<App />)
    await screen.findByText('Step: first')
    await waitFor(() => expect(vi.mocked(fetch).mock.calls.filter(([url]) => String(url).endsWith('/liners'))).toHaveLength(1))
    await user.click(screen.getByRole('button', { name: 'Schedules' }))
    expect(await screen.findByText('Schedules liners: MSC (loaded)')).toBeInTheDocument()
  })

  it('tells Schedules the liners are not loaded when GET /liners fails', async () => {
    stubLiners(new Response('{"detail":"down"}', { status: 500, headers: { 'Content-Type': 'application/json' } }))
    const user = userEvent.setup({ delay: null })
    render(<App />)
    await screen.findByText('Step: first')
    await waitFor(() => expect(vi.mocked(fetch).mock.calls.some(([url]) => String(url).endsWith('/liners'))).toBe(true))
    await user.click(screen.getByRole('button', { name: 'Schedules' }))
    expect(await screen.findByText('Schedules liners: none (not loaded)')).toBeInTheDocument()
  })
})

describe('App sign-out', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
    sessionStorage.clear()
  })

  it("clears the Workspace lists, so the next user does not see the last user's lists while theirs load", async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    let listsHang = false
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      const path = new URL(url, 'http://localhost').pathname
      const isList = /\/(rate-requests\/completed-for-quoting|quotations\/(unsent|sent|accepted))$/.test(path)
      if (isList && listsHang) return new Promise<Response>(() => {})
      const body = path.endsWith('/completed-for-quoting') ? { requests: [{}] } : isList ? [{}] : []
      return new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } })
    }))
    sessionStorage.setItem('loggedInEmployeeId', '9')
    const user = userEvent.setup({ delay: null })
    render(<App />)
    expect(await screen.findByText('Lists: 1/1/1/1')).toBeInTheDocument()

    listsHang = true
    await user.click(screen.getByRole('button', { name: /IT-AD.*Admin/ }))
    await screen.findByText('Department')
    // The Profile page button (the menu's Sign Out has no handler)
    await user.click(screen.getAllByRole('button', { name: 'Sign Out' }).find(b => !b.closest('nav'))!)
    await user.click(await screen.findByRole('button', { name: /^IT-AD/ }))
    await user.type(screen.getByLabelText('Password'), 'it-ad-9x')
    await user.click(screen.getByRole('button', { name: 'Sign In' }))
    await user.click(await screen.findByRole('button', { name: 'Workspace' }))
    expect(await screen.findByText('Lists: 0/0/0/0')).toBeInTheDocument()
  })
})
