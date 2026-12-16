import { get } from './client'

// ---------------------------------------------------------------------------
// Common Indice — HS Codes & Package Types
// ---------------------------------------------------------------------------

export interface HsCodeRecord {
  hscode: string
  description: string
}

export interface PackageTypeRecord {
  pckg_id: number
  standardName: string
  shortName: string
  description: string
  Code: string
}

/** GET /common-indice/hs-codes — cached, sorted by hscode. */
export function apiGetHsCodes(): Promise<HsCodeRecord[]> {
  return get<HsCodeRecord[]>('/common-indice/hs-codes')
}

/** GET /common-indice/package-types — cached, sorted by standardName. */
export function apiGetPackageTypes(): Promise<PackageTypeRecord[]> {
  return get<PackageTypeRecord[]>('/common-indice/package-types')
}
