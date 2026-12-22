import { useEffect, useRef } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { apiCompleteSso } from '../../api'
import { LoadingState } from '../ui'

interface AuthCallbackProps {
  /** The session is open (access token in memory, refresh cookie set). */
  onSignedIn: () => void
  /** Sign-in failed; the code is one of the backend's callback errors, or sso_failed / invalid_state. */
  onError: (code: string) => void
}

/** Where Microsoft sign-in comes back to: /auth/callback?code=… or ?error=… */
export default function AuthCallback({ onSignedIn, onError }: AuthCallbackProps) {
  const [params] = useSearchParams()
  const navigate = useNavigate()
  // The code works once: StrictMode's second effect run must not send it again
  const started = useRef(false)

  useEffect(() => {
    if (started.current) return
    started.current = true
    const code = params.get('code')
    const error = params.get('error')
    navigate('/', { replace: true })   // drop the code from the address bar and history
    if (error || !code) {
      onError(error ?? 'invalid_state')
      return
    }
    apiCompleteSso(code).then(onSignedIn, () => onError('sso_failed'))
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="flex h-screen items-center justify-center">
      <LoadingState label="Signing you in…" />
    </div>
  )
}
