import { Lightbulb } from 'lucide-react'

/** Under a big form: the same request as a sentence for the AI, updated as the fields are filled. */
export default function SuggestedPrompt({ text, lead = 'Or just type it to the AI: ' }: { text: string; lead?: string }) {
  return (
    <div role="note" aria-label="Suggested prompt" className="flex items-start gap-2 rounded-control border border-dashed border-line bg-primary-subtle/40 px-3 py-2 text-label leading-normal">
      <Lightbulb size={13} aria-hidden="true" className="mt-0.5 shrink-0 text-primary" />
      <div className="min-w-0">
        <span className="font-semibold text-fg-label">{lead}</span>
        <span className="text-fg italic">{text}</span>
      </div>
    </div>
  )
}
