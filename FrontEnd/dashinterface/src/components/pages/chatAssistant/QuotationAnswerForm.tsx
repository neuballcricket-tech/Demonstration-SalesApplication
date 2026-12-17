import { useState } from 'react'
import { Send } from 'lucide-react'
import type { QuotationAnswerFormData } from '../../../api/assistant'
import { formatMoney } from '../../../lib/money'
import { Button, Field, Radio, RadioGroup, Select } from '../../ui'

interface QuotationAnswerFormProps {
  draft: QuotationAnswerFormData
  busy: boolean
  /** Sent already: the card to confirm is further down the thread, so the form cannot be sent again. */
  sent: boolean
  /** The quotation_answer command's arguments, and the line the thread shows for what the user sent. */
  onSubmit: (args: Record<string, unknown>, summary: string) => void
}

type Container = QuotationAnswerFormData['containers'][number]
type QuotedOption = Container['options'][number]

const containerName = (c: Container) => `${c.qty ? `${c.qty} x ` : ''}${c.container_type ?? 'Container'}`
const price = (o: QuotedOption) => o.final_amt !== null ? formatMoney(Number(o.final_amt), o.currency) : '-'
const optionLabel = (o: QuotedOption) => [price(o), [o.vessel, o.voyage].filter(Boolean).join(' ')].filter(Boolean).join(' - ')

/** The customer's answer to a sent quotation: accepted, with the option they took per container, or rejected. */
export default function QuotationAnswerForm({ draft, busy, sent, onSubmit }: QuotationAnswerFormProps) {
  const [status, setStatus] = useState('')
  const [picked, setPicked] = useState<Record<number, string>>({})

  const taken = draft.containers.filter(c => picked[c.cont_id])
  const ready = status === 'rejected' || (status === 'accepted' && taken.length > 0)

  const submit = () => {
    if (!ready || busy || sent) return
    const accepted = status === 'accepted' ? taken.map(c => ({ cont_id: c.cont_id, option_id: Number(picked[c.cont_id]) })) : []
    const detail = status === 'accepted'
      ? ` (${taken.map(c => `${containerName(c)}: ${price(c.options.find(o => String(o.option_id) === picked[c.cont_id])!)}`).join('; ')})`
      : ''
    onSubmit({ quote_id: draft.quote_id, status, accepted },
      `/quotation answer - quotation #Q${draft.quote_id}, ${draft.customer ?? 'customer'}: ${status}${detail}`)
  }

  return (
    <section aria-label={`Customer's answer to quotation ${draft.quote_id}`} className="flex flex-col gap-3 rounded-card border border-line-soft bg-surface px-3.5 py-3">
      <div className="flex items-baseline justify-between gap-2">
        <p className="m-0 text-control font-semibold text-fg">Customer's answer, quotation #Q{draft.quote_id}</p>
        {draft.customer && <span className="text-label text-fg-muted">{draft.customer}, inquiry #{draft.inq_id}</span>}
      </div>
      {sent ? (
        <p className="m-0 text-label text-fg-muted">Sent. Confirm it on the card below.</p>
      ) : (
        <>
          <RadioGroup label="Answer" orientation="horizontal" value={status} onChange={setStatus}>
            <Radio value="accepted">Accepted</Radio>
            <Radio value="rejected">Rejected</Radio>
          </RadioGroup>
          {status === 'accepted' && draft.containers.map(c => (
            <Field key={c.cont_id} label={containerName(c)} hint="The option the customer took, if any">
              {ids => (
                <Select {...ids} value={picked[c.cont_id] ?? ''} placeholder="- Not taken -"
                  options={[{ value: '', label: '- Not taken -' }, ...c.options.map(o => ({ value: String(o.option_id), label: optionLabel(o) }))]}
                  onChange={v => setPicked(prev => ({ ...prev, [c.cont_id]: v }))} />
              )}
            </Field>
          ))}
          <div className="flex items-center justify-end gap-3">
            <Button variant="primary" icon={<Send size={12} aria-hidden="true" />} onClick={submit} disabled={!ready || busy}>
              Prepare
            </Button>
          </div>
        </>
      )}
    </section>
  )
}
