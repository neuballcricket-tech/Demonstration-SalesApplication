import { useState, useEffect, useRef } from 'react'
import { Check } from 'lucide-react'
import { EMPLOYEES, CUSTOMER_TYPES, type Customer, type CustomerTier, type PaymentTerms, type CustomerType } from '../../types'
import { Button, Checkbox, Field, Input, Modal, NumberInput, Select, Textarea, type Option } from '../ui'

interface CustomerEditModalProps {
  customer: Customer
  onSave: (customerName: string, patch: Partial<Omit<Customer, 'id'>>) => void
  onClose: () => void
}

const TIER_OPTIONS: Option[] = (['Key Account', 'Regular', 'Walk-in'] as CustomerTier[]).map(t => ({ value: t, label: t }))
const PAYMENT_OPTIONS: Option[] = (['Pay Upfront', '30-Day Credit', '60-Day Credit'] as PaymentTerms[]).map(p => ({ value: p, label: p }))
const CUSTOMER_TYPE_OPTIONS: Option[] = [{ value: '', label: 'Not set' }, ...CUSTOMER_TYPES.map(t => ({ value: t, label: t }))]
const SALESPERSON_OPTIONS: Option[] = [
  { value: '', label: 'Not assigned' },
  ...EMPLOYEES.filter(e => e.role === 'Sales Executive').map(e => ({ value: String(e.id), label: e.name })),
]

export default function CustomerEditModal({ customer, onSave, onClose }: CustomerEditModalProps) {
  const [tier, setTier] = useState<CustomerTier>(customer.tier)
  const [payment, setPayment] = useState<PaymentTerms>(customer.payment_terms)
  const [location, setLocation] = useState(customer.location)
  const [email, setEmail] = useState(customer.contact_email ?? '')
  const [phone, setPhone] = useState(customer.contact_phone ?? '')
  const [contactPerson, setContactPerson] = useState(customer.contact_person ?? '')
  const [customerType, setCustomerType] = useState<CustomerType | ''>(customer.customer_type ?? '')
  const [assignedSalesperson, setAssignedSalesperson] = useState<number | ''>(customer.assigned_salesperson_id ?? '')
  const [notes, setNotes] = useState(customer.notes ?? '')
  const [margin, setMargin] = useState(customer.min_margin_pct)
  const [blacklisted, setBlacklisted] = useState(customer.blacklisted)
  const [creditHold, setCreditHold] = useState(customer.credit_hold)
  // Save guard: a repeat press (double click, held Enter) sends one update per dialog
  const savedRef = useRef(false)

  // Reset form when customer changes
  useEffect(() => {
    setTier(customer.tier)
    setPayment(customer.payment_terms)
    setLocation(customer.location)
    setEmail(customer.contact_email ?? '')
    setPhone(customer.contact_phone ?? '')
    setContactPerson(customer.contact_person ?? '')
    setCustomerType(customer.customer_type ?? '')
    setAssignedSalesperson(customer.assigned_salesperson_id ?? '')
    setNotes(customer.notes ?? '')
    setMargin(customer.min_margin_pct)
    setBlacklisted(customer.blacklisted)
    setCreditHold(customer.credit_hold)
  }, [customer])

  const handleSave = () => {
    if (savedRef.current) return
    savedRef.current = true
    onSave(customer.name, {
      tier,
      payment_terms: payment,
      location,
      min_margin_pct: margin,
      blacklisted,
      credit_hold: creditHold,
      notes: notes || undefined,
      contact_email: email || undefined,
      contact_phone: phone || undefined,
      contact_person: contactPerson || undefined,
      customer_type: customerType || undefined,
      assigned_salesperson_id: assignedSalesperson || undefined,
    })
    onClose()
  }

  return (
    <Modal
      isOpen
      onClose={onClose}
      title="Edit Customer"
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" icon={<Check size={14} aria-hidden="true" />} onClick={handleSave}>Save Changes</Button>
        </>
      }
    >
      <p className="m-0 text-control text-fg-muted">
        <span className="mr-2 font-mono text-label">{customer.id}</span>
        {customer.name}
      </p>

      <div className="grid grid-cols-2 gap-x-4 gap-y-3">
        <Field label="Tier">
          {ids => <Select {...ids} value={tier} onChange={v => setTier(v as CustomerTier)} options={TIER_OPTIONS} />}
        </Field>
        <Field label="Payment Terms">
          {ids => <Select {...ids} value={payment} onChange={v => setPayment(v as PaymentTerms)} options={PAYMENT_OPTIONS} />}
        </Field>
        <Field label="Customer Type">
          {ids => <Select {...ids} value={customerType} onChange={v => setCustomerType(v as CustomerType | '')} options={CUSTOMER_TYPE_OPTIONS} />}
        </Field>
        <Field label="Assigned Salesperson">
          {ids => (
            <Select
              {...ids}
              value={String(assignedSalesperson)}
              onChange={v => setAssignedSalesperson(v ? Number(v) : '')}
              options={SALESPERSON_OPTIONS}
            />
          )}
        </Field>
        <Field label="Location" className="col-span-2">
          {ids => <Input {...ids} value={location} onChange={e => setLocation(e.target.value)} placeholder="e.g. Colombo, Sri Lanka" />}
        </Field>
        <Field label="Contact Person">
          {ids => <Input {...ids} value={contactPerson} onChange={e => setContactPerson(e.target.value)} placeholder="Primary contact name" />}
        </Field>
        <Field label="Contact Email">
          {ids => <Input {...ids} value={email} onChange={e => setEmail(e.target.value)} placeholder="email@example.com" />}
        </Field>
        <Field label="Contact Phone">
          {ids => <Input {...ids} value={phone} onChange={e => setPhone(e.target.value)} placeholder="+94..." />}
        </Field>
        <Field label="Min Margin %">
          {ids => <NumberInput {...ids} value={margin} onChange={e => setMargin(Number(e.target.value))} min={0} max={100} step={0.5} />}
        </Field>
        <Field label="Notes" className="col-span-2">
          {ids => <Textarea {...ids} value={notes} onChange={e => setNotes(e.target.value)} placeholder="Internal notes..." />}
        </Field>
      </div>

      <div className="flex gap-4">
        <Checkbox checked={blacklisted} onChange={setBlacklisted} className={blacklisted ? 'text-danger' : 'text-fg-label'}>
          Blacklisted
        </Checkbox>
        <Checkbox checked={creditHold} onChange={setCreditHold} className={creditHold ? 'text-warning' : 'text-fg-label'}>
          Credit Hold
        </Checkbox>
      </div>
    </Modal>
  )
}
