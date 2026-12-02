import type React from "react"
import type { InlineStepFormsProps } from "../InlineStepForms"

/** What a step form reads from InlineStepForms: all its props plus its own PDF download state. Built once per render. */
export type StepContext = InlineStepFormsProps & {
  pdfDownloading: boolean; setPdfDownloading: React.Dispatch<React.SetStateAction<boolean>>
  pdfDownloaded: boolean; setPdfDownloaded: React.Dispatch<React.SetStateAction<boolean>>
}
