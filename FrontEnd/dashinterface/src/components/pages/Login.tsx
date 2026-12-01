import { useState } from 'react'
import { cn } from '../../lib/cn'
import { Button, Field, Input } from '../ui'

interface TestUser {
  emp_id: number
  name: string
  desig: string
  dept: string
  password: string
}

const TEST_USERS: TestUser[] = [
  { emp_id: 5, name: 'procu-test',  desig: 'exec', dept: 'procurement',      password: 'proc-89z' },
  { emp_id: 6, name: 'fin-test',    desig: 'exec', dept: 'finance',          password: 'fin-1985' },
  { emp_id: 7, name: 'cs-test',     desig: 'exec', dept: 'customer-service', password: 'cs/sal-15g' },
  { emp_id: 8, name: 'sales-test',  desig: 'exec', dept: 'sales',           password: 'cs/sal-15g' },
  { emp_id: 9, name: 'IT-AD',       desig: '',     dept: 'IT',              password: 'it-ad-9x' },
]

const DEPT_LABELS: Record<string, string> = {
  procurement: 'Procurement',
  finance: 'Finance',
  'customer-service': 'Customer Service',
  sales: 'Sales',
  IT: 'IT Admin',
}

interface LoginProps {
  onLogin: (empId: number) => void
}

export default function Login({ onLogin }: LoginProps) {
  const [selectedUser, setSelectedUser] = useState<TestUser | null>(null)
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')

  const handleLogin = () => {
    if (!selectedUser) {
      setError('Please select a user')
      return
    }
    if (password !== selectedUser.password) {
      setError('Incorrect password')
      return
    }
    setError('')
    onLogin(selectedUser.emp_id)
  }

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') handleLogin()
  }

  return (
    <div className="flex h-screen items-center justify-center bg-primary-strong">
      <div className="w-[380px] rounded-card bg-surface px-8 pb-8 pt-9 shadow-popover">
        <div className="mb-1 text-center text-3xl font-extrabold tracking-tight">
          <span className="text-accent">CLS</span>
          <span className="text-primary-strong">ynergy</span>
        </div>
        <p className="m-0 mb-6 text-center text-control text-fg-muted">Select a test account to continue</p>

        <div className="mb-5 flex flex-col gap-1.5">
          {TEST_USERS.map(u => (
            <button
              key={u.emp_id}
              type="button"
              aria-pressed={selectedUser?.emp_id === u.emp_id}
              className={cn(
                'flex w-full items-center justify-between rounded-card border px-3.5 py-3 font-sans text-control transition-colors',
                selectedUser?.emp_id === u.emp_id
                  ? 'border-primary bg-primary-subtle'
                  : 'border-line-soft bg-transparent hover:border-line hover:bg-surface-hover focus-visible:border-primary',
              )}
              onClick={() => { setSelectedUser(u); setError(''); setPassword('') }}
            >
              <span className="text-control font-bold text-fg">{u.name}</span>
              <span className="text-label font-semibold uppercase tracking-label text-fg-muted">{DEPT_LABELS[u.dept] ?? u.dept}</span>
            </button>
          ))}
        </div>

        {selectedUser && (
          <div className="flex flex-col gap-2">
            <Field label="Password">
              {ids => (
                <Input
                  {...ids}
                  type="password"
                  controlSize="lg"
                  value={password}
                  onChange={e => { setPassword(e.target.value); setError('') }}
                  onKeyDown={handleKeyDown}
                  placeholder="Enter password"
                  autoFocus
                />
              )}
            </Field>
            <Button variant="primary" size="lg" className="mt-1 w-full" onClick={handleLogin}>
              Sign In
            </Button>
          </div>
        )}

        {error && <div className="mt-3 text-center text-control font-semibold text-danger" role="alert">{error}</div>}

        <p className="m-0 mt-3 text-center text-label text-fg-muted">
          Test branch - MS auth bypassed
        </p>
      </div>
    </div>
  )
}
