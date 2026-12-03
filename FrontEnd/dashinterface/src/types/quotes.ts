// ==================== QUOTATIONS ====================
export type RateType = 'Spot' | 'Contractual' | 'NAC' | 'Volume-based' | 'Convoy'
export type QuoteType = 'FCA' | 'Domestic Included' | 'Drayage' | 'DDP'
export type QuoteStatus = 'Draft' | 'Awaiting Approval' | 'Approved' | 'Sent' | 'Confirmed' | 'Lost'

export interface QuoteLine {
  id: string
  shipping_line: string        // e.g. 'Maersk', 'CMA CGM', 'MSC', 'Hapag-Lloyd'
  rate_type: RateType
  base_rate_usd: number        // procurement-validated rate from carrier
  transit_days: number
  free_time_days: number       // detention / demurrage free days at destination
  transshipment_points: string // e.g. 'Direct' / 'Singapore' / 'Singapore + Jebel Ali'
  destination_charges_usd: number
}

export interface Quote {
  id: string
  inquiry_id?: string          // optional - quotes can exist without an inquiry
  customer_name: string
  origin: string
  destination: string
  quote_type: QuoteType
  margin_pct: number           // applied as a percentage on the base rate
  status: QuoteStatus
  created_at: string
  created_by: number           // employee_id
  approver_id?: number         // SBU head who needs to approve (when below margin floor)
  approval_reason?: string     // why this needs approval (e.g. "margin 3% < min 5%")
  lines: QuoteLine[]
}
