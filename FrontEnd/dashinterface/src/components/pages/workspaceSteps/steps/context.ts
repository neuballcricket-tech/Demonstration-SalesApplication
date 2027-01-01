import type React from "react"
import type { InlineStepFormsProps } from "../InlineStepForms"

/** What a step form reads from InlineStepForms: all its props plus its own state (PDF download, Final amount draft). Built once per render. */
export type StepContext = InlineStepFormsProps & {
  pdfDownloading: boolean; setPdfDownloading: React.Dispatch<React.SetStateAction<boolean>>
  pdfDownloaded: boolean; setPdfDownloaded: React.Dispatch<React.SetStateAction<boolean>>
  finalAmountDraft: { optionId: number; value: string } | null
  setFinalAmountDraft: React.Dispatch<React.SetStateAction<{ optionId: number; value: string } | null>>
  expandedOptionIds: Set<number>
  setExpandedOptionIds: React.Dispatch<React.SetStateAction<Set<number>>>
}
