import { useCallback, useEffect, useState } from 'react'
import { apiAuthOptions, apiStartSso, type AuthOptions } from '../../api'
import { cn } from '../../lib/cn'
import { Button } from '../ui'
import { SIGN_IN_FAILED } from './loginMessages'

interface TestUser {
  emp_id: number
  name: string
  dept: string
}

/** Dev login only (the server offers it with AUTH_MODE=dev-bypass): each signs in as a backend test employee. */
const TEST_USERS: TestUser[] = [
  { emp_id: 5, name: 'procu-test', dept: 'procurement' },
  { emp_id: 6, name: 'fin-test',   dept: 'finance' },
  { emp_id: 7, name: 'cs-test',    dept: 'customer-service' },
  { emp_id: 8, name: 'sales-test', dept: 'sales' },
  { emp_id: 9, name: 'IT-AD',      dept: 'IT' },
]

const DEPT_LABELS: Record<string, string> = {
  procurement: 'Procurement',
  finance: 'Finance',
  'customer-service': 'Customer Service',
  sales: 'Sales',
  IT: 'IT Admin',
}

function MicrosoftLogo() {
  return (
    <svg aria-hidden="true" width="16" height="16" viewBox="0 0 21 21">
      <rect x="1" y="1" width="9" height="9" fill="#f25022" />
      <rect x="11" y="1" width="9" height="9" fill="#7fba00" />
      <rect x="1" y="11" width="9" height="9" fill="#00a4ef" />
      <rect x="11" y="11" width="9" height="9" fill="#ffb900" />
    </svg>
  )
}

interface LoginProps {
  /** A test account was picked (dev login only). */
  onDevLogin: (empId: number) => void | Promise<void>
  /** Why the user is here, e.g. a failed Microsoft sign-in or an ended session. */
  message?: string | null
}

export default function Login({ onDevLogin, message }: LoginProps) {
  const [options, setOptions] = useState<AuthOptions | null>(null)
  const [unreachable, setUnreachable] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState<'sso' | number | null>(null)

  const fetchOptions = useCallback(() => apiAuthOptions().then(
    found => { setOptions(found); setUnreachable(false) },
    () => setUnreachable(true),
  ), [])
  useEffect(() => { void fetchOptions() }, [fetchOptions])
  const retry = () => {
    setUnreachable(false)
    void fetchOptions()
  }

  const startSso = () => {
    setError('')
    setBusy('sso')
    apiStartSso().catch(() => { setError(SIGN_IN_FAILED); setBusy(null) })
  }

  const devLogin = async (empId: number) => {
    setError('')
    setBusy(empId)
    try {
      await onDevLogin(empId)
    } finally {
      setBusy(null)
    }
  }

  const alert = error || message || (unreachable ? "Can't reach the server. Check your connection and try again." : '')
    || (options && !options.sso && !options.dev_login ? "Sign-in isn't set up on this server. Ask your administrator." : '')

  return (
    <div className="flex h-screen items-center justify-center bg-primary-strong">
      <div className="w-[380px] rounded-card bg-surface px-8 pt-9 pb-8 shadow-popover">
        <div className="mb-1 text-center text-3xl font-extrabold tracking-tight">
          <span className="text-accent">CLS</span>
          <span className="text-primary-strong">ynergy</span>
        </div>
        <p className="m-0 mb-6 text-center text-control text-fg-muted">Sign in to continue</p>

        {!options && !unreachable && <p className="m-0 text-center text-control text-fg-muted" role="status">Loading…</p>}

        {options?.sso && (
          <Button
            variant="primary" size="lg" className="w-full" icon={<MicrosoftLogo />}
            onClick={startSso} isPending={busy === 'sso'} disabled={busy !== null}
          >
            Sign in with Microsoft
          </Button>
        )}

        {options?.dev_login && (
          <>
            <p className={cn('m-0 mb-2 text-label font-semibold tracking-label text-fg-muted uppercase', options.sso && 'mt-6')}>
              Test accounts · development only
            </p>
            <div className="flex flex-col gap-1.5">
              {TEST_USERS.map(u => (
                <button
                  key={u.emp_id}
                  type="button"
                  disabled={busy !== null}
                  aria-busy={busy === u.emp_id}
                  className={cn(
                    'flex w-full items-center justify-between rounded-card border px-3.5 py-3 font-sans text-control transition-colors disabled:opacity-60',
                    busy === u.emp_id
                      ? 'border-primary bg-primary-subtle'
                      : 'border-line-soft bg-transparent hover:border-line hover:bg-surface-hover focus-visible:border-primary',
                  )}
                  onClick={() => { void devLogin(u.emp_id) }}
                >
                  <span className="text-control font-bold text-fg">{u.name}</span>
                  <span className="text-label font-semibold tracking-label text-fg-muted uppercase">{DEPT_LABELS[u.dept] ?? u.dept}</span>
                </button>
              ))}
            </div>
          </>
        )}

        {alert && <div className="mt-3 text-center text-control font-semibold text-danger" role="alert">{alert}</div>}
        {unreachable && (
          <Button variant="secondary" className="mt-3 w-full" onClick={retry}>Try again</Button>
        )}
      </div>
    </div>
  )
}
