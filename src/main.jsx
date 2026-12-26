import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'

// Register Model Viewer and its Meshopt decoder before React mounts any GLB models.
// The dynamic import is intentionally left external so Vite does not try to bundle the CDN module.
await import(/* @vite-ignore */ 'https://ajax.googleapis.com/ajax/libs/model-viewer/4.4.0/model-viewer.min.js')
customElements.get('model-viewer').meshoptDecoderLocation =
  'https://cdn.jsdelivr.net/npm/meshoptimizer@0.20.0/meshopt_decoder.module.js'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
