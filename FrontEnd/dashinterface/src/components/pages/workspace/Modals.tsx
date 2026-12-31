import ModalStepForms from '../workspaceSteps/ModalStepForms'
import VesselCreatedPrompt from '../workspaceSteps/VesselCreatedPrompt'
import type { WorkspaceRenderContext } from './context'

// The step action modal.
export function renderActionModal(ctx: WorkspaceRenderContext) {
  const {
    customers, activeEmployee, actionModal, setActionModal, formVessel, setFormVessel, formVoyage, setFormVoyage,
    formNote, setFormNote, formDecision, setFormDecision, kycSending, quotationContent, setQuotationContent,
    quoteCopied, setQuoteCopied, selectedRateOptionIds, setSelectedRateOptionIds, bestRateOptionId,
    setBestRateOptionId, sendMethod, setSendMethod, waConfirmed, setWaConfirmed, emailConfirmed, setEmailConfirmed,
    draftCollapsed, setDraftCollapsed, customerContactEmail, setCustomerContactEmail, customerContactPhone,
    setCustomerContactPhone, quotationSending, optionOverrides, setOptionOverrides, linerList, jobRefNumber,
    setJobRefNumber, blDecision, setBlDecision, masterBlNumber, setMasterBlNumber, masterBlShipper,
    setMasterBlShipper, masterBlConsignee, setMasterBlConsignee, houseBlNumber, setHouseBlNumber, houseBlShipper,
    setHouseBlShipper, houseBlConsignee, setHouseBlConsignee, siField, siIsNvocc, mblField, hblField,
    modalSubmitting, handleModalSubmit, canVerifyKyc,
  } = ctx
  return (
      <ModalStepForms
        actionModal={actionModal}
        setActionModal={setActionModal}
        formDecision={formDecision}
        setFormDecision={setFormDecision}
        formNote={formNote}
        setFormNote={setFormNote}
        formVessel={formVessel}
        setFormVessel={setFormVessel}
        formVoyage={formVoyage}
        setFormVoyage={setFormVoyage}
        quotationContent={quotationContent}
        setQuotationContent={setQuotationContent}
        quoteCopied={quoteCopied}
        setQuoteCopied={setQuoteCopied}
        selectedRateOptionIds={selectedRateOptionIds}
        setSelectedRateOptionIds={setSelectedRateOptionIds}
        bestRateOptionId={bestRateOptionId}
        setBestRateOptionId={setBestRateOptionId}
        optionOverrides={optionOverrides}
        setOptionOverrides={setOptionOverrides}
        sendMethod={sendMethod}
        setSendMethod={setSendMethod}
        waConfirmed={waConfirmed}
        setWaConfirmed={setWaConfirmed}
        emailConfirmed={emailConfirmed}
        setEmailConfirmed={setEmailConfirmed}
        draftCollapsed={draftCollapsed}
        setDraftCollapsed={setDraftCollapsed}
        customerContactEmail={customerContactEmail}
        setCustomerContactEmail={setCustomerContactEmail}
        customerContactPhone={customerContactPhone}
        setCustomerContactPhone={setCustomerContactPhone}
        kycSending={kycSending}
        quotationSending={quotationSending}
        blDecision={blDecision}
        setBlDecision={setBlDecision}
        masterBlNumber={masterBlNumber}
        setMasterBlNumber={setMasterBlNumber}
        masterBlShipper={masterBlShipper}
        setMasterBlShipper={setMasterBlShipper}
        masterBlConsignee={masterBlConsignee}
        setMasterBlConsignee={setMasterBlConsignee}
        houseBlNumber={houseBlNumber}
        setHouseBlNumber={setHouseBlNumber}
        houseBlShipper={houseBlShipper}
        setHouseBlShipper={setHouseBlShipper}
        houseBlConsignee={houseBlConsignee}
        setHouseBlConsignee={setHouseBlConsignee}
        jobRefNumber={jobRefNumber}
        setJobRefNumber={setJobRefNumber}
        siIsNvocc={siIsNvocc}
        siField={siField}
        hblField={hblField}
        mblField={mblField}
        customers={customers}
        linerList={linerList}
        activeEmployee={activeEmployee}
        handleModalSubmit={handleModalSubmit}
        submitting={modalSubmitting}
        canVerifyKyc={canVerifyKyc}
      />
  )
}

// The "Create Booking?" prompt shown after a vessel schedule is saved.
export function renderVesselCreatedPrompt(ctx: WorkspaceRenderContext) {
  const {
    bookings, vesselCreatedPrompt, setVesselCreatedPrompt, pendingVesselForBooking, setActiveStep, handleAction,
  } = ctx
  return vesselCreatedPrompt && (
        <VesselCreatedPrompt
          prompt={vesselCreatedPrompt}
          bookings={bookings}
          onDismiss={() => setVesselCreatedPrompt(null)}
          onCreateBooking={(p, bkg) => {
            pendingVesselForBooking.current = { ...p }
            setVesselCreatedPrompt(null)
            setActiveStep('cs-bl-booking')
            handleAction({
              type: 'booking', refId: bkg.id, customerName: bkg.customer_name,
              title: `Booking: ${bkg.id}`, subtitle: `${bkg.origin} → ${bkg.destination}`,
              urgentFlag: bkg.is_urgent || false, createdAt: bkg.created_at || '',
              previousContext: null, actionLabel: 'Create Vessel Booking',
              actionKind: 'create-vessel-booking', sourceData: { booking: bkg },
            })
          }}
        />
  )
}
