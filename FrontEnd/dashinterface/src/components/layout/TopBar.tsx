import { Bell, Settings } from 'lucide-react'
import { ROLE_LABELS, type UserRole, type Employee } from '../../types'
import { cn } from '../../lib/cn'
import { Button, Tooltip } from '../ui'

interface TopBarProps {
  currentPageLabel: string
  activeEmployee: Employee
  activeRole: UserRole
  onNavigateProfile: () => void
}

// No transitions here for the reason given at NavButton in Sidebar. The default navy focus ring is invisible on the navy bar
const FOCUS_ON_DARK = 'focus-visible:ring-2 focus-visible:ring-accent-on-dark'

const ICON_BUTTON = cn('w-8 transition-none border-white/15 px-0 text-white/60 hover:border-white/25 hover:bg-white/10 hover:text-white focus-visible:border-accent-on-dark', FOCUS_ON_DARK)

function getInitials(name: string): string {
  return name.split(' ').map(w => w[0]).join('').toUpperCase().slice(0, 2)
}

export default function TopBar({ currentPageLabel, activeEmployee, activeRole, onNavigateProfile }: TopBarProps) {
  const today = new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })

  return (
    <header className="z-100 flex h-14 shrink-0 items-center bg-primary-strong print:hidden">
      <div className="flex items-center px-5.5 text-title font-extrabold">
        <span className="text-accent-on-dark">CLS</span>
        <span className="text-white">ynergy</span>
      </div>

      <div className="mx-3.5 h-5 w-px bg-white/20" />

      <span className="text-control font-medium text-white/60">{currentPageLabel}</span>

      <div className="ml-auto flex items-center gap-3 pr-5.5">
        <span className="text-control text-white/60">{today}</span>

        {/* Role badge: the bar is dark navy, so it uses the on-dark teal rather than the (navy) role colour */}
        <span className="inline-flex items-center rounded-full border border-accent-on-dark/25 bg-accent-on-dark/12 px-2.5 py-0.5 text-label font-bold uppercase tracking-label text-accent-on-dark">
          {ROLE_LABELS[activeRole]}
        </span>

        <Tooltip content="Notifications" placement="bottom">
          <Button variant="ghost" className={ICON_BUTTON} icon={<Bell size={14} aria-hidden="true" />} aria-label="Notifications" />
        </Tooltip>

        <Tooltip content="Settings" placement="bottom">
          <Button variant="ghost" className={ICON_BUTTON} icon={<Settings size={14} aria-hidden="true" />} aria-label="Settings" />
        </Tooltip>

        <Tooltip content="View profile" placement="bottom">
          <button
            type="button"
            className={cn('flex items-center gap-2 rounded-control border-none bg-transparent py-1 pl-1 pr-2.5 text-left font-sans text-control leading-normal hover:bg-white/10', FOCUS_ON_DARK)}
            onClick={onNavigateProfile}
          >
            <span
              aria-hidden="true"
              className="flex size-7 items-center justify-center rounded-full bg-linear-135 from-accent-on-dark to-accent-on-dark/80 text-label font-bold text-primary"
            >
              {getInitials(activeEmployee.name)}
            </span>
            <span className="flex flex-col">
              <span className="font-semibold text-white">{activeEmployee.name}</span>
              <span className="text-label text-white/60">{activeEmployee.role}</span>
            </span>
          </button>
        </Tooltip>
      </div>
    </header>
  )
}
