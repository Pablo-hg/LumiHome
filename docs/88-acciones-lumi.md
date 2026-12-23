# Borrar, mover y listas con Lumi (#88)

`changePhrases.ts` interpreta la frase e `itemChanges.ts` busca el elemento guardado, prepara la tarjeta y aplica el cambio una vez confirmado.

## Qué permite

| Para | Ejemplos |
| --- | --- |
| Borrar | «Borra el dentista», «Anula la reunión de vecinos de mañana» |
| Mover | «Mueve el dentista al viernes a las 11 de la mañana», «Cambia el dentista a las 6» |
| Lista de la compra | «Añade leche y pan a la lista de la compra», «Ya he comprado la leche», «¿Qué hay en la lista de la compra?» |
| Alarmas | «Quita la alarma de las 7», «Cambia la alarma de las 7 a las 8» |
| Temporizadores | «Para el temporizador», «Pausa el temporizador», «Cancela el temporizador del horno» |
| Notas | «Borra la nota receta»: la archiva, se puede recuperar |

## Seguridad

- Todo cambio exige confirmar la tarjeta. Si el elemento cambia mientras tanto, no se aplica.
- Con varias coincidencias no elige: enseña cuáles hay y pide el título completo o el día.
- Solo borra una cosa cada vez.
- No toca eventos de Google u Outlook, ni los locales que se estén enviando.
- «Quita» o «apaga» una alarma la desactiva; solo «borra» o «elimina» la quita del todo.
- Al mover una cita se conservan su duración y la antelación del aviso. No se mueven series ni se cambia al pasado.

## Prueba en la T65

1. «Apunta dentista el viernes a las cinco de la tarde», confirmar.
2. «Mueve el dentista al sábado a las 11 de la mañana», confirmar y comprobarlo en Calendario.
3. «Borra el dentista», decir «no» y comprobar que sigue. Repetir y confirmar.
4. «Añade leche y pan a la lista de la compra», confirmar, y «¿Qué hay en la lista de la compra?».
5. «Recuérdame en un minuto que mire el horno», confirmar. Comprobar que suena.
6. Con otro temporizador en marcha, «Para el temporizador», confirmar. No debe sonar después.
7. Con una alarma cercana, «Quita la alarma de las …», confirmar. No debe sonar.
