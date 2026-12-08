/**
 * Port autocomplete, validated by the backend.
 *
 * The curated list of ~40 frequent Colombo-export ports is shown as a searchable dropdown
 * (matches on UNLOCODE, city/country label, and "Port/Country" slash format).
 *
 * Every port is checked with the backend (GET /liners/ports/validate) before it is committed:
 * when one is picked from the list, on Enter, and on blur. The backend answers:
 *   - valid: the port is committed;
 *   - ambiguous: the matching ports are listed to choose from;
 *   - not found: the user can create the port (POST /liners/ports) from a dialog;
 *   - an error (e.g. the port service is down): the message is shown with a Retry button.
 *
 * Only the 5-character UNLOCODE is sent to the parent via onChange, and the input shows it once
 * committed, with the port's name in the message below. Editing the text clears the committed
 * value (onChange('')) until a port is validated again.
 */

import { useState, useRef, useEffect, useId, type AriaAttributes, type FormEvent, type MouseEvent, type ReactNode } from 'react'
import { apiCreatePort, apiValidatePort, type PortNew, type ValidatedPort } from '../../api'
import { Button, ComboBox, Field, Input, Modal } from '../ui'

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
  // USA (standard UN/LOCODEs)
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

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/**
 * Normalise a port label for loose comparison.
 * Treats "/", "," and whitespace as equivalent separators.
 * "Rotterdam/Netherlands", "Rotterdam, Netherlands", "Rotterdam Netherlands"
 * all normalise to "rotterdam netherlands".
 */
function normPort(s: string): string {
  return s.toLowerCase().replace(/[/,]+/g, ' ').replace(/\s+/g, ' ').trim()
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
// Create port dialog
// ---------------------------------------------------------------------------

const UNLOCODE = /^[A-Z]{2}[A-Z0-9]{3}$/

/** Pre-fills the dialog from what was typed: a UNLOCODE, or "Name/Country" / "Name, Country". */
function newPortFromQuery(query: string): PortNew {
  if (UNLOCODE.test(query.toUpperCase()) && !/\s/.test(query)) {
    return { unlocode: query.toUpperCase(), name: '', country: '' }
  }
  const [name, country = ''] = query.split(/[/,]/, 2)
  return { unlocode: '', name: name.trim(), country: country.trim() }
}

const PORT_FIELDS = [['unlocode', 'UN/LOCODE'], ['name', 'Port name'], ['country', 'Country']] as const

function CreatePortDialog({ initial, onClose, onCreated }: {
  initial: PortNew
  onClose: () => void
  onCreated: (port: PortNew) => void
}) {
  const [port, setPort] = useState(initial)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  // In-flight guard: the buttons and fields stay enabled while saving (disabling the focused one would drop focus out of the dialog)
  const savingRef = useRef(false)
  const formId = useId()
  const canSave = UNLOCODE.test(port.unlocode.trim().toUpperCase()) && !!port.name.trim() && !!port.country.trim()

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (savingRef.current || !canSave) return
    savingRef.current = true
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
      savingRef.current = false
      setSaving(false)
    }
  }

  return (
    <Modal
      isOpen
      onClose={onClose}
      title="Create port"
      size="sm"
      isDismissable={!saving}
      footer={
        <>
          <Button onClick={() => { if (!savingRef.current) onClose() }}>Cancel</Button>
          <Button variant="primary" type="submit" form={formId} disabled={!canSave} aria-busy={saving || undefined}>
            {saving ? 'Creating…' : 'Create port'}
          </Button>
        </>
      }
    >
      <form id={formId} onSubmit={submit} className="flex flex-col gap-3">
        {PORT_FIELDS.map(([field, label]) => (
          <Field key={field} label={label} required hint={field === 'unlocode' ? '5 characters, e.g. LKCMB' : undefined}>
            {ids => (
              <Input
                {...ids}
                value={port[field]}
                readOnly={saving}
                maxLength={field === 'unlocode' ? 5 : undefined}
                onChange={event => setPort(prev => ({ ...prev, [field]: event.target.value }))}
              />
            )}
          </Field>
        ))}
        {error && <p role="alert" className="m-0 text-label text-danger">{error}</p>}
      </form>
    </Modal>
  )
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

type Validation =
  | { status: 'idle' | 'validating' | 'not_found' }
  | { status: 'valid'; label: string }
  | { status: 'ambiguous'; candidates: ValidatedPort[] }
  | { status: 'error'; message: string }

/** A curated code from outside (prefill, reset) shows its label; anything else waits for blur or Enter to be checked. */
function outsideValidation(value: string): Validation {
  const label = curatedLabel(value)
  return label ? { status: 'valid', label } : { status: 'idle' }
}

const portLabel = (name: string, country: string) => [name, country].filter(Boolean).join(', ')

/** A text-sized button inside the message line. */
function LinkButton({ onClick, children }: { onClick: (e: MouseEvent<HTMLButtonElement>) => void; children: ReactNode }) {
  return (
    <button
      type="button"
      className="border-none bg-transparent p-0 text-label text-primary underline"
      onMouseDown={e => e.preventDefault()}
      onClick={onClick}
    >
      {children}
    </button>
  )
}

interface PortComboboxProps {
  value: string
  onChange: (code: string) => void
  placeholder?: string
  id?: string
  /** Names the input when it has no visible label. Defaults to the placeholder. */
  'aria-label'?: string
  /** Names the input from a visible label (e.g. Field's). When set, the placeholder-based aria-label is dropped so the name is exactly the label. */
  'aria-labelledby'?: string
  'aria-describedby'?: string
  'aria-invalid'?: AriaAttributes['aria-invalid']
  'aria-required'?: AriaAttributes['aria-required']
  style?: React.CSSProperties
}

// The list is already narrowed by filterCurated (which also accepts "Port/Country"), so the
// ComboBox must not filter it again.
const showAll = () => true

export default function PortCombobox({ value, onChange, placeholder, id, 'aria-labelledby': ariaLabelledby, 'aria-label': ariaLabel, 'aria-describedby': ariaDescribedby, style, ...aria }: PortComboboxProps) {
  // inputText is what shows in the input:
  //   - While searching: raw query (e.g. "hamb")
  //   - When committed: the UNLOCODE (e.g. "DEHAM"), with its name in the message below
  const [inputText, setInputText] = useState<string>(value)
  const [validation, setValidation] = useState<Validation>(() => outsideValidation(value))
  const [newPort, setNewPort] = useState<PortNew | null>(null)

  // Bumped by every edit and every check, so an older check's answer is dropped
  const sequence = useRef(0)
  // The code this component last sent to the parent; a different `value` came from outside
  const committedValue = useRef(value)
  const latestOnChange = useRef(onChange)
  // The text as of the latest edit (the ComboBox may report the same pick twice in one event)
  const textRef = useRef(value)
  // Set while focus is inside the field (input or its message buttons)
  const isFocusedRef = useRef(false)
  // Set when this component just cleared the parent value: a parent that falls back to a default
  // (value={own || fallback}) then hands the default back, which is not an outside change
  const clearedByUsRef = useRef(false)
  const wrapperRef = useRef<HTMLDivElement>(null)
  const messageId = useId()

  useEffect(() => { latestOnChange.current = onChange }, [onChange])
  useEffect(() => () => { sequence.current++ }, [])

  // An outside change (form reset, prefill) replaces the text and cancels any check in flight.
  // Ignored while the user is in the field, and right after our own clear (a parent's fallback value).
  useEffect(() => {
    const clearedByUs = clearedByUsRef.current
    clearedByUsRef.current = false
    if (value === committedValue.current || clearedByUs || isFocusedRef.current) return
    committedValue.current = value
    textRef.current = value
    sequence.current++
    setInputText(value)
    setValidation(outsideValidation(value))
    setNewPort(null)
  }, [value])

  const suggestions = filterCurated(inputText).map(p => ({ value: p.code, description: p.label }))

  function uncommitPort() {
    if (!committedValue.current) return
    committedValue.current = ''
    clearedByUsRef.current = true
    latestOnChange.current('')
  }

  function commitPort(code: string, label: string) {
    committedValue.current = code
    textRef.current = code
    setInputText(code)
    setValidation({ status: 'valid', label })
    latestOnChange.current(code)
  }

  async function validatePort(query: string) {
    const request = ++sequence.current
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
        commitPort(port_code, portLabel(port_name, country))
      } else if (result.status === 'ambiguous') {
        setValidation(result)
      } else {
        setValidation({ status: 'not_found' })
      }
    } catch (err) {
      if (request !== sequence.current) return
      setValidation({ status: 'error', message: err instanceof Error ? err.message : 'Could not validate port. Please retry.' })
    }
  }

  // Called on every keystroke, and with the code when a port is picked from the list
  function handleInputChange(text: string) {
    if (text === textRef.current) return
    textRef.current = text
    sequence.current++
    uncommitPort()
    setInputText(text)
    setValidation({ status: 'idle' })
  }

  function handleBlur(e: React.FocusEvent<HTMLDivElement>) {
    // Focus moving between the input and the message buttons is not a blur of the field
    if (e.currentTarget.contains(e.relatedTarget)) return
    isFocusedRef.current = false
    if (validation.status === 'idle' && inputText.trim()) {
      void validatePort(committedValue.current || inputText)
    }
  }

  // Enter checks the typed text, unless it is picking the highlighted option (the ComboBox handles that).
  // Capture phase: the ComboBox stops the key from bubbling.
  function handleKeyDownCapture(e: React.KeyboardEvent<HTMLDivElement>) {
    if (e.key !== 'Enter' || !inputText.trim()) return
    const target = e.target as HTMLElement
    if (target.tagName !== 'INPUT' || target.getAttribute('aria-activedescendant')) return
    e.preventDefault()
    void validatePort(committedValue.current || inputText)
  }

  // A keyboard press leaves focus on a message button, which disappears once the port is valid (or
  // while it is checked again), so return focus to the input. A mouse click (mousedown is prevented)
  // leaves focus where it was.
  function keepFocus(e: MouseEvent<HTMLButtonElement>, action: () => void) {
    const hadFocus = document.activeElement === e.currentTarget
    action()
    if (hadFocus) wrapperRef.current?.querySelector('input')?.focus()
  }

  const isInvalid = validation.status === 'not_found' || validation.status === 'error'

  return (
    <>
      <div
        ref={wrapperRef}
        className="flex flex-col gap-0.5"
        style={style}
        onFocus={() => { isFocusedRef.current = true }}
        onBlur={handleBlur}
        onKeyDownCapture={handleKeyDownCapture}
      >
        <ComboBox
          items={suggestions}
          filter={showAll}
          value={inputText}
          onChange={handleInputChange}
          onPick={code => void validatePort(code)}
          placeholder={placeholder ?? 'Type port name or UNLOCODE'}
          aria-label={ariaLabelledby ? undefined : (ariaLabel ?? placeholder ?? 'Type port name or UNLOCODE')}
          aria-labelledby={ariaLabelledby}
          aria-describedby={[ariaDescribedby, validation.status !== 'idle' && messageId].filter(Boolean).join(' ') || undefined}
          {...aria}
          isInvalid={isInvalid}
          id={id}
          menuTrigger="focus"
        />

        {/* Always in the page, so each new message (checking, valid, matches) is announced */}
        <div id={messageId} role="status" className="text-label">
          {validation.status === 'validating' && (
            <span className="text-fg-muted">Checking port...</span>
          )}
          {validation.status === 'valid' && (
            <span className="text-success">✓ {validation.label}</span>
          )}
          {validation.status === 'ambiguous' && (
            <span className="text-fg">
              Choose a matching port:{' '}
              {validation.candidates.map((port, i) => (
                <span key={port.port_code}>
                  <LinkButton onClick={e => keepFocus(e, () => commitPort(port.port_code, portLabel(port.port_name, port.country)))}>
                    {port.port_code} - {portLabel(port.port_name, port.country)}
                  </LinkButton>
                  {i < validation.candidates.length - 1 ? ', ' : ''}
                </span>
              ))}
            </span>
          )}
          {validation.status === 'not_found' && (
            <span role="alert" className="text-danger">
              Port not recognised.{' '}
              <LinkButton onClick={() => setNewPort(newPortFromQuery(inputText.trim()))}>Create port</LinkButton>
            </span>
          )}
          {validation.status === 'error' && (
            <span role="alert" className="text-danger">
              {validation.message}{' '}
              <LinkButton onClick={e => keepFocus(e, () => void validatePort(inputText))}>Retry</LinkButton>
            </span>
          )}
        </div>
      </div>

      {newPort && (
        <CreatePortDialog
          initial={newPort}
          onClose={() => setNewPort(null)}
          onCreated={port => {
            setNewPort(null)
            commitPort(port.unlocode, portLabel(port.name, port.country))
            wrapperRef.current?.querySelector('input')?.focus()
          }}
        />
      )}
    </>
  )
}
