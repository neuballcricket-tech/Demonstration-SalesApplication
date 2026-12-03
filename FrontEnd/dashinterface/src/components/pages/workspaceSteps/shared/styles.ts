/** Selected state of a toggle button in a group (Send Method). */
export const SELECTED_TOGGLE = 'border-primary bg-primary text-white hover:bg-primary-hover'
/** Success state: the selected "Accepted" decision and "Download Quotation PDF" after the file was fetched. */
export const SELECTED_SUCCESS = 'border-success bg-success text-white hover:bg-success'
/** Danger state: the selected "Rejected" decision. */
export const SELECTED_DANGER = 'border-danger bg-danger text-white hover:bg-danger hover:opacity-90'
/**
 * Column tracks of the Prepare Quotation rate-option table. The rate track grows with the longest amount
 * (max-content), so header and rows must share these tracks: the table is one grid and each row is a PQ_ROW subgrid.
 */
export const PQ_GRID = 'grid min-w-[764px] grid-cols-[48px_minmax(0,1fr)_110px_88px_minmax(108px,max-content)_104px_88px_minmax(0,1fr)]'
/** A header or row of the Prepare Quotation table: spans every track of PQ_GRID. */
export const PQ_ROW = 'col-span-full grid grid-cols-subgrid'
