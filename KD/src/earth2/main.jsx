import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import Earth2 from './Earth2.jsx'
import '../index.css'
import './earth2.css'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <Earth2 />
  </StrictMode>,
)
