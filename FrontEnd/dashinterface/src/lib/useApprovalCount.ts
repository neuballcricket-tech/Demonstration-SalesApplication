import { useEffect, useState } from 'react'
import { APPROVALS_CHANGED, apiApprovalInbox } from '../api/approvals'
import { DECIDE_QUOTES, allows, type Features } from './access'

const REFRESH_MS = 60_000

/** How many approvals wait for this user's decision: 0 for those who decide none. Refreshes each minute and after a change. */
export function useApprovalCount(features: Features): number {
  const [count, setCount] = useState(0)
  const decides = allows(features, DECIDE_QUOTES)

  useEffect(() => {
    if (!decides) return
    let live = true
    // A failed refresh keeps the last count: the menu badge is a hint, the Approvals page is the record
    const load = () => apiApprovalInbox().then(rows => { if (live) setCount(rows.length) }, () => {})
    load()
    const timer = setInterval(load, REFRESH_MS)
    window.addEventListener(APPROVALS_CHANGED, load)
    return () => {
      live = false
      clearInterval(timer)
      window.removeEventListener(APPROVALS_CHANGED, load)
    }
  }, [decides])

  return decides ? count : 0
}
