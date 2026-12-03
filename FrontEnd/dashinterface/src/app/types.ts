import type { ContainerLine, Inquiry } from '../types'

// The rate check App keeps open (route /rate-check)
export type RateCheckContext = { inquiry: Inquiry; container?: ContainerLine; variant: 'procurement' | 'cs-sales' }
// App's toast helper (flash in App.tsx), handed to the action factories and the pages
export type Flash = (msg: string, action?: { label: string; onClick: () => void }, error?: boolean) => void
