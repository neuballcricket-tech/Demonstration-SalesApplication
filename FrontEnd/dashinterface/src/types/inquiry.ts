import type { WorkflowStage } from './workflow'

// Heuristic for "this inquiry is time-critical" - used by Operations page urgency
// section. Spot rates have ~15-min validity windows (per the Friday meeting).
export function isSpotInquiry(text: string): boolean {
  return /\b(?:spot|urgent|asap|right\s+now|immediately|same\s+day|same-day|critical)\b/i.test(text)
}

// ==================== TYPES ====================
export type InquiryStatus = 'pending' | 'completed'

// Strategic Business Units - each runs its own P&L and target.
// Phase 1 covers ocean freight; air + domestic listed for future phases.
export type SBU = 'Ocean Imports' | 'Ocean Exports' | 'Air Freight' | 'Domestic'
export const SBUS: SBU[] = ['Ocean Imports', 'Ocean Exports', 'Air Freight', 'Domestic']

export type DeliveryType = 'port-to-port' | 'door-to-door' | 'port-to-door' | 'door-to-port'

// Priority levels - can be set at creation and changed mid-workflow by Sales or CS.
export type InquiryPriority = 'Low' | 'Medium' | 'High' | 'Urgent'
export const INQUIRY_PRIORITIES: InquiryPriority[] = ['Low', 'Medium', 'High', 'Urgent']

// Commodity types - aligned with HS chapter groupings for accurate classification.
export type CommodityType =
  | 'Live animals; animal products'
  | 'Vegetable products'
  | 'Animal/vegetable fats and oils'
  | 'Prepared foodstuffs; beverages, spirits, tobacco'
  | 'Mineral products'
  | 'Chemicals and allied industries'
  | 'Plastics and rubber'
  | 'Raw hides, skins, leather, furskins'
  | 'Wood, cork, basketware'
  | 'Pulp, paper, paperboard'
  | 'Textiles and textile articles'
  | 'Footwear, headgear, umbrellas'
  | 'Stone, plaster, cement, ceramic, glass'
  | 'Pearls, precious stones/metals'
  | 'Base metals and articles thereof'
  | 'Machinery and electrical equipment'
  | 'Vehicles, aircraft, vessels, transport equipment'
  | 'Optical/medical/precision instruments, clocks'
  | 'Arms and ammunition'
  | 'Miscellaneous manufactured articles - furniture, toys'
  | 'Works of art, collectors\' pieces, antiques'

export const COMMODITY_TYPES: CommodityType[] = [
  'Live animals; animal products',
  'Vegetable products',
  'Animal/vegetable fats and oils',
  'Prepared foodstuffs; beverages, spirits, tobacco',
  'Mineral products',
  'Chemicals and allied industries',
  'Plastics and rubber',
  'Raw hides, skins, leather, furskins',
  'Wood, cork, basketware',
  'Pulp, paper, paperboard',
  'Textiles and textile articles',
  'Footwear, headgear, umbrellas',
  'Stone, plaster, cement, ceramic, glass',
  'Pearls, precious stones/metals',
  'Base metals and articles thereof',
  'Machinery and electrical equipment',
  'Vehicles, aircraft, vessels, transport equipment',
  'Optical/medical/precision instruments, clocks',
  'Arms and ammunition',
  'Miscellaneous manufactured articles - furniture, toys',
  'Works of art, collectors\' pieces, antiques',
]

// Container types - backend Literal codes.
export type ContainerType = '20GP' | '40GP' | '20OT' | '40OT' | '40HC' | '20RF' | '40RF' | '20FR' | '40FR' | 'TANKER'
export const CONTAINER_TYPES: ContainerType[] = ['20GP', '40GP', '20OT', '40OT', '40HC', '20RF', '40RF', '20FR', '40FR', 'TANKER']
/** Human-readable labels for container types (UI display only). */
export const CONTAINER_TYPE_LABELS: Record<ContainerType, string> = {
  '20GP': '20 GP', '40GP': '40 GP', '40HC': '40 HC',
  '20RF': '20 Reefer', '40RF': '40 Reefer',
  '20OT': '20 Open Top', '40OT': '40 Open Top',
  '20FR': '20 Flat Rack', '40FR': '40 Flat Rack',
  'TANKER': 'Tanker',
}

// Container line - one entry per container in a multi-container inquiry.
export interface ContainerLine {
  containerType: ContainerType
  quantity: number
  weight: number | ''
  commodityType: string
  commodityName: string
  destination: string
  isFcl: boolean
  zipCode: string
  doorAgents: string[]
  freeTime: number | ''
  // Backend fields (ContainerNew / container table)
  temperature?: number       // reefer set-point in °C
  address?: string           // door-delivery address (distinct from zip code)
  hs_code?: string           // commodity HS tariff code (CommodityNew.hs_code)
  description?: string       // commodity description (CommodityNew.description)
  internal_reference?: string // PO number or internal reference
  com_id?: number            // backend commodity row PK - required for PATCH /commodities/{com_id}
  cont_id?: number           // backend container row PK - required for PATCH /containers/{cont_id}
}

export const emptyContainerLine = (): ContainerLine => ({
  containerType: '20GP',
  quantity: 1,
  weight: '',
  commodityType: '',
  commodityName: '',
  destination: '',
  isFcl: true,
  zipCode: '',
  doorAgents: [],
  freeTime: '',
})

export interface Inquiry {
  id: string
  customer_name: string
  inquiry_text?: string  // frontend-only - no backend column
  request?: string       // frontend-only - auto-generated label
  origin: string         // where cargo ships from (e.g. 'Colombo')
  destination: string    // where cargo ships to   (e.g. 'Hamburg')
  delivery_type: DeliveryType
  channel?: 'WhatsApp' | 'Email' | 'Phone' | 'WeChat'  // frontend-only - stored in contact record
  sbu: SBU
  employee_id: number
  status: InquiryStatus
  created_at: string
  completed_at?: string
  followup_note?: string
  workflow_stage?: WorkflowStage
  priority?: InquiryPriority        // settable at creation, changeable mid-workflow
  commodity_type?: string             // cargo commodity classification (HS description or legacy category)
  container_type?: ContainerType     // structured container size/type
  container_qty?: number             // number of containers requested
  cargo_weight?: number              // cargo weight in kg
  is_fcl?: boolean                   // true = FCL, false = LCL
  remark?: string                    // special instructions / notes
  contact_person?: string            // name of the person who made the inquiry
  contact_designation?: string       // job title / role of the contact person
  contact_channel_id?: string        // channel-specific: email address, WhatsApp number, or phone number
  containers?: ContainerLine[]       // multi-container support
  preferred_liners?: string[]        // multiple preferred shipping lines
  recorded_by?: number               // employee_id of the person who created this inquiry
  // Backend fields - populated after successful API create / fetch
  inq_id?: number          // backend integer PK (inquiry table)
  cli_id?: number          // backend client ID
  cpid?: number            // backend contact-person ID
  rfq_ref?: number         // backend RFQ reference
  com_ids?: number[]       // backend commodity row IDs
  cont_ids?: number[]      // backend container row IDs
  quotation_id?: number    // backend quotation PK - set when quotation is created in prepare-quotation
  kyc_completed?: boolean  // true when the client's KYC stage is 'kyc_completed' (from inquiry list response)
  incoterm?: string        // trade term: FOB / CIF / EXW / DDP …
  cargo_ready_date?: string // ISO date when cargo is ready to ship
  preferred_rate?: number  // client's target buy rate (USD)
}

// ==================== PARSER ====================
export function parseInquiry(text: string): {
  customer: string
  request: string
  origin: string
  destination: string
  channel: 'WhatsApp' | 'Email' | 'Phone'
} {
  const lower = text.toLowerCase()

  let customer = ''
  const custMatch = text.match(/customer\s+([A-Z][A-Za-z0-9 &.-]{1,40}?)(?=\s+(?:requested|asked|needs|wants|wanted|inquired|is|has|will)|[.,])/i)
  if (custMatch) customer = custMatch[1].trim()
  if (!customer) customer = 'Unknown Customer'

  let request = ''
  const reqMatch = text.match(/(\d+\s*(?:x\s*\d+ft|reefer|dry|ft)?\s*containers?)/i) || text.match(/(\d+\s*(?:tons?|pallets?|crates?|boxes?))/i)
  if (reqMatch) request = reqMatch[1].trim()
  if (!request) request = 'See message'

  // Origin: "from <Place>" - only matches when followed by " to <Place>" or end-of-route punctuation,
  // so "from Customer ABC" (about a sender) is less likely to be misread as origin.
  let origin = ''
  const originMatch = text.match(/\bfrom\s+([A-Z][A-Za-z .-]{2,30}?)(?=\s+to\s+[A-Z]|[.,]|\s+by|\s+on|$)/)
  if (originMatch) origin = originMatch[1].trim()
  if (!origin) origin = 'TBD'

  let destination = ''
  const destMatch = text.match(/\bto\s+([A-Z][A-Za-z .-]{2,30}?)(?=[.,]|\s+by|\s+on|\s+next|\s+this|$)/)
  if (destMatch) destination = destMatch[1].trim()
  if (!destination) destination = 'TBD'

  let channel: 'WhatsApp' | 'Email' | 'Phone' = 'Email'
  if (lower.includes('whatsapp') || lower.includes('wa ')) channel = 'WhatsApp'
  else if (lower.includes('call') || lower.includes('phone')) channel = 'Phone'

  return { customer, request, origin, destination, channel }
}
