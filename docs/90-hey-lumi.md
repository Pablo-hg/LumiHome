# Activación por «Hey Lumi» (#90)

Estado a 24/12/2026: implementado y con el modelo reentrenado, con pruebas automáticas. **El modelo nuevo no se ha probado en la T65.** El ajuste está desactivado por defecto.

## Comportamiento

- En Ajustes, dentro de Asistente, aparece «Responder a «Hey Lumi»». Al activarlo se pide el permiso de micrófono.
- Con la aplicación en pantalla, «Hey Lumi» abre la ventana de Lumi y empieza a escuchar desde cualquier página, Ajustes y el salvapantallas. En la página de Lumi escucha allí mismo.
- Si se ha abierto por voz, la ventana se cierra sola 15 segundos después de terminar.
- No escucha con la pantalla apagada, con la aplicación en segundo plano, durante el dictado ni mientras suena una alarma.
- El audio se analiza en memoria y se descarta. Después de «Hey Lumi», la petición la transcribe el servicio de voz de Android, igual que con el botón. Ese servicio puede usar Internet.
- Hay que esperar a ver «Escuchando» antes de decir la petición: el micrófono pasa del detector al dictado y las palabras dichas en ese cambio se pierden.

## Piezas

| Pieza | Función |
| --- | --- |
| `WakeWordDetector.java` | Calcula la probabilidad de «Hey Lumi» cada 80 ms. Java puro, sin bibliotecas nativas ni Android |
| `WakeWordTrigger.java` | Decide la activación: tres bloques seguidos con 0,7 o más, y dos segundos de descanso |
| `WakeWordListener.java` | Micrófono, ciclo de vida y cesión al dictado |
| `WakeWordPlugin.java` | Puente con la web: `setEnabled` y evento `wakeWord` |
| `assets/lumi/hey-lumi.bin` | Modelo, 2,5 MB |
| `useWakeWord.ts` | Activa la escucha según los ajustes |

## Opciones estudiadas

| Opción | Resultado |
| --- | --- |
| Dictado de Android en bucle | Descartado. La documentación de Android no lo recomienda para escucha continua, y puede enviar audio a servidores |
| Porcupine (Picovoice) | Descartado. Retiró el plan gratuito el 30/06/2026 y exige una clave |
| sherpa-onnx, modelo genérico chino e inglés | Descartado tras medirlo: detecta como máximo el 44 % de los «Hey Lumi» con voces españolas sin ruido, y del 0 % al 13 % con ruido o eco. Su AAR ocupa 58 MB |
| Detector propio | Elegido. Red de representación del habla de Google (Apache 2.0), en la conversión de openWakeWord, y un clasificador entrenado para esta frase |

## Fallo del primer modelo

En la T65 se activaba con cualquier frase. La causa estaba en el entrenamiento: las grabaciones reales de FLEURS guardan las muestras en coma flotante y se leyeron como enteros, así que quedaron reducidas a -1, 0 y 1. El modelo nunca oyó habla real y la medición de «ninguna activación en 4,6 horas» se hizo con ese mismo audio dañado: no era válida.

Leyendo bien las grabaciones, el primer modelo se activa unas 110 veces por hora de habla en español. `WakeWordDetectorTest` incluye una de esas grabaciones: falla con el modelo anterior y pasa con el nuevo.

## Mediciones

Entrenamiento: «Hey Lumi» con unas 1.080 voces sintéticas (LibriTTS-R, VCTK, Kokoro y voces sueltas en español, catalán y portugués), 20 horas de habla real en español, catalán y gallego (FLEURS), 16.000 palabras sueltas grabadas con micrófonos domésticos (Speech Commands), y frases cortas cotidianas y parecidas. Todo recibe el mismo tratamiento de sala, micrófono, ruido, volumen y saturación.

Activaciones falsas por hora, con grabaciones que ningún modelo había oído (la mitad de ellas con eco y ruido añadidos):

| Audio | Horas | Modelo anterior | Modelo nuevo |
| --- | --- | --- | --- |
| Habla real en español | 8,4 | 110 | 0,4 |
| Habla real en catalán | 6,1 | 98 | 0,7 |
| Habla real en gallego | 5,0 | 69 | 0,4 |
| Palabras sueltas y ruido doméstico | 2,3 | 190 | 0 |
| Frases cotidianas cortas (voz sintética) | 0,2 | 120 | 0 |

Son horas de habla casi continua, no horas de reloj.

Aciertos con voces sintéticas que el modelo de evaluación no había oído:

| Voz | Cerca | A unos 2 metros, con eco | Con voces de fondo (10 dB) |
| --- | --- | --- | --- |
| España, 2 voces (Sharvard) | 94 % | 96 % | 36 % |
| Español y portugués, 3 voces (Kokoro) | 100 % | 100 % | 56 % |
| 104 voces inglesas leyendo en español | 100 % | 98 % | 50 % |
| 14 voces británicas leyendo en español | 80 % | 66 % | 12 % |
| Portugués de Brasil, 1 voz | 78 % | 92 % | 18 % |
| Argentina, 1 voz muy rápida | 6 % | 0 % | 2 % |

El modelo incluido se ha entrenado después con todas las voces, así que esta segunda tabla corresponde a su versión de evaluación.

Límites conocidos:

- **No hay ninguna medición con personas reales diciendo «Hey Lumi»**, ni con el micrófono de la T65. Una voz poco parecida a las del entrenamiento puede no ser reconocida.
- Con la televisión o conversación de fondo falla aproximadamente la mitad de las veces o más.
- «Hey» seguido de un nombre parecido («Hey Luna», «Hey Lulú») todavía puede activarlo.
- En la T65 cada bloque de 80 ms tarda unos 26 ms en los núcleos pequeños. Falta medir consumo y temperatura.

## Prueba en la T65

1. Activar el ajuste y conceder el micrófono.
2. Decir «Hey Lumi» 20 veces a 1 metro y 20 a 3 metros. Anotar cuántas responde.
3. Repetir 10 veces con la televisión o música.
4. Probar desde Inicio, Calendario, Notas, Ajustes y salvapantallas.
5. Hablar cinco minutos cerca de la tablet sin decir «Hey Lumi» y dejarlo activo dos horas con conversación normal. Anotar las activaciones falsas.
6. Usar el botón de Lumi, una alarma y el apagado de pantalla: después debe volver a responder.
7. Comparar batería y temperatura con el ajuste activado y desactivado.

Si falla con la voz de Pablo, se puede volver a entrenar con unas 30 grabaciones suyas o ajustar `THRESHOLD` en `WakeWordTrigger.java`.
