// ==================== HELPERS ====================
export function todayISO(): string {
  return new Date().toISOString().slice(0, 10)
}

export function isOverdue(date?: string): boolean {
  if (!date) return false
  return date < todayISO()
}

export function daysOverdue(date?: string): number {
  if (!date) return 0
  const today = new Date(todayISO()).getTime()
  const target = new Date(date).getTime()
  if (target >= today) return 0
  return Math.round((today - target) / 86400000)
}

export function isDueToday(date?: string): boolean {
  if (!date) return false
  return date === todayISO()
}

export function daysUntil(date?: string): number {
  if (!date) return Infinity
  const today = new Date(todayISO()).getTime()
  const target = new Date(date).getTime()
  return Math.round((target - today) / 86400000)
}

export function nowStamp(): string {
  const now = new Date()
  return `${now.toISOString().slice(0, 10)} ${now.toTimeString().slice(0, 5)}`
}
