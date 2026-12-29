import { createRoot } from 'react-dom/client'
import { Capacitor } from '@capacitor/core'
import '@fontsource-variable/lora/wght.css'
import '@fontsource-variable/inter/wght.css'
import './styles.css'
import { App } from './App'
import { boot } from './data/store'

boot().finally(() => createRoot(document.getElementById('root')!).render(<App />))

if (import.meta.env.PROD && import.meta.env.MODE !== 'single' && !Capacitor.isNativePlatform() && 'serviceWorker' in navigator)
  addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => {}))
