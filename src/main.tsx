import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { registerSW } from 'virtual:pwa-register'
import App from './App'
import './styles/index.css'
import { initializeUiScale } from './app/appearance'

registerSW({ immediate: true })
initializeUiScale()

createRoot(document.getElementById('root')!).render(<StrictMode><App/></StrictMode>)
