# Activación por «Hey Lumi» (#90)

Estado a 23/12/2026: implementado, con pruebas automáticas y APK debug compilado. **Sin prueba física en la T65.** El ajuste está desactivado por defecto.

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

## Mediciones

Entrenamiento: unas 4.500 muestras sintéticas de «Hey Lumi» (904 voces inglesas y 7 en español) ampliadas a 19.000 con eco, ruido y voces de fondo; 8.800 ejemplos ampliados de frases parecidas; y 8,2 horas de habla real en español (FLEURS, CC BY 4.0).

Detección con voces que el modelo de evaluación no había oído, umbral 0,5:

| Voz sintética | Limpio | Ruido | Con eco | Eco y voces de fondo |
| --- | --- | --- | --- | --- |
| España 1 | 100 % | 100 % | 98 % | 87 % |
| España 2 | 100 % | 95 % | 98 % | 94 % |
| Argentina | 17 % | 74 % | 38 % | 37 % |
| 104 voces inglesas | 100 % | 100 % | 100 % | 97 % |

El modelo incluido se ha entrenado después con todas las voces, por lo que esta tabla corresponde a su versión anterior de evaluación. El modelo incluido no se activó ninguna vez en 4,6 horas de habla real en español que no había oído (puntuación máxima 0,04).

Límites conocidos:

- **No hay ninguna medición con personas reales diciendo «Hey Lumi»**, ni con el micrófono de la T65.
- En la evaluación, frases muy parecidas («Hey Rumi», «Hey Luna», «Hey Lucía») lo activaban entre el 7 % y el 58 % de las veces según la voz y el ruido. No se ha medido con música ni televisión.
- El habla real utilizada es español de América, con lectura en voz alta.
- En un ordenador cada bloque de 80 ms tarda unos 3 ms. Falta medir consumo y temperatura en la T65.

## Prueba en la T65

1. Activar el ajuste y conceder el micrófono.
2. Decir «Hey Lumi» 20 veces a 1 metro y 20 a 3 metros. Anotar cuántas responde.
3. Repetir 10 veces con la televisión o música.
4. Probar desde Inicio, Calendario, Notas, Ajustes y salvapantallas.
5. Dejarlo activo dos horas con conversación normal y anotar las activaciones falsas.
6. Usar el botón de Lumi, una alarma y el apagado de pantalla: después debe volver a responder.
7. Comparar batería y temperatura con el ajuste activado y desactivado.

Si falla con la voz de Pablo, se puede volver a entrenar con unas 30 grabaciones suyas o ajustar `THRESHOLD` en `WakeWordListener.java`.
