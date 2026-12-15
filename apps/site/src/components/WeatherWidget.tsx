import { useEffect, useState } from 'react'
import { Cloud, CloudFog, CloudRain, CloudSnow, CloudSun, CloudLightning, MapPin, Sun } from 'lucide-react'
import { describeWeather, fetchWeather, type Weather, type WeatherReading } from '@folio/shared'
import '../styles/weather.css'

const icons = { sun: Sun, 'cloud-sun': CloudSun, cloud: Cloud, rain: CloudRain, snow: CloudSnow, storm: CloudLightning, fog: CloudFog }
const lifetime = 15 * 60 * 1000
export default function WeatherWidget({ config }: { config: Weather }) {
  const [reading, setReading] = useState<WeatherReading | null>(null)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    setReading(null)
    setFailed(false)
    if (config.latitude === undefined || config.longitude === undefined) return
    const key = `folio.weather.${config.latitude}.${config.longitude}`
    let active = true
    let controller: AbortController | undefined
    let cached: WeatherReading | null = null
    try {
      const saved = localStorage.getItem(key)
      if (saved) {
        const value = JSON.parse(saved)
        if (Number.isFinite(value.temperature) && Number.isFinite(value.code) && Number.isFinite(value.fetchedAt)) cached = value
      }
    } catch { /* Storage is optional; live weather still works. */ }
    if (cached) setReading(cached)
    async function update() {
      controller?.abort()
      controller = new AbortController()
      const timeout = window.setTimeout(() => controller?.abort(), 8000)
      try {
        const value = await fetchWeather(config.latitude!, config.longitude!, controller.signal)
        if (!active) return
        setReading(value); setFailed(false)
        try { localStorage.setItem(key, JSON.stringify(value)) } catch { /* Cache unavailable. */ }
      } catch { if (active) setFailed(true) }
      finally { clearTimeout(timeout) }
    }
    if (!cached || Date.now() - cached.fetchedAt >= lifetime) void update()
    const timer = window.setInterval(() => { if (!document.hidden) void update() }, lifetime)
    const visible = () => { if (!document.hidden) void update() }
    document.addEventListener('visibilitychange', visible)
    return () => { active = false; controller?.abort(); clearInterval(timer); document.removeEventListener('visibilitychange', visible) }
  }, [config.latitude, config.longitude])
  const description = reading ? describeWeather(reading.code) : null
  const Icon = description ? icons[description.kind] : Cloud
  const configured = config.latitude !== undefined && config.longitude !== undefined
  return <div className="weather" aria-label="城市天气" title="天气数据来源：Open-Meteo">
    <div><MapPin size={13} strokeWidth={1.5}/><span>{config.city}</span></div>
    <div className="weather-detail" data-weather={description?.kind} data-stale={failed}>
      <Icon size={14} strokeWidth={1.5}/><span>{reading && description ? `${description.label} · ${Math.round(reading.temperature)}°C${failed ? ' · 缓存' : ''}` : configured ? failed ? '天气暂不可用' : '天气更新中' : '天气城市待设置'}</span>
    </div>
  </div>
}
