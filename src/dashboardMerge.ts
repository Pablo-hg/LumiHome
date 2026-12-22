import { loadDashboardState, type DashboardState } from './dashboardState'

type Dictionary = Record<string, unknown>
type Identified = Dictionary & { id: string }

const isDictionary = (value: unknown): value is Dictionary => typeof value === 'object' && value !== null && !Array.isArray(value)

const isIdentifiedList = (value: unknown): value is Identified[] => Array.isArray(value)
  && value.every((item) => isDictionary(item) && typeof item.id === 'string')
  && new Set(value.map((item) => item.id)).size === value.length

// The Android JSON serializer reorders keys, so text comparison is not reliable.
export function sameData(left: unknown, right: unknown): boolean {
  if (Object.is(left, right)) return true
  if (Array.isArray(left) && Array.isArray(right)) return left.length === right.length && left.every((item, index) => sameData(item, right[index]))
  if (!isDictionary(left) || !isDictionary(right)) return false
  return [...new Set([...Object.keys(left), ...Object.keys(right)])].every((key) => sameData(left[key], right[key]))
}

// Fields that only make sense together: mixing both sides could produce an event that ends before it starts.
const EVENT_SCHEDULE_FIELDS = ['date', 'endDate', 'startTime', 'endTime', 'allDay', 'timeZone', 'recurrence']
const ATOMIC_ITEMS = new Set(['timers', 'stopwatch', 'calendarAccounts', 'externalCalendars', 'calendarOutbox'])

function mergeList(key: string, base: Identified[], local: Identified[], remote: Identified[]) {
  const baseById = new Map(base.map((item) => [item.id, item]))
  const localById = new Map(local.map((item) => [item.id, item]))
  const remoteById = new Map(remote.map((item) => [item.id, item]))

  const resolve = (id: string): Identified | null => {
    const original = baseById.get(id)
    const mine = localById.get(id)
    const theirs = remoteById.get(id)
    if (mine && theirs) return mergeValue(key, original, mine, theirs, true) as Identified
    const survivor = mine ?? theirs
    if (!survivor) return null
    // Deleted on one side: the deletion wins unless the other side edited the item meanwhile.
    return original && sameData(original, survivor) ? null : survivor
  }

  const sharedOrder = (items: Identified[]) => items.map((item) => item.id).filter((id) => baseById.has(id) && localById.has(id) && remoteById.has(id))
  const localReordered = !sameData(sharedOrder(local), sharedOrder(base))
  const [primary, secondary] = localReordered ? [local, remote] : [remote, local]
  const order = primary.map((item) => item.id)
  secondary.forEach((item, index) => {
    if (order.includes(item.id)) return
    const previous = index > 0 ? order.indexOf(secondary[index - 1].id) : -1
    order.splice(previous + 1, 0, item.id)
  })
  return order.map(resolve).filter((item): item is Identified => item !== null)
}

function mergeValue(key: string, base: unknown, local: unknown, remote: unknown, isItem = false): unknown {
  if (sameData(local, base)) return remote
  if (sameData(remote, base) || sameData(local, remote)) return local
  if (isIdentifiedList(local) && isIdentifiedList(remote)) return mergeList(key, isIdentifiedList(base) ? base : [], local, remote)
  if (!isDictionary(local) || !isDictionary(remote) || (ATOMIC_ITEMS.has(key))) return local

  const original = isDictionary(base) ? base : {}
  const merged: Dictionary = {}
  for (const field of new Set([...Object.keys(remote), ...Object.keys(local)])) {
    merged[field] = mergeValue(field, original[field], local[field], remote[field])
  }
  if (isItem && key === 'calendarEvents') {
    const source = EVENT_SCHEDULE_FIELDS.some((field) => !sameData(local[field], original[field])) ? local : remote
    for (const field of EVENT_SCHEDULE_FIELDS) merged[field] = source[field]
  }
  return merged
}

/**
 * Combines the edits made on the tablet with a newer state saved by a phone.
 * `base` is the last state both sides agreed on. The tablet wins when both changed the same field.
 */
export function mergeDashboardState(base: DashboardState, local: DashboardState, remote: DashboardState): DashboardState {
  if (sameData(local, base)) return remote
  if (sameData(remote, base)) return local
  return loadDashboardState(JSON.stringify(mergeValue('', base, local, remote)))
}
