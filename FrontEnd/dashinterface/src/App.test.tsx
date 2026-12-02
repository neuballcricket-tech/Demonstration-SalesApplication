import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from './App'
import type { Inquiry } from './types'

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
    initialStep?: string
    onFlash: (msg: string, action?: { label: string; onClick: () => void }) => void
    onStartRateCheck: (inquiry: object, container: undefined, variant: string) => void
  }
  return {
    default: function Workspace({ inquiries, initialStep, onFlash, onStartRateCheck }: Props) {
      const [dialogOpen, setDialogOpen] = useState(false)
      const [step] = useState(initialStep ?? 'first') // read once, as the real page does
      return (
        <>
          <input aria-label="Workspace note" />
          <p>Step: {step}</p>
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
