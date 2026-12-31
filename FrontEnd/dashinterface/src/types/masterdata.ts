export interface PortRecord {
  unlocode: string
  name: string
  country: string
}

/** UN/LOCODE lookup - keyed by port name (matches PortRecord.name) */
export const PORT_UNLOCODES: Record<string, string> = {
  'Colombo': 'LKCMB',
  'Hamburg': 'DEHAM',
  'Rotterdam': 'NLRTM',
  'Singapore': 'SGSIN',
  'Dubai': 'AEDXB',
  'Mumbai': 'INBOM',
  'Shanghai': 'CNSHA',
  'Antwerp': 'BEANR',
  'Felixstowe': 'GBFXT',
  'Jebel Ali': 'AEJEA',
  'Nhava Sheva': 'INNSA',
  'Chennai': 'INMAA',
}

/** Build datalist <option> elements for a port list - provides both Port/Country and UNLOCODE entries */
export function portOptions(ports: PortRecord[]): { value: string; label?: string }[] {
  const opts: { value: string; label?: string }[] = []
  for (const p of ports) {
    const display = `${p.name}/${p.country}`
    const code = p.unlocode || PORT_UNLOCODES[p.name]
    opts.push({ value: display, label: code })
    if (code) opts.push({ value: code, label: display })
  }
  return opts
}

export interface LinerRecord {
  lin_id: number
  name: string
  scac?: string | null
  is_on_intra: boolean
  has_portal: boolean
}

/** Display helper: "Name – SCAC" when SCAC is available, otherwise just name. */
export function linerDisplay(l: LinerRecord): string {
  return l.scac ? `${l.name} – ${l.scac}` : l.name
}

/** Resolve a backend liner ID using the same records as the liner dropdown. */
export function resolveLinerName(liners: readonly LinerRecord[], linerId: number | null | undefined): string | undefined {
  return linerId == null ? undefined : liners.find(liner => liner.lin_id === linerId)?.name
}

export interface TradeLaneRecord {
  trln_id: number
  trln_name: string
}

export interface ContactPersonRecord {
  cp_id: number
  name: string | null
  email: string | null
  whatsapp: string | null
  wechat: string | null
  designation?: string | null
  phone?: string | null
  cli_id: number
  client_name: string
}

export interface EmployeeRecord {
  emp_id: number
  name: string
  desig: string | null
  dept: string | null
}

/** Contact person as nested in the GET /clients/clients response. */
export interface ClientContactRecord {
  cpid: number
  cli_id: number
  emp_id: number | null
  name: string
  email: string | null
  whatsapp: string | null
  wechat: string | null
  updated_by: number | null
  updated_at: string | null
  designation: string | null
  phone: string | null
}

/** Matches the response shape of GET /clients/clients. */
export interface ClientRecord {
  cli_id: number
  name: string
  vat_no: string | null
  tin: string | null
  credit_limit: number | null
  kyc_completed: boolean | null
  addr_street_ln: string | null
  addr_city: string | null
  addr_country: string | null
  assigned_to: number | null
  updated_by: number | null
  updated_at: string | null
  emp_id: number | null
  client_type: string | null
  contacts: ClientContactRecord[]
  // KYC fields (from latest kyc_request)
  document_submission_deadline: string | null
  country_code: string | null
  postal_code: string | null
  inttra_company_id: string | null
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
  /** Fields the server hid from this user (null above), e.g. credit_limit without the Finance right (RBAC Phase 5) */
  masked_fields?: string[]
}
