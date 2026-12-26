import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'

const root = document.getElementById('root')
if (root) {
  createRoot(root).render(
    <StrictMode>
      <App />
    </StrictMode>,
  )
}

// Configure the optional 3D viewer after the React interface is already visible.
if (typeof customElements !== 'undefined') {
  customElements.whenDefined('model-viewer').then(() => {
    const viewer = customElements.get('model-viewer')
    if (viewer) {
      viewer.meshoptDecoderLocation =
        'https://cdn.jsdelivr.net/npm/meshoptimizer@0.20.0/meshopt_decoder.js'
    }
  }).catch(error => {
    console.error('Model Viewer setup failed:', error)
  })
}
