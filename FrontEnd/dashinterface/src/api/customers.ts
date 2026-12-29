import type { Customer, CustomerTier, PaymentTerms, ContactPersonRecord, ClientRecord } from '../types'
import { get, post, patch } from './client'

// ---------------------------------------------------------------------------
// Customers
// ---------------------------------------------------------------------------

export function apiCreateCustomer(data: {
  name: string
  tier?: CustomerTier
  payment_terms?: PaymentTerms
  location?: string
  contact_person?: string
  contact_channel?: string
  contact_channel_value?: string
  customer_type?: string
  assigned_salesperson_id?: number
}): Promise<Customer> {
  return post<Customer>('/customers', data)
}

/** The client fields the backend stores (PATCH /clients/clients/{cli_id}, all optional). */
export interface ClientPatch {
  name?: string
  vat_no?: string
  tin?: string
  kyc_completed?: boolean
  addr_street_ln?: string
  addr_city?: string
  client_type?: string
}

export function apiUpdateClient(cliId: number, data: ClientPatch): Promise<Record<string, unknown>> {
  return patch<Record<string, unknown>>(`/clients/clients/${cliId}`, data)
}

// ---------------------------------------------------------------------------
// KYC
// ---------------------------------------------------------------------------

export interface KYCRequestPayload {
  br_number: string
  parent_organization?: string
  emp_id_sales?: number
  emp_id_cs?: number
  document_submission_deadline: string   // YYYY-MM-DD
  cli_type: string
  currency: string
  website?: string
  svat_no?: string
  tax_exemptions: string
  sea_imports: boolean
  sea_exports: boolean
  trade_lanes: boolean
  forwarding: boolean
  cross_trade: boolean
  air_imports: boolean
  air_exports: boolean
  general_cargo: boolean
  dangerous_goods: boolean
  perishable_goods: boolean
  address_line_1?: string
  address_line_2?: string
  country_code?: string
  postal_code?: string
  inttra_company_id?: string
  docs: {
    cli_id: number
    br_form?: string
    vat_certificate?: string
    svat_certificate?: string
    tin_certificate?: string
    form20?: string
  }
}

export function apiCreateKycRequest(cli_id: number, data: KYCRequestPayload): Promise<unknown> {
  return post<unknown>(`/kyc/kyc-requests?cli_id=${cli_id}`, data)
}

export interface KycPendingClient {
  cli_id: number
  name: string
  vat_no?: string | null
  tin?: string | null
  credit_limit?: number | null
  /** Fields the server hid from this user (null above), e.g. credit_limit without the Finance right */
  masked_fields?: string[]
  addr_street_ln?: string | null
  addr_city?: string | null
  addr_country?: string | null
}

export function apiGetKycPendingClients(): Promise<KycPendingClient[]> {
  return get<KycPendingClient[]>('/kyc/kyc-requests/pending')
}

/** Full KYC request record returned by GET /kyc/kyc-requests/requests */
export interface KycRequestRecord {
  kyc_id: number | null              // the backend currently sends null (backend issue)
  cli_id: number
  name?: string                      // client company name (joined from clients table)
  kyc_stage?: string                 // current stage: kyc_uninitiated | kyc_pending | documents_submitted | kyc_completed
  br_number?: string
  parent_organization?: string
  emp_id_sales?: number
  emp_id_cs?: number
  document_submission_deadline?: string
  cli_type?: string
  currency?: string
  website?: string
  svat_no?: string
  tax_exemptions?: string
  sea_imports?: boolean
  sea_exports?: boolean
  trade_lanes?: boolean
  forwarding?: boolean
  cross_trade?: boolean
  air_imports?: boolean
  air_exports?: boolean
  general_cargo?: boolean
  dangerous_goods?: boolean
  perishable_goods?: boolean
  address_line_1?: string
  address_line_2?: string
  country_code?: string
  postal_code?: string
  inttra_company_id?: string
  vat_no?: string | null
  tin?: string | null
  credit_limit?: number | null
  /** Fields the server hid from this user (null above), e.g. credit_limit without the Finance right */
  masked_fields?: string[]
  addr_street_ln?: string | null
  addr_city?: string | null
  addr_country?: string | null
  docs?: {
    br_form?: string
    vat_certificate?: string
    svat_certificate?: string
    tin_certificate?: string
    form20?: string
  }
}

/** Fetch all KYC requests with full details - used by Finance for their review queue. */
export function apiGetKycRequests(): Promise<KycRequestRecord[]> {
  return get<KycRequestRecord[]>('/kyc/kyc-requests/requests')
}

/**
 * Disabled - the fan-out pattern (one GET /clients/clients/{id}/contacts per client)
 * spams the backend. Returns an empty list until the backend provides a bulk endpoint.
 */
export function apiGetContactPersons(): Promise<ContactPersonRecord[]> {
  return Promise.resolve([])
}

/** One client's contacts (GET /clients/clients/{cli_id}/contacts answers only cpid and name). */
export function apiGetClientContacts(client: { cli_id: number; name: string }): Promise<ContactPersonRecord[]> {
  return get<Array<{ cpid: number; name: string | null }>>(`/clients/clients/${client.cli_id}/contacts`)
    .then(rows => rows.map(r => ({
      cp_id: r.cpid, name: r.name, email: null, whatsapp: null, wechat: null, cli_id: client.cli_id, client_name: client.name,
    })))
}

export function apiGetClientsDb(): Promise<ClientRecord[]> {
  return get<ClientRecord[]>('/clients/clients')
}

export function apiGetClientKycStatus(cli_id: number): Promise<boolean> {
  // Backend returns fetchall() → array; grab the first row's value
  return get<Array<{ kyc_completed: boolean }>>(`/clients/clients/${cli_id}/kyc-status`)
    .then(rows => rows[0]?.kyc_completed === true)
}

// ---------------------------------------------------------------------------
// KYC Stage
// ---------------------------------------------------------------------------

/** Update KYC stage for a client in the kyc_request table. */
// Must match the backend KYCStage enum (client_kyc_types.py); anything else is refused with 422
export type KycStage = 'kyc_uninitiated' | 'kyc_pending' | 'documents_submitted' | 'kyc_completed'

export function apiUpdateKycStage(cliId: number, stage: KycStage): Promise<Record<string, unknown>> {
  return patch<Record<string, unknown>>(`/kyc/kyc-requests/clients/${cliId}/stage?stage=${encodeURIComponent(stage)}`)
}

// ── Customer owners (RBAC Phase 4) ───────────────────────────────────────────

export type AssignmentKind = 'sales' | 'cs'

/** One owner of a customer, current or past (valid_to set and passed). */
export interface AssignmentRow {
  assign_id: number
  cli_id: number
  emp_id: number
  name: string | null
  kind: AssignmentKind
  is_primary: boolean
  valid_from: string
  valid_to: string | null
  /** null for rows the system made (automatic or backfill) */
  assigned_by: number | null
  reason: string | null
}

export interface AssignmentNew {
  emp_id: number
  kind: AssignmentKind
  is_primary?: boolean
  /** ISO time in the future: the end of a cover */
  valid_to?: string
  reason?: string
}

export function apiListAssignments(cliId: number): Promise<AssignmentRow[]> {
  return get<AssignmentRow[]>(`/clients/clients/${cliId}/assignments`)
}

/** 422 when the person is not active in the matching department; 409 when they already own that kind. */
export function apiAddAssignment(cliId: number, data: AssignmentNew): Promise<AssignmentRow> {
  return post<AssignmentRow>(`/clients/clients/${cliId}/assignments`, data)
}

export function apiEndAssignment(cliId: number, assignId: number): Promise<AssignmentRow> {
  return patch<AssignmentRow>(`/clients/clients/${cliId}/assignments/${assignId}/end`, {})
}
