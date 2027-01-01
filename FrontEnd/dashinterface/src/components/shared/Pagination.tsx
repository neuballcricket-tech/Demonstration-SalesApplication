import { ChevronLeft, ChevronRight } from 'lucide-react'
import { PAGE_SIZES, type PaginationState } from '../../hooks/usePagination'
import { Button, Select } from '../ui'

const sizeOptions = PAGE_SIZES.map(size => ({ value: String(size), label: String(size) }))

export default function Pagination({ pagination, label, loadedCount = pagination.total }: {
  pagination: PaginationState
  label: string
  loadedCount?: number
}) {
  const { page, pageSize, pageCount, startIndex, endIndex, total, setPage, setPageSize } = pagination
  const pages = Array.from(new Set([1, page - 1, page, page + 1, pageCount]))
    .filter(number => number >= 1 && number <= pageCount)
    .sort((a, b) => a - b)

  if (!total && loadedCount < 1000) return null

  return (
    <div className="border-t border-line-soft px-2 py-3 text-label text-fg-muted">
      {loadedCount >= 1000 && (
        <p className="mb-2">Showing loaded records only. Additional records may exist.</p>
      )}
      <nav aria-label={label + ' pagination'} className="flex flex-wrap items-center justify-between gap-3">
        <span aria-live="polite">Showing {total ? startIndex + 1 : 0}?{endIndex} of {total} results</span>
        <div className="flex flex-wrap items-center gap-2">
          {total > PAGE_SIZES[0] && (
            <>
              <span>Rows per page</span>
              <Select aria-label={label + ' rows per page'} value={String(pageSize)}
                onChange={value => setPageSize(Number(value))} options={sizeOptions} controlSize="sm" className="w-20" />
            </>
          )}
          {pageCount > 1 && (
            <div className="flex items-center gap-1">
              <Button size="sm" variant="ghost" aria-label="Previous page" disabled={page === 1}
                icon={<ChevronLeft size={16} aria-hidden="true" />} onClick={() => setPage(page - 1)} />
              {pages.map((number, index) => (
                <span key={number} className="flex items-center gap-1">
                  {index > 0 && number - pages[index - 1] > 1 && <span aria-hidden="true">?</span>}
                  <Button size="sm" variant={number === page ? 'primary' : 'ghost'}
                    aria-label={'Page ' + number} aria-current={number === page ? 'page' : undefined}
                    onClick={() => setPage(number)}>{number}</Button>
                </span>
              ))}
              <Button size="sm" variant="ghost" aria-label="Next page" disabled={page === pageCount}
                icon={<ChevronRight size={16} aria-hidden="true" />} onClick={() => setPage(page + 1)} />
            </div>
          )}
        </div>
      </nav>
    </div>
  )
}
