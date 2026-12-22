import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { RoleContext } from '../../RoleContext'
import Profile from './Profile'

describe('Profile', () => {
  it('shows the employee details, and Sign Out logs out from the keyboard', async () => {
    const onLogout = vi.fn()
    const user = userEvent.setup()
    render(
      <RoleContext.Provider
        value={{
          activeEmployee: { id: 8, name: 'Sam Perera', role: 'Executive' },
          activeRole: 'Sales',
          hasPermission: () => true,
          canAccessPage: () => true,
          features: {},
          can: () => true,
        }}
      >
        <Profile onLogout={onLogout} />
      </RoleContext.Provider>,
    )
    expect(screen.getByRole('heading', { name: 'Sam Perera' })).toBeInTheDocument()
    const value = (label: string) => screen.getByText(label).nextElementSibling
    expect(value('Employee ID')).toHaveTextContent('8')
    expect(value('Name')).toHaveTextContent('Sam Perera')
    expect(value('Designation')).toHaveTextContent('Executive')
    expect(value('Department')).toHaveTextContent('Sales Executive')

    await user.tab()
    expect(screen.getByRole('button', { name: 'Sign Out' })).toHaveFocus()
    await user.keyboard('{Enter}')
    expect(onLogout).toHaveBeenCalledTimes(1)
  })
})
