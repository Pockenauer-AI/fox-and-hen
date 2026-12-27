import { createRoot } from 'react-dom/client'
import '@fontsource-variable/dm-sans/index.css'
import '@fontsource/fraunces/latin-600.css'
import '../src/ui/style.css'
import './site.css'
import { App } from './App.tsx'
createRoot(document.getElementById('root')!).render(<App />)
import { startAnalytics } from './Analytics.tsx'
startAnalytics()
