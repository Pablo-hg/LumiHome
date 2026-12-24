import { Capacitor, registerPlugin, type PluginListenerHandle } from '@capacitor/core'
import { tx } from '../i18n'

type PermissionState = 'prompt' | 'prompt-with-rationale' | 'granted' | 'denied'

interface WakeWordPlugin {
  checkPermissions(): Promise<{ microphone: PermissionState }>
  requestPermissions(): Promise<{ microphone: PermissionState }>
  setEnabled(options: { enabled: boolean }): Promise<void>
  addListener(event: 'wakeWord', listener: () => void): Promise<PluginListenerHandle>
}

const WakeWord = registerPlugin<WakeWordPlugin>('WakeWord')

export const wakeWordSupported = () => Capacitor.isNativePlatform()

export const checkMicrophonePermission = async () => (await WakeWord.checkPermissions()).microphone
export const requestMicrophonePermission = async () => (await WakeWord.requestPermissions()).microphone

/** Pide el micrófono al activar el ajuste, para que la escucha pueda empezar sin tocar nada más. */
export async function requestWakeWordPermission() {
  let microphone = await checkMicrophonePermission()
  if (microphone !== 'granted') microphone = await requestMicrophonePermission()
  if (microphone !== 'granted') throw new Error(tx('Activa el permiso de micrófono en Android para que Lumi pueda oírte.'))
}

export async function setWakeWordEnabled(enabled: boolean) {
  if (wakeWordSupported()) await WakeWord.setEnabled({ enabled })
}

/** Avisa cada vez que se oye «Hey Lumi». Devuelve la función que retira el aviso. */
export function onWakeWord(listener: () => void) {
  if (!wakeWordSupported()) return () => undefined
  const handle = WakeWord.addListener('wakeWord', listener)
  return () => { void handle.then((value) => value.remove()).catch(() => undefined) }
}
