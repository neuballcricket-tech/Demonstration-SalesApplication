import { SearchX } from 'lucide-react'
import { ButtonLink, EmptyState, ErrorState } from '../components/ui'
import { pagePath } from '../types'

// Shown in place of a page whose file could not be fetched (see lazyPage in pages.ts)
export function PageLoadError() {
  return <ErrorState message="This page could not be loaded. Check your connection, then retry." onRetry={() => window.location.reload()} />
}

export function PageNotFound() {
  return (
    <EmptyState
      icon={<SearchX size={24} />}
      title="Page not found"
      description="There is no page at this address."
      action={<ButtonLink to={pagePath('workspace')} variant="primary">Go to Workspace</ButtonLink>}
    />
  )
}

export function NoRateCheck() {
  return (
    <EmptyState
      title="No rate check is open"
      description="A rate check opens from a work item in the Workspace. This one is closed, or its inquiry has moved on."
      action={<ButtonLink to={pagePath('workspace')} variant="primary">Go to Workspace</ButtonLink>}
    />
  )
}
