import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import TopBar from './TopBar'

function renderTopBar() {
  const onNavigateProfile = vi.fn()
  render(
    <TopBar
      currentPageLabel="Rate List"
      activeEmployee={{ id: 8, name: 'Sam Perera', role: 'Executive' }}
      activeRole="Sales"
      onNavigateProfile={onNavigateProfile}
    />,
  )
  return { user: userEvent.setup(), onNavigateProfile }
}

const profile = () => screen.getByRole('button', { name: /^Sam Perera/ })

describe('TopBar', () => {
  it('shows the page, the role and the employee with initials', () => {
    renderTopBar()
    expect(screen.getByText('Rate List')).toBeInTheDocument()
    expect(screen.getByText('Sales Executive')).toBeInTheDocument()
    expect(profile()).toHaveTextContent('SPSam PereraExecutive')
  })

  it('Tab reaches Notifications, Settings and the profile chip; Enter and Space open the profile', async () => {
    const { user, onNavigateProfile } = renderTopBar()
    await user.tab()
    expect(screen.getByRole('button', { name: 'Notifications' })).toHaveFocus()
    expect(await screen.findByRole('tooltip')).toHaveTextContent('Notifications')
    await user.tab()
    expect(screen.getByRole('button', { name: 'Settings' })).toHaveFocus()
    await user.tab()
    expect(profile()).toHaveFocus()
    expect(profile()).toHaveAccessibleDescription('View profile')
    await user.keyboard('{Enter}')
    await user.keyboard(' ')
    await user.click(profile())
    expect(onNavigateProfile).toHaveBeenCalledTimes(3)
  })

  it('Notifications and Settings do nothing', async () => {
    const { user, onNavigateProfile } = renderTopBar()
    await user.click(screen.getByRole('button', { name: 'Notifications' }))
    await user.click(screen.getByRole('button', { name: 'Settings' }))
    expect(onNavigateProfile).not.toHaveBeenCalled()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })
})
