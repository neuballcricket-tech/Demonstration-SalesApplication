import type { Dispatch, SetStateAction } from 'react'
import { nowStamp, type Inquiry, type Customer, type WorkflowStage, type ClientRecord } from '../../types'
import {
  apiCreateInquiry, apiCreateInquiryOldNew, apiCreateInquiryOldOld,
  apiUpdateClient, apiAdvanceWorkflow, type KycPendingClient,
} from '../../api'
import { uuid } from '../mappers'
import type { Flash } from '../types'

// What these handlers read from App's render: state values and setters, and flash.
export type InquiryActionDeps = {
  activeEmployeeId: number
  customers: Customer[]
  setInquiries: Dispatch<SetStateAction<Inquiry[]>>
  setClientList: Dispatch<SetStateAction<ClientRecord[]>>
  setCustomers: Dispatch<SetStateAction<Customer[]>>
  setKycPendingClients: Dispatch<SetStateAction<KycPendingClient[]>>
  flash: Flash
}

// Creating inquiries and updating customers. Called in App's render with that render's values, so each
// handler sees the same state its closure in App saw.
export function createInquiryActions(deps: InquiryActionDeps) {
  const { activeEmployeeId, customers, setInquiries, setClientList, setCustomers, setKycPendingClients, flash } = deps
  // Resolves once the backend has saved the inquiry; rejects (after removing the optimistic row
  // and showing the error) if it fails, so callers can keep the user's input on failure.
  const addInquiry = (data: Omit<Inquiry, 'id' | 'created_at' | 'status' | 'completed_at' | 'followup_note' | 'inquiry_text'>): Promise<Inquiry> => {
    const tempId = `INQ-${uuid()}`
    const stamp = nowStamp()
    const tempInq: Inquiry = {
      ...data,
      id: tempId,
      inquiry_text: data.request,
      status: 'pending',
      created_at: stamp,
      workflow_stage: 'rate-check',   // backend auto-creates workflow at rate_check_in_progress
      recorded_by: activeEmployeeId,
    }
    setInquiries(prev => [tempInq, ...prev])
    // Route to the correct create endpoint based on client / contact identity.
    const sharedFields = {
      origin:           data.origin,
      destination:      data.destination,
      delivery_type:    data.delivery_type,
      sbu:              data.sbu,
      priority:         data.priority,
      incoterm:         data.incoterm,
      cargo_ready_date: data.cargo_ready_date,
      preferred_rate:   data.preferred_rate,
      remark:           data.remark,
      preferred_liners: data.preferred_liners,
      containers:       data.containers,
    }
    const apiCall = (data.cli_id && data.cpid)
      // Case 3 - existing client + existing contact
      ? apiCreateInquiryOldOld({ cli_id: data.cli_id, cp_id: data.cpid, ...sharedFields })
      : data.cli_id
        // Case 2 - existing client + new contact
        ? apiCreateInquiryOldNew({
            cli_id:              data.cli_id,
            channel:             data.channel,
            contact_person:      data.contact_person,
            contact_designation: data.contact_designation,
            contact_channel_id:  data.contact_channel_id,
            ...sharedFields,
          })
        // Case 1 - new client + new contact (original path)
        : apiCreateInquiry({
            customer_name:       data.customer_name,
            request:             data.request,
            channel:             data.channel,
            employee_id:         data.employee_id,
            commodity_type:      data.commodity_type,
            container_type:      data.container_type,
            container_qty:       data.container_qty,
            cargo_weight:        data.cargo_weight,
            is_fcl:              data.is_fcl,
            contact_person:      data.contact_person,
            contact_designation: data.contact_designation,
            contact_channel_id:  data.contact_channel_id,
            ...sharedFields,
          })
    return apiCall.then(created => {
      // Replace temp UUID with backend IDs; keep all optimistic fields intact
      setInquiries(prev => prev.map(i =>
        i.id === tempId
          ? {
              ...i,
              id:       String(created.inq_id),
              inq_id:   created.inq_id,
              cli_id:   created.cli_id,
              cpid:     created.cpid,
              com_ids:  created.com_ids,
              cont_ids: created.cont_ids,
              containers: i.containers?.map((container, index) => ({
                ...container,
                cont_id: created.cont_ids?.[index] ?? container.cont_id,
              })),
            }
          : i
      ))
      // Workflow is auto-created at rate_check_in_progress by the backend inquiry endpoint.
      // No manual apiCreateWorkflowEntry call needed.
      // If this was a new client (Case 1), add them to the client and customer lists and the KYC pending
      // queue immediately. In the client list, the next inquiry for this name goes to the existing client
      // instead of creating a duplicate one.
      if (!data.cli_id && created.cli_id) {
        setClientList(prev => prev.some(c => c.cli_id === created.cli_id) ? prev : [...prev, {
          cli_id: created.cli_id, name: data.customer_name, vat_no: null, credit_limit: null, kyc_completed: false, city: null,
        }])
        setCustomers(prev => {
          if (prev.some(c => c.name.toLowerCase() === data.customer_name.toLowerCase())) return prev
          return [...prev, {
            id:            String(created.cli_id),
            name:          data.customer_name,
            location:      '',
            tier:          'Regular'     as const,
            payment_terms: 'Pay Upfront' as const,
            blacklisted:   false,
            credit_hold:   false,
            min_margin_pct: 0,
            kyc_status:    'not_started' as const,
          }]
        })
        // Also add to KYC pending queue so CS's KYC tab shows this client without re-login
        setKycPendingClients(prev => {
          if (prev.some(c => c.cli_id === created.cli_id)) return prev
          return [...prev, { cli_id: created.cli_id, name: data.customer_name }]
        })
      }
      flash(`Inquiry created for ${data.customer_name}`)
      return { ...tempInq, id: String(created.inq_id), inq_id: created.inq_id, cli_id: created.cli_id, cpid: created.cpid }
    }).catch(err => {
      console.error('Create inquiry failed:', err)
      // Remove the optimistic temp item so it doesn't linger as a duplicate
      setInquiries(prev => prev.filter(i => i.id !== tempId))
      flash(`ERROR saving inquiry: ${(err as Error).message}`)
      throw err
    })
  }

  // Of the edited fields only the location has a backend client field (addr_city), saved with
  // PATCH /clients/clients/{cli_id}; the rest stay in this session. Resolves once saved; on failure
  // the edit is undone, the error shown, and the promise rejects. The dialog closes on Save, so a
  // newer edit can land while this save runs: the undo touches only the fields that still hold the
  // values this edit set.
  const updateCustomer = (customerName: string, patch: Partial<Omit<Customer, 'id'>>): Promise<void> => {
    const before = customers.find(c => c.name === customerName)
    if (!before) return Promise.resolve()
    setCustomers(prev => prev.map(c =>
      c.name === customerName ? { ...c, ...patch } : c
    ))
    const location = patch.location?.trim()
    const cliId = Number(before.id)
    if (!location || location === before.location || !Number.isInteger(cliId) || cliId <= 0) return Promise.resolve()
    return apiUpdateClient(cliId, { addr_city: location }).then(() => {}, (err: Error) => {
      const changed = (Object.keys(patch) as Array<keyof typeof patch>).filter(key => patch[key] !== before[key])
      setCustomers(prev => prev.map(c => {
        if (c.name !== customerName) return c
        const undone: Record<string, unknown> = { ...c }
        for (const key of changed) if (c[key] === patch[key]) undone[key] = before[key]
        return undone as unknown as Customer
      }))
      flash(`Could not update customer ${customerName}: ${err.message}`)
      throw err
    })
  }

  // Local only: the KYC steps already saved the KYC stage on the backend
  const updateCustomerKyc = (customerName: string, kycStatus: 'not_started' | 'pending_customer' | 'approved') => {
    setCustomers(prev => prev.map(c =>
      c.name === customerName ? { ...c, kyc_status: kycStatus } : c
    ))
  }

  const autoAdvanceForCustomer = (customerName: string, targetStage: WorkflowStage) => {
    setInquiries(prev => prev.map(inq => {
      if (inq.customer_name.toLowerCase() !== customerName.toLowerCase()) return inq
      if (inq.status === 'completed') return inq
      // Only advance inquiries that are actually in KYC stages
      const kycStages = ['kyc-pending', 'kyc-verification']
      if (inq.workflow_stage && kycStages.includes(inq.workflow_stage)) {
        apiAdvanceWorkflow(inq.id, targetStage, inq.inq_id).catch(err => console.error('Auto-advance workflow failed:', err))
        return { ...inq, workflow_stage: targetStage }
      }
      return inq
    }))
  }
  return { addInquiry, updateCustomer, updateCustomerKyc, autoAdvanceForCustomer }
}

export type InquiryActions = ReturnType<typeof createInquiryActions>
