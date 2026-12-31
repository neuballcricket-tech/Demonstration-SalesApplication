import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { useLocation } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import { renderWithRouter } from '../../test/router'
import type { Features } from '../../lib/access'
import { ALL_FEATURES, CS_LIKE, FIN_LIKE, PR_LIKE, SE_LIKE, grant } from '../../test/personas'
import { PAGE_IDS, pagePath } from '../../types'
import Sidebar from './Sidebar'

/** Takes the page from the route and keeps the collapsed flag, like App does. */
function Shell({ features, startCollapsed, onSignOut, counts }: { features: Features; startCollapsed: boolean; onSignOut: () => void; counts?: { approvals?: number } }) {
  const { pathname } = useLocation()
  const [collapsed, setCollapsed] = useState(startCollapsed)
  return (
    <>
      <Sidebar
        current={PAGE_IDS.find(page => pagePath(page) === pathname) ?? null}
        features={features}
        collapsed={collapsed}
        onToggleCollapse={() => setCollapsed(c => !c)}
        onSignOut={onSignOut}
        counts={counts}
      />
      <output aria-label="Address">{pathname}</output>
    </>
  )
}

function renderSidebar(features: Features = ALL_FEATURES, startCollapsed = false, counts?: { approvals?: number }) {
  const onSignOut = vi.fn()
  renderWithRouter(<Shell features={features} startCollapsed={startCollapsed} onSignOut={onSignOut} counts={counts} />, { route: '/workspace' })
  return { user: userEvent.setup(), onSignOut }
}

const nav = () => screen.getByRole('navigation', { name: 'Main menu' })
/** A page is a link; Help & Guide, Sign Out and the collapse toggle are buttons. */
const item = (name: string) => within(nav()).queryByRole('link', { name }) ?? within(nav()).getByRole('button', { name })
const items = () => [...nav().querySelectorAll('a, button')]
const itemNames = () => items().map(b => b.getAttribute('aria-label') ?? b.textContent)
const address = () => screen.getByRole('status', { name: 'Address' })

describe('Sidebar navigation', () => {
  it.each<[string, Features, string[]]>([
    ['every feature', ALL_FEATURES, ['Command Center', 'Workspace', 'Inquiry List', 'New RFQ', 'Rate List', 'Booking List', 'Customers', 'Approvals', 'Margin Limits', 'Schedules', 'Track & Trace', 'Rate Access']],
    ['one who may assign rate types', grant({ 'admin.rate_access': 2 }), ['Workspace', 'Rate Access']],
    ['Customer Service', CS_LIKE, ['Command Center', 'Workspace', 'Inquiry List', 'New RFQ', 'Rate List', 'Booking List', 'Customers', 'Approvals', 'Schedules', 'Track & Trace']],
    ['a Sales Executive', SE_LIKE, ['Command Center', 'Workspace', 'Inquiry List', 'New RFQ', 'Rate List', 'Customers', 'Approvals', 'Schedules', 'Track & Trace']],
    ['Procurement', PR_LIKE, ['Command Center', 'Workspace', 'Inquiry List', 'Rate List', 'Booking List', 'Customers', 'Schedules', 'Track & Trace']],
    ['Finance', FIN_LIKE, ['Workspace', 'Rate List', 'Customers', 'Schedules', 'Track & Trace']],
  ])('shows the pages %s may open', (_who, features, pages) => {
    renderSidebar(features)
    expect(itemNames()).toEqual(['Collapse sidebar', ...pages, 'Help & Guide', 'Sign Out'])
  })

  it('marks only the current page, and moves the mark when another page is opened', async () => {
    const { user } = renderSidebar()
    const current = () => items().filter(b => b.hasAttribute('aria-current')).map(b => b.textContent)
    expect(current()).toEqual(['Workspace'])
    expect(item('Workspace')).toHaveAttribute('aria-current', 'page')

    await user.click(item('Customers'))
    expect(address()).toHaveTextContent('/customers')
    expect(current()).toEqual(['Customers'])
  })

  it('each page is a link to its address', () => {
    renderSidebar(FIN_LIKE)
    expect(within(nav()).getAllByRole('link').map(a => [a.textContent, a.getAttribute('href')])).toEqual([
      ['Workspace', '/workspace'], ['Rate List', '/rate-list'], ['Customers', '/customers'], ['Schedules', '/schedules'], ['Track & Trace', '/tracking'],
    ])
  })

  it('is reachable with Tab in order, and Enter opens a page', async () => {
    const { user } = renderSidebar(FIN_LIKE)
    for (const name of ['Collapse sidebar', 'Workspace', 'Rate List', 'Customers', 'Schedules']) {
      await user.tab()
      expect(item(name)).toHaveFocus()
    }
    await user.keyboard('{Enter}')
    expect(address()).toHaveTextContent('/schedules')
    expect(item('Schedules')).toHaveAttribute('aria-current', 'page')

    await user.tab()
    await user.keyboard('{Enter}')
    expect(address()).toHaveTextContent('/tracking')
    await user.tab()
    expect(item('Help & Guide')).toHaveFocus()
    await user.tab()
    expect(item('Sign Out')).toHaveFocus()
  })

  it('leaves out a page the user cannot open instead of showing it locked', () => {
    renderSidebar(SE_LIKE)
    expect(within(nav()).queryByRole('link', { name: 'Booking List' })).not.toBeInTheDocument()
    expect(within(nav()).queryByRole('button', { name: 'Booking List' })).not.toBeInTheDocument()
    expect(items().filter(b => b.getAttribute('aria-disabled') === 'true')).toEqual([])
  })

  it('Sign Out does nothing', async () => {
    const { user } = renderSidebar()
    const before = document.body.innerHTML
    await user.click(item('Sign Out'))
    item('Sign Out').blur()
    expect(address()).toHaveTextContent('/workspace')
    expect(document.body.innerHTML).toBe(before)
  })
})

describe('Sidebar collapse', () => {
  it('collapses to named icon buttons, keeps focus on the toggle, and expands again', async () => {
    const { user } = renderSidebar(FIN_LIKE)
    await user.click(item('Collapse sidebar'))
    expect(itemNames()).toEqual(['Expand sidebar', 'Workspace', 'Rate List', 'Customers', 'Schedules', 'Track & Trace', 'Sign Out'])
    expect(within(nav()).queryByText('Schedules')).not.toBeInTheDocument()
    expect(item('Expand sidebar')).toHaveFocus()
    expect(item('Workspace')).toHaveAttribute('aria-current', 'page')

    await user.click(item('Schedules'))
    expect(address()).toHaveTextContent('/schedules')

    item('Expand sidebar').focus()
    await user.keyboard('{Enter}')
    expect(item('Collapse sidebar')).toHaveFocus()
    expect(within(nav()).getByText('Schedules')).toBeInTheDocument()
    expect(item('Help & Guide')).toBeInTheDocument()
  })

  it('shows a tooltip with the page name', async () => {
    const { user } = renderSidebar(ALL_FEATURES, true)
    item('Inquiry List').focus()
    await user.tab()
    expect(item('New RFQ')).toHaveFocus()
    expect(await screen.findByRole('tooltip')).toHaveTextContent('New RFQ')
    await user.tab()
    expect(item('Rate List')).toHaveFocus()
    await waitFor(() => expect(screen.getByRole('tooltip')).toHaveTextContent('Rate List'))
  })
})

describe('Help & Guide', () => {
  const open = async (user: ReturnType<typeof userEvent.setup>) => {
    item('Help & Guide').focus()
    await user.keyboard('{Enter}')
    const dialog = await screen.findByRole('dialog', { name: 'Help & Guide' })
    await waitFor(() => expect(dialog).toContainElement(document.activeElement as HTMLElement))
    return dialog
  }

  it.each([
    ['Escape', async (user: ReturnType<typeof userEvent.setup>) => { await user.keyboard('{Escape}') }],
    ['the Close button', async (user: ReturnType<typeof userEvent.setup>) => { await user.click(screen.getByRole('button', { name: 'Close' })) }],
    ['a backdrop click', async (user: ReturnType<typeof userEvent.setup>) => { await user.click(screen.getByRole('dialog').closest('.bg-black\\/45') as HTMLElement) }],
  ])('opens from the keyboard, closes with %s and returns focus to its button', async (_how, close) => {
    const { user } = renderSidebar()
    await open(user)
    await close(user)
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    await waitFor(() => expect(item('Help & Guide')).toHaveFocus())
  })

  it('keeps Tab inside: the Close button and the scrollable content', async () => {
    const { user } = renderSidebar()
    const dialog = await open(user)
    const close = within(dialog).getByRole('button', { name: 'Close' })
    const content = within(dialog).getByRole('region', { name: 'Help content' })
    await user.tab()
    expect(close).toHaveFocus()
    await user.tab()
    expect(content).toHaveFocus()
    await user.tab()
    expect(close).toHaveFocus()
  })

  it('has the four sections and the guides, and shows what this user may do', async () => {
    const { user } = renderSidebar(SE_LIKE)
    const dialog = await open(user)
    expect(within(dialog).getAllByRole('heading', { level: 3 }).map(h => h.textContent)).toEqual([
      'Navigation Menu', 'Quick Commands Reference', 'Inquiry Process Guide', 'Your Access',
    ])
    expect(within(dialog).getAllByRole('heading', { level: 4 })).toHaveLength(4)
    expect(within(dialog).getAllByRole('listitem')).toHaveLength(6 + 5 + 3 + 3 + 6)

    const card = within(dialog).getByTestId('your-access')
    expect([...card.querySelectorAll('.flex-wrap > span')].map(t => t.textContent)).toEqual([
      'Dashboard', 'Command Center', 'Workspace', 'New Inquiry', 'New RFQ', 'Rate Check', 'Inquiry List', 'Rate List', 'Operations',
      'Customers', 'KYC Form', 'Schedules', 'Track & Trace', 'Profile', 'Approvals',
      '/new customer', '/new inquiry', '/follow up', '/new task', '/quote', '/lookup', '/complete', '/new booking',
      'inquiry:create', 'inquiry:complete', 'inquiry:view', 'followup:create', 'followup:view', 'task:create', 'task:complete',
      'quote:create', 'quote:send', 'quote:confirm', 'quote:reject', 'customer:create',
      'kyc:send', 'booking:create', 'booking:view',
    ])
    expect(within(dialog).queryByText('Customer Service (CS)')).not.toBeInTheDocument()
  })
})

describe('Sign Out', () => {
  it('signs out from the expanded sidebar', async () => {
    const { user, onSignOut } = renderSidebar(ALL_FEATURES)
    await user.click(item('Sign Out'))
    expect(onSignOut).toHaveBeenCalledTimes(1)
  })

  it('signs out from the collapsed sidebar', async () => {
    const { user, onSignOut } = renderSidebar(ALL_FEATURES, true)
    await user.click(item('Sign Out'))
    expect(onSignOut).toHaveBeenCalledTimes(1)
  })
})

describe('Sidebar approvals count', () => {
  it('names the count on the collapsed menu too', () => {
    renderSidebar(ALL_FEATURES, true, { approvals: 3 })
    expect(within(nav()).getByRole('link', { name: 'Approvals, 3 waiting' })).toBeInTheDocument()
  })

  it('shows how many approvals are waiting next to Approvals', () => {
    renderSidebar(ALL_FEATURES, false, { approvals: 2 })
    const link = within(nav()).getByRole('link', { name: 'Approvals, 2 waiting' })
    expect(within(link).getByTestId('nav-count')).toHaveTextContent('2')
  })

  it('shows no count when nothing is waiting', () => {
    renderSidebar(ALL_FEATURES, false, { approvals: 0 })
    expect(within(nav()).getByRole('link', { name: 'Approvals' })).toBeInTheDocument()
    expect(within(nav()).queryByTestId('nav-count')).toBeNull()
  })
})
