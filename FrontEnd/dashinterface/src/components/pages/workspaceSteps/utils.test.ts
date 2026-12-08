import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import html2canvas from 'html2canvas'
import html2pdf from 'html2pdf.js'
import type { CompletedRateOption, Inquiry } from '../../../types'
import { buildQuotationHtml, generateQuotationPdfBlob, htmlToText, openOutlookWithHtmlBody, openOutlookWithQuotation } from './utils'

vi.mock('html2canvas', () => ({ default: vi.fn() }))
vi.mock('html2pdf.js', () => ({ default: vi.fn() }))

const inquiry = { id: 'INQ/1', customer_name: 'Test Co', origin: 'LKCMB', destination: 'DEHAM' } as Inquiry
const options = [1, 2].map(n => ({ option_id: n, rate: { lin_id: 1, rate: n * 100, currency: 'USD' } })) as unknown as CompletedRateOption[]
const args: Parameters<typeof generateQuotationPdfBlob> =
  [inquiry, undefined, options, new Set([1, 2]), 1, {}, [], 'Test User', (_id, rate) => rate]

const canvas = document.createElement('canvas')
const pdf = new Blob(['pdf'], { type: 'application/pdf' })
const worker = { set: vi.fn(), from: vi.fn(), outputPdf: vi.fn() }

beforeEach(() => {
  worker.set.mockReturnValue(worker)
  worker.from.mockReturnValue(worker)
  worker.outputPdf.mockResolvedValue(pdf)
  vi.mocked(html2pdf).mockReturnValue(worker as never)
  vi.mocked(html2canvas).mockResolvedValue(canvas)
})

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
  // Nothing may stay behind in the app's document, whatever the outcome
  expect(document.body.innerHTML).toBe('')
  expect(document.head.innerHTML).toBe('')
})

describe('generateQuotationPdfBlob', () => {
  it('captures the quotation in a document of its own and pages the capture as A4', async () => {
    const seen = { text: '', ownDocument: false, printButton: true, appStyle: '', srcdoc: '' }
    vi.mocked(html2canvas).mockImplementation(async el => {
      seen.text = el.textContent!
      seen.ownDocument = el.ownerDocument !== document
      seen.printButton = el.querySelector('.print-btn') != null
      seen.appStyle = document.head.textContent!
      seen.srcdoc = document.querySelector('iframe')!.srcdoc
      return canvas
    })

    await expect(generateQuotationPdfBlob(...args)).resolves.toBe(pdf)

    const standalone = new DOMParser().parseFromString(buildQuotationHtml(...args), 'text/html')
    expect(seen.text).toBe(standalone.querySelector('.page')!.textContent)
    expect(seen).toMatchObject({ ownDocument: true, printButton: false })
    // The template escapes customer data; the CSP is a second layer, so nothing in it may run
    expect(seen.srcdoc).toContain("script-src 'none'")
    // The template's CSS stays out of the app: only the rule html2canvas needs to measure text
    expect(seen.appStyle).toBe('body > div > img { display: inline !important }')
    expect(html2canvas).toHaveBeenCalledWith(expect.anything(), { scale: 2, useCORS: true })
    expect(worker.set).toHaveBeenCalledWith({
      margin: 0,
      filename: 'Quotation_INQ_1.pdf',
      image: { type: 'jpeg', quality: 0.95 },
      jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' },
    })
    expect(worker.from).toHaveBeenCalledWith(canvas)
    expect(worker.outputPdf).toHaveBeenCalledWith('blob')
  })

  /** Generate with the given element boxes (top and bottom in CSS px); every other element is at 0-40. */
  async function generateWithBoxes(boxes: Record<string, [number, number]>) {
    const append = document.body.append.bind(document.body)
    vi.spyOn(document.body, 'append').mockImplementation(node => {
      append(node)
      const frameElement = ((node as HTMLIFrameElement).contentWindow as unknown as typeof globalThis).Element
      frameElement.prototype.getBoundingClientRect = function () {
        const [top, bottom] = Object.entries(boxes).find(([selector]) => this.matches(selector))?.[1] ?? [0, 40]
        return { top, bottom } as DOMRect
      }
    })
    let spacers: HTMLElement[] = []
    vi.mocked(html2canvas).mockImplementation(async el => {
      spacers = [...el.querySelectorAll<HTMLElement>('[style^="height"]')]
      return canvas
    })
    await generateQuotationPdfBlob(...args)
    return spacers.map(s => [s.tagName, s.style.height, s.nextElementSibling!.textContent!.replace(/\s+/g, ' ').trim()])
  }

  it('moves a row that would cross the page end to the next page', async () => {
    // Across the end of page 1 (1122.5): starts again 24px below it
    const spacers = await generateWithBoxes({ 'tbody tr:nth-child(2)': [1080, 1130] })
    expect(spacers).toEqual([['TR', '66.5px', expect.stringContaining('USD 200.00')]])
  })

  it('leaves a row alone that is too tall for any page', async () => {
    expect(await generateWithBoxes({ 'tbody tr:nth-child(2)': [500, 1600] })).toEqual([])
  })

  it('moves the sign-off along when only the footer would go to the next page', async () => {
    const spacers = await generateWithBoxes({ '.page > p:nth-of-type(2)': [1000, 1060], '.footer': [1090, 1120] })
    // The footer box is fixed here, so it gets a spacer of its own too; in a browser it has moved with the sign-off
    expect(spacers[0]).toEqual(['DIV', '146.5px', 'Best regards, Test User CLSynergy (Pvt) Ltd'])
  })

  it('cleans up and passes the error on when the capture or the PDF fails', async () => {
    vi.mocked(html2canvas).mockRejectedValueOnce(new Error('capture failed'))
    await expect(generateQuotationPdfBlob(...args)).rejects.toThrow('capture failed')
    expect(document.querySelector('iframe')).toBeNull()

    worker.outputPdf.mockRejectedValueOnce(new Error('pdf failed'))
    await expect(generateQuotationPdfBlob(...args)).rejects.toThrow('pdf failed')
  })

  it('stops its load timer once the frame has loaded', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    await generateQuotationPdfBlob(...args)
    expect(vi.getTimerCount()).toBe(0)
  })

  it('gives up on a frame that never loads', async () => {
    vi.useFakeTimers()
    vi.spyOn(document.body, 'append').mockImplementation(() => {})
    const result = expect(generateQuotationPdfBlob(...args)).rejects.toThrow('did not load')
    await vi.advanceTimersByTimeAsync(15_000)
    await result
    expect(html2canvas).not.toHaveBeenCalled()
  })
})

describe('buildQuotationHtml escaping (SEC-04)', () => {
  const evil = '<img src=x onerror="alert(1)">'
  const evilInquiry = {
    id: 'INQ/<b>2</b>', customer_name: evil, origin: 'A & B <port>', destination: '"DEHAM"',
    incoterm: '<i>FOB</i>', cargo_ready_date: "<u>'soon'</u>", commodity_type: '<svg onload=alert(1)>',
  } as unknown as Inquiry
  const evilOptions = [{
    option_id: 1, vessel_name: '<em>MSC</em>', voyage_number: '<s>V1</s>',
    rate: { lin_id: 9, rate: 100, currency: '<q>USD</q>', container_type: '<tt>40HC</tt>' },
  }] as unknown as CompletedRateOption[]
  const liners = [{ lin_id: 9, name: '<script>x()</script>Maersk' }] as never

  const build = () => buildQuotationHtml(evilInquiry, undefined, evilOptions, new Set([1]), 1, {}, liners, '<b>Agent</b>', (_id, rate) => rate)

  it('creates no elements from customer, rate or employee text', () => {
    const doc = new DOMParser().parseFromString(build(), 'text/html')
    for (const tag of ['img', 'svg', 'script', 'b', 'i', 'u', 'em', 's', 'q', 'tt']) {
      expect(doc.querySelectorAll(`.page ${tag}`)).toHaveLength(0)
    }
  })

  it('keeps a customer name from breaking out of the title', () => {
    const breakout = '</title><img src=x onerror=alert(1)>'
    const html = buildQuotationHtml({ ...evilInquiry, customer_name: breakout }, undefined, evilOptions, new Set([1]), 1, {}, liners, 'Agent', (_id, rate) => rate)
    const doc = new DOMParser().parseFromString(html, 'text/html')
    expect(doc.querySelectorAll('img')).toHaveLength(0)
    expect(doc.title).toContain(breakout)
  })

  it('still shows the text exactly as typed', () => {
    const doc = new DOMParser().parseFromString(build(), 'text/html')
    const text = doc.querySelector('.page')!.textContent!
    expect(doc.title).toBe(`Quotation - INQ/<b>2</b> - ${evil}`)
    for (const raw of [evil, 'INQ/<b>2</b>', 'A & B <port> → "DEHAM"', '<i>FOB</i>', "<u>'soon'</u>", '<svg onload=alert(1)>',
      '<script>x()</script>Maersk', '<tt>40HC</tt>', '<q>USD</q>', '<em>MSC</em> / <s>V1</s>', '<b>Agent</b>']) {
      expect(text).toContain(raw)
    }
  })
})

describe('buildQuotationHtml amounts', () => {
  it('formats each final amount in its own currency and minor unit, with the margin applied', () => {
    const priced = [
      { option_id: 1, rate: { lin_id: 1, rate: 1500, currency: 'EUR' } },
      { option_id: 2, rate: { lin_id: 1, rate: 98000.4, currency: 'JPY' } },
      { option_id: 3, rate: { lin_id: 1, rate: 0.1, currency: 'USD' } },
      { option_id: 4, rate: { lin_id: 1, rate: 10, currency: 'XYZ' } },
    ] as unknown as CompletedRateOption[]
    // Option 1 has a 10% margin and option 3 a flat 0.2; the others go out at the base rate
    const final = (id: number, rate: number) => id === 1 ? rate * 1.1 : id === 3 ? rate + 0.2 : rate
    const html = buildQuotationHtml(inquiry, undefined, priced, new Set([1, 2, 3, 4]), 1, {}, [], 'Agent', final)
    const doc = new DOMParser().parseFromString(html, 'text/html')
    const amounts = [...doc.querySelectorAll('tbody tr')].map(tr => tr.querySelectorAll('td')[3].textContent)
    expect(amounts).toEqual(['EUR 1,650.00', 'JPY 98,000', 'USD 0.30', '10.00 XYZ'])
  })
})

describe('htmlToText (SEC-04)', () => {
  it('reads the text of a backend quotation without putting its HTML in the page', () => {
    const createElement = vi.spyOn(document, 'createElement')
    const html = '<!DOCTYPE html><html><head><title>T</title><style>body{color:red}</style></head>'
      + '<body><p>Dear <img src=x onerror="alert(1)">Test Co,</p>\n\n\n\n<p>Rate: 100 USD</p></body></html>'
    expect(htmlToText(html)).toBe('Dear Test Co,\n\nRate: 100 USD')
    expect(createElement).not.toHaveBeenCalled()
  })

  it('reads the text of the quotation the app itself uploads', () => {
    const text = htmlToText(buildQuotationHtml(...args))
    expect(text).toContain('Test Co')
    expect(text).not.toContain('@media print')
  })
})

describe('the .eml headers (SEC-04)', () => {
  const sent: Blob[] = []
  beforeEach(() => {
    sent.length = 0
    URL.createObjectURL = vi.fn((blob: Blob) => (sent.push(blob), 'blob:test'))
    URL.revokeObjectURL = vi.fn()
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
  })
  afterEach(() => {
    delete (URL as Partial<typeof URL>).createObjectURL
    delete (URL as Partial<typeof URL>).revokeObjectURL
  })

  const quotation = (to: string, subject: string) => openOutlookWithQuotation(to, subject, 'Body', ...args)
  const htmlBody = (to: string, subject: string) => openOutlookWithHtmlBody(to, subject, '<p>Hi</p>', 'INQ/1')
  const headers = async () => (await sent[0].text()).split('\r\n\r\n')[0].split('\r\n')

  for (const [name, send] of [['openOutlookWithQuotation', quotation], ['openOutlookWithHtmlBody', htmlBody]] as const) {
    describe(name, () => {
      it('keeps a line break in the subject or recipient from starting a header', async () => {
        send('a@b.com\r\nCc: c@d.com', 'Quotation - Evil\r\nBcc: x@y')
        const lines = await headers()
        expect(lines.filter(l => l.startsWith('Subject:'))).toEqual(['Subject: Quotation - Evil Bcc: x@y'])
        expect(lines.filter(l => l.startsWith('To:'))).toEqual(['To: a@b.com Cc: c@d.com'])
        expect(lines.some(l => /^(Bcc|Cc):/.test(l))).toBe(false)
      })

      it('encodes a subject with non-ASCII characters so mail clients show it correctly', async () => {
        send('a@b.com', 'Quotation - Müller → Hamburg')
        const subject = (await headers()).find(l => l.startsWith('Subject:'))!
        const encoded = /^Subject: =\?UTF-8\?B\?(.+)\?=$/.exec(subject)![1]
        expect(decodeURIComponent(escape(atob(encoded)))).toBe('Quotation - Müller → Hamburg')
      })

      it('leaves an ASCII subject as it is', async () => {
        send('a@b.com', 'Quotation - INQ/1 - Test Co')
        expect(await headers()).toContain('Subject: Quotation - INQ/1 - Test Co')
      })
    })
  }
})
