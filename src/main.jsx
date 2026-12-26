import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import 'leaflet/dist/leaflet.css'
import './styles.css'
import App from './App.jsx'
import Guard from './ui/Guard.jsx'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <Guard><App /></Guard>
  </StrictMode>,
)
