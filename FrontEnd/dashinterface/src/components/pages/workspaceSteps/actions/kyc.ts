// KYC step: open the Send KYC form (its submit stays inline in useWorkspaceActions).

import type { WorkspaceItem } from '../types'
import type { UseWorkspaceActionsParams } from './params'

export function sendKycAction(p: UseWorkspaceActionsParams, item: WorkspaceItem) {
  const {
    setActionModal, setFormNote, setKycSending, setKycBrNumber, setKycParentOrg, setKycDeadline,
    setKycCliType, setKycCurrency, setKycWebsite, setKycSvatNo, setKycTaxExemptions, setKycSeaImports,
    setKycSeaExports, setKycTradeLanes, setKycForwarding, setKycCrossTrade, setKycAirImports,
    setKycAirExports, setKycGeneralCargo, setKycDangerousGoods, setKycPerishableGoods, setKycDocBrForm,
    setKycDocVatCert, setKycDocSvatCert, setKycDocTinCert, setKycDocForm20,
  } = p
  // Reset KYC document form
  setKycBrNumber('')
  setKycParentOrg('')
  setKycDeadline('')
  setKycCliType('')
  setKycCurrency('USD')
  setKycWebsite('')
  setKycSvatNo('')
  setKycTaxExemptions('N/A')
  setKycSeaImports(false)
  setKycSeaExports(false)
  setKycTradeLanes(false)
  setKycForwarding(false)
  setKycCrossTrade(false)
  setKycAirImports(false)
  setKycAirExports(false)
  setKycGeneralCargo(false)
  setKycDangerousGoods(false)
  setKycPerishableGoods(false)
  setKycDocBrForm('false')
  setKycDocVatCert('false')
  setKycDocSvatCert('false')
  setKycDocTinCert('false')
  setKycDocForm20('false')
  setFormNote('')
  setKycSending(false)
  setActionModal(item)
}
