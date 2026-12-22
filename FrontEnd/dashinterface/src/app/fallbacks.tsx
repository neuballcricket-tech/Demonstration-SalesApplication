import { useEffect, useRef } from 'react'
import { Navigate } from 'react-router'
import { SearchX } from 'lucide-react'
import { ButtonLink, EmptyState, ErrorState } from '../components/ui'
import { PAGE_LABELS, pagePath, type PageId } from '../types'
import type { Flash } from './types'

// In place of a page the user may not open (an old link, a typed address): back to the dashboard, saying why, once
export function AccessRefused({ page, flash }: { page: PageId; flash: Flash }) {
  const said = useRef(false)
  useEffect(() => {
    if (said.current) return
    said.current = true
    flash(`You don't have access to ${PAGE_LABELS[page]}.`)
  }, [page, flash])
  return <Navigate to={pagePath('dashboard')} replace />
}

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
