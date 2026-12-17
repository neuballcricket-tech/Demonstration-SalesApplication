import { Fragment, useEffect, useId, useMemo, useRef, useState, type FocusEvent, type KeyboardEvent } from 'react'
import type { ReviewVerdict, UploadFlag, UploadReviewRow } from '../../../api'
import { cn } from '../../../lib/cn'
import PortCombobox from '../../shared/PortCombobox'
import { Button } from '../../ui'
import {
  approveBlockedReason, bySameRoute, changeText, differences, isCurrencyChange, isIssue, isSaved, issueText, keptInstead, leftOutReason, LINE_STYLE, lineCell,
  lineState, lineToCheckIds, lineUndoIds, rateDates, MARK_STYLE, money, placeName, sameRouteBand, sameRouteGroups, sameRouteIssue, type RouteLine, type Shared,
} from './reviewModel'

const TH = 'border-0 border-b border-line bg-canvas px-3 py-2 text-left text-label font-semibold tracking-label text-fg-label uppercase'
const NOTHING_LEFT = 'Nothing on this line is left to check'
// A wide sheet scrolls sideways instead of squeezing its columns; the route stays on the left and the line's ✓ / ✗ on the right
const STICK_LEFT = 'sticky left-0 z-[1] shadow-[inset_-1px_0_0_var(--color-line-soft)]'
const STICK_RIGHT = 'sticky right-0 z-[1] shadow-[inset_1px_0_0_var(--color-line-soft)]'
const columnName = (c: string) => c === '?' ? 'Unknown' : c

type End = 'origin' | 'destination'
const prices = (line: RouteLine) => Object.values(line.cells).flat()
const isOut = (r: UploadReviewRow) => r.review_state === 'rejected' || r.review_state === 'left_out'
const routeName = (line: RouteLine) =>
  `${placeName(line.originText, line.origin)} to ${placeName(line.destinationText, line.destination)}${line.via ? `, via ${line.via}` : ''}`

/** The accessible name of a price: route, container, price, and whether it is out. */
function priceLabel(r: UploadReviewRow, line: RouteLine, container: string) {
  const value = r.rate == null ? (r.rate_raw ?? '-') : money(r.rate)
  const state = r.review_state === 'rejected' ? ' (rejected)' : r.review_state === 'left_out' ? ' (left out)' : isSaved(r) ? ' (in the Rate List)' : ''
  return `${placeName(line.originText, line.origin)} to ${placeName(line.destinationText, line.destination)}, ${container}: ${value}${state}`
}

/** A small ✓ or ✗. Blocked: stays focusable, does nothing, and says why (tooltip and accessible description). */
function Mark({ kind, label, pressed, blockedReason, busy, tabbable, onPress }: {
  kind: 'approve' | 'reject'; label: string; pressed?: boolean; blockedReason?: string | null; busy: boolean; tabbable: boolean; onPress: () => void
}) {
  const whyId = useId()
  const off = !!blockedReason || busy
  const tone = kind === 'approve'
    ? (pressed ? 'border-success bg-success text-white' : 'border-success-line bg-surface text-success hover:bg-success-bg')
    : (pressed ? 'border-danger bg-danger text-white' : 'border-danger-line bg-surface text-danger hover:bg-danger-bg')
  return <>
    <button type="button" aria-label={label} aria-pressed={pressed} aria-disabled={off || undefined} tabIndex={tabbable ? undefined : -1}
      aria-describedby={blockedReason ? whyId : undefined} title={blockedReason ?? undefined}
      onClick={e => { e.stopPropagation(); if (!off) onPress() }}
      className={cn('inline-flex size-6 shrink-0 items-center justify-center rounded-control border text-label font-bold transition-colors',
        tone, off && 'cursor-not-allowed opacity-40 hover:bg-surface')}>
      <span aria-hidden="true">{kind === 'approve' ? '✓' : '✗'}</span>
    </button>
    {blockedReason && <span id={whyId} className="sr-only">{blockedReason}</span>}
  </>
}

/** Takes back the reviewer's ✓ or ✗: a rate in the Rate List comes out of it. Busy: stays focusable, does nothing. */
function Undo({ label, busy, tabbable, onPress }: { label: string; busy: boolean; tabbable: boolean; onPress: () => void }) {
  return (
    <button type="button" aria-label={label} aria-disabled={busy || undefined} tabIndex={tabbable ? undefined : -1}
      onClick={e => { e.stopPropagation(); if (!busy) onPress() }}
      className={cn('rounded-control px-1 text-label font-semibold text-primary underline-offset-2 transition-colors hover:underline',
        busy && 'cursor-not-allowed opacity-40 hover:no-underline')}>
      Undo
    </button>
  )
}

/** The bracketed dates of the previous rate stay on one line, so a narrow column never splits "(1–31 Aug)". */
function ChangeWords({ text }: { text: string }) {
  const i = text.indexOf(' (')
  if (i < 0 || !text.endsWith(')')) return text
  return <>{text.slice(0, i)} <span className="whitespace-nowrap">{text.slice(i + 1)}</span></>
}

function Price({ r, line, group, container, shared, disabled, busy, tabbable, asked, onOpen, onVerdict }: {
  r: UploadReviewRow; line: RouteLine; group?: RouteLine[]; container: string; shared: Shared; disabled: boolean; busy: boolean; tabbable: boolean; asked: Set<string>
  onOpen: (r: UploadReviewRow) => void; onVerdict?: (rowIds: number[], verdict: ReviewVerdict) => void
}) {
  const label = priceLabel(r, line, container)
  const noteId = useId()             // the words under the price, read after its name (the name stays short and stable)
  const out = isOut(r)
  const change = changeText(r)
  const extra = differences(r, shared)
  // A currency change always names the currency, even when it matches the rest
  if (isCurrencyChange(r) && r.currency && !extra.includes(r.currency)) extra.push(r.currency)
  const saved = isSaved(r)
  // approved before a ✓ saved at once: saved when the review is finished (unless the Rate List already holds this price)
  const waiting = r.review_state === 'approved' && !saved && change.text !== 'already saved'
  // a twin left out because the other row was kept comes back with the kept row's Undo
  const undo = onVerdict && (r.review_state === 'approved' || r.review_state === 'rejected') && !(group && keptInstead(r, group))
  return (
    <div className="flex min-w-40 flex-col items-end gap-0.5">
    <div className="flex items-start justify-end gap-1">
      <button type="button" aria-label={label} aria-describedby={noteId} disabled={disabled} tabIndex={tabbable ? undefined : -1} onClick={() => onOpen(r)}
        className="flex flex-col items-end gap-0.5 rounded-control px-1.5 py-1 text-right transition-colors hover:bg-surface-hover disabled:cursor-default disabled:hover:bg-transparent">
        <span className={cn('text-body font-bold', out ? 'text-fg-muted line-through' : 'text-fg')}>
          {r.rate == null ? <span className="text-danger">{r.rate_raw ?? '-'}</span> : money(r.rate)}
        </span>
        <span id={noteId} className="flex flex-col items-end gap-0.5">
          {/* the dates under every price; darker when they differ from the rest of the sheet */}
          <span className={cn('text-label whitespace-nowrap', !r.valid_from || !r.valid_to ? 'text-warning'
            : r.valid_from !== shared.validFrom || r.valid_to !== shared.validTo ? 'font-semibold text-fg' : 'text-fg-muted')}>{rateDates(r)}</span>
          {out
            ? <span className="text-label text-fg-muted" title={r.vessel ? `Only for: ${r.vessel}` : undefined}>{leftOutReason(r, group && keptInstead(r, group))}</span>
            : change.text && <span className={cn('text-label', change.mark && MARK_STYLE[change.mark].className)}><ChangeWords text={change.text} /></span>}
          {!out && extra.map(text => <span key={text} className="text-label text-fg-muted">{text}</span>)}
        </span>
      </button>
      {onVerdict && (
        <span className="flex flex-col gap-1 pt-1">
          <Mark kind="approve" label={`Approve ${label}`} pressed={r.review_state === 'approved'} busy={busy} tabbable={tabbable}
            blockedReason={r.review_state === 'approved' ? null : approveBlockedReason(r, asked)}
            onPress={() => onVerdict([r.row_id], r.review_state === 'approved' ? 'reset' : 'approve')} />
          {/* pressed only for the reviewer's own ✗: a rate the AI left out has not been rejected by anyone */}
          <Mark kind="reject" label={`Reject ${label}`} pressed={r.review_state === 'rejected'} busy={busy} tabbable={tabbable}
            onPress={() => onVerdict([r.row_id], r.review_state === 'rejected' ? 'reset' : 'reject')} />
        </span>
      )}
    </div>
    {(saved || waiting || undo) && (
      <span className="flex items-center gap-1.5 text-label">
        {saved && <span className="font-semibold text-success">In the Rate List</span>}
        {waiting && <span className="text-fg-muted">saved when you finish</span>}
        {undo && <Undo label={`Undo ${label}`} busy={busy} tabbable={tabbable} onPress={() => onVerdict([r.row_id], 'reset')} />}
      </span>
    )}
    </div>
  )
}

/** Port not found: the ports the AI thought of, one click each, or any other port. One choice fixes every rate with that place. */
function PortFix({ f, r, busy, onPortPick }: {
  f: UploadFlag; r: UploadReviewRow; busy: boolean; onPortPick: (r: UploadReviewRow, end: End, code: string) => void
}) {
  const [code, setCode] = useState('')
  const end: End = f.end ?? (f.message.toLowerCase().startsWith('origin') ? 'origin' : 'destination')
  const place = end === 'origin' ? r.origin_text : r.destination_text
  return (
    <span className="flex flex-col gap-1">
      <span className="text-danger">{issueText(f)}</span>
      <span className="flex flex-wrap items-center gap-1">
        {f.candidates?.map(c => (
          <Button key={c.code} size="sm" disabled={busy} onClick={() => onPortPick(r, end, c.code)}>{c.code} {c.name}</Button>
        ))}
        <span className="w-40">
          <PortCombobox value={code} placeholder="Other port…" aria-label={`Port for ${place ?? 'this place'}`}
            onChange={c => { setCode(c); if (c) onPortPick(r, end, c) }} />
        </span>
      </span>
    </span>
  )
}

/** The open issues on a line, in plain words, each with its fix where the fix is here. */
function Issues({ line, group, busy, onPortPick }: {
  line: RouteLine; group?: RouteLine[]; busy: boolean; onPortPick?: (r: UploadReviewRow, end: End, code: string) => void
}) {
  // One entry per thing to say: the same words on several prices of the line are said once
  const found = new Map<string, { f: UploadFlag; r: UploadReviewRow }>()
  for (const r of prices(line)) {
    if (!r.has_issue) continue
    for (const f of r.flags) {
      const key = f.code === 'port_unresolved' ? `${f.code}|${f.message}` : f.code === 'db_key_collision' && group ? f.code : issueText(f)
      if (isIssue(f, r) && !found.has(key)) found.set(key, { f, r })
    }
  }
  if (!found.size) return null
  return (
    <span className="flex flex-col gap-1.5 text-label">
      {[...found.entries()].map(([key, { f, r }]) => {
        const since = r.reviewed_at ? 'Changed since you approved it: ' : ''
        if (f.code === 'port_unresolved' && onPortPick) return <PortFix key={key} f={f} r={r} busy={busy} onPortPick={onPortPick} />
        // the twin sits right next to it (grouped): say which row, by cell
        const text = f.code === 'db_key_collision' && group ? sameRouteIssue(line, group) : issueText(f)
        return <span key={key} className={f.severity === 'block' ? 'text-danger' : 'text-warning-fg'}>{since}{text}</span>
      })}
    </span>
  )
}

interface RouteGridProps {
  name: string
  lines: RouteLine[]
  columns: string[]
  shared: Shared
  /** Price buttons do nothing (a preview). */
  disabled?: boolean
  busy?: boolean
  onOpen: (r: UploadReviewRow) => void
  /** Without it the grid only shows the rates: no ✓ / ✗ and no keyboard. */
  onVerdict?: (rowIds: number[], verdict: ReviewVerdict) => void
  onPortPick?: (r: UploadReviewRow, end: End, code: string) => void
  /** askedQuestions over the whole review: which open checks hold a ✓ until the sheet's question is answered. */
  asked?: Set<string>
}

const NONE = new Set<string>()

/** One sheet's rates: a line per route, a column per container type, the line's issue and its ✓ / ✗. */
export function RouteGrid({ name, lines: given, columns, shared, disabled = false, busy = false, onOpen, onVerdict, onPortPick, asked = NONE }: RouteGridProps) {
  // The lines of one route (the Rate List keeps one of them) sit together under a band, in sheet order otherwise
  const lines = useMemo(() => bySameRoute(given), [given])
  const groups = useMemo(() => sameRouteGroups(lines), [lines])
  const rowRefs = useRef<(HTMLTableRowElement | null)[]>([])
  const [active, setActive] = useState(0)
  const current = Math.min(active, Math.max(lines.length - 1, 0))
  const issues = lines.some(l => prices(l).some(r => r.has_issue))
  const span = 1 + columns.length + (issues ? 1 : 0) + (onVerdict ? 1 : 0)

  // A ✓ / ✗ can take its line away (a filter shows only the rates to check): the line now in its place gets the focus,
  // instead of the focus falling out of the table. Forgotten once the focus moves somewhere else on purpose.
  const refocus = useRef<number | null>(null)
  const decide = (i: number, ids: number[], v: ReviewVerdict) => { refocus.current = i; onVerdict?.(ids, v) }
  useEffect(() => {
    const at = refocus.current
    if (at === null || !lines.length || (document.activeElement && document.activeElement !== document.body)) return
    refocus.current = null
    const to = Math.min(at, lines.length - 1)
    setActive(to)
    rowRefs.current[to]?.focus()
  }, [lines])
  const onBlur = (e: FocusEvent) => {
    if (e.relatedTarget || (e.target as Node).isConnected) refocus.current = null
  }

  const lineVerdict = (line: RouteLine) => {
    const ids = lineToCheckIds(line)
    const blocked = ids.length
      ? prices(line).filter(r => ids.includes(r.row_id)).map(r => approveBlockedReason(r, asked)).find(Boolean) ?? null
      : NOTHING_LEFT
    return { ids, blocked }
  }

  // The table body is one tab stop: only the active line's buttons are in the tab order; ↑/↓ move between lines,
  // A / X approve or reject the line, U undoes its ✓ and ✗, Enter opens its first price
  const onKeyDown = (e: KeyboardEvent<HTMLTableRowElement>, i: number, line: RouteLine) => {
    if (e.target !== e.currentTarget || e.altKey || e.ctrlKey || e.metaKey) return
    const key = e.key.toLowerCase()
    const move = (to: number) => { e.preventDefault(); setActive(to); rowRefs.current[to]?.focus() }
    if (key === 'arrowdown') return move(Math.min(i + 1, lines.length - 1))
    if (key === 'arrowup') return move(Math.max(i - 1, 0))
    if (key === 'enter') { e.preventDefault(); const first = prices(line)[0]; if (first && !disabled) onOpen(first); return }
    if (!onVerdict || busy || (key !== 'a' && key !== 'x' && key !== 'u')) return
    e.preventDefault()
    if (key === 'u') { const undo = lineUndoIds(line, groups.get(line.key)); if (undo.length) decide(i, undo, 'reset'); return }
    const { ids, blocked } = lineVerdict(line)
    if (!ids.length || (key === 'a' && blocked)) return
    decide(i, ids, key === 'a' ? 'approve' : 'reject')
  }

  return (
    <div className="overflow-x-auto rounded-card border border-line-soft bg-surface">
      <table aria-label={`Rates on ${name}`} className="w-full border-collapse">
        <thead>
          <tr>
            <th className={cn(TH, STICK_LEFT)}>Route</th>
            {columns.map(c => <th key={c} className={cn(TH, 'text-right whitespace-nowrap')}>{columnName(c)}</th>)}
            {issues && <th className={TH}>Issue</th>}
            {onVerdict && <th className={cn(TH, STICK_RIGHT, 'text-center')}>Line</th>}
          </tr>
        </thead>
        <tbody onBlur={onBlur}>
          {lines.map((line, i) => {
            const state = lineState(line)
            const style = LINE_STYLE[state]
            const { ids, blocked } = lineVerdict(line)
            const ref = lineCell(line)
            const group = groups.get(line.key)
            const undoIds = lineUndoIds(line, group)
            const band = group?.[0] === line ? sameRouteBand(group) : null
            return (
              <Fragment key={line.key}>
              {band && (
                <tr data-band className={cn('border-0 border-b border-l-4 border-b-line-soft', band.open ? 'border-l-warning bg-warning-bg' : 'border-l-success bg-success-bg')}>
                  <td colSpan={span} className={cn('px-3 py-1.5 text-label font-semibold', band.open ? 'text-warning-fg' : 'text-success')}>
                    <span className="sticky left-3">{band.open ? '⧉ ' : '✓ '}{band.text}</span>
                  </td>
                </tr>
              )}
              <tr ref={el => { rowRefs.current[i] = el }} tabIndex={onVerdict ? (i === current ? 0 : -1) : undefined}
                onFocus={() => setActive(i)} onKeyDown={onVerdict ? e => onKeyDown(e, i, line) : undefined}
                className={cn('scroll-mt-48 border-0 border-b border-l-4 border-b-line-soft last:border-b-0 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary',
                  style.className)}>
                <td className={cn(STICK_LEFT, 'bg-inherit px-3 py-2.5 align-top')}>
                  <div className="flex w-52 items-start gap-1.5">
                    {style.icon && <span aria-hidden="true" className="w-3 text-control font-bold">{style.icon}</span>}
                    <div>
                      <div className="text-control font-semibold text-fg">
                        {placeName(line.originText, line.origin)} → {placeName(line.destinationText, line.destination)}
                        <span className="sr-only">, {style.label}</span>
                      </div>
                      <div className="text-label text-fg-muted">
                        {line.origin ?? <span className="text-warning">?</span>} → {line.destination ?? <span className="text-warning">?</span>}
                        {line.via ? ` · ${line.via}` : ''}
                      </div>
                      {ref && <div className="text-label text-fg-muted">cell {ref}</div>}
                    </div>
                  </div>
                </td>
                {columns.map(c => (
                  <td key={c} className="px-2 py-1.5 align-top">
                    {line.cells[c]?.length
                      ? <div className="flex flex-col gap-1">
                          {line.cells[c].map(r => (
                            <Price key={r.row_id} r={r} line={line} group={group} container={c} shared={shared} disabled={disabled} busy={busy}
                              tabbable={!onVerdict || i === current} asked={asked} onOpen={onOpen}
                              onVerdict={onVerdict && ((ids, v) => decide(i, ids, v))} />
                          ))}
                        </div>
                      : <div className="px-1.5 py-1 text-right text-fg-muted">–</div>}
                  </td>
                ))}
                {issues && <td className="px-3 py-2.5 align-top"><div className="min-w-60"><Issues line={line} group={group} busy={busy} onPortPick={onPortPick} /></div></td>}
                {onVerdict && (
                  <td className={cn(STICK_RIGHT, 'bg-inherit px-2 py-2.5 align-top')}>
                    <span className="flex justify-center gap-1">
                      <Mark kind="approve" label={`Approve the line ${routeName(line)}`} blockedReason={blocked} busy={busy} tabbable={i === current}
                        onPress={() => decide(i, ids, 'approve')} />
                      <Mark kind="reject" label={`Reject the line ${routeName(line)}`} blockedReason={ids.length ? null : NOTHING_LEFT} busy={busy}
                        tabbable={i === current} onPress={() => decide(i, ids, 'reject')} />
                    </span>
                    {undoIds.length > 0 && (
                      <span className="mt-1 flex justify-center">
                        <Undo label={`Undo the line ${routeName(line)}`} busy={busy} tabbable={i === current} onPress={() => decide(i, undoIds, 'reset')} />
                      </span>
                    )}
                  </td>
                )}
              </tr>
              </Fragment>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
