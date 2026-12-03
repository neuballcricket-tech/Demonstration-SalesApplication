import { LogOut, User, Briefcase, Building2, Hash } from 'lucide-react'
import { useRole } from '../../RoleContext'
import { ROLE_LABELS } from '../../types'
import { Button } from '../ui'

const ROW = 'flex items-center gap-2.5 border-0 border-b border-line-soft px-4 py-3 last:border-b-0'
const ROW_ICON = 'shrink-0 text-fg-muted'
const ROW_LABEL = 'w-[110px] shrink-0 text-label font-semibold tracking-label text-fg-label uppercase'
const ROW_VALUE = 'text-control font-semibold text-fg'

interface ProfileProps {
  onLogout: () => void
}

export default function Profile({ onLogout }: ProfileProps) {
  const { activeEmployee, activeRole } = useRole()

  return (
    <div className="flex items-start justify-center pt-12">
      <div className="flex w-[380px] flex-col items-center rounded-card border border-line-soft bg-surface p-8">
        <div className="mb-3.5 flex size-16 items-center justify-center rounded-full bg-linear-135 from-primary to-primary-hover text-title font-extrabold text-white">
          {activeEmployee.name.split(' ').map(w => w[0]).join('').toUpperCase().slice(0, 2)}
        </div>
        <h2 className="m-0 mb-1.5 text-title font-extrabold text-fg">{activeEmployee.name}</h2>
        <span className="mb-6 inline-flex rounded-full border border-primary/20 bg-primary-subtle px-3 py-0.5 text-label font-bold tracking-label text-primary uppercase">{ROLE_LABELS[activeRole]}</span>

        <div className="mb-6 flex w-full flex-col overflow-hidden rounded-card border border-line-soft">
          <div className={ROW}>
            <Hash size={14} aria-hidden="true" className={ROW_ICON} />
            <span className={ROW_LABEL}>Employee ID</span>
            <span className={ROW_VALUE}>{activeEmployee.id}</span>
          </div>
          <div className={ROW}>
            <User size={14} aria-hidden="true" className={ROW_ICON} />
            <span className={ROW_LABEL}>Name</span>
            <span className={ROW_VALUE}>{activeEmployee.name}</span>
          </div>
          <div className={ROW}>
            <Briefcase size={14} aria-hidden="true" className={ROW_ICON} />
            <span className={ROW_LABEL}>Designation</span>
            <span className={ROW_VALUE}>{activeEmployee.role}</span>
          </div>
          <div className={ROW}>
            <Building2 size={14} aria-hidden="true" className={ROW_ICON} />
            <span className={ROW_LABEL}>Department</span>
            <span className={ROW_VALUE}>{ROLE_LABELS[activeRole]}</span>
          </div>
        </div>

        <Button className="border-danger-line px-6 text-danger hover:border-danger hover:bg-danger-bg" icon={<LogOut size={14} aria-hidden="true" />} onClick={onLogout}>
          Sign Out
        </Button>
      </div>
    </div>
  )
}
