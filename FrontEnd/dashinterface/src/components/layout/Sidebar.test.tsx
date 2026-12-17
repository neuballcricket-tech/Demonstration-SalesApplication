import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { useLocation } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import { renderWithRouter } from '../../test/router'
import { PAGE_IDS, ROLE_ACTIONS, ROLE_PAGE_ACCESS, ROLE_QUICK_COMMANDS, pagePath, type UserRole } from '../../types'
import Sidebar from './Sidebar'

/** Takes the page from the route and keeps the collapsed flag, like App does. */
function Shell({ role, startCollapsed, onSignOut }: { role: UserRole; startCollapsed: boolean; onSignOut: () => void }) {
  const { pathname } = useLocation()
  const [collapsed, setCollapsed] = useState(startCollapsed)
  return (
    <>
      <Sidebar
        current={PAGE_IDS.find(page => pagePath(page) === pathname) ?? null}
        activeRole={role}
        collapsed={collapsed}
        onToggleCollapse={() => setCollapsed(c => !c)}
        onSignOut={onSignOut}
      />
      <output aria-label="Address">{pathname}</output>
    </>
  )
}

function renderSidebar(role: UserRole = 'Admin', startCollapsed = false) {
  const onSignOut = vi.fn()
  renderWithRouter(<Shell role={role} startCollapsed={startCollapsed} onSignOut={onSignOut} />, { route: '/workspace' })
  return { user: userEvent.setup(), onSignOut }
}

const nav = () => screen.getByRole('navigation', { name: 'Main menu' })
/** A page is a link; a locked page, Help & Guide, Sign Out and the collapse toggle are buttons. */
const item = (name: string) => within(nav()).queryByRole('link', { name }) ?? within(nav()).getByRole('button', { name })
const items = () => [...nav().querySelectorAll('a, button')]
const itemNames = () => items().map(b => b.getAttribute('aria-label') ?? b.textContent)
const address = () => screen.getByRole('status', { name: 'Address' })

const RESTRICTED = 'Restricted - requires different role'

describe('Sidebar navigation', () => {
  it.each<[UserRole, string[]]>([
    ['Admin', ['Dashboard', 'Command Center', 'Workspace', 'Inquiry List', 'New RFQ', 'Rate List', 'Booking List', 'Quotations', 'Shipments', 'Operations', 'Customers', 'KYC Form', 'Schedules', 'Track & Trace']],
    ['CS', ['Command Center', 'Workspace', 'Inquiry List', 'New RFQ', 'Rate List', 'Booking List', 'Customers', 'Schedules', 'Track & Trace']],
    ['Sales', ['Command Center', 'Workspace', 'Inquiry List', 'New RFQ', 'Rate List', 'Customers', 'Schedules', 'Track & Trace']],
    ['Procurement', ['Command Center', 'Workspace', 'Inquiry List', 'Rate List', 'Booking List', 'Schedules', 'Track & Trace']],
    ['Finance', ['Command Center', 'Workspace', 'Schedules', 'Track & Trace']],
  ])('shows the %s pages', (role, pages) => {
    renderSidebar(role)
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
    renderSidebar('Finance')
    expect(within(nav()).getAllByRole('link').map(a => [a.textContent, a.getAttribute('href')])).toEqual([
      ['Command Center', '/chat'], ['Workspace', '/workspace'], ['Schedules', '/schedules'], ['Track & Trace', '/tracking'],
    ])
  })

  it('is reachable with Tab in order, and Enter opens a page', async () => {
    const { user } = renderSidebar('Finance')
    for (const name of ['Collapse sidebar', 'Command Center', 'Workspace', 'Schedules']) {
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

  it('a locked page is focusable and explains itself, but never navigates', async () => {
    const { user } = renderSidebar()
    const locked = item('Quotations')
    expect(locked).toHaveAttribute('aria-disabled', 'true')
    expect(locked).not.toHaveAttribute('href')
    expect(items().filter(b => b.getAttribute('aria-disabled') === 'true').map(b => b.textContent)).toEqual(['Quotations'])

    item('Booking List').focus()
    await user.tab()
    expect(locked).toHaveFocus()
    expect(await screen.findByRole('tooltip')).toHaveTextContent(RESTRICTED)
    expect(locked).toHaveAccessibleDescription(RESTRICTED)

    await user.keyboard('{Enter}')
    await user.keyboard(' ')
    await user.click(locked)
    expect(address()).toHaveTextContent('/workspace')
    expect(item('Workspace')).toHaveAttribute('aria-current', 'page')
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
    const { user } = renderSidebar('Finance')
    await user.click(item('Collapse sidebar'))
    expect(itemNames()).toEqual(['Expand sidebar', 'Command Center', 'Workspace', 'Schedules', 'Track & Trace', 'Sign Out'])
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

  it('shows a tooltip with the page name, and the explanation on a locked page', async () => {
    const { user } = renderSidebar('Admin', true)
    item('Inquiry List').focus()
    await user.tab()
    expect(item('New RFQ')).toHaveFocus()
    expect(await screen.findByRole('tooltip')).toHaveTextContent('New RFQ')
    await user.tab()
    await user.tab()
    await user.tab()
    expect(item('Quotations')).toHaveFocus()
    await waitFor(() => expect(screen.getByRole('tooltip')).toHaveTextContent(`Quotations: ${RESTRICTED}`))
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

  it('has the four sections, the guides and every role with its tags', async () => {
    const { user } = renderSidebar()
    const dialog = await open(user)
    expect(within(dialog).getAllByRole('heading', { level: 3 }).map(h => h.textContent)).toEqual([
      'Navigation Menu', 'Quick Commands Reference', 'Inquiry Process Guide', 'Roles & Permissions',
    ])
    expect(within(dialog).getAllByRole('heading', { level: 4 })).toHaveLength(4)
    expect(within(dialog).getAllByRole('listitem')).toHaveLength(6 + 5 + 3 + 3 + 6)

    for (const [role, name] of [['CS', 'Customer Service (CS)'], ['Sales', 'Sales'], ['Procurement', 'Procurement'], ['Finance', 'Finance'], ['Admin', 'Admin']] as [UserRole, string][]) {
      const card = within(dialog).getByText(name, { exact: true, selector: 'span' }).closest('.rounded-card')
      const tags = [...ROLE_PAGE_ACCESS[role], ...ROLE_QUICK_COMMANDS[role].map(c => `/${c.replace(/-/g, ' ')}`), ...ROLE_ACTIONS[role]]
      expect([...card!.querySelectorAll('.flex-wrap > span')].map(t => t.textContent)).toEqual(tags)
    }
  })
})

describe('Sign Out', () => {
  it('signs out from the expanded sidebar', async () => {
    const { user, onSignOut } = renderSidebar('Admin')
    await user.click(item('Sign Out'))
    expect(onSignOut).toHaveBeenCalledTimes(1)
  })

  it('signs out from the collapsed sidebar', async () => {
    const { user, onSignOut } = renderSidebar('Admin', true)
    await user.click(item('Sign Out'))
    expect(onSignOut).toHaveBeenCalledTimes(1)
  })
})
