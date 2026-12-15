import { useState } from 'react'
import { Check, Copy } from 'lucide-react'
import { Button, Textarea } from '../../ui'

interface ReleaseMessageProps {
  bookingId: number
  /** The draft from the stored release order; the user may change it before copying. */
  message: string
}

/** The release message for the customer, to copy and send yourself. Nothing is sent or recorded from here. */
export default function ReleaseMessage({ bookingId, message }: ReleaseMessageProps) {
  const [text, setText] = useState(message)
  const [copied, setCopied] = useState<'yes' | 'no' | null>(null)

  const copy = async () => {
    try {
      if (!navigator.clipboard) throw new Error('no clipboard')
      await navigator.clipboard.writeText(text)
      setCopied('yes')
    } catch {
      setCopied('no')
    }
  }

  return (
    <div className="flex flex-col gap-2 rounded-card border border-line-soft bg-surface px-3.5 py-3">
      <p className="m-0 text-control font-semibold text-fg">Release message for the customer</p>
      <Textarea
        aria-label={`Release message for booking ${bookingId}`}
        value={text}
        onChange={e => { setText(e.target.value); setCopied(null) }}
        rows={Math.min(14, text.split('\n').length + 1)}
        className="resize-y leading-normal"
      />
      <div className="flex flex-wrap items-center gap-2">
        <Button size="sm" variant="primary" onClick={() => void copy()}
          icon={copied === 'yes' ? <Check size={12} aria-hidden="true" /> : <Copy size={12} aria-hidden="true" />}>
          {copied === 'yes' ? 'Copied' : 'Copy'}
        </Button>
        {copied === 'no'
          ? <span role="status" className="text-label text-warning">Copying is not allowed here. Select the text and copy it.</span>
          : <span className="text-label text-fg-muted">Nothing is sent from here. Copy it and send it yourself.</span>}
      </div>
    </div>
  )
}
