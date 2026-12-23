# Frases cotidianas de Lumi (#87)

Lumi interpreta las peticiones en la propia tablet. Primero prueba la gramática existente (`localProvider.ts`); si no reconoce la frase, `everydayPhrases.ts` la traduce a una petición conocida o prepara una propuesta. Nada se guarda sin confirmar.

## Qué entiende ahora

| Para | Ejemplos |
| --- | --- |
| Avisos | «Recuérdame llamar a mamá mañana a las seis de la tarde», «Avísame mañana a las 9 de la mañana de ir al médico» |
| Avisos cortos | «Recuérdame en 10 minutos que apague el horno»: usa un temporizador con ese nombre |
| Citas | «El viernes tengo dentista a las 5 de la tarde», «Añade al calendario reunión de vecinos el miércoles de 7 a 8 de la tarde» |
| Tareas y notas | «Tengo que comprar pilas mañana», «Apunta comprar leche» (sin día ni hora es una nota) |
| Agenda | «¿Tengo algo el viernes?», «¿Cuándo tengo dentista?», «¿Cuándo es el cumpleaños de Ana?», «¿Qué tengo el fin de semana?» |
| Otras | «Buenos días», «¿Necesito paraguas mañana?», «¿Cuánto queda?», «Despiértame a las 7» |

## Decisiones

- Una cita sin hora de fin dura una hora. La tarjeta lo muestra antes de guardar.
- Si la hora puede ser de la mañana o de la tarde, Lumi pregunta. Solo la deduce cuando es hoy y queda una única posibilidad.
- Sin decir el día se entiende hoy, o mañana si esa hora ya ha pasado.
- Un día de la semana es siempre el próximo, nunca hoy.
- Las frases con dos días u horas distintas se rechazan.

## Límites

- Solo en español. En inglés siguen funcionando las peticiones anteriores.
- No hay alarmas para un solo día: el modelo de alarmas siempre repite. «Despiértame mañana a las 7» lo explica y no crea nada.
- El tiempo sigue limitado a hoy, mañana y la semana que viene.
