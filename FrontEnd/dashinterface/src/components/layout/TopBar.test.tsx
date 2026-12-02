import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useLocation } from 'react-router'
import { describe, expect, it } from 'vitest'
import { renderWithRouter } from '../../test/router'
import TopBar from './TopBar'

function Address() {
  return <output aria-label="Address">{useLocation().pathname}</output>
}

function renderTopBar() {
  renderWithRouter(
    <>
      <TopBar
        currentPageLabel="Rate List"
        activeEmployee={{ id: 8, name: 'Sam Perera', role: 'Executive' }}
        activeRole="Sales"
      />
      <Address />
    </>,
    { route: '/rate-list' },
  )
  return { user: userEvent.setup() }
}

const profile = () => screen.getByRole('link', { name: /^Sam Perera/ })
const address = () => screen.getByRole('status', { name: 'Address' })

describe('TopBar', () => {
  it('shows the page, the role and the employee with initials', () => {
    renderTopBar()
    expect(screen.getByText('Rate List')).toBeInTheDocument()
    expect(screen.getByText('Sales Executive')).toBeInTheDocument()
    expect(profile()).toHaveTextContent('SPSam PereraExecutive')
  })

  it('Tab reaches Notifications, Settings and the profile chip, a link that Enter opens', async () => {
    const { user } = renderTopBar()
    await user.tab()
    expect(screen.getByRole('button', { name: 'Notifications' })).toHaveFocus()
    expect(await screen.findByRole('tooltip')).toHaveTextContent('Notifications')
    await user.tab()
    expect(screen.getByRole('button', { name: 'Settings' })).toHaveFocus()
    await user.tab()
    expect(profile()).toHaveFocus()
    expect(profile()).toHaveAccessibleDescription('View profile')
    expect(profile()).toHaveAttribute('href', '/profile')
    await user.keyboard('{Enter}')
    expect(address()).toHaveTextContent('/profile')
  })

  it('a mouse click on the profile chip opens the profile', async () => {
    const { user } = renderTopBar()
    await user.click(profile())
    expect(address()).toHaveTextContent('/profile')
  })

  it('Notifications and Settings do nothing', async () => {
    const { user } = renderTopBar()
    await user.click(screen.getByRole('button', { name: 'Notifications' }))
    await user.click(screen.getByRole('button', { name: 'Settings' }))
    expect(address()).toHaveTextContent('/rate-list')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })
})
