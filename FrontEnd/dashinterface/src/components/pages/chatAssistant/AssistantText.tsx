import Markdown, { type Components } from 'react-markdown'

// The formatting an AI reply may use; anything else (tables, images, headings...) shows as its plain text
const ALLOWED = ['p', 'strong', 'em', 'del', 'ul', 'ol', 'li', 'code', 'pre', 'a', 'br', 'blockquote']

const COMPONENTS: Components = {
  p: ({ children }) => <p className="m-0 [&:not(:last-child)]:mb-2">{children}</p>,
  ul: ({ children }) => <ul className="m-0 mb-2 list-disc pl-5 last:mb-0">{children}</ul>,
  ol: ({ children }) => <ol className="m-0 mb-2 list-decimal pl-5 last:mb-0">{children}</ol>,
  li: ({ children }) => <li className="mb-0.5">{children}</li>,
  strong: ({ children }) => <strong className="font-semibold">{children}</strong>,
  code: ({ children }) => <code className="rounded bg-surface px-1 font-mono text-label">{children}</code>,
  pre: ({ children }) => <pre className="m-0 mb-2 overflow-x-auto whitespace-pre-wrap">{children}</pre>,
  blockquote: ({ children }) => <blockquote className="m-0 mb-2 border-0 border-l-2 border-line-soft pl-3 text-fg-muted">{children}</blockquote>,
  a: ({ href, children }) => <a href={href} target="_blank" rel="noopener noreferrer" className="text-primary underline">{children}</a>,
}

/** An AI reply written in markdown, shown as formatted text. Raw HTML is never rendered and unsafe links lose their target. */
export default function AssistantText({ text }: { text: string }) {
  return (
    <Markdown allowedElements={ALLOWED} unwrapDisallowed skipHtml components={COMPONENTS}>
      {text}
    </Markdown>
  )
}
