import { useState, useRef, useEffect, useId } from 'react'
import { createPortal } from 'react-dom'
import { apiCreatePort, apiValidatePort, type PortNew, type ValidatedPort } from '../../api'

// ---------------------------------------------------------------------------
// Curated port list
// ---------------------------------------------------------------------------

interface CuratedPort {
  code: string   // 5-char UN/LOCODE
  label: string  // "City, Country" for display
}

const CURATED_PORTS: CuratedPort[] = [
  // Sri Lanka
  { code: 'LKCMB', label: 'Colombo, Sri Lanka' },
  // Middle East
  { code: 'AEJEA', label: 'Jebel Ali, UAE' },
  { code: 'OMSLL', label: 'Salalah, Oman' },
  { code: 'QAHMD', label: 'Hamad Port, Qatar' },
  // Southeast Asia
  { code: 'SGSIN', label: 'Singapore' },
  { code: 'MYPKG', label: 'Port Klang, Malaysia' },
  // India
  { code: 'INNSA', label: 'Nhava Sheva, India' },
  { code: 'INMAA', label: 'Chennai, India' },
  { code: 'INMUN', label: 'Mundra, India' },
  // Europe
  { code: 'NLRTM', label: 'Rotterdam, Netherlands' },
  { code: 'DEHAM', label: 'Hamburg, Germany' },
  { code: 'BEANR', label: 'Antwerp, Belgium' },
  { code: 'GBFXT', label: 'Felixstowe, UK' },
  { code: 'FRLEH', label: 'Le Havre, France' },
  { code: 'ESBCN', label: 'Barcelona, Spain' },
  { code: 'ITGOA', label: 'Genova, Italy' },
  { code: 'GRPIR', label: 'Piraeus, Greece' },
  // China
  { code: 'CNSHA', label: 'Shanghai, China' },
  { code: 'CNNGB', label: 'Ningbo, China' },
  { code: 'CNTAO', label: 'Qingdao, China' },
  { code: 'CNYTN', label: 'Yantian (Shenzhen), China' },
  // Northeast Asia
  { code: 'HKHKG', label: 'Hong Kong' },
  { code: 'TWKHH', label: 'Kaohsiung, Taiwan' },
  { code: 'KRPUS', label: 'Busan, South Korea' },
  { code: 'JPTYO', label: 'Tokyo, Japan' },
  { code: 'JPOSA', label: 'Osaka, Japan' },
  { code: 'JPNGO', label: 'Nagoya, Japan' },
  // USA (standard UN/LOCODEs — absent from ports.json but authoritative)
  { code: 'USLAX', label: 'Los Angeles, USA' },
  { code: 'USLGB', label: 'Long Beach, USA' },
  { code: 'USNYC', label: 'New York, USA' },
  { code: 'USSAV', label: 'Savannah, USA' },
  { code: 'USHOU', label: 'Houston, USA' },
  { code: 'USSEA', label: 'Seattle, USA' },
  // Canada
  { code: 'CAVAN', label: 'Vancouver, Canada' },
  { code: 'CAMTR', label: 'Montreal, Canada' },
  // Oceania
  { code: 'AUMEL', label: 'Melbourne, Australia' },
  { code: 'AUSYD', label: 'Sydney, Australia' },
  { code: 'AUBNE', label: 'Brisbane, Australia' },
  { code: 'NZAKL', label: 'Auckland, New Zealand' },
  // Africa
  { code: 'KEMBA', label: 'Mombasa, Kenya' },
  { code: 'ZADUR', label: 'Durban, South Africa' },
]

function normPort(s: string): string {
  return s.toLowerCase().replace(/[\/,]+/g, ' ').replace(/\s+/g, ' ').trim()
}

function curatedLabel(code: string): string | undefined {
  return CURATED_PORTS.find(p => p.code === code)?.label
}

function filterCurated(query: string): CuratedPort[] {
  const q = query.toLowerCase().trim()
  if (!q) return CURATED_PORTS
  const qNorm = normPort(q)
  return CURATED_PORTS.filter(p => {
    const code = p.code.toLowerCase()
    const label = p.label.toLowerCase()
    return code.includes(q) || label.includes(q) || normPort(p.label).includes(qNorm)
  })
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

type Validation =
  | { status: 'idle' | 'validating' | 'valid' | 'not_found' }
  | { status: 'ambiguous'; candidates: ValidatedPort[] }
  | { status: 'error'; message: string }

interface PortComboboxProps {
  value: string
  onChange: (code: string) => void
  placeholder?: string
  id?: string
  style?: React.CSSProperties
}

function CreatePortDialog({ initial, onClose, onCreated }: {
  initial: PortNew
  onClose: () => void
  onCreated: (port: PortNew) => void
}) {
  const [port, setPort] = useState(initial)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const dialogRef = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  const canSave = /^[A-Z]{2}[A-Z0-9]{3}$/.test(port.unlocode.trim().toUpperCase()) && port.name.trim() && port.country.trim()

  useEffect(() => {
    const dialog = dialogRef.current
    if (dialog && !dialog.open) dialog.showModal()
  }, [])

  return createPortal(
    <dialog ref={dialogRef} aria-labelledby={titleId}
      onCancel={event => { event.preventDefault(); if (!saving) onClose() }}
      style={{ position: 'fixed', inset: 0, margin: 'auto', width: 'min(360px, 90vw)', height: 'fit-content', maxHeight: '90vh', overflowY: 'auto', border: '1px solid var(--border)', borderRadius: 8, padding: 16, background: 'var(--bg-card, #fff)', color: 'var(--text)' }}>
      <form onSubmit={async event => {
        event.preventDefault()
        if (saving || !canSave) return
        setSaving(true)
        setError('')
        try {
          onCreated(await apiCreatePort({
            unlocode: port.unlocode.trim().toUpperCase(),
            name: port.name.trim(),
            country: port.country.trim(),
          }))
        } catch (err) {
          setError(err instanceof Error ? err.message : 'Could not create port')
        } finally {
          setSaving(false)
        }
      }}>
        <h3 id={titleId} style={{ margin: '0 0 12px' }}>Create port</h3>
        {([['unlocode', 'UN/LOCODE'], ['name', 'Port name'], ['country', 'Country']] as const).map(([field, label]) => (
          <label key={field} style={{ display: 'block', marginBottom: 8, fontSize: 12 }}>
            {label}
            <input className="lt-input" style={{ display: 'block', width: '100%' }}
              value={port[field]} required disabled={saving} maxLength={field === 'unlocode' ? 5 : undefined}
              onChange={event => setPort({ ...port, [field]: event.target.value })} />
          </label>
        ))}
        {error && <div role="alert" style={{ fontSize: 12, color: '#dc2626' }}>{error}</div>}
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 12 }}>
          <button className="db-btn" type="button" disabled={saving} onClick={onClose}>Cancel</button>
          <button className="db-btn primary" type="submit" disabled={saving || !canSave}>{saving ? 'Creating…' : 'Create port'}</button>
        </div>
      </form>
    </dialog>,
    document.body,
  )
}

function newPortFromQuery(query: string): PortNew {
  if (/^[A-Z]{2}[A-Z0-9]{3}$/i.test(query) && !/\s/.test(query)) {
    return { unlocode: query.toUpperCase(), name: '', country: '' }
  }
  const [name, country = ''] = query.split(/[/,]/, 2)
  return { unlocode: '', name: name.trim(), country: country.trim() }
}

export default function PortCombobox({ value, onChange, placeholder, id, style }: PortComboboxProps) {
  const [inputText, setInputText] = useState(() => {
    const label = curatedLabel(value)
    return label ? `${value} — ${label}` : value
  })
  const [isOpen, setIsOpen] = useState(false)
  const [validation, setValidation] = useState<Validation>({ status: 'idle' })
  const [newPort, setNewPort] = useState<PortNew | null>(null)
  const sequence = useRef(0)
  const committedValue = useRef(value)
  const latestOnChange = useRef(onChange)

  useEffect(() => { latestOnChange.current = onChange }, [onChange])
  useEffect(() => () => { sequence.current++ }, [])

  useEffect(() => {
    if (value === committedValue.current) return
    committedValue.current = value
    sequence.current++
    const label = curatedLabel(value)
    setInputText(label ? `${value} — ${label}` : value)
    setValidation({ status: 'idle' })
    setNewPort(null)
  }, [value])

  const suggestions = filterCurated(inputText.split(' — ')[0])

  function uncommitPort() {
    if (!committedValue.current) return
    committedValue.current = ''
    latestOnChange.current('')
  }

  function commitPort(code: string, name: string, country: string) {
    committedValue.current = code
    setInputText(`${code} — ${[name, country].filter(Boolean).join(', ')}`)
    setValidation({ status: 'valid' })
    setIsOpen(false)
    latestOnChange.current(code)
  }

  async function validatePort(query: string) {
    const request = ++sequence.current
    setIsOpen(false)
    uncommitPort()
    const trimmed = query.trim()
    if (!trimmed) {
      setValidation({ status: 'idle' })
      return
    }
    setValidation({ status: 'validating' })
    try {
      const result = await apiValidatePort(trimmed)
      if (request !== sequence.current) return
      if (result.status === 'valid') {
        const { port_code, port_name, country } = result.port
        commitPort(port_code, port_name, country)
      } else if (result.status === 'ambiguous') {
        setValidation(result)
      } else {
        setValidation({ status: 'not_found' })
        setNewPort(newPortFromQuery(trimmed))
      }
    } catch (err) {
      if (request !== sequence.current) return
      setValidation({ status: 'error', message: err instanceof Error ? err.message : 'Could not validate port. Please retry.' })
    }
  }

  return (
    <div style={{ position: 'relative', ...style }}
      onBlur={event => {
        if (event.currentTarget.contains(event.relatedTarget)) return
        setIsOpen(false)
        if (validation.status === 'idle' && inputText.trim()) {
          void validatePort(committedValue.current || inputText)
        }
      }}>
      <input
        id={id}
        className="lt-input"
        style={{ width: '100%' }}
        value={inputText}
        onChange={event => {
          sequence.current++
          uncommitPort()
          setInputText(event.target.value)
          setValidation({ status: 'idle' })
          setIsOpen(true)
        }}
        onFocus={() => setIsOpen(true)}
        onKeyDown={event => {
          if (event.key === 'Escape') setIsOpen(false)
          if (event.key === 'Enter' && inputText.trim()) {
            event.preventDefault()
            void validatePort(committedValue.current || inputText)
          }
        }}
        placeholder={placeholder ?? 'Type port name or UNLOCODE'}
        autoComplete="off"
        spellCheck={false}
        aria-invalid={validation.status === 'not_found' || validation.status === 'error'}
      />

      {validation.status === 'validating' && (
        <div role="status" style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 3 }}>Checking port…</div>
      )}
      {validation.status === 'ambiguous' && (
        <div style={{ fontSize: 11, marginTop: 3 }}>
          Choose a matching port
          {validation.candidates.map(port => (
            <button className="db-btn" type="button" key={port.port_code} style={{ display: 'block', marginTop: 3 }}
              onClick={() => commitPort(port.port_code, port.port_name, port.country)}>
              {port.port_code} — {port.port_name}, {port.country}
            </button>
          ))}
        </div>
      )}
      {validation.status === 'not_found' && (
        <div role="alert" style={{ fontSize: 11, color: '#dc2626', marginTop: 3 }}>
          Port not recognized.{' '}
          <button className="db-btn" type="button" onClick={() => setNewPort(newPortFromQuery(inputText.trim()))}>Create port</button>
        </div>
      )}
      {validation.status === 'error' && (
        <div role="alert" style={{ fontSize: 11, color: '#dc2626', marginTop: 3 }}>
          {validation.message}{' '}
          <button className="db-btn" type="button" onClick={() => void validatePort(inputText)}>Retry</button>
        </div>
      )}
      {newPort && (
        <CreatePortDialog initial={newPort} onClose={() => setNewPort(null)} onCreated={port => {
          setNewPort(null)
          commitPort(port.unlocode, port.name, port.country)
        }} />
      )}

      {isOpen && suggestions.length > 0 && (
        <div
          style={{
            position: 'absolute',
            top: 'calc(100% + 2px)',
            left: 0,
            right: 0,
            background: 'var(--bg-card, #fff)',
            border: '1px solid var(--border)',
            borderRadius: 8,
            boxShadow: '0 4px 20px rgba(0,0,0,0.18)',
            zIndex: 1000,
            maxHeight: 240,
            overflowY: 'auto',
          }}
        >
          {suggestions.map(port => (
            <button
              type="button"
              key={port.code}
              onMouseDown={event => event.preventDefault()}
              onClick={() => {
                setInputText(port.code)
                void validatePort(port.code)
              }}
              style={{
                padding: '7px 12px',
                width: '100%',
                textAlign: 'left',
                border: 0,
                cursor: 'pointer',
                display: 'flex',
                gap: 10,
                alignItems: 'center',
                borderBottom: '1px solid var(--border)',
                background: 'var(--bg-card, #fff)',
              }}
              onMouseEnter={e => { e.currentTarget.style.background = 'var(--bg, #f8fafc)' }}
              onMouseLeave={e => { e.currentTarget.style.background = 'var(--bg-card, #fff)' }}
            >
              <span style={{ fontFamily: 'monospace', fontSize: 12, fontWeight: 700, color: 'var(--primary, #2563eb)', minWidth: 50 }}>
                {port.code}
              </span>
              <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>{port.label}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
