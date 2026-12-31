import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import Login from './Login'
import { loginErrorMessage } from './loginMessages'

const api = vi.hoisted(() => ({
  apiAuthOptions: vi.fn(),
  apiStartSso: vi.fn(async () => {}),
}))
vi.mock('../../api', () => api)

afterEach(() => vi.clearAllMocks())

const ACCOUNTS = [
  { name: 'procu-test', dept: 'Procurement', empId: 5 },
  { name: 'fin-test', dept: 'Finance', empId: 6 },
  { name: 'cs-test', dept: 'Customer Service', empId: 7 },
  { name: 'sales-test', dept: 'Sales', empId: 8 },
  { name: 'IT-AD', dept: 'IT Admin', empId: 9 },
]

function renderLogin(options: { sso: boolean; dev_login: boolean } | Error, message?: string) {
  if (options instanceof Error) api.apiAuthOptions.mockRejectedValue(options)
  else api.apiAuthOptions.mockResolvedValue(options)
  const onDevLogin = vi.fn(async () => {})
  render(<Login onDevLogin={onDevLogin} message={message} />)
  return { user: userEvent.setup({ delay: null }), onDevLogin }
}

describe('Login', () => {
  it('Login shows Microsoft button when sso', async () => {
    const { user } = renderLogin({ sso: true, dev_login: false })
    await user.click(await screen.findByRole('button', { name: 'Sign in with Microsoft' }))
    expect(api.apiStartSso).toHaveBeenCalledTimes(1)
  })

  it('Login hides test users unless dev_login', async () => {
    renderLogin({ sso: true, dev_login: false })
    await screen.findByRole('button', { name: 'Sign in with Microsoft' })
    expect(screen.queryByRole('button', { name: /^cs-test/ })).not.toBeInTheDocument()
    expect(screen.queryByLabelText('Password')).not.toBeInTheDocument()
  })

  it('lists the test accounts when dev_login, and one click signs in without a password', async () => {
    const { user, onDevLogin } = renderLogin({ sso: false, dev_login: true })
    for (const { name, dept } of ACCOUNTS) {
      expect(await screen.findByRole('button', { name: `${name}${dept}` })).toBeInTheDocument()
    }
    expect(screen.queryByRole('button', { name: 'Sign in with Microsoft' })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /^cs-test/ }))
    expect(onDevLogin).toHaveBeenCalledWith(7)
    expect(screen.queryByLabelText('Password')).not.toBeInTheDocument()
  })

  it.each([
    ['sso_cancelled', 'Sign-in was cancelled.'],
    ['no_employee', "Your Microsoft account isn't set up in FreightOS yet. Ask your administrator."],
    ['account_disabled', 'Your FreightOS access is turned off. Ask your administrator.'],
    ['idp_unavailable', "Sign-in didn't work. Try again."],
    ['anything-else', "Sign-in didn't work. Try again."],
  ])('Login shows message for each error code: %s', async (code, text) => {
    expect(loginErrorMessage(code)).toBe(text)
    renderLogin({ sso: true, dev_login: false }, loginErrorMessage(code))
    expect(await screen.findByRole('alert')).toHaveTextContent(text)
  })

  it('says so when the server offers no way to sign in', async () => {
    renderLogin({ sso: false, dev_login: false })
    expect(await screen.findByRole('alert')).toHaveTextContent("Sign-in isn't set up on this server. Ask your administrator.")
  })

  it('offers a retry when the server cannot be reached', async () => {
    const { user } = renderLogin(new Error('down'))
    expect(await screen.findByRole('alert')).toHaveTextContent("Can't reach the server.")
    api.apiAuthOptions.mockResolvedValue({ sso: true, dev_login: false })
    await user.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByRole('button', { name: 'Sign in with Microsoft' })).toBeInTheDocument()
  })
})
