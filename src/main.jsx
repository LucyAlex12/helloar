import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'

// Do not block React rendering on the 3D viewer or its decoder.
// The viewer is loaded independently by index.html; configure Meshopt once defined.
customElements.whenDefined('model-viewer').then(() => {
  const viewer = customElements.get('model-viewer')
  if (viewer) {
    viewer.meshoptDecoderLocation =
      'https://cdn.jsdelivr.net/npm/meshoptimizer@0.20.0/meshopt_decoder.js'
  }
}).catch(error => {
  console.error('Model Viewer setup failed:', error)
})

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
