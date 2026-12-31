import { screen, waitFor } from '@testing-library/react'
import { useLocation } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { renderWithRouter } from '../../test/router'
import AuthCallback from './AuthCallback'

const api = vi.hoisted(() => ({ apiCompleteSso: vi.fn() }))
vi.mock('../../api', () => api)

afterEach(() => vi.clearAllMocks())

function Address() {
  const location = useLocation()
  return <p data-testid="address">{location.pathname + location.search}</p>
}

function renderCallback(route: string) {
  const onSignedIn = vi.fn()
  const onError = vi.fn()
  renderWithRouter(<><AuthCallback onSignedIn={onSignedIn} onError={onError} /><Address /></>, { route })
  return { onSignedIn, onError }
}

describe('AuthCallback', () => {
  it('AuthCallback exchanges code and clears it from the URL', async () => {
    api.apiCompleteSso.mockResolvedValue(undefined)
    const { onSignedIn, onError } = renderCallback('/auth/callback?code=one-time-code')
    await waitFor(() => expect(onSignedIn).toHaveBeenCalledTimes(1))
    expect(api.apiCompleteSso).toHaveBeenCalledWith('one-time-code')
    expect(api.apiCompleteSso).toHaveBeenCalledTimes(1)
    expect(screen.getByTestId('address')).toHaveTextContent(/^\/$/)
    expect(onError).not.toHaveBeenCalled()
  })

  it('AuthCallback routes error to login message', async () => {
    const { onSignedIn, onError } = renderCallback('/auth/callback?error=no_employee')
    await waitFor(() => expect(onError).toHaveBeenCalledWith('no_employee'))
    expect(api.apiCompleteSso).not.toHaveBeenCalled()
    expect(onSignedIn).not.toHaveBeenCalled()
    expect(screen.getByTestId('address')).toHaveTextContent(/^\/$/)
  })

  it('treats a failed code exchange, or no code at all, as a failed sign-in', async () => {
    api.apiCompleteSso.mockRejectedValue(Object.assign(new Error('expired'), { status: 401 }))
    const failed = renderCallback('/auth/callback?code=old')
    await waitFor(() => expect(failed.onError).toHaveBeenCalledWith('sso_failed'))
  })

  it('treats an address with neither a code nor an error as a stale sign-in', async () => {
    const { onError } = renderCallback('/auth/callback')
    await waitFor(() => expect(onError).toHaveBeenCalledWith('invalid_state'))
  })
})
