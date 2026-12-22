import { ShieldOff } from 'lucide-react'
import { Button } from '../ui'

interface NoAccessProps {
  name: string
  onSignOut: () => void
}

/** Shown instead of the app to a signed-in user who holds no role yet (no feature at any level). */
export default function NoAccess({ name, onSignOut }: NoAccessProps) {
  return (
    <main className="flex h-screen items-center justify-center bg-canvas px-6">
      <section aria-labelledby="no-access-title" className="flex max-w-sm flex-col items-center gap-3 text-center">
        <ShieldOff size={32} className="text-fg-muted" aria-hidden="true" />
        <h1 id="no-access-title" className="text-body font-semibold text-fg">{name}</h1>
        <p className="text-control text-fg-muted">Your account has no access yet. Ask your administrator to give you a role.</p>
        <Button variant="primary" className="mt-2" onClick={onSignOut}>Sign out</Button>
      </section>
    </main>
  )
}
