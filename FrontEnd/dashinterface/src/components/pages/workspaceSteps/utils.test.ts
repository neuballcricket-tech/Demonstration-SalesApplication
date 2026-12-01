import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import html2canvas from 'html2canvas'
import html2pdf from 'html2pdf.js'
import type { CompletedRateOption, Inquiry } from '../../../types'
import { buildQuotationHtml, generateQuotationPdfBlob } from './utils'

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
    // Customer data is not escaped in the template, so nothing in it may run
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
    expect(spacers).toEqual([['TR', '66.5px', expect.stringContaining('200 USD')]])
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
