import { useId, useState } from 'react'
import { Send } from 'lucide-react'
import type { NewQuotationForm, QuotationRateOption } from '../../../api/assistant'
import { formatMoney } from '../../../lib/money'
import { Button, Checkbox, DatePicker, Field, Input, Select, type Option } from '../../ui'
import { finalAmount, isValidMargin } from './quotationMath'

const MARGIN_TYPES: Option[] = [{ value: 'pct', label: '%' }, { value: 'flat', label: 'Flat' }]

interface Line { include: boolean; margin: string; pct: boolean; remark: string }

interface QuotationFormProps {
  draft: NewQuotationForm
  busy: boolean
  /** Sent already: the card to confirm is further down the thread, so the form cannot be sent again. */
  sent: boolean
  /** The new_quotation command's arguments, and the line the thread shows for what the user sent. */
  onSubmit: (args: Record<string, unknown>, summary: string) => void
}

// The rate tables' names as the app's quotation screen shows them.
const RATE_TYPES: Record<string, string> = {
  tariff_rates: 'Tariff', fak_rates: 'FAK', contracted_rates: 'Contracted', special_rate: 'Special',
  vessel_by_vessel_rate: 'Spot', nac: 'NAC',
}

/** An option as the app's quotation screen names it: carrier, vessel, " / voyage" (empty if none is known). */
const optionName = (o: QuotationRateOption) => {
  const name = [o.liner, o.vessel].filter(Boolean).join(' ')
  return o.voyage ? (name ? `${name} / ${o.voyage}` : o.voyage) : name
}

const describe = (o: QuotationRateOption) => [
  o.rate_type && (RATE_TYPES[o.rate_type] ?? o.rate_type),
  optionName(o), o.etd && `ETD ${o.etd.slice(0, 10)}`,
  o.eta && `ETA ${o.eta.slice(0, 10)}`,
  o.rate !== null ? formatMoney(Number(o.rate), o.currency) : null,
].filter(Boolean).join(' · ')

/** The new quotation in the thread: procurement's rates per container, each with a margin. Sending it brings back a
 * card to confirm; the server works out the final amounts again before anything is saved. */
export default function QuotationForm({ draft, busy, sent, onSubmit }: QuotationFormProps) {
  const [deadline, setDeadline] = useState(draft.values.acceptance_deadline)
  const hintId = useId()
  const [lines, setLines] = useState<Record<number, Line>>(() => {
    const given = new Map(draft.values.options.map(o => [o.option_id, o]))
    return Object.fromEntries(draft.containers.flatMap(c => c.options).map(o => {
      const g = given.get(o.option_id)
      return [o.option_id, { include: o.quotable, margin: g?.margin ?? '', pct: g?.is_percentage ?? true, remark: '' }]
    }))
  })
  const update = (id: number, patch: Partial<Line>) => setLines(prev => ({ ...prev, [id]: { ...prev[id], ...patch } }))

  const included = draft.containers.flatMap(c => c.options).filter(o => o.quotable && lines[o.option_id]?.include)
  const ready = included.length > 0 && deadline !== '' && included.every(o => isValidMargin(lines[o.option_id].margin))

  const submit = () => {
    if (!ready || busy || sent) return
    onSubmit({
      inq_id: draft.inq_id,
      acceptance_deadline: deadline,
      options: included.map(o => {
        const l = lines[o.option_id]
        return { option_id: o.option_id, margin: l.margin, is_percentage: l.pct, ...(l.remark.trim() ? { remark: l.remark.trim() } : {}) }
      }),
    }, `/new quotation - inquiry #${draft.inq_id}, ${draft.customer ?? 'customer'}: ${included.length} option${included.length === 1 ? '' : 's'}, accept by ${deadline}`)
  }

  return (
    <section aria-label={`New quotation for inquiry ${draft.inq_id}`} className="flex flex-col gap-3 rounded-card border border-line-soft bg-surface px-3.5 py-3">
      <div className="flex items-baseline justify-between gap-2">
        <p className="m-0 text-control font-semibold text-fg">New quotation, inquiry #{draft.inq_id}</p>
        {draft.customer && <span className="text-label text-fg-muted">{draft.customer}{draft.origin ? `, from ${draft.origin}` : ''}</span>}
      </div>
      {sent ? (
        <p className="m-0 text-label text-fg-muted">Sent. Confirm it on the card below.</p>
      ) : (
        <>
          {draft.containers.map(c => (
            <div key={c.cont_id} className="flex flex-col gap-2 border-0 border-t border-line-soft pt-3">
              <p className="m-0 text-label font-semibold text-fg">{c.container_type ?? 'Container'}</p>
              {c.options.map(o => {
                const l = lines[o.option_id]
                const valid = isValidMargin(l.margin)
                const showError = l.margin !== '' && !valid          // what was typed is wrong: say why
                const errorId = `quotation-margin-error-${o.option_id}`
                const name = optionName(o) || `Option ${o.option_id}`
                const final = o.quotable && valid ? finalAmount(Number(o.rate), Number(l.margin), l.pct) : null
                return (
                  <div key={o.option_id} role="group" aria-label={name} className="flex flex-col gap-1.5 rounded-card bg-canvas px-2.5 py-2">
                    <Checkbox checked={o.quotable && l.include} isDisabled={!o.quotable} aria-label={`Include ${name}`}
                      onChange={v => update(o.option_id, { include: v })}>
                      <span className="text-label text-fg">{describe(o) || `Option ${o.option_id}`}</span>
                    </Checkbox>
                    {!o.quotable ? (
                      <span className="text-label text-fg-muted">No rate</span>
                    ) : l.include && (
                      <div className="flex flex-wrap items-center gap-2">
                        <Input aria-label="Margin" className="w-24" value={l.margin} inputMode="decimal" placeholder="Margin"
                          aria-invalid={valid ? undefined : true} aria-describedby={showError ? errorId : undefined}
                          onChange={e => update(o.option_id, { margin: e.target.value.trim() })} />
                        <Select aria-label="Margin type" className="w-24" value={l.pct ? 'pct' : 'flat'} options={MARGIN_TYPES}
                          onChange={v => update(o.option_id, { pct: v === 'pct' })} />
                        <Input aria-label="Remark" className="min-w-0 flex-1" value={l.remark} maxLength={255} placeholder="Remark (optional)"
                          onChange={e => update(o.option_id, { remark: e.target.value })} />
                        {final !== null && <span className="text-label font-semibold text-fg">= {formatMoney(final, o.currency)}</span>}
                        {showError && (
                          <span id={errorId} className="basis-full text-label text-danger">A number above 0 and up to 1,000,000, with at most 2 decimals</span>
                        )}
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          ))}
          <Field label="Accept by" required className="max-w-60">
            {ids => <DatePicker {...ids} value={deadline} onChange={setDeadline} />}
          </Field>
          <div className="flex items-center justify-end gap-3">
            {!ready && <span id={hintId} className="text-label text-fg-muted">Put at least one option on the quotation, each with a margin above 0.</span>}
            <Button variant="primary" icon={<Send size={12} aria-hidden="true" />} onClick={submit} disabled={!ready || busy}
              aria-describedby={ready ? undefined : hintId}>
              Prepare
            </Button>
          </div>
        </>
      )}
    </section>
  )
}
