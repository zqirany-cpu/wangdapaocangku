import type { Background } from '@folio/shared'
import type { CSSProperties } from 'react'
import '../styles/background-effects.css'
export const defaultEffects = { enabled: false, type: 'drift', intensity: 4, speed: 1 } as const
export default function BackgroundEffects({ config, contained = false }: { config?: Background['effects']; contained?: boolean }) {
  if (!config?.enabled) return null
  return <div className={`background-effects ${contained ? 'effects-contained' : ''}`} data-effect={config.type} aria-hidden="true">
    {Array.from({ length: config.intensity }, (_, index) => <i key={index} style={{
      left: `${(index * 37 + 11) % 100}%`, top: `${(index * 29 + 7) % 100}%`,
      '--duration': `${(12 + index * 2) / config.speed}s`, '--delay': `${-index * 2.7}s`
    } as CSSProperties}/>)}
  </div>
}
