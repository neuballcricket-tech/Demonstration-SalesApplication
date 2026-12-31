/**
 * REST API client for the FastAPI backend.
 *
 * Mutations use an optimistic-UI pattern: local state is updated immediately
 * and the API call persists the change to the database in the background.
 * If the call fails, the caller is responsible for surfacing the error.
 */
export * from './auth'
export * from './misc'
export * from './inquiries'
export * from './customers'
export * from './rates'
export * from './rateRequests'
export * from './schedules'
export * from './quotations'
export * from './bookings'
export * from './rateAccess'
export * from './approvals'
export * from './commonIndice'
export { BACKEND_ACTOR_ID } from './client'
