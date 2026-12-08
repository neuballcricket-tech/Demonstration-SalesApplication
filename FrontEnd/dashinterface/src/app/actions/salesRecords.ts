import type { Dispatch, SetStateAction } from 'react'
import {
  nowStamp,
  type Inquiry, type Task, type Followup, type Customer,
  type Quote, type QuoteStatus, type Shipment, type ShipmentStatus, type WorkflowStage,
} from '../../types'
import { apiCreateFollowup, apiAdvanceWorkflow, BACKEND_ACTOR_ID } from '../../api'
import { uuid } from '../mappers'
import type { Flash } from '../types'

// What these handlers read from App's render: state values and setters, and flash.
export type SalesRecordActionDeps = {
  inquiries: Inquiry[]
  customers: Customer[]
  quotes: Quote[]
  shipments: Shipment[]
  setFollowups: Dispatch<SetStateAction<Followup[]>>
  setInquiries: Dispatch<SetStateAction<Inquiry[]>>
  setQuotes: Dispatch<SetStateAction<Quote[]>>
  setShipments: Dispatch<SetStateAction<Shipment[]>>
  setTasks: Dispatch<SetStateAction<Task[]>>
  flash: Flash
}

// Follow-ups, quotes, shipments and tasks. Called in App's render with that render's values, so each
// handler sees the same state its closure in App saw.
export function createSalesRecordActions(deps: SalesRecordActionDeps) {
  const { inquiries, customers, quotes, shipments, setFollowups, setInquiries, setQuotes, setShipments, setTasks, flash } = deps
  const addFollowup = (
    customerName: string,
    note: string,
    completionFlag: boolean,
    employeeId: number = 1,
  ) => {
    const target = inquiries.find(
      i => i.customer_name.toLowerCase() === customerName.toLowerCase() &&
        (completionFlag ? i.status === 'pending' : true),
    )
    const stamp = nowStamp()
    const newFup: Followup = {
      id: `FUP-${uuid()}`,
      inquiry_id: target?.id,
      customer_name: customerName,
      note: note || (completionFlag ? 'Completed' : 'Follow-up logged'),
      employee_id: employeeId,
      created_at: stamp,
      completion_flag: completionFlag,
    }
    setFollowups(prev => [newFup, ...prev])
    // Persist to backend
    apiCreateFollowup({
      customer_name: customerName,
      note: newFup.note,
      completion_flag: completionFlag,
      employee_id: BACKEND_ACTOR_ID,
    }).then(created => {
      setFollowups(prev => prev.map(f => f.id === newFup.id ? created : f))
    }).catch(err => console.error('Create followup failed:', err))

    if (completionFlag && target) {
      setInquiries(prev =>
        prev.map(i =>
          i.id === target.id
            ? { ...i, status: 'completed', completed_at: stamp, followup_note: newFup.note }
            : i,
        ),
      )
      flash(`Marked ${customerName} as completed`)
    } else if (completionFlag && !target) {
      flash(`Logged follow-up - no pending inquiry found for "${customerName}"`)
    } else {
      flash(`Follow-up logged for ${customerName}`)
    }
  }

  const completeInquiryById = (id: string) => {
    const target = inquiries.find(i => i.id === id)
    if (!target || target.status === 'completed') return
    addFollowup(target.customer_name, 'Marked complete from list', true, target.employee_id)
  }

  // Adds a quote and auto-routes to 'Awaiting Approval' when margin is under
  // the customer's min_margin_pct floor. Kept in this session only: the backend has no /quotes route
  // (workflow quotations go through POST /quotations/ in Workspace).
  const addQuote = (q: Omit<Quote, 'id' | 'created_at' | 'status' | 'approval_reason'>): Quote => {
    const cust = customers.find(c => c.name.toLowerCase() === q.customer_name.toLowerCase())
    const needsApproval = !!cust && q.margin_pct < cust.min_margin_pct
    const newQ: Quote = {
      ...q,
      id: `QUO-${uuid()}`,
      created_at: nowStamp(),
      status: needsApproval ? 'Awaiting Approval' : 'Draft',
      approval_reason: needsApproval ? `margin ${q.margin_pct}% < min ${cust!.min_margin_pct}%` : undefined,
    }
    setQuotes(prev => [newQ, ...prev])
    flash(needsApproval ? `Quote pending approval (${cust!.name} floor ${cust!.min_margin_pct}%)` : `Quote saved as ${newQ.status}`)
    return newQ
  }

  const setQuoteStatus = (id: string, status: QuoteStatus) => {
    setQuotes(prev => prev.map(q => q.id === id ? { ...q, status } : q))
    const q = quotes.find(x => x.id === id)
    if (status === 'Sent' && q) {
      // Advance the linked inquiry to quotation-sent stage
      if (q.inquiry_id) {
        setInquiries(prev => prev.map(i =>
          i.id === q.inquiry_id ? { ...i, workflow_stage: 'quotation-sent' as WorkflowStage } : i
        ))
        const inqId = inquiries.find(i => i.id === q.inquiry_id)?.inq_id
        apiAdvanceWorkflow(q.inquiry_id, 'quotation-sent', inqId)
          .catch(() => console.warn('API: advance workflow to quotation-sent failed'))
      }
      flash(`Quote ${id} → Sent · Quotation shared with ${q.customer_name}`)
    }
    else if (status === 'Approved') flash(`Quote ${id} → Approved · ready to send`)
    else if (status === 'Confirmed' && q) flash(`Quote ${id} → Confirmed`)
    else flash(`Quote ${id} → ${status}`)
  }

  const recordShipmentPOD = (id: string) => {
    const s = shipments.find(x => x.id === id)
    setShipments(prev => prev.map(x =>
      x.id === id ? { ...x, status: 'Delivered', pod_received: nowStamp() } : x,
    ))
    if (s) flash(`POD recorded for ${id} · Delivery confirmation emailed to ${s.customer_name}`)
  }

  const advanceShipmentLeg = (shipmentId: string, legId: string) => {
    setShipments(prev => prev.map(s => {
      if (s.id !== shipmentId) return s
      const legs = s.legs.map(leg => {
        if (leg.id !== legId) return leg
        // Cycle Pending → Arrived → Departed; Destination stops at Arrived.
        if (leg.status === 'Pending') return { ...leg, status: 'Arrived' as const, actual_at: nowStamp().slice(0, 10) }
        if (leg.status === 'Arrived' && leg.type !== 'Destination') return { ...leg, status: 'Departed' as const }
        return leg
      })
      // Compute aggregate shipment status from leg progress.
      const allDelivered = legs.every(l => l.type !== 'Destination' || l.status === 'Arrived')
      const transshipmentArrived = legs.some(l => l.type === 'Transshipment' && l.status === 'Arrived' && !legs.some(x => x.type === 'Transshipment' && x.id !== l.id && x.status === 'Departed'))
      let status: ShipmentStatus = s.status
      if (allDelivered) status = 'Delivered'
      else if (transshipmentArrived) status = 'At Transshipment'
      else status = 'In Transit'
      return { ...s, legs, status }
    }))
  }

  // Tasks are kept in this session only: the backend has no /tasks route
  const addTask = (customerName: string, taskText: string, dueDate: string, employeeId: number) => {
    const newTask: Task = {
      id: `TSK-${uuid()}`,
      customer_name: customerName,
      task: taskText,
      status: 'pending',
      due_date: dueDate,
      employee_id: employeeId,
    }
    setTasks(prev => [newTask, ...prev])
    flash(`Task added for ${customerName}`)
  }

  const completeTask = (id: string) => {
    setTasks(prev => prev.map(t => (t.id === id ? { ...t, status: 'completed' } : t)))
  }
  return { addFollowup, completeInquiryById, addQuote, setQuoteStatus, recordShipmentPOD, advanceShipmentLeg, addTask, completeTask }
}

export type SalesRecordActions = ReturnType<typeof createSalesRecordActions>
