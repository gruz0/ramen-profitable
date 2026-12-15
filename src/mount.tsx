import { type ComponentType, StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { initAnalytics } from './analytics'
import './styles.css'

export function mount(Page: ComponentType) {
  initAnalytics()

  const rootElement = document.getElementById('root')
  if (!rootElement) throw new Error('Application root element was not found.')

  createRoot(rootElement).render(
    <StrictMode>
      <Page />
    </StrictMode>,
  )
}
