import { lazy, type ComponentType } from 'react'
import { PageLoadError } from './fallbacks'

// Pages load on first visit. The menu and top bar stay usable when a page file cannot be fetched
// (offline, or an old file removed by a new deploy).
const lazyPage = <P,>(load: () => Promise<{ default: ComponentType<P> }>) =>
  lazy<ComponentType<P>>(() => load().catch(err => {
    console.error('Page load failed:', err)
    return { default: PageLoadError }
  }))

export const Dashboard = lazyPage(() => import('../components/pages/Dashboard'))
export const ChatAssistant = lazyPage(() => import('../components/pages/ChatAssistant'))
export const InquiryList = lazyPage(() => import('../components/pages/InquiryList'))
export const RateList = lazyPage(() => import('../components/pages/RateList'))
export const Followups = lazyPage(() => import('../components/pages/Followups'))
export const Customers = lazyPage(() => import('../components/pages/Customers'))
export const Quotations = lazyPage(() => import('../components/pages/Quotations'))
export const Shipments = lazyPage(() => import('../components/pages/Shipments'))
export const KYCForm = lazyPage(() => import('../components/pages/KYCForm'))
export const Workspace = lazyPage(() => import('../components/pages/Workspace'))
export const BookingList = lazyPage(() => import('../components/pages/BookingList'))
export const NewInquiry = lazyPage(() => import('../components/pages/NewInquiry'))
export const RfqNew = lazyPage(() => import('../components/pages/RfqNew'))
export const RecordRate = lazyPage(() => import('../components/pages/RecordRate'))
export const RateCheck = lazyPage(() => import('../components/pages/RateCheck'))
export const Schedules = lazyPage(() => import('../components/pages/Schedules'))
export const TrackAndTrace = lazyPage(() => import('../components/pages/TrackAndTrace'))
export const Profile = lazyPage(() => import('../components/pages/Profile'))
export const RateAccess = lazyPage(() => import('../components/pages/RateAccess'))
export const Approvals = lazyPage(() => import('../components/pages/Approvals'))
export const MarginLimits = lazyPage(() => import('../components/pages/MarginLimits'))
