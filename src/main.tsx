import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { registerSW } from 'virtual:pwa-register'
import App from './App'
import '@coreui/coreui/dist/css/coreui.min.css'
import '@coreui/data-grid/dist/css/data-grid.css'
import './styles/index.css'
import './styles/heroui-theme.css'
import { initializeUiScale } from './app/appearance'

registerSW({ immediate: true })
initializeUiScale()

createRoot(document.getElementById('root')!).render(<StrictMode><App/></StrictMode>)
