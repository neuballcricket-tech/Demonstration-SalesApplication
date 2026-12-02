import { ChevronDown } from 'lucide-react'
import { Button, Tooltip } from '../../ui'
import { cn } from '../../../lib/cn'
import type { StepDef } from './steps'
import type { WorkspaceRenderContext } from './context'

// Bottom bar: the workflow step navigation for the active role (collapsible).
export function renderStepRibbon(ctx: WorkspaceRenderContext) {
  const {
    setActiveStep, roleSteps, stepCounts, groupHasItems, effectiveStep, roleColor, stepRibbonOpen, setStepRibbonOpen,
  } = ctx
  return (
      <nav aria-label="Workflow steps" className="sticky inset-x-0 bottom-0 z-10 overflow-hidden border-t border-line-soft bg-surface">
        {/* Collapse / expand toggle bar */}
        <div className={cn('flex h-8 items-center justify-between px-3.5', stepRibbonOpen && 'border-b border-line-soft')}>
          <span className="text-label font-bold tracking-label text-fg-muted uppercase">
            {stepRibbonOpen ? 'Steps' : (() => {
              const active = roleSteps.find(s => s.key === effectiveStep)
              return active ? `Step ${active.stepNumber} - ${active.label}` : 'Steps'
            })()}
          </span>
          <Tooltip content={stepRibbonOpen ? 'Collapse steps' : 'Expand steps'} placement="left">
            <Button variant="ghost" size="sm" className="w-7 px-0 text-fg-muted" aria-label={stepRibbonOpen ? 'Collapse steps' : 'Expand steps'}
              aria-expanded={stepRibbonOpen} onClick={() => setStepRibbonOpen(o => !o)}
              icon={<ChevronDown size={14} aria-hidden="true" className={cn('transition-transform duration-200', !stepRibbonOpen && 'rotate-180')} />} />
          </Tooltip>
        </div>
        {stepRibbonOpen && <div className="flex items-center overflow-x-auto px-3.5 py-2.5">
        {(() => {
          // Group consecutive steps that share a group tag
          const chunks: (StepDef | StepDef[])[] = []
          let ci = 0
          while (ci < roleSteps.length) {
            const s = roleSteps[ci]
            if (s.group) {
              const grp: StepDef[] = [s]
              while (ci + 1 < roleSteps.length && roleSteps[ci + 1].group === s.group) {
                grp.push(roleSteps[++ci])
              }
              chunks.push(grp)
            } else {
              chunks.push(s)
            }
            ci++
          }

          // Colours derive from the role's colour at runtime (ROLE_COLORS), so they stay inline.
          const renderStepBtn = (step: StepDef, compact?: boolean) => {
            const count = stepCounts[step.key] ?? 0
            const isActive = effectiveStep === step.key
            const isGroupAvailable = step.group ? (groupHasItems[step.group] ?? false) : false
            const isEmpty = count === 0 && !isGroupAvailable
            const isGreyedOut = false
            // Grey number and label: greyed out, or an empty step that isn't the active one
            const muted = isGreyedOut || (!isActive && isEmpty)
            return (
              <button
                type="button"
                key={step.key}
                aria-current={isActive ? 'step' : undefined}
                disabled={isGreyedOut}
                onClick={() => { if (!isGreyedOut) setActiveStep(step.key) }}
                className={cn(
                  'relative flex shrink-0 items-center border-none text-label transition-colors',
                  compact ? 'flex-row gap-1.5 rounded-control px-2.5 py-0.5' : 'min-w-20 flex-col gap-1 rounded-card px-3.5 py-1.5',
                  isGreyedOut && 'pointer-events-none opacity-35',
                )}
                style={{ background: isActive && !isGreyedOut ? roleColor + '12' : 'transparent' }}
              >
                <span
                  className={cn('flex shrink-0 items-center justify-center rounded-full text-label font-bold transition-colors', compact ? 'size-[18px]' : 'size-[26px]',
                    muted ? 'bg-disabled text-fg-muted' : isActive && 'text-white')}
                  style={muted ? undefined : { background: isActive ? roleColor : roleColor + '18', color: isActive ? undefined : roleColor }}
                >
                  {step.stepNumber}
                </span>
                <span
                  className={cn('text-label whitespace-nowrap transition-colors', isActive && !isGreyedOut ? 'font-bold' : 'font-semibold',
                    muted ? 'text-fg-muted' : !isActive && 'text-fg-label')}
                  style={!muted && isActive ? { color: roleColor } : undefined}
                >
                  {step.label}
                </span>
                {count > 0 && (
                  <span
                    className={cn(
                      'flex items-center justify-center rounded-full px-[3px] text-label leading-none font-bold text-white',
                      compact ? 'ml-auto h-4 min-w-4' : 'absolute top-0.5 right-1.5 h-[18px] min-w-[18px]',
                      !isActive && 'bg-danger',
                    )}
                    style={isActive ? { background: roleColor } : undefined}
                  >
                    {count}
                  </span>
                )}
              </button>
            )
          }

          return chunks.map((chunk, idx) => {
            if (Array.isArray(chunk)) {
              return (
                <div key={`grp-${idx}`} className="flex shrink-0 items-center">
                  <div className="my-0.5 w-[3px] self-stretch rounded-full" style={{ background: `${roleColor}30` }} />
                  <div className="flex flex-col gap-px">
                    {chunk.map(s => renderStepBtn(s, true))}
                  </div>
                </div>
              )
            }
            return renderStepBtn(chunk as StepDef)
          })
        })()}
      </div>}
      </nav>
  )
}
