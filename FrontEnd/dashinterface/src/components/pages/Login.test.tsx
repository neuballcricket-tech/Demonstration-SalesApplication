import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import Login from './Login'

const ACCOUNTS = [
  { name: 'procu-test', dept: 'Procurement', password: 'proc-89z', empId: 5 },
  { name: 'fin-test', dept: 'Finance', password: 'fin-1985', empId: 6 },
  { name: 'cs-test', dept: 'Customer Service', password: 'cs/sal-15g', empId: 7 },
  { name: 'sales-test', dept: 'Sales', password: 'cs/sal-15g', empId: 8 },
  { name: 'IT-AD', dept: 'IT Admin', password: 'it-ad-9x', empId: 9 },
]

function renderLogin() {
  const onLogin = vi.fn()
  render(<Login onLogin={onLogin} />)
  return { user: userEvent.setup({ delay: null }), onLogin }
}

const account = (name: string) => screen.getByRole('button', { name: new RegExp(`^${name}`) })

describe('Login', () => {
  it('lists the five test accounts with their departments and no password field until one is picked', () => {
    renderLogin()
    expect(screen.getAllByRole('button').map(b => b.textContent)).toEqual(ACCOUNTS.map(a => `${a.name}${a.dept}`))
    expect(screen.queryByLabelText('Password')).not.toBeInTheDocument()
  })

  it.each(ACCOUNTS)('signs in $name with its password and reports its employee id', async ({ name, password, empId }) => {
    const { user, onLogin } = renderLogin()
    await user.click(account(name))
    expect(account(name)).toHaveAttribute('aria-pressed', 'true')

    const field = screen.getByLabelText('Password')
    expect(field).toHaveFocus()
    expect(field).toHaveAttribute('type', 'password')
    await user.type(field, password)
    await user.click(screen.getByRole('button', { name: 'Sign In' }))

    expect(onLogin).toHaveBeenCalledTimes(1)
    expect(onLogin).toHaveBeenCalledWith(empId)
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('shows the alert for a wrong password and clears it when typing again', async () => {
    const { user, onLogin } = renderLogin()
    await user.click(account('fin-test'))
    await user.type(screen.getByLabelText('Password'), 'nope{Enter}')

    expect(screen.getByRole('alert')).toHaveTextContent('Incorrect password')
    expect(onLogin).not.toHaveBeenCalled()

    await user.type(screen.getByLabelText('Password'), 'x')
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('does not accept another account\'s password', async () => {
    const { user, onLogin } = renderLogin()
    await user.click(account('procu-test'))
    await user.type(screen.getByLabelText('Password'), 'fin-1985')
    await user.click(screen.getByRole('button', { name: 'Sign In' }))

    expect(screen.getByRole('alert')).toHaveTextContent('Incorrect password')
    expect(onLogin).not.toHaveBeenCalled()
  })

  it('switching account clears the typed password and any error', async () => {
    const { user } = renderLogin()
    await user.click(account('procu-test'))
    await user.type(screen.getByLabelText('Password'), 'bad{Enter}')
    expect(screen.getByRole('alert')).toBeInTheDocument()

    await user.click(account('sales-test'))
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(screen.getByLabelText('Password')).toHaveValue('')
    expect(account('procu-test')).toHaveAttribute('aria-pressed', 'false')
    expect(account('sales-test')).toHaveAttribute('aria-pressed', 'true')
  })

  it('works from the keyboard: Tab to an account, Space selects it, type the password, Enter signs in', async () => {
    const { user, onLogin } = renderLogin()
    await user.tab()
    expect(account('procu-test')).toHaveFocus()
    await user.tab()
    await user.tab()
    expect(account('cs-test')).toHaveFocus()
    await user.keyboard(' ')
    expect(account('cs-test')).toHaveAttribute('aria-pressed', 'true')

    expect(screen.getByLabelText('Password')).toHaveFocus()
    await user.keyboard('cs/sal-15g{Enter}')
    expect(onLogin).toHaveBeenCalledExactlyOnceWith(7)
  })

  it('Enter on an account button selects it without signing in', async () => {
    const { user, onLogin } = renderLogin()
    account('IT-AD').focus()
    await user.keyboard('{Enter}')
    expect(account('IT-AD')).toHaveAttribute('aria-pressed', 'true')
    expect(onLogin).not.toHaveBeenCalled()
  })
})
