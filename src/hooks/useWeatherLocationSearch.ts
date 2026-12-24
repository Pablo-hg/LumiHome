import { useEffect, useState } from 'react'
import { tx } from '../i18n'
import { searchWeatherLocations, weatherErrorMessage, type WeatherLocation } from '../weather'

/** Búsqueda de ciudades mientras se escribe, compartida por Tiempo y la bienvenida. */
export function useWeatherLocationSearch() {
  const [query, setQueryValue] = useState('')
  const [results, setResults] = useState<WeatherLocation[]>([])
  const [isSearching, setIsSearching] = useState(false)
  const [searchError, setSearchError] = useState('')

  useEffect(() => {
    const normalizedQuery = query.trim()
    if (normalizedQuery.length < 2) return
    const controller = new AbortController()
    const timeout = window.setTimeout(async () => {
      setIsSearching(true)
      setSearchError('')
      try {
        setResults(await searchWeatherLocations(normalizedQuery, controller.signal))
      } catch (error) {
        if (!(error instanceof DOMException && error.name === 'AbortError')) {
          setSearchError(weatherErrorMessage(error, tx('No se pudo buscar la ubicación.')))
        }
      } finally {
        if (!controller.signal.aborted) setIsSearching(false)
      }
    }, 350)
    return () => {
      controller.abort()
      window.clearTimeout(timeout)
    }
  }, [query])

  const setQuery = (value: string) => {
    setQueryValue(value)
    if (value.trim().length < 2) {
      setResults([])
      setSearchError('')
      setIsSearching(false)
    }
  }

  return { query, setQuery, results, isSearching, searchError }
}
