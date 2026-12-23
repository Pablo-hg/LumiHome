import { txFor } from '../i18n'
import type { TranslationKey } from '../i18n/translations'
import { InvalidAssistantCommandError, type AssistantProposal, type AssistantRequest } from './contracts'
import { extractWhen, fold, localNow, SPOKEN_DAY_PATTERN, spokenDate } from './everydayPhrases'
import { parseSpokenTime, plainText, spokenHourIn24h, SPOKEN_TIME_PATTERN, type SpokenHalf } from './spokenText'

const TARGET_DAY = new RegExp(` (?:al|a|para) (?:(?:el|la|dia) )*(${SPOKEN_DAY_PATTERN})(?: por la (manana|tarde|noche))?$`)
const TARGET_TIME = new RegExp(` (?:a|para) las? (${SPOKEN_TIME_PATTERN})$`)
/** «El dentista de las 5»: la hora actual no forma parte del título. */
const CURRENT_TIME = new RegExp(` de las? (?:${SPOKEN_TIME_PATTERN})$`, 'i')
const AT = new RegExp(`(?:de|a) las? (${SPOKEN_TIME_PATTERN})$`)

/** Hora dicha: si puede ser mañana o tarde, decide quien conozca lo que se está cambiando. */
function spokenClock(text: string, half?: SpokenHalf) {
  const time = parseSpokenTime(text)
  if (!time) return null
  const spokenHalf = time.half ?? half
  const hour = spokenHourIn24h(time.hour, time.hour >= 1 && time.hour <= 12 ? spokenHalf : undefined)
  return { time: `${String(hour).padStart(2, '0')}:${String(time.minute).padStart(2, '0')}`, ambiguous: !spokenHalf && !time.explicit24h && time.hour >= 1 && time.hour <= 12 }
}

const listName = (value: string | undefined) => (value ?? 'compra').replace(/^(?:de |del )?(?:la |el |los |las )?/, '').trim() || 'compra'
const splitItems = (value: string) => value.split(/\s*,\s*(?:y\s+)?|\s+[ye]\s+/i).map((item) => item.replace(/[.?!]+$/, '').trim()).filter(Boolean)

/** Borrar, mover, listas, alarmas y temporizadores. Solo prepara la propuesta: nunca cambia datos. */
export function interpretChangePhrase(request: AssistantRequest): AssistantProposal | null {
  if (!request.locale.startsWith('es') || request.timeClarification) return null
  const tx = (key: TranslationKey) => txFor('es', key)
  const text = request.text.trim().normalize('NFC').replace(/^[¿¡\s]+|[\s.?!]+$/g, '').replace(/\s+/g, ' ')
    // «Añade a la lista de la compra leche» se ordena como «Añade leche a la lista de la compra».
    .replace(/^(\S+) ((?:a|en) (?:la |mi )?lista(?: de (?:la )?compra)?):? (?!de\b|del\b)(.+)$/i, '$1 $3 $2')
  const folded = fold(text)
  const plain = plainText(text)
  const review = tx('Revisa el cambio antes de confirmarlo.')
  const change = (type: string, args: object): AssistantProposal => ({ command: { type, args }, explanation: review })

  const listQuery = /^(?:que (?:hay|tengo|(?:me |nos )?(?:falta|queda))|lee(?:me)?|dime|cual es)(?: (?:que hay|lo que hay))?(?: (?:en|de))? ?(?:la |mi )?lista(?: (.+))?$/.exec(plain) ?? /^que (?:hay|tengo|falta) (?:que )?(?:por |para )?(compra)r$/.exec(plain)
  if (listQuery && !/\btareas\b/.test(plain)) return { command: { type: 'read_list', args: { list: listName(listQuery[1]) } }, explanation: tx('Leer una lista guardada en Notas.') }
  const listAdd = /^(?:anade|apunta(?:me)?|agrega|pon(?:me)?|mete|anota(?:me)?) (.+?) (?:a|en) (?:la |mi )?lista(?: (.+))?$/.exec(folded)
  if (listAdd) {
    const start = folded.indexOf(' ') + 1
    if (/\btareas\b/.test(listAdd[2] ?? '')) return { command: { type: 'create_task', args: { title: text.slice(start, start + listAdd[1].length), date: localNow(request).today, timeZone: request.timeZone } }, explanation: tx('Preparar una tarea en el calendario local. Revisa sus datos antes de confirmar.') }
    return change('request_list_change', { list: listName(listAdd[2]), action: 'add', items: splitItems(text.slice(start, start + listAdd[1].length)) })
  }
  const bought = /^ya (?:he comprado|hemos comprado|compre) (?:el |la |los |las )?/.exec(folded)
  if (bought && text.length > bought[0].length) return change('request_list_change', { list: 'compra', action: 'check', items: splitItems(text.slice(bought[0].length)).map((item) => item.replace(/^(?:el|la|los|las) /i, '')) })
  const listRemove = /^(quita|borra|elimina|tacha|marca) (.+?) (?:de|en) (?:la |mi )?lista(?: (.+))?$/.exec(folded)
  if (listRemove) {
    const start = listRemove[1].length + 1
    return change('request_list_change', { list: listName(listRemove[3]), action: /tacha|marca/.test(listRemove[1]) ? 'check' : 'remove', items: splitItems(text.slice(start, start + listRemove[2].length)).map((item) => item.replace(/^(?:el|la|los|las) /i, '')) })
  }

  const timer = /^(para|cancela|quita|deten|borra|elimina|pausa|reanuda|continua|sigue con|apaga) (?:el |los |mi )?temporizador(?: (?:de |del )?(?:la |el |los |las )?(.+))?$/.exec(plain)
  if (timer) return change('request_timer_change', { action: timer[1] === 'pausa' ? 'pause' : /^(?:reanuda|continua|sigue)/.test(timer[1]) ? 'resume' : 'cancel', ...(timer[2] ? { label: timer[2] } : {}) })

  const alarm = /^(quita|borra|elimina|cancela|apaga|desactiva|activa|enciende|cambia|mueve|pasa) (?:la |mi )?alarma\b ?(.*)$/.exec(plain)
  if (alarm) {
    const moving = /^(?:cambia|mueve|pasa)$/.test(alarm[1])
    let rest = alarm[2]
    let newTime: ReturnType<typeof spokenClock> = null
    if (moving) {
      const target = TARGET_TIME.exec(` ${rest}`)
      newTime = target && spokenClock(target[1])
      if (!target || !newTime) throw new InvalidAssistantCommandError(tx('Di también la hora nueva. Ejemplo: «Cambia la alarma de las 7 a las 8».'))
      rest = ` ${rest}`.slice(0, target.index).trim()
    }
    const which = rest ? AT.exec(rest) : null
    const time = which && which.index === 0 ? spokenClock(which[1]) : null
    if (rest && !time) throw new InvalidAssistantCommandError(tx('Indica la alarma por su hora. Ejemplo: «Quita la alarma de las 7».'))
    return change('request_alarm_change', { action: moving ? 'move' : /^(?:activa|enciende)$/.test(alarm[1]) ? 'enable' : /^(?:borra|elimina)$/.test(alarm[1]) ? 'delete' : 'disable', ...(time ? { time: time.time, timeAmbiguous: time.ambiguous } : {}), ...(newTime ? { newTime: newTime.time, newTimeAmbiguous: newTime.ambiguous } : {}) })
  }
  if (/\b(?:alarmas?|temporizador(?:es)?)\b/.test(plain)) return null

  const { today } = localNow(request)
  const item = (value: string) => {
    const when = extractWhen(value.replace(/^(?:la hora|la fecha|el d[ií]a) (?=del? )/i, ''), today)
    const match = /^(?:(?:el|la|mi) )?(?:del? )?(?:(?:el|la|mi) )?(?:(tarea|evento|cita|nota|recordatorio|aviso)(?: (?:del|de la|de|con el|con la|con|sobre|llamada))? )?(?:(?:el|la|mi) )?/.exec(fold(when.rest))!
    const title = when.rest.slice(match[0].length).replace(CURRENT_TIME, '').replace(/[\s,.:;]+$/, '').replace(/\s+(?:de|del|para)$/i, '')
    return { title, kind: match[1] === 'tarea' ? 'task' : match[1] === 'nota' ? 'note' : match[1] === 'evento' || match[1] === 'cita' ? 'event' : 'any', ...(when.date ? { date: when.date } : {}) }
  }
  const remove = /^(?:borra|elimina|quita|cancela|anula) /.exec(folded)
  if (remove) {
    const target = item(text.slice(remove[0].length))
    if (!target.title || /^(?:tod[oa]s?|l[oa]s?)\b/i.test(target.title)) throw new InvalidAssistantCommandError(tx('Dime el título de lo que quieres borrar. Solo puedo borrar una cosa cada vez.'))
    return change('request_item_change', { ...target, action: 'delete' })
  }
  const move = /^(?:mueve|cambia|pasa|aplaza|retrasa|adelanta|pospon) (?!el nombre\b|el titulo\b|de\b)/.exec(folded)
  if (move) {
    let head = folded
    const time = TARGET_TIME.exec(head)
    if (time) head = head.slice(0, time.index)
    const day = TARGET_DAY.exec(head)
    if (day) head = head.slice(0, day.index)
    if (!time && !day) return null
    const newDate = day ? spokenDate(day[1], today) : undefined
    const newTime = time ? spokenClock(time[1], day?.[2] as SpokenHalf | undefined) : undefined
    if (newDate === null) throw new InvalidAssistantCommandError(tx('Esa fecha no es válida. Comprueba el día, mes y año.'))
    const target = item(text.slice(move[0].length, head.length))
    if (!target.title || newTime === null || day?.[2] && !time) throw new InvalidAssistantCommandError(tx('Di qué quieres mover y a cuándo. Ejemplo: «Mueve el dentista al viernes a las 5 de la tarde».'))
    return change('request_item_change', { ...target, action: 'move', ...(newDate ? { newDate } : {}), ...(newTime ? { newTime: newTime.time, newTimeAmbiguous: newTime.ambiguous } : {}) })
  }
  return null
}
