import type { Features } from '../lib/access'

// Each persona holds what its real role's column holds for every feature the app's tables check (checked against the
// matrix on 2026-12-22). Copied from the backend's modules/authz/policy/access_matrix.yaml (RBAC Phase 2). A code the YAML does not have
// would deny everyone, so the app's requirement tables may use only these (src/lib/access.test.ts checks it).
export const FEATURE_CODES = new Set(`admin.audit_log admin.backup_access admin.margin_limits admin.policy admin.rate_access admin.users analytics.liner
analytics.operations analytics.revenue_margin analytics.sales bl.amend bl.cross_trade bl.document_hold bl.draft bl.gensoft_export
bl.payment_hold bl.release bl.send_draft bl.switch bl.switch_parties booking.amend booking.cancel_charge booking.cancel_exposure
booking.cancel_liner booking.cancel_request booking.contract_space booking.convert booking.procurement_review booking.speculative
booking.submit_liner customer.assign_cs customer.assign_sales customer.credit customer.credit_limit customer.credit_override
customer.credit_status customer.edit customer.kyc_approve customer.kyc_submit customer.profile customer.request cutoff.alert_rules
cutoff.edit cutoff.view evgm.submit export.bulk_rates inquiry.ai_capture inquiry.capture inquiry.extra_cost inquiry.pipeline
inquiry.reassign inquiry.view job.checklist_override job.document_delete job.document_upload job.view masterdata.manage
quotation.approve_below_margin quotation.approve_low_margin quotation.create quotation.history quotation.margin quotation.send
rate.adhoc rate.ai_load rate.assistant rate.contract rate.contracted rate.cost rate.fak rate.manage rate.nac rate.special rate.spot
rate.tariff rate.vbv release_order.send si.amend si.capture si.submit
tracking.manual tracking.view`.split(/\s+/))

/** Features as /auth/me returns them, from feature → level (1 view … 4 full). */
export const grant = (levels: Record<string, number>): Features =>
  Object.fromEntries(Object.entries(levels).map(([code, level]) => [code, { level, scope: 'own' }]))

// Persona feature sets (RBAC matrix columns, trimmed to what the tests touch). Synthetic, not real people.
export const SE_LIKE = grant({
  'inquiry.capture': 2, 'inquiry.view': 1, 'rate.contract': 1, 'rate.spot': 1, 'rate.assistant': 1, 'customer.profile': 1,
  'customer.kyc_submit': 2, 'tracking.view': 1, 'booking.convert': 2, 'quotation.history': 1, 'job.view': 1,
  'customer.request': 2, 'customer.credit': 1, 'quotation.create': 2, 'quotation.send': 2,
})
export const FIN_LIKE = grant({
  'customer.profile': 1, 'customer.kyc_submit': 1, 'quotation.history': 1, 'job.view': 1, 'tracking.view': 1,
  'rate.contract': 1, 'customer.kyc_approve': 1, 'customer.request': 1, 'customer.credit': 1,
})
export const PR_LIKE = grant({
  'rate.manage': 2, 'rate.spot': 2, 'rate.contract': 1, 'inquiry.view': 1, 'booking.procurement_review': 2,
  'customer.profile': 1, 'tracking.view': 1, 'rate.assistant': 1,
  'tracking.manual': 2, 'release_order.send': 2, 'quotation.history': 1, 'job.view': 1,
  // Procurement holds every rate type (RBAC Phase 5); the others start with none
  'rate.tariff': 1, 'rate.contracted': 1, 'rate.fak': 1, 'rate.special': 1, 'rate.vbv': 1, 'rate.adhoc': 1, 'rate.nac': 1,
})
export const CS_LIKE = grant({
  'inquiry.capture': 2, 'inquiry.view': 1, 'rate.contract': 1, 'rate.spot': 1, 'rate.assistant': 1, 'customer.profile': 1,
  'customer.request': 2, 'customer.kyc_submit': 2, 'tracking.view': 1, 'booking.convert': 2, 'release_order.send': 2,
  'quotation.create': 2, 'quotation.send': 2, 'quotation.history': 1, 'job.view': 1, 'tracking.manual': 2, 'customer.credit': 1,
})
/** Every feature at full level: for tests of pages and flows, where access itself is not what is tested. */
export const ALL_FEATURES = grant(Object.fromEntries([...FEATURE_CODES].map(code => [code, 4])))
