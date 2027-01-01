import { useState } from 'react'

export const PAGE_SIZES = [10, 25, 50, 100] as const

/** Paginate an already filtered and sorted dataset. Change resetKey when filters or a search change. */
export function usePagination<T>(rows: readonly T[], resetKey: unknown = null) {
  const [pageSize, setSize] = useState<number>(25)
  const [requestedPage, setRequestedPage] = useState(1)
  const [previousKey, setPreviousKey] = useState(resetKey)
  const pageCount = Math.max(1, Math.ceil(rows.length / pageSize))
  const page = Object.is(previousKey, resetKey) ? Math.min(requestedPage, pageCount) : 1

  if (!Object.is(previousKey, resetKey)) {
    setPreviousKey(resetKey)
    setRequestedPage(1)
  } else if (requestedPage !== page) {
    setRequestedPage(page)
  }

  const startIndex = (page - 1) * pageSize
  const endIndex = Math.min(startIndex + pageSize, rows.length)

  return {
    page, pageSize, pageCount, startIndex, endIndex,
    total: rows.length,
    pageItems: rows.slice(startIndex, endIndex),
    setPage: (next: number) => setRequestedPage(Math.max(1, Math.min(next, pageCount))),
    setPageSize: (size: number) => {
      setSize(size)
      setRequestedPage(1)
    },
  }
}

export type PaginationState = Omit<ReturnType<typeof usePagination>, 'pageItems'>
