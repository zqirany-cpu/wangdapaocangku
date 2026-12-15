import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import '../../site/src/styles/tokens.css'
import './styles.css'

const mount = document.getElementById('root')
if (!mount) throw new Error('Missing application root')
createRoot(mount).render(<StrictMode><App /></StrictMode>)
