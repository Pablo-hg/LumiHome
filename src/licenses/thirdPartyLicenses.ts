import androidPlugin from '../../node_modules/@capacitor/android/LICENSE?raw'
import capacitorCore from '../../node_modules/@capacitor/core/LICENSE?raw'
import localNotifications from '../../node_modules/@capacitor/local-notifications/LICENSE?raw'
import textToSpeech from '../../node_modules/@capacitor-community/text-to-speech/LICENSE?raw'
import daisyui from '../../node_modules/daisyui/LICENSE?raw'
import dijkstra from '../../node_modules/dijkstrajs/LICENSE.md?raw'
import i18next from '../../node_modules/i18next/LICENSE?raw'
import lucide from '../../node_modules/lucide-react/LICENSE?raw'
import qrcode from '../../node_modules/qrcode/license?raw'
import react from '../../node_modules/react/LICENSE?raw'
import reactDom from '../../node_modules/react-dom/LICENSE?raw'
import reactI18next from '../../node_modules/react-i18next/LICENSE?raw'
import scheduler from '../../node_modules/scheduler/LICENSE?raw'
import tailwind from '../../node_modules/tailwindcss/LICENSE?raw'
import useSyncExternalStore from '../../node_modules/use-sync-external-store/LICENSE?raw'
import type { TranslationKey } from '../i18n/translations'
import apache from './apache-2.0.txt?raw'
import nanohttpd from './nanohttpd.txt?raw'

export interface ThirdPartyLicense {
  name: string
  license: string
  // Los textos legales se muestran en su idioma original; solo se traduce la nota.
  text: string
  note?: TranslationKey
}

// Los textos salen de los paquetes instalados para que no se queden atrás al actualizarlos.
export const THIRD_PARTY_LICENSES: ThirdPartyLicense[] = [
  { name: 'react', license: 'MIT', text: react },
  { name: 'react-dom', license: 'MIT', text: reactDom },
  { name: 'scheduler', license: 'MIT', text: scheduler },
  { name: 'use-sync-external-store', license: 'MIT', text: useSyncExternalStore },
  { name: '@capacitor/core', license: 'MIT', text: capacitorCore },
  { name: '@capacitor/android', license: 'MIT', text: androidPlugin },
  { name: '@capacitor/local-notifications', license: 'MIT', text: localNotifications, note: 'Modificado para que los avisos suenen con la tablet en reposo.' },
  { name: '@capacitor-community/text-to-speech', license: 'MIT', text: textToSpeech },
  { name: 'i18next', license: 'MIT', text: i18next },
  { name: 'react-i18next', license: 'MIT', text: reactI18next },
  { name: 'lucide-react', license: 'ISC / MIT', text: lucide },
  { name: 'qrcode', license: 'MIT', text: qrcode },
  { name: 'dijkstrajs', license: 'MIT', text: dijkstra },
  { name: 'tailwindcss', license: 'MIT', text: tailwind },
  { name: 'daisyui', license: 'MIT', text: daisyui },
  { name: 'NanoHTTPD', license: 'BSD-3-Clause', text: nanohttpd },
  { name: 'AndroidX, Kotlin', license: 'Apache-2.0', text: apache },
  { name: 'Apache Cordova', license: 'Apache-2.0', text: `Apache Cordova\nCopyright 2015-2020 The Apache Software Foundation\n\nThis product includes software developed at\nThe Apache Software Foundation (http://www.apache.org/).\n\n${apache}` },
  { name: 'Google speech_embedding, openWakeWord', license: 'Apache-2.0', text: `https://tfhub.dev/google/speech_embedding/1\nhttps://github.com/dscripka/openWakeWord\n\n${apache}`, note: 'Red de voz de «Hey Lumi», convertida a un formato propio y ampliada con un clasificador entrenado para esta frase.' },
]

export interface DataCredit {
  name: string
  url: string
  license: string
  use: TranslationKey
}

export const DATA_CREDITS: DataCredit[] = [
  { name: 'Open-Meteo', url: 'open-meteo.com', license: 'CC BY 4.0', use: 'Datos del tiempo' },
  { name: 'GeoNames', url: 'geonames.org', license: 'CC BY 4.0', use: 'Búsqueda de localidades' },
  { name: 'FLEURS (Google)', url: 'huggingface.co/datasets/google/fleurs', license: 'CC BY 4.0', use: 'Entrenamiento de «Hey Lumi»' },
  { name: 'LibriTTS-R', url: 'openslr.org/141', license: 'CC BY 4.0', use: 'Entrenamiento de «Hey Lumi»' },
  { name: 'Sharvard', url: 'datashare.ed.ac.uk/handle/10283/574', license: 'CC BY 3.0', use: 'Entrenamiento de «Hey Lumi»' },
]
