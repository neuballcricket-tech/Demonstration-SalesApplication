import { useState } from 'react'
import { Check, Copy } from 'lucide-react'
import { Button } from '../../ui'

/** Copies one reply as plain text (tables as tab-separated rows). Says so when the browser refuses. */
export default function CopyReply({ text }: { text: string }) {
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
    <div className="flex items-center gap-2">
      <Button size="sm" variant="ghost" className="h-6 px-1.5 text-label text-fg-muted hover:text-fg"
        aria-label={copied === 'yes' ? 'Copied' : 'Copy reply'} onClick={() => void copy()}
        icon={copied === 'yes' ? <Check size={12} aria-hidden="true" /> : <Copy size={12} aria-hidden="true" />}>
        {copied === 'yes' ? 'Copied' : 'Copy'}
      </Button>
      {copied === 'no' && <span role="status" className="text-label text-warning">Copying is not allowed here. Select the text and copy it.</span>}
    </div>
  )
}
