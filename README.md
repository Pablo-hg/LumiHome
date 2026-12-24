# LumiHome

**Un panel para casa en una tablet Android: la hora, el calendario, el tiempo, las notas, las alarmas y las fotos de la familia, siempre a la vista.**

LumiHome convierte una tablet en el centro de información del hogar. Está pensada para quedarse encendida en el salón, la cocina o el escritorio, se maneja con el dedo o con la voz y guarda los datos en la propia tablet. No hace falta crear una cuenta y lo esencial funciona sin Internet.

**[Descargar la última versión](https://github.com/Pablo-hg/LumiHome/releases/latest)** · [Novedades de cada versión](https://github.com/Pablo-hg/LumiHome/releases) · [Avisar de un fallo o proponer una mejora](https://github.com/Pablo-hg/LumiHome/issues)

![Pantalla de inicio de LumiHome con el calendario, el reloj, el tiempo y las notas](docs/imagenes/inicio.png)

| Calendario, tema Nórdico | Inicio, tema Cálido |
| --- | --- |
| ![Calendario mensual con la agenda y los próximos festivos](docs/imagenes/calendario.png) | ![La misma pantalla de inicio con el tema Cálido](docs/imagenes/inicio-calido.png) |

_Capturas de la versión 0.7.5 con datos de ejemplo._

## Índice

- [Qué incluye](#qué-incluye)
- [Lumi, el asistente](#lumi-el-asistente)
- [Administración desde el móvil](#administración-desde-el-móvil)
- [Privacidad y conexión a Internet](#privacidad-y-conexión-a-internet)
- [Instalación en la tablet](#instalación-en-la-tablet)
- [Estado del proyecto](#estado-del-proyecto)
- [Cómo está hecho](#cómo-está-hecho)
- [Desarrollo](#desarrollo)
- [Documentación](#documentación)

## Qué incluye

| Apartado | Qué se puede hacer |
| --- | --- |
| **Inicio** | Panel con widgets de reloj, calendario, tiempo y notas. Se pueden mover, cambiar de tamaño y ocultar, con una distribución para horizontal y otra para vertical |
| **Calendario** | Eventos, tareas y cumpleaños, con repeticiones, avisos y festivos nacionales. Puede mostrar también los calendarios de Google y Outlook |
| **Reloj** | Alarmas por días de la semana, varios temporizadores a la vez y cronómetro |
| **Tiempo** | Previsión actual, por horas y a siete días para varias ciudades, con una marcada como Casa. Sin conexión muestra la última previsión descargada |
| **Notas** | Notas de texto, listas y dibujos, con colores, recordatorios y archivo |
| **Galería** | Fotos guardadas en la tablet, papelera de 30 días y salvapantallas |
| **Ajustes** | Diez temas visuales, español e inglés, brillo, volumen, modo noche, barra de navegación y páginas visibles |

Se pasa de una página a otra deslizando el dedo o desde la barra de navegación.

## Lumi, el asistente

Lumi entiende peticiones cotidianas, escritas o habladas, y las interpreta en la propia tablet:

- «¿Qué tengo el fin de semana?»
- «Recuérdame en 10 minutos que apague el horno»
- «Mueve el dentista al viernes a las 11 de la mañana»
- «Añade leche y pan a la lista de la compra»
- «¿Necesito paraguas mañana?»

Antes de crear, mover o borrar algo, Lumi enseña lo que va a hacer y espera confirmación. También puede leer las respuestas en voz alta y, si se activa en Ajustes, responder a «Hey Lumi» mientras la aplicación está en pantalla. Las frases más naturales solo están disponibles en español.

Más detalle: [frases que entiende](docs/87-frases-cotidianas.md), [cambios que puede hacer](docs/88-acciones-lumi.md) y [activación por voz](docs/90-hey-lumi.md).

## Administración desde el móvil

La tablet sirve una página web para gestionar el panel desde cualquier móvil conectado a la misma Wi-Fi, sin instalar nada. Permite editar notas, eventos, alarmas, temporizadores y ciudades, subir fotos y elegir qué páginas y widgets se ven.

1. En la tablet, abre **Ajustes → Administración móvil** y pulsa **Vincular un móvil**.
2. Escanea el código QR con el móvil.
3. Acepta la solicitud en la tablet.

Cada móvil tiene su propia autorización, que se puede retirar en cualquier momento. Desde esa misma web se pueden enviar comentarios y fallos, que quedan registrados como incidencias públicas de este repositorio.

## Privacidad y conexión a Internet

Los eventos, las notas, las alarmas y las fotos se guardan en el almacenamiento privado de la aplicación. Internet solo se usa para estas funciones:

| Función | Con qué se comunica |
| --- | --- |
| Previsión y búsqueda de ciudades | Open-Meteo |
| Calendarios de Google y Outlook (opcional) | Google o Microsoft, a través de un servicio propio que guarda cifrados los permisos de acceso |
| Dictado por voz | El servicio de voz de Android, que puede usar Internet según el dispositivo |
| Envío de comentarios | Un servicio propio que los publica como incidencias en GitHub |
| Actualizaciones | GitHub Releases |

La detección de «Hey Lumi» se hace en la tablet y el audio no se guarda.

> [!WARNING]
> Todavía no hay copias de seguridad. Desinstalar la aplicación borra todos sus datos; actualizarla los conserva.

## Instalación en la tablet

LumiHome se desarrolla para una **Teclast T65**. El paquete admite Android 7.0 o posterior, pero no se ha probado en otros modelos.

1. Descarga el archivo `LumiHome-X.Y.Z.apk` de la [última versión](https://github.com/Pablo-hg/LumiHome/releases/latest) en la tablet.
2. Ábrelo y permite la instalación desde esa fuente cuando Android lo pida.
3. Abre LumiHome y acepta los permisos que quieras usar: notificaciones para las alarmas y avisos, y micrófono para hablar con Lumi.

LumiHome ocupa toda la pantalla y bloquea la salida accidental. Para volver a Android, usa **Ajustes → Sistema → Salir de la app**.

Las siguientes versiones se instalan desde **Ajustes → Actualizaciones**. Antes de abrir el instalador, la aplicación comprueba que el archivo descargado es el publicado; Android verifica además que tiene la misma firma.

## Estado del proyecto

La aplicación está publicada y en uso. Lo que falta o tiene límites conocidos:

- **Copias de seguridad:** no hay copia ni restauración de datos.
- **Google y Outlook:** se pueden consultar los calendarios y elegir a qué cuenta se envía un evento nuevo. Los eventos que ya están en Google u Outlook se modifican o borran desde allí.
- **«Hey Lumi»:** su acierto se ha medido con voces sintéticas; falta medirlo con personas y con el micrófono de la tablet.
- **Voz sin Internet:** el dictado depende del servicio de voz de Android.

El trabajo pendiente está en las [incidencias abiertas](https://github.com/Pablo-hg/LumiHome/issues) y sus [hitos](https://github.com/Pablo-hg/LumiHome/milestones).

## Cómo está hecho

```mermaid
flowchart LR
  subgraph Tablet
    UI["Interfaz web<br/>React + TypeScript"] <--> N["Plugins Android<br/>Capacitor + Java"]
    N <--> DB[("SQLite y fotos")]
    S["Servidor local<br/>HTTP + WebSocket"] <--> DB
  end
  M["Móvil en la misma Wi-Fi"] <--> S
  UI <--> W["Open-Meteo"]
  UI <--> C["calendar-relay<br/>Google y Outlook"]
  N <--> F["feedback-relay<br/>incidencias de GitHub"]
  N <--> R["GitHub Releases"]
```

La interfaz es una aplicación web empaquetada para Android. La tablet es la única fuente de verdad: el móvil edita los mismos datos y no guarda una copia propia.

| Carpeta | Contenido |
| --- | --- |
| `src/` | Interfaz y lógica de la aplicación. `assistant/` contiene Lumi; `calendarSync/`, los calendarios externos |
| `android/` | Proyecto Android y plugins nativos: almacenamiento, alarmas, voz, servidor local y actualizador |
| `public/mobile/` | Web de administración que se abre en el móvil |
| `calendar-relay/` | Servicio en Cloudflare Workers para conectar Google y Outlook |
| `feedback-relay/` | Servicio en Cloudflare Workers que convierte los comentarios en incidencias |
| `scripts/` | Herramientas de desarrollo, versiones y publicación |
| `docs/` | Guías, decisiones y validaciones de cada incidencia |

Tecnologías principales: React 19, TypeScript, Vite, Tailwind CSS 4 con daisyUI, Capacitor 8, SQLite, Vitest y Cloudflare Workers.

## Desarrollo

Para la versión web basta con Node.js 22. Para compilar la aplicación Android hacen falta también JDK 21 y el SDK de Android.

```bash
git clone https://github.com/Pablo-hg/LumiHome.git
cd LumiHome
npm ci
npm run dev
```

`npm run dev` abre la aplicación en el navegador, con los datos en el almacenamiento local de ese navegador. Las funciones nativas, como el brillo o el servidor para el móvil, solo existen en Android.

| Comando | Para qué sirve |
| --- | --- |
| `npm run lint` | Análisis estático |
| `npm test` | Pruebas automáticas |
| `npm run build` | Compilación web en `dist/` |
| `npm run android:sync` | Compila la web y la copia al proyecto Android |
| `npm run android:open` | Abre el proyecto en Android Studio |
| `npm run android:dev:status` | Muestra el estado de la variante de desarrollo en la tablet conectada |

Para probar en una tablet se usa **LumiHome DEV**, una variante que se instala junto a la oficial y tiene sus propios datos. Se explica en [docs/ANDROID-DEBUG.md](docs/ANDROID-DEBUG.md).

El trabajo se hace en ramas `feat/<incidencia>-<descripcion>` o `fix/<incidencia>-<descripcion>` creadas desde `dev`. `main` contiene solo lo publicado. El proceso completo está en [FLUJO-DE-RAMAS-Y-VERSIONES.md](FLUJO-DE-RAMAS-Y-VERSIONES.md).

## Documentación

| Tema | Documento |
| --- | --- |
| Producto y decisiones | [Especificación funcional](ESPECIFICACION-FUNCIONAL.md) |
| Lumi | [Definición](ASISTENTE-IA.md) y [arquitectura](ARQUITECTURA-ASISTENTE-IA.md) |
| Administración desde el móvil | [Funcionamiento, API y seguridad](ADMINISTRACION-MOVIL.md) |
| Calendarios externos | [Servicio de Google y Outlook](calendar-relay/README.md) |
| Comentarios | [Recorrido desde el móvil hasta GitHub](COMENTARIOS-Y-MEJORAS.md) |
| Actualizaciones y publicación | [Actualizaciones](ACTUALIZACIONES.md) y [publicar una versión](docs/PUBLICAR_NUEVA_VERSION.md) |
| Mantenimiento a distancia | [Operación](OPERACION-REMOTA.md) y [configuración](CONFIGURACION-REMOTA.md) |
| Pruebas | [Qué cubre cada suite](TESTS.md) |
| Historia del proyecto | [Índice de conversaciones](chats/INDICE-CHATS.md) |

## Autoría y créditos

Proyecto personal de [Pablo Horcajada](https://github.com/Pablo-hg). © Pablo Horcajada. Todos los derechos reservados; los componentes de terceros conservan [su licencia](LICENCIAS-DE-TERCEROS.md).

- Datos meteorológicos de [Open-Meteo](https://open-meteo.com/) y localidades de [GeoNames](https://www.geonames.org/), con licencia CC BY 4.0.
- Iconos de [Lucide](https://lucide.dev/), con licencia ISC; algunos proceden de Feather, con licencia MIT.
- React, Capacitor, i18next, qrcode, Tailwind CSS y daisyUI, con licencia MIT, y NanoHTTPD, con licencia BSD de 3 cláusulas.
- «Hey Lumi» utiliza la red de representación del habla de Google (Apache 2.0) en la conversión de [openWakeWord](https://github.com/dscripka/openWakeWord). Se entrenó con habla de FLEURS y Speech Commands (CC BY 4.0) y voces sintéticas basadas en LibriTTS-R y VCTK (CC BY 4.0) y Sharvard (CC BY 3.0), entre otras.
