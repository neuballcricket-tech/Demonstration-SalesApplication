import { TrendingUp, TrendingDown, Minus } from 'lucide-react'
import type { KPIItem } from '../../types'
import { cn } from '../../lib/cn'
import { CHART_SERIES, COLOR } from '../ui/tokens'

// Colour of the 2px bar across the top of the card
const BAR_COLORS: Record<string, string> = {
  accent: COLOR.primary,
  success: COLOR.success,
  warning: COLOR.warning,
  danger: COLOR.danger,
  purple: CHART_SERIES[2],
}

const TREND_CLASS: Record<KPIItem['trend'], string> = {
  up: 'text-success',
  down: 'text-danger',
  neutral: 'text-fg-muted',
}

export default function KPICard({ label, value, change, trend, color, sub }: KPIItem) {
  return (
    <div className="relative h-full overflow-hidden rounded-card border border-line-soft bg-surface px-4 pt-5 pb-4 transition hover:-translate-y-px hover:border-line">
      <div aria-hidden="true" className="absolute inset-x-0 top-0 h-0.5" style={{ background: BAR_COLORS[color] }} />
      <div className="mb-2 text-label font-semibold tracking-label text-fg-label uppercase">{label}</div>
      <div className="mb-2 text-2xl leading-none font-extrabold tracking-tight text-fg">{value}</div>
      <div className={cn('flex items-center gap-1 text-label font-semibold', TREND_CLASS[trend])}>
        {trend === 'up' && <TrendingUp size={12} aria-hidden="true" />}
        {trend === 'down' && <TrendingDown size={12} aria-hidden="true" />}
        {trend === 'neutral' && <Minus size={12} aria-hidden="true" />}
        <span>{change}</span>
        {trend !== 'neutral' && <span className="font-normal text-fg-muted">vs prev</span>}
      </div>
      {sub && <div className="mt-1 text-label text-fg-muted">{sub}</div>}
    </div>
  )
}
