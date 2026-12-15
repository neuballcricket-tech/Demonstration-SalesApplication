import Markdown, { type Components } from 'react-markdown'
import remarkGfm from 'remark-gfm'

// The formatting a reply may use; anything else (images, headings, task boxes...) shows as its plain text
const ALLOWED = ['p', 'strong', 'em', 'del', 'ul', 'ol', 'li', 'code', 'pre', 'a', 'br', 'blockquote',
  'table', 'thead', 'tbody', 'tr', 'th', 'td']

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
  // A wide table scrolls inside the bubble instead of stretching the thread
  table: ({ children }) => (
    <div className="mb-2 max-w-full overflow-x-auto rounded-control border border-line-soft last:mb-0">
      <table className="w-full border-collapse text-label">{children}</table>
    </div>
  ),
  thead: ({ children }) => <thead className="bg-surface">{children}</thead>,
  tr: ({ children }) => <tr className="border-0 border-b border-line-soft last:border-b-0">{children}</tr>,
  th: ({ children }) => <th className="px-2.5 py-1.5 text-left font-semibold whitespace-nowrap text-fg-label">{children}</th>,
  td: ({ children }) => <td className="px-2.5 py-1.5 align-top">{children}</td>,
}

/** A reply written in markdown (tables included), shown formatted. Raw HTML is never rendered and unsafe links lose their target. */
export default function AssistantText({ text }: { text: string }) {
  return (
    <Markdown remarkPlugins={[remarkGfm]} allowedElements={ALLOWED} unwrapDisallowed skipHtml components={COMPONENTS}>
      {text}
    </Markdown>
  )
}
