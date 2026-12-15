export type WeatherKind = 'sun' | 'cloud-sun' | 'cloud' | 'rain' | 'snow' | 'storm' | 'fog'
export type WeatherReading = { temperature: number; code: number; fetchedAt: number }
export function describeWeather(code: number): { kind: WeatherKind; label: string } {
  if (code === 0) return { kind: 'sun', label: '晴' }
  if (code === 1 || code === 2) return { kind: 'cloud-sun', label: '多云' }
  if (code === 3) return { kind: 'cloud', label: '阴' }
  if ([45, 48].includes(code)) return { kind: 'fog', label: '雾' }
  if ([71, 73, 75, 77, 85, 86].includes(code)) return { kind: 'snow', label: '雪' }
  if ([95, 96, 99].includes(code)) return { kind: 'storm', label: '雷雨' }
  if ([51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 80, 81, 82].includes(code)) return { kind: 'rain', label: '雨' }
  return { kind: 'cloud', label: '天气未知' }
}
export async function fetchWeather(latitude: number, longitude: number, signal?: AbortSignal): Promise<WeatherReading> {
  const query = new URLSearchParams({ latitude: String(latitude), longitude: String(longitude), current: 'temperature_2m,weather_code', timezone: 'auto' })
  const response = await fetch('https://api.open-meteo.com/v1/forecast?' + query, { signal: signal ?? AbortSignal.timeout(8000) })
  if (!response.ok) throw new Error('天气服务暂时不可用。')
  const data = await response.json()
  if (!Number.isFinite(data.current?.temperature_2m) || !Number.isFinite(data.current?.weather_code)) throw new Error('天气服务返回了无效数据。')
  return { temperature: data.current.temperature_2m, code: data.current.weather_code, fetchedAt: Date.now() }
}
