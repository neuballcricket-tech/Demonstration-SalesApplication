// ==================== SHIPMENTS ====================
export type ShipmentStatus = 'Booked' | 'In Transit' | 'At Transshipment' | 'Out for Delivery' | 'Delivered' | 'Delayed'

export interface ShipmentLeg {
  id: string
  port: string                 // 'Colombo' / 'Singapore' / 'Hamburg'
  type: 'Origin' | 'Transshipment' | 'Destination'
  expected_at: string          // ISO date
  actual_at?: string
  status: 'Pending' | 'Arrived' | 'Departed' | 'Delayed'
}

export interface Shipment {
  id: string
  quote_id: string
  customer_name: string
  origin: string
  destination: string
  shipping_line: string
  status: ShipmentStatus
  booked_at: string
  expected_delivery: string
  pod_received?: string        // proof-of-delivery date when delivered
  legs: ShipmentLeg[]
}
