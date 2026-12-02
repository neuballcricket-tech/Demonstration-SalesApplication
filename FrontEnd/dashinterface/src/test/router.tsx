import { render, type RenderOptions } from '@testing-library/react'
import type { ReactElement } from 'react'
import { MemoryRouter } from 'react-router'

/** Renders inside a router opened at `route`, as main.tsx does with BrowserRouter. */
export function renderWithRouter(ui: ReactElement, { route = '/', ...options }: RenderOptions & { route?: string } = {}) {
  return render(<MemoryRouter initialEntries={[route]} useTransitions={false}>{ui}</MemoryRouter>, options)
}
