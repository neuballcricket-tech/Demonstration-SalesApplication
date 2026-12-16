import { useEffect, useId, useRef, useState, type FocusEvent } from 'react'
import type { RateUploadReview, UploadReviewRow } from '../../../api'
import PortCombobox from '../../shared/PortCombobox'
import { Button, DatePicker, Radio, RadioGroup } from '../../ui'
import { choiceLabel, plural, questionTitle, sheetQuestions, shortRange, type Question } from './reviewModel'

export interface QuestionActions {
  busy: boolean
  /** Keep what is in use: confirms the check on the rates still asked about (or on the sheet). */
  onKeep: (q: Question) => void
  onDates: (q: Question, from: string, to: string) => void
  onOrigin: (q: Question, code: string) => void
  onPort: (q: Question, code: string) => void
  /** Filter the table to the rates the question covers. */
  onShow: (q: Question) => void
}

/** The topic of a question, for its folded line ("Dates: 16–31 Jul"). */
const TOPIC: Record<string, string> = {
  validity_conflict: 'Dates', origin_assumed: 'Origin', port_from_alias: 'Port', has_images: 'Pictures',
  unclaimed_numbers: 'Numbers not read', suspicious_text: 'Instructions in a cell',
}

function answerText(q: Question, rows: UploadReviewRow[]): string {
  const first = rows.find(r => r.row_id === q.rowIds[0])
  if (!first) return 'checked'
  if (q.code === 'validity_conflict') return shortRange(first.valid_from, first.valid_to)
  if (q.code === 'origin_assumed') return first.origin ?? '?'
  if (q.code === 'port_from_alias') return (q.end === 'origin' ? first.origin : first.destination) ?? '?'
  return 'checked'
}

function DatesAnswer({ q, actions }: { q: Question; actions: QuestionActions }) {
  const inUse = q.choices?.findIndex(c => c.in_use) ?? -1
  const [choice, setChoice] = useState(inUse >= 0 ? String(inUse) : 'keep')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const titleId = useId()
  const other = choice === 'other'
  const badRange = other && (!from || !to || from > to)

  const submit = () => {
    if (other) return actions.onDates(q, from, to)
    const c = q.choices?.[Number(choice)]
    if (!c || c.in_use) return actions.onKeep(q)
    actions.onDates(q, c.valid_from, c.valid_to)
  }

  return <>
    <p id={titleId} className="m-0 text-control font-semibold text-fg">{questionTitle(q, [])}</p>
    <RadioGroup aria-labelledby={titleId} value={choice} onChange={setChoice} isDisabled={actions.busy}>
      {q.choices?.length
        ? q.choices.map((c, i) => <Radio key={`${c.valid_from}-${c.valid_to}`} value={String(i)}>{choiceLabel(c)}</Radio>)
        : <Radio value="keep">Keep the dates in use</Radio>}
      <Radio value="other">Other dates…</Radio>
    </RadioGroup>
    {other && (
      <div className="flex flex-wrap items-center gap-2">
        <DatePicker aria-label="Valid from" value={from} onChange={setFrom} />
        <span className="text-fg-muted">to</span>
        <DatePicker aria-label="Valid to" value={to} minValue={from || undefined} onChange={setTo} />
      </div>
    )}
    <span className="flex flex-wrap items-center gap-2">
      <Button size="sm" variant="primary" disabled={actions.busy || badRange} onClick={submit}>Use these dates</Button>
      <ShowRates q={q} actions={actions} />
    </span>
  </>
}

function PortAnswer({ q, rows, actions }: { q: Question; rows: UploadReviewRow[]; actions: QuestionActions }) {
  const [code, setCode] = useState('')
  const origin = q.code === 'origin_assumed'
  const keep = origin ? `Yes, ${answerText(q, rows)}` : 'Correct'
  return <>
    <p className="m-0 text-control font-semibold text-fg">{questionTitle(q, rows)}</p>
    <span className="flex flex-wrap items-center gap-2">
      <Button size="sm" variant="primary" disabled={actions.busy} onClick={() => actions.onKeep(q)}>{keep}</Button>
      <span className="text-label text-fg-muted">or another port:</span>
      <span className="w-44">
        <PortCombobox value={code} onChange={setCode} placeholder="Search port"
          aria-label={origin ? 'Origin port for these rates' : 'Port for these rates'} />
      </span>
      <Button size="sm" disabled={actions.busy || code.length !== 5}
        onClick={() => (origin ? actions.onOrigin : actions.onPort)(q, code)}>Use this port</Button>
      <ShowRates q={q} actions={actions} />
    </span>
  </>
}

function ShowRates({ q, actions }: { q: Question; actions: QuestionActions }) {
  if (!q.rowIds.length) return null
  return <Button size="sm" variant="ghost" onClick={() => actions.onShow(q)}>Show these {plural(q.rowIds.length, 'rate')}</Button>
}

function QuestionItem({ q, rows, actions }: { q: Question; rows: UploadReviewRow[]; actions: QuestionActions }) {
  const [reopened, setReopened] = useState(false)
  const topic = TOPIC[q.code] ?? 'Check'
  const folded = q.answered && !reopened

  // Answering folds the question and its buttons go away: keep the keyboard here (on "Change", or the answered line)
  const focusIn = useRef(false)
  const foldedRef = useRef<HTMLLIElement>(null)
  const changeRef = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (!folded || !focusIn.current || (document.activeElement && document.activeElement !== document.body)) return
    focusIn.current = false
    const target = changeRef.current ?? foldedRef.current
    target?.focus()
  })
  // Forget it when the person moves on. Not when the browser drops the focus from a button it disabled (busy saving)
  const onBlur = (e: FocusEvent) => {
    const el = e.target as HTMLButtonElement
    if (e.relatedTarget || (el.isConnected && !el.disabled)) focusIn.current = false
  }

  if (folded) {
    return (
      <li ref={foldedRef} tabIndex={-1} className="flex flex-wrap items-center gap-2 text-control text-fg-muted outline-none">
        <span aria-hidden="true" className="text-success">✓</span>
        <span>{topic}: {answerText(q, rows)}</span>
        {q.rowIds.length > 0 && (
          <Button ref={changeRef} size="sm" variant="ghost" aria-label={`Change the answer to: ${topic}`} onClick={() => setReopened(true)}>Change</Button>
        )}
      </li>
    )
  }

  // Keep on a reopened question with nothing left to confirm just folds it again
  const kept = { ...actions, onKeep: (x: Question) => (x.openIds.length || !x.rowIds.length ? actions.onKeep(x) : setReopened(false)) }
  return (
    <li className="flex flex-col gap-2 rounded-control border border-warning-line bg-warning-bg/40 p-3"
      onFocus={() => { focusIn.current = true }} onBlur={onBlur}>
      {q.code === 'validity_conflict'
        ? <DatesAnswer q={q} actions={kept} />
        : q.code === 'origin_assumed' || q.code === 'port_from_alias'
          ? <PortAnswer q={q} rows={rows} actions={kept} />
          : <>
              <p className="m-0 text-control font-semibold text-fg">{questionTitle(q, rows)}</p>
              <Button size="sm" variant="primary" className="self-start" disabled={actions.busy} onClick={() => kept.onKeep(q)}>I checked</Button>
            </>}
    </li>
  )
}

/** The sheet's questions, each answered once for every rate it covers; then the sheet's notes. Nothing when there are none. */
export function SheetQuestions({ review, sheetId, ...actions }: QuestionActions & { review: RateUploadReview; sheetId: number }) {
  const questions = sheetQuestions(review, sheetId)
  const notes = review.sheets.find(s => s.sheet_id === sheetId)?.flags.filter(f => f.severity === 'info') ?? []
  if (!questions.length && !notes.length) return null
  return (
    <section aria-label="Questions on this sheet" className="flex flex-col gap-2">
      {questions.length > 0 && <>
        <h4 className="m-0 text-control font-semibold text-fg">
          Questions on this sheet <span className="font-normal text-fg-muted">(answer once; the answer applies to the rates named)</span>
        </h4>
        <ul className="m-0 flex list-none flex-col gap-2 p-0">
          {questions.map(q => <QuestionItem key={q.key} q={q} rows={review.rows} actions={actions} />)}
        </ul>
      </>}
      {notes.map((f, i) => <p key={`${f.code}-${i}`} className="m-0 text-label text-fg-muted">Note: {f.message}</p>)}
    </section>
  )
}
