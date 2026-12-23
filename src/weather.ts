import { readAppStorage, usesNativeAppStorage, WEATHER_STORAGE_KEY, writeAppStorage } from './appStorage'
import { tx, txFor } from './i18n'

export interface WeatherLocation {
  id: string
  name: string
  region: string
  country: string
  latitude: number
  longitude: number
  timezone: string
}

export interface WeatherHour {
  time: string
  temperature: number
  precipitationProbability: number
  weatherCode: number
  // Older cached forecasts did not store this field.
  isDay?: boolean
}

export interface WeatherDay {
  date: string
  temperatureMax: number
  temperatureMin: number
  precipitationProbability: number
  sunrise: string
  sunset: string
  weatherCode: number
}

export interface WeatherForecast {
  locationId: string
  fetchedAt: string
  current: {
    time: string
    temperature: number
    apparentTemperature: number
    humidity: number
    precipitation: number
    windSpeed: number
    weatherCode: number
    isDay: boolean
  }
  hourly: WeatherHour[]
  daily: WeatherDay[]
}

interface OpenMeteoSearchResponse {
  results?: Array<{
    id: number
    name: string
    latitude: number
    longitude: number
    timezone?: string
    country?: string
    admin1?: string
  }>
}

interface OpenMeteoForecastResponse {
  current?: {
    time?: string
    temperature_2m?: number
    apparent_temperature?: number
    relative_humidity_2m?: number
    precipitation?: number
    weather_code?: number
    wind_speed_10m?: number
    is_day?: number
  }
  hourly?: {
    time?: string[]
    temperature_2m?: number[]
    precipitation_probability?: number[]
    weather_code?: number[]
    is_day?: number[]
  }
  daily?: {
    time?: string[]
    temperature_2m_max?: number[]
    temperature_2m_min?: number[]
    precipitation_probability_max?: number[]
    sunrise?: string[]
    sunset?: string[]
    weather_code?: number[]
  }
}

function finiteNumber(value: unknown, fallback = 0) {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback
}

export async function searchWeatherLocations(query: string, signal?: AbortSignal): Promise<WeatherLocation[]> {
  const normalizedQuery = query.trim()
  if (normalizedQuery.length < 2) return []

  const url = new URL('https://geocoding-api.open-meteo.com/v1/search')
  url.searchParams.set('name', normalizedQuery)
  url.searchParams.set('count', '8')
  url.searchParams.set('language', 'es')
  url.searchParams.set('format', 'json')
  const response = await fetch(url, { signal })
  if (!response.ok) throw new Error(tx('No se pudo buscar la ubicación.'))
  const payload = await response.json() as OpenMeteoSearchResponse

  return (payload.results ?? []).flatMap((result): WeatherLocation[] => {
    if (!Number.isFinite(result.latitude) || !Number.isFinite(result.longitude) || !result.name) return []
    return [{
      id: `open-meteo-${result.id}`,
      name: result.name,
      region: result.admin1 ?? '',
      country: result.country ?? '',
      latitude: result.latitude,
      longitude: result.longitude,
      timezone: result.timezone ?? 'auto',
    }]
  })
}

export async function fetchWeatherForecast(location: WeatherLocation, signal?: AbortSignal, forecastDays = 7): Promise<WeatherForecast> {
  const url = new URL('https://api.open-meteo.com/v1/forecast')
  url.searchParams.set('latitude', String(location.latitude))
  url.searchParams.set('longitude', String(location.longitude))
  url.searchParams.set('current', 'temperature_2m,apparent_temperature,relative_humidity_2m,precipitation,weather_code,wind_speed_10m,is_day')
  url.searchParams.set('hourly', 'temperature_2m,precipitation_probability,weather_code,is_day')
  url.searchParams.set('daily', 'weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,sunrise,sunset')
  url.searchParams.set('timezone', location.timezone || 'auto')
  url.searchParams.set('forecast_days', String(forecastDays))

  const response = await fetch(url, { signal })
  if (!response.ok) throw new Error(tx('No se pudo actualizar la previsión.'))
  const payload = await response.json() as OpenMeteoForecastResponse
  if (!payload.current?.time || !payload.hourly?.time?.length || !payload.daily?.time?.length) {
    throw new Error(tx('La previsión recibida está incompleta.'))
  }

  const hourly = payload.hourly.time.map((time, index) => ({
    time,
    temperature: finiteNumber(payload.hourly?.temperature_2m?.[index]),
    precipitationProbability: finiteNumber(payload.hourly?.precipitation_probability?.[index]),
    weatherCode: finiteNumber(payload.hourly?.weather_code?.[index]),
    isDay: typeof payload.hourly?.is_day?.[index] === 'number' ? payload.hourly.is_day[index] !== 0 : undefined,
  }))
  const firstUpcomingHour = Math.max(0, hourly.findIndex((hour) => hour.time >= payload.current!.time!))

  const forecast: WeatherForecast = {
    locationId: location.id,
    fetchedAt: new Date().toISOString(),
    current: {
      time: payload.current.time,
      temperature: finiteNumber(payload.current.temperature_2m),
      apparentTemperature: finiteNumber(payload.current.apparent_temperature),
      humidity: finiteNumber(payload.current.relative_humidity_2m),
      precipitation: finiteNumber(payload.current.precipitation),
      windSpeed: finiteNumber(payload.current.wind_speed_10m),
      weatherCode: finiteNumber(payload.current.weather_code),
      isDay: payload.current.is_day !== 0,
    },
    hourly: hourly.slice(firstUpcomingHour, firstUpcomingHour + 12),
    daily: payload.daily.time.map((date, index) => ({
      date,
      temperatureMax: finiteNumber(payload.daily?.temperature_2m_max?.[index]),
      temperatureMin: finiteNumber(payload.daily?.temperature_2m_min?.[index]),
      precipitationProbability: finiteNumber(payload.daily?.precipitation_probability_max?.[index]),
      sunrise: payload.daily?.sunrise?.[index] ?? '',
      sunset: payload.daily?.sunset?.[index] ?? '',
      weatherCode: finiteNumber(payload.daily?.weather_code?.[index]),
    })),
  }

  if (forecastDays === 7) void saveCachedWeatherForecast(forecast)
  return forecast
}

/** Quita de una previsión guardada los días y las horas que ya han pasado en su ubicación. */
export function withoutPastForecast(forecast: WeatherForecast, now: Date, timeZone?: string): WeatherForecast {
  const options: Intl.DateTimeFormatOptions = { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23' }
  let parts: Intl.DateTimeFormatPart[]
  try {
    parts = new Intl.DateTimeFormat('en-CA', { ...options, timeZone: !timeZone || timeZone === 'auto' ? undefined : timeZone }).formatToParts(now)
  } catch { parts = new Intl.DateTimeFormat('en-CA', options).formatToParts(now) }
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((item) => item.type === type)?.value ?? ''
  const today = `${part('year')}-${part('month')}-${part('day')}`
  const hour = `${today}T${part('hour')}`
  return { ...forecast, daily: forecast.daily.filter((day) => day.date >= today), hourly: forecast.hourly.filter((item) => item.time.slice(0, 13) >= hour) }
}

export function isWeatherHourDay(hour: WeatherHour, forecast: WeatherForecast) {
  if (typeof hour.isDay === 'boolean') return hour.isDay
  const day = forecast.daily.find((candidate) => candidate.date === hour.time.slice(0, 10))
  // All timestamps use the forecast location's timezone. Compare local strings,
  // rather than interpreting them in the tablet's timezone.
  if (day?.sunrise && day.sunset) return hour.time >= day.sunrise && hour.time < day.sunset
  return forecast.current.isDay
}

export function loadCachedWeatherForecasts(): Record<string, WeatherForecast> {
  try {
    const raw = window.localStorage.getItem(WEATHER_STORAGE_KEY)
    if (!raw) return {}
    return parseCachedWeatherForecasts(raw)
  } catch {
    return {}
  }
}

export async function hydrateCachedWeatherForecasts(): Promise<Record<string, WeatherForecast>> {
  if (!usesNativeAppStorage()) return loadCachedWeatherForecasts()
  try {
    const stored = await readAppStorage(WEATHER_STORAGE_KEY)
    if (stored) return parseCachedWeatherForecasts(stored)
    const legacyCache = loadCachedWeatherForecasts()
    if (Object.keys(legacyCache).length > 0) {
      await writeAppStorage(WEATHER_STORAGE_KEY, JSON.stringify(legacyCache))
    }
    return legacyCache
  } catch {
    return loadCachedWeatherForecasts()
  }
}

function parseCachedWeatherForecasts(raw: string): Record<string, WeatherForecast> {
  const parsed = JSON.parse(raw) as Record<string, WeatherForecast>
  return parsed && typeof parsed === 'object' ? parsed : {}
}

async function saveCachedWeatherForecast(forecast: WeatherForecast) {
  try {
    const stored = await readAppStorage(WEATHER_STORAGE_KEY)
    const cached = stored ? parseCachedWeatherForecasts(stored) : loadCachedWeatherForecasts()
    cached[forecast.locationId] = forecast
    await writeAppStorage(WEATHER_STORAGE_KEY, JSON.stringify(cached))
  } catch {
    // El tiempo sigue funcionando aunque el almacenamiento esté lleno o deshabilitado.
  }
}

export function weatherDescription(code: number, language?: import('./i18n').SupportedLanguage) {
  const translate = (key: import('./i18n/translations').TranslationKey) => language ? txFor(language, key) : tx(key)
  if (code === 0) return translate('Despejado')
  if (code === 1) return translate('Mayormente despejado')
  if (code === 2) return translate('Parcialmente nublado')
  if (code === 3) return translate('Nublado')
  if (code === 45 || code === 48) return translate('Niebla')
  if (code >= 51 && code <= 57) return translate('Llovizna')
  if (code >= 61 && code <= 67) return translate('Lluvia')
  if (code >= 71 && code <= 77) return translate('Nieve')
  if (code >= 80 && code <= 82) return translate('Chubascos')
  if (code >= 85 && code <= 86) return translate('Chubascos de nieve')
  if (code >= 95) return translate('Tormenta')
  return translate('Tiempo variable')
}

/** fetch rechaza con TypeError y un texto del navegador en inglés: a la pantalla solo llega un mensaje propio. */
export function weatherErrorMessage(error: unknown, fallback: string) {
  return error instanceof Error && !(error instanceof TypeError) && !(error instanceof SyntaxError) ? error.message : fallback
}
