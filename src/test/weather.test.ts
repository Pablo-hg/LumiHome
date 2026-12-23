import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fetchWeatherForecast, isWeatherHourDay, searchWeatherLocations, weatherDescription, weatherErrorMessage, withoutPastForecast, type WeatherForecast, type WeatherLocation } from '../weather'

const madrid: WeatherLocation = {
  id: 'madrid',
  name: 'Madrid',
  region: 'Comunidad de Madrid',
  country: 'España',
  latitude: 40.4168,
  longitude: -3.7038,
  timezone: 'Europe/Madrid',
}

function response(payload: unknown, ok = true) {
  return { ok, json: async () => payload } as Response
}

describe('meteorología', () => {
  beforeEach(() => vi.unstubAllGlobals())
  afterEach(() => vi.unstubAllGlobals())

  it('busca ubicaciones y descarta resultados sin coordenadas válidas', async () => {
    const fetchMock = vi.fn().mockResolvedValue(response({ results: [
      { id: 1, name: 'Madrid', latitude: 40.4168, longitude: -3.7038, timezone: 'Europe/Madrid', country: 'España', admin1: 'Comunidad de Madrid' },
      { id: 2, name: 'Inválida', latitude: Number.NaN, longitude: 0 },
    ] }))
    vi.stubGlobal('fetch', fetchMock)

    await expect(searchWeatherLocations('Madrid')).resolves.toEqual([{
      id: 'open-meteo-1',
      name: 'Madrid',
      region: 'Comunidad de Madrid',
      country: 'España',
      latitude: 40.4168,
      longitude: -3.7038,
      timezone: 'Europe/Madrid',
    }])
    expect(String(fetchMock.mock.calls[0][0])).toContain('language=es')
  })

  it('deja de mostrar los días y las horas pasados según la zona de la ubicación', () => {
    const forecast = {
      daily: ['2026-12-22', '2026-12-23', '2026-12-24'].map((date) => ({ date })),
      hourly: ['2026-12-22T23:00', '2026-12-23T00:00', '2026-12-23T01:00'].map((time) => ({ time })),
    } as WeatherForecast
    const now = new Date('2026-12-22T23:10:00Z')
    const inMadrid = withoutPastForecast(forecast, now, 'Europe/Madrid')
    expect(inMadrid.daily.map((day) => day.date)).toEqual(['2026-12-23', '2026-12-24'])
    expect(inMadrid.hourly.map((hour) => hour.time)).toEqual(['2026-12-23T00:00', '2026-12-23T01:00'])
    expect(withoutPastForecast(forecast, now, 'Atlantic/Canary').daily).toHaveLength(3)
    expect(withoutPastForecast(forecast, now, 'zona/inexistente').daily.length).toBeGreaterThan(0)
  })

  it('transforma la respuesta actual, horaria y diaria de Open-Meteo', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(response({
      current: { time: '2026-10-04T10:00', temperature_2m: 21.4, apparent_temperature: 20.8, relative_humidity_2m: 55, precipitation: 0, weather_code: 2, wind_speed_10m: 9, is_day: 1 },
      hourly: {
        time: ['2026-10-04T09:00', '2026-10-04T10:00', '2026-10-04T11:00'],
        temperature_2m: [19, 21.4, 22],
        precipitation_probability: [0, 5, 10],
        weather_code: [1, 2, 3],
        is_day: [0, 1, 1],
      },
      daily: {
        time: ['2026-10-04', '2026-10-05'],
        temperature_2m_max: [24, 23],
        temperature_2m_min: [14, 13],
        precipitation_probability_max: [10, 20],
        sunrise: ['2026-10-04T08:10', '2026-10-05T08:11'],
        sunset: ['2026-10-04T19:50', '2026-10-05T19:48'],
        weather_code: [2, 3],
      },
    })))

    const forecast = await fetchWeatherForecast(madrid)

    expect(forecast.locationId).toBe('madrid')
    expect(forecast.current).toMatchObject({ temperature: 21.4, apparentTemperature: 20.8, humidity: 55, weatherCode: 2, isDay: true })
    expect(forecast.hourly.map((hour) => hour.time)).toEqual(['2026-10-04T10:00', '2026-10-04T11:00'])
    expect(forecast.hourly.every((hour) => hour.isDay)).toBe(true)
    expect(forecast.daily).toHaveLength(2)
    expect(weatherDescription(forecast.current.weatherCode)).toBe('Parcialmente nublado')
  })

  it('distingue noche y día en la previsión y en cachés antiguas, incluida la medianoche', () => {
    const forecast = {
      current: { isDay: false },
      daily: [
        { date: '2026-10-28', sunrise: '2026-10-28T07:39', sunset: '2026-10-28T18:17' },
        { date: '2026-10-29', sunrise: '2026-10-29T07:40', sunset: '2026-10-29T18:16' },
      ],
    } as WeatherForecast
    const hour = { time: '2026-10-28T23:00', temperature: 14, weatherCode: 0, precipitationProbability: 0 }
    expect(isWeatherHourDay({ ...hour, isDay: false }, forecast)).toBe(false)
    expect(isWeatherHourDay({ ...hour, isDay: true }, forecast)).toBe(true)
    expect(isWeatherHourDay(hour, forecast)).toBe(false)
    expect(isWeatherHourDay({ ...hour, time: '2026-10-29T00:00' }, forecast)).toBe(false)
    expect(isWeatherHourDay({ ...hour, time: '2026-10-29T07:40' }, forecast)).toBe(true)
    expect(isWeatherHourDay({ ...hour, time: '2026-10-29T18:16' }, forecast)).toBe(false)
  })

  it('informa de respuestas fallidas o incompletas', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(response({}, false)))
    await expect(fetchWeatherForecast(madrid)).rejects.toThrow('No se pudo actualizar la previsión.')

    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(response({ current: {}, hourly: {}, daily: {} })))
    await expect(fetchWeatherForecast(madrid)).rejects.toThrow('La previsión recibida está incompleta.')
  })

  it('no muestra el texto en inglés del navegador cuando falla la red', () => {
    expect(weatherErrorMessage(new TypeError('Failed to fetch'), 'Sin previsión')).toBe('Sin previsión')
    expect(weatherErrorMessage(new Error('La previsión recibida está incompleta.'), 'Sin previsión')).toBe('La previsión recibida está incompleta.')
  })
})
