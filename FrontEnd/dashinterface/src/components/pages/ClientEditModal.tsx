import { useRef, useState } from 'react'
import type { ClientPatch } from '../../api'
import type { ClientRecord } from '../../types'
import { Button, Checkbox, Field, Input, Modal } from '../ui'

const fields = [
  ['name', 'Customer name'],
  ['vat_no', 'VAT number'],
  ['tin', 'TIN'],
  ['addr_street_ln', 'Street address'],
  ['addr_city', 'City'],
] as const

export default function ClientEditModal({ client, onSave, onClose }: {
  client: ClientRecord
  onSave: (patch: ClientPatch) => Promise<void>
  onClose: () => void
}) {
  const [draft, setDraft] = useState(client)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const pending = useRef(false)
  const patch: ClientPatch = {}
  for (const [key] of fields) {
    const value = draft[key]?.trim() ?? ''
    if (value === (client[key]?.trim() ?? '')) continue
    if (key === 'name') patch.name = value
    else patch[key] = value || null
  }
  if (!!draft.kyc_completed !== !!client.kyc_completed) patch.kyc_completed = !!draft.kyc_completed
  const canSave = draft.name.trim() !== '' && Object.keys(patch).length > 0

  const save = async () => {
    if (pending.current || !canSave) return
    pending.current = true
    setSaving(true)
    setError('')
    try {
      await onSave(patch)
    } catch {
      setError('Could not save this customer. Check the details and try again.')
    } finally {
      pending.current = false
      setSaving(false)
    }
  }

  return (
    <Modal isOpen title="Edit Customer" onClose={() => { if (!pending.current) onClose() }}
      footer={
        <>
          <Button disabled={saving} onClick={onClose}>Cancel</Button>
          <Button variant="primary" disabled={!canSave} isPending={saving} onClick={save}>Save Changes</Button>
        </>
      }
    >
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {fields.map(([key, label]) => (
          <Field key={key} label={label} className={key === 'name' ? 'sm:col-span-2' : undefined}>
            {ids => <Input {...ids} disabled={saving} required={key === 'name'} value={draft[key] ?? ''}
              onChange={e => setDraft({ ...draft, [key]: e.target.value })} />}
          </Field>
        ))}
        <Checkbox isDisabled={saving} checked={!!draft.kyc_completed}
          onChange={checked => setDraft({ ...draft, kyc_completed: checked })}>
          KYC completed
        </Checkbox>
        {error && <p role="alert" className="text-danger sm:col-span-2">{error}</p>}
      </div>
    </Modal>
  )
}
