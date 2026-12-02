import type { Dispatch, SetStateAction } from 'react'
import type { PageId } from '../../../types'
import type { InlineStepFormsProps } from '../workspaceSteps/InlineStepForms'
import type { ModalStepFormsProps } from '../workspaceSteps/ModalStepForms'
import type { UseWorkspaceActionsParams } from '../workspaceSteps/useWorkspaceActions'
import type { WorkspaceItem } from './types'
import type { StepDef } from './steps'

// What the Workspace panels read from the page render. Built once per render in Workspace.tsx.
// Values handed straight to InlineStepForms / ModalStepForms keep those components' prop types.
export type WorkspaceRenderContext =
  Omit<InlineStepFormsProps, 'selectedItem' | 'actionModal'> &
  Omit<ModalStepFormsProps, 'submitting'> & {
    selectedItem: WorkspaceItem | null
    inlineActionModal: WorkspaceItem | null
    submitInlineItem: () => void
    modalSubmitting: boolean
    onGoTo: (page: PageId) => void
    filteredItems: WorkspaceItem[]
    itemGroups: { rfqRef: number | null; items: WorkspaceItem[] }[]
    effectiveStep: string | null
    getItemKey: (item: WorkspaceItem) => string
    setSelectedItemId: Dispatch<SetStateAction<string | null>>
    leftPanelOpen: boolean
    setLeftPanelOpen: Dispatch<SetStateAction<boolean>>
    roleSteps: StepDef[]
    stepCounts: Record<string, number>
    groupHasItems: Record<string, boolean>
    roleColor: string
    stepRibbonOpen: boolean
    setStepRibbonOpen: Dispatch<SetStateAction<boolean>>
    vesselCreatedPrompt: { vesselName: string; voyageNumber: string; pol: string; fpod: string; etdPol: string; etaFpod: string; bookingId: string } | null
    pendingVesselForBooking: UseWorkspaceActionsParams['pendingVesselForBooking']
    selectStep: (stepKey: string) => void
    isReleaseQueueStep: boolean
    pendingConfirmationLoading: boolean
    pendingConfirmationError: string | null
    onRefreshPendingConfirmation: () => Promise<void>
  }
