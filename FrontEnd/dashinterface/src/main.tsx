import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { I18nProvider } from 'react-aria-components'
import { BrowserRouter } from 'react-router'
import './styles/app.css'
import './lib/transitionCancel'
import App from './App.tsx'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <I18nProvider locale="en-GB">
      {/* Without transitions a page switch shows at once, as before the router (a page still loading shows its loading state) */}
      <BrowserRouter useTransitions={false}>
        <App />
      </BrowserRouter>
    </I18nProvider>
  </StrictMode>,
)
