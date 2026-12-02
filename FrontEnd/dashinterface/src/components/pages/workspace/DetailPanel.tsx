import { Inbox, User } from 'lucide-react'
import { ROLE_LABELS } from '../../../types'
import InlineStepForms from '../workspaceSteps/InlineStepForms'
import { Badge, EmptyState } from '../../ui'
import { TYPE_BADGE_TONE } from './types'
import type { WorkspaceRenderContext } from './context'

// Right panel: the selected item, where it came from, and its inline step form.
export function renderDetailPanel(ctx: WorkspaceRenderContext) {
  const {
    bookings, vesselSchedules, onAddVesselSchedule, onMarkBlVesselConfirmed, onMarkBlBookingCreated, onLogActivity,
    onFlash, activeRole, activeEmployee, setActionModal, formVessel, setFormVessel, formVoyage, setFormVoyage,
    formNote, setFormNote, kycBrNumber, setKycBrNumber, kycParentOrg, setKycParentOrg, kycDeadline, setKycDeadline,
    kycCliType, setKycCliType, kycCurrency, setKycCurrency, kycWebsite, setKycWebsite, kycSvatNo, setKycSvatNo,
    kycTaxExemptions, setKycTaxExemptions, kycSeaImports, setKycSeaImports, kycSeaExports, setKycSeaExports,
    kycTradeLanes, setKycTradeLanes, kycForwarding, setKycForwarding, kycCrossTrade, setKycCrossTrade,
    kycAirImports, setKycAirImports, kycAirExports, setKycAirExports, kycGeneralCargo, setKycGeneralCargo,
    kycDangerousGoods, setKycDangerousGoods, kycPerishableGoods, setKycPerishableGoods, kycDocBrForm,
    setKycDocBrForm, kycDocVatCert, setKycDocVatCert, kycDocSvatCert, setKycDocSvatCert, kycDocTinCert,
    setKycDocTinCert, kycDocForm20, setKycDocForm20, quotationContent, setQuotationContent, quoteCopied,
    setQuoteCopied, selectedRateOptionIds, setSelectedRateOptionIds, bestRateOptionId, setBestRateOptionId,
    paCopied, setPaCopied, sendMethod, setSendMethod, waConfirmed, setWaConfirmed, emailConfirmed,
    setEmailConfirmed, draftCollapsed, setDraftCollapsed, customerContactEmail, setCustomerContactEmail,
    customerContactPhone, setCustomerContactPhone, optionOverrides, setOptionOverrides, customerDecision,
    setCustomerDecision, linerBooked, setLinerBooked, procBookingTab, setProcBookingTab, inttraField, setInttraField,
    inttraLoading, inttraError, backendValidation, validationLoading, lastQuotationId, quotationOptions, selectedOptionRateId,
    setSelectedOptionRateId, quotationOptionsLoading, bkShippingLine, setBkShippingLine, bkContainerType,
    setBkContainerType, bkQuantity, setBkQuantity, bkContainers, setBkContainers, bkCommodity, setBkCommodity,
    bkCargoReadyDate, setBkCargoReadyDate, bkVessel, setBkVessel, bkVesselEtd, setBkVesselEtd, bkVoyage,
    setBkVoyage, bkPod, setBkPod, bkContractNo, setBkContractNo, bkAgreedRate, setBkAgreedRate, bkRateRemark,
    setBkRateRemark, bkDeliveryTerm, setBkDeliveryTerm, bkHsCode, setBkHsCode, bkBlType, setBkBlType, bkBookingType,
    setBkBookingType, bkReeferTemp, setBkReeferTemp, bkDeliveryAgent, setBkDeliveryAgent, bkSpecificRouting,
    setBkSpecificRouting, bkRaNumber, setBkRaNumber, roFields, setRoFields, releasePhase, setReleasePhase,
    releaseDraft, setReleaseDraft, roRefCollapsed, setRoRefCollapsed, cutoffLiner, setCutoffLiner, cutoffMode,
    setCutoffMode, cutoffContent, setCutoffContent, cutoffFileName, setCutoffFileName, linerList, unsentQuotations,
    cutoffNotes, setCutoffNotes, cutoffSiDate, setCutoffSiDate, cutoffBlDate, setCutoffBlDate, cutoffVgmDate,
    setCutoffVgmDate, cutoffFilingDate, setCutoffFilingDate, siContent, setSiContent, siFileName, setSiFileName,
    siMode, setSiMode, inttraSiLoading, vgmCertFileName, setVgmCertFileName, vgmCertContent, setVgmCertContent,
    draftBlPhase, setDraftBlPhase, vesselScheduleType, setVesselScheduleType, vesselPol, setVesselPol, vesselEtaPol,
    setVesselEtaPol, vesselEtdPol, setVesselEtdPol, vesselRoutingType, setVesselRoutingType, vesselFinalPod,
    setVesselFinalPod, vesselEtaFpod, setVesselEtaFpod, vesselRemarks, setVesselRemarks, vesselAgent,
    setVesselAgent, selectedReleaseOrderId, setSelectedReleaseOrderId, showVesselSuggestions,
    setShowVesselSuggestions, vesselDropOpen, setVesselDropOpen, voyageDropOpen, setVoyageDropOpen,
    unknownVoyageWarning, setUnknownVoyageWarning, vesselPickedRef, voyagePickedRef, setVesselCreatedPrompt,
    bkgField, setBkgField, siField, setSiField, siIsNvocc, siEmailShow, setSiEmailShow, siEmailDraft,
    setSiEmailDraft, siLinerEmail, setSiLinerEmail, mblField, setMblField, hblField, setHblField, hblContainers,
    setHblContainers, mblContainers, setMblContainers, hblCollapsed, toggleHblSection, mblSelectedHblIds,
    setMblSelectedHblIds, mblHblSearch, setMblHblSearch, paField, setPaField, setActiveStep, empName,
    mkReleaseOrderDraft, filteredItems, selectedItem, inlineActionModal, handleAction, handleModalSubmit,
  } = ctx
  return (
      <div className="min-w-0 flex-1 overflow-y-auto bg-canvas px-9 py-7">
        {selectedItem ? (
          <div className="max-w-full">
            {/* Ref ID + badges */}
            <div className="mb-2 flex items-center gap-2.5">
              <span className="font-mono text-label text-fg-muted">{selectedItem.refId}</span>
              {selectedItem.urgentFlag && <Badge tone="danger" className="tracking-label uppercase">Urgent</Badge>}
              {selectedItem.kycIncomplete && <Badge tone="warning" className="tracking-label uppercase">KYC Pending</Badge>}
              <Badge tone={TYPE_BADGE_TONE[selectedItem.type]}>{selectedItem.type}</Badge>
            </div>

            {/* Customer / Title */}
            <h1 className="m-0 mb-1 text-title font-bold text-fg">{selectedItem.customerName}</h1>
            <p className="m-0 mb-6 text-body text-fg-label">{selectedItem.title}</p>

            {/* Where it came from - context card */}
            {selectedItem.previousContext && (
              <div className="mb-6 rounded-card border border-l-[3px] border-line-soft border-l-primary bg-surface px-4 py-3.5">
                <div className="mb-1.5 text-label font-bold tracking-label text-fg-muted uppercase">Where it came from</div>
                <div className="mb-1 flex items-center gap-1.5">
                  <User size={11} className="text-fg-muted" aria-hidden="true" />
                  <span className="text-label font-semibold text-fg-label">
                    {empName(selectedItem.previousContext.actor_id)} ({ROLE_LABELS[selectedItem.previousContext.actor_role]})
                  </span>
                  <span className="ml-auto text-label text-fg-muted">{selectedItem.previousContext.timestamp}</span>
                </div>
                <div className="text-body leading-normal text-fg-label">{selectedItem.previousContext.action}</div>
                {selectedItem.previousContext.notes && (
                  <div className="mt-1 text-control text-fg-muted italic">{selectedItem.previousContext.notes}</div>
                )}
              </div>
            )}

            {/* Complete this step */}
            <h2 className="m-0 mb-3.5 text-label font-bold tracking-label text-fg-muted uppercase">Complete this step</h2>


            <InlineStepForms
              selectedItem={selectedItem}
              actionModal={inlineActionModal}
              kycBrNumber={kycBrNumber}
              setKycBrNumber={setKycBrNumber}
              kycParentOrg={kycParentOrg}
              setKycParentOrg={setKycParentOrg}
              kycDeadline={kycDeadline}
              setKycDeadline={setKycDeadline}
              kycCliType={kycCliType}
              setKycCliType={setKycCliType}
              kycCurrency={kycCurrency}
              setKycCurrency={setKycCurrency}
              kycWebsite={kycWebsite}
              setKycWebsite={setKycWebsite}
              kycSvatNo={kycSvatNo}
              setKycSvatNo={setKycSvatNo}
              kycTaxExemptions={kycTaxExemptions}
              setKycTaxExemptions={setKycTaxExemptions}
              kycSeaImports={kycSeaImports}
              setKycSeaImports={setKycSeaImports}
              kycSeaExports={kycSeaExports}
              setKycSeaExports={setKycSeaExports}
              kycTradeLanes={kycTradeLanes}
              setKycTradeLanes={setKycTradeLanes}
              kycForwarding={kycForwarding}
              setKycForwarding={setKycForwarding}
              kycCrossTrade={kycCrossTrade}
              setKycCrossTrade={setKycCrossTrade}
              kycAirImports={kycAirImports}
              setKycAirImports={setKycAirImports}
              kycAirExports={kycAirExports}
              setKycAirExports={setKycAirExports}
              kycGeneralCargo={kycGeneralCargo}
              setKycGeneralCargo={setKycGeneralCargo}
              kycDangerousGoods={kycDangerousGoods}
              setKycDangerousGoods={setKycDangerousGoods}
              kycPerishableGoods={kycPerishableGoods}
              setKycPerishableGoods={setKycPerishableGoods}
              kycDocBrForm={kycDocBrForm}
              setKycDocBrForm={setKycDocBrForm}
              kycDocVatCert={kycDocVatCert}
              setKycDocVatCert={setKycDocVatCert}
              kycDocSvatCert={kycDocSvatCert}
              setKycDocSvatCert={setKycDocSvatCert}
              kycDocTinCert={kycDocTinCert}
              setKycDocTinCert={setKycDocTinCert}
              kycDocForm20={kycDocForm20}
              setKycDocForm20={setKycDocForm20}
              customerDecision={customerDecision}
              setCustomerDecision={setCustomerDecision}
              quotationOptions={quotationOptions}
              quotationOptionsLoading={quotationOptionsLoading}
              selectedOptionRateId={selectedOptionRateId}
              setSelectedOptionRateId={setSelectedOptionRateId}
              selectedRateOptionIds={selectedRateOptionIds}
              setSelectedRateOptionIds={setSelectedRateOptionIds}
              bestRateOptionId={bestRateOptionId}
              setBestRateOptionId={setBestRateOptionId}
              optionOverrides={optionOverrides}
              setOptionOverrides={setOptionOverrides}
              quotationContent={quotationContent}
              setQuotationContent={setQuotationContent}
              quoteCopied={quoteCopied}
              setQuoteCopied={setQuoteCopied}
              cutoffLiner={cutoffLiner}
              setCutoffLiner={setCutoffLiner}
              cutoffMode={cutoffMode}
              setCutoffMode={setCutoffMode}
              cutoffContent={cutoffContent}
              setCutoffContent={setCutoffContent}
              cutoffFileName={cutoffFileName}
              setCutoffFileName={setCutoffFileName}
              cutoffNotes={cutoffNotes}
              setCutoffNotes={setCutoffNotes}
              cutoffSiDate={cutoffSiDate}
              setCutoffSiDate={setCutoffSiDate}
              cutoffBlDate={cutoffBlDate}
              setCutoffBlDate={setCutoffBlDate}
              cutoffVgmDate={cutoffVgmDate}
              setCutoffVgmDate={setCutoffVgmDate}
              cutoffFilingDate={cutoffFilingDate}
              setCutoffFilingDate={setCutoffFilingDate}
              roRefCollapsed={roRefCollapsed}
              setRoRefCollapsed={setRoRefCollapsed}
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
              vgmCertFileName={vgmCertFileName}
              setVgmCertFileName={setVgmCertFileName}
              vgmCertContent={vgmCertContent}
              setVgmCertContent={setVgmCertContent}
              paField={paField}
              setPaField={setPaField}
              paCopied={paCopied}
              setPaCopied={setPaCopied}
              releasePhase={releasePhase}
              setReleasePhase={setReleasePhase}
              releaseDraft={releaseDraft}
              setReleaseDraft={setReleaseDraft}
              mkReleaseOrderDraft={mkReleaseOrderDraft}
              roFields={roFields}
              setRoFields={setRoFields}
              linerBooked={linerBooked}
              setLinerBooked={setLinerBooked}
              procBookingTab={procBookingTab}
              setProcBookingTab={setProcBookingTab}
              inttraField={inttraField}
              setInttraField={setInttraField}
              inttraLoading={inttraLoading}
              inttraError={inttraError}
              backendValidation={backendValidation}
              validationLoading={validationLoading}
              siContent={siContent}
              setSiContent={setSiContent}
              siFileName={siFileName}
              setSiFileName={setSiFileName}
              siMode={siMode}
              setSiMode={setSiMode}
              inttraSiLoading={inttraSiLoading}
              siField={siField}
              setSiField={setSiField}
              siIsNvocc={siIsNvocc}
              siEmailShow={siEmailShow}
              setSiEmailShow={setSiEmailShow}
              siEmailDraft={siEmailDraft}
              setSiEmailDraft={setSiEmailDraft}
              siLinerEmail={siLinerEmail}
              setSiLinerEmail={setSiLinerEmail}
              vesselScheduleType={vesselScheduleType}
              setVesselScheduleType={setVesselScheduleType}
              formVessel={formVessel}
              setFormVessel={setFormVessel}
              formVoyage={formVoyage}
              setFormVoyage={setFormVoyage}
              vesselPol={vesselPol}
              setVesselPol={setVesselPol}
              vesselEtaPol={vesselEtaPol}
              setVesselEtaPol={setVesselEtaPol}
              vesselEtdPol={vesselEtdPol}
              setVesselEtdPol={setVesselEtdPol}
              vesselRoutingType={vesselRoutingType}
              setVesselRoutingType={setVesselRoutingType}
              vesselFinalPod={vesselFinalPod}
              setVesselFinalPod={setVesselFinalPod}
              vesselEtaFpod={vesselEtaFpod}
              setVesselEtaFpod={setVesselEtaFpod}
              vesselRemarks={vesselRemarks}
              setVesselRemarks={setVesselRemarks}
              vesselAgent={vesselAgent}
              setVesselAgent={setVesselAgent}
              selectedReleaseOrderId={selectedReleaseOrderId}
              setSelectedReleaseOrderId={setSelectedReleaseOrderId}
              showVesselSuggestions={showVesselSuggestions}
              setShowVesselSuggestions={setShowVesselSuggestions}
              draftBlPhase={draftBlPhase}
              setDraftBlPhase={setDraftBlPhase}
              vesselDropOpen={vesselDropOpen}
              setVesselDropOpen={setVesselDropOpen}
              voyageDropOpen={voyageDropOpen}
              setVoyageDropOpen={setVoyageDropOpen}
              unknownVoyageWarning={unknownVoyageWarning}
              setUnknownVoyageWarning={setUnknownVoyageWarning}
              vesselPickedRef={vesselPickedRef}
              voyagePickedRef={voyagePickedRef}
              bkgField={bkgField}
              setBkgField={setBkgField}
              hblField={hblField}
              setHblField={setHblField}
              hblContainers={hblContainers}
              setHblContainers={setHblContainers}
              hblCollapsed={hblCollapsed}
              toggleHblSection={toggleHblSection}
              mblField={mblField}
              setMblField={setMblField}
              mblContainers={mblContainers}
              setMblContainers={setMblContainers}
              mblSelectedHblIds={mblSelectedHblIds}
              setMblSelectedHblIds={setMblSelectedHblIds}
              mblHblSearch={mblHblSearch}
              setMblHblSearch={setMblHblSearch}
              bkShippingLine={bkShippingLine}
              setBkShippingLine={setBkShippingLine}
              bkContainerType={bkContainerType}
              setBkContainerType={setBkContainerType}
              bkQuantity={bkQuantity}
              setBkQuantity={setBkQuantity}
              bkContainers={bkContainers}
              setBkContainers={setBkContainers}
              bkCommodity={bkCommodity}
              setBkCommodity={setBkCommodity}
              bkCargoReadyDate={bkCargoReadyDate}
              setBkCargoReadyDate={setBkCargoReadyDate}
              bkVessel={bkVessel}
              setBkVessel={setBkVessel}
              bkVesselEtd={bkVesselEtd}
              setBkVesselEtd={setBkVesselEtd}
              bkVoyage={bkVoyage}
              setBkVoyage={setBkVoyage}
              bkPod={bkPod}
              setBkPod={setBkPod}
              bkContractNo={bkContractNo}
              setBkContractNo={setBkContractNo}
              bkAgreedRate={bkAgreedRate}
              setBkAgreedRate={setBkAgreedRate}
              bkRateRemark={bkRateRemark}
              setBkRateRemark={setBkRateRemark}
              bkDeliveryTerm={bkDeliveryTerm}
              setBkDeliveryTerm={setBkDeliveryTerm}
              bkHsCode={bkHsCode}
              setBkHsCode={setBkHsCode}
              bkBlType={bkBlType}
              setBkBlType={setBkBlType}
              bkBookingType={bkBookingType}
              setBkBookingType={setBkBookingType}
              bkReeferTemp={bkReeferTemp}
              setBkReeferTemp={setBkReeferTemp}
              bkDeliveryAgent={bkDeliveryAgent}
              setBkDeliveryAgent={setBkDeliveryAgent}
              bkSpecificRouting={bkSpecificRouting}
              setBkSpecificRouting={setBkSpecificRouting}
              bkRaNumber={bkRaNumber}
              setBkRaNumber={setBkRaNumber}
              formNote={formNote}
              setFormNote={setFormNote}
              linerList={linerList}
              bookings={bookings}
              vesselSchedules={vesselSchedules}
              unsentQuotations={unsentQuotations}
              lastQuotationId={lastQuotationId}
              activeEmployee={activeEmployee}
              activeRole={activeRole}
              handleModalSubmit={handleModalSubmit}
              handleAction={handleAction}
              onAddVesselSchedule={onAddVesselSchedule}
              onMarkBlVesselConfirmed={onMarkBlVesselConfirmed}
              onMarkBlBookingCreated={onMarkBlBookingCreated}
              onLogActivity={onLogActivity}
              onFlash={onFlash}
              setActionModal={setActionModal}
              setVesselCreatedPrompt={setVesselCreatedPrompt}
              setActiveStep={setActiveStep}
            />

          </div>
        ) : (
          <div className="mx-auto mt-5 max-w-[420px]">
            {filteredItems.length > 0 ? (
              <EmptyState icon={<Inbox size={40} />} title="Select an item" description="Click on an item from the list to get started." />
            ) : (
              <EmptyState icon={<Inbox size={40} />} title="All caught up" description="No items need your attention in this step." />
            )}
          </div>
        )}
      </div>
  )
}
