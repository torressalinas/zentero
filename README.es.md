# Zentero! · by torressalinas

**Temas visuales, sonido generativo y herramientas de concentración para Zotero 7–11.**
Versión 6.1.0 · probada en Zotero 10.0.11 · interfaz en español y en inglés ·
[Read in English](README.md)

[![DOI](https://zenodo.org/badge/DOI/10.5281/zenodo.25321065.svg)](https://doi.org/10.5281/zenodo.25321065)

![Los diez temas de Zentero! en Zotero 10](docs/themes.png)

Zentero! convierte Zotero en un entorno sereno para la lectura y la escritura académicas.
Añade:
- **diez temas visuales** (cinco oscuros y cinco claros);
- **veinticinco sonidos** generados en tiempo real, con un **mezclador** de tres capas;
- un **Pomodoro** con indicador flotante;
- **enfoque profundo**: Superfocus y modo nuclear;
- **respiración guiada**, **frases inspiradoras**, **descanso visual**, **filtro nocturno** y
  **estadísticas**.

Funciona sin conexión. No consulta servicios externos ni modifica la biblioteca.

> Zentero! es un plugin independiente. No está afiliado a Zotero ni a la Corporation for
> Digital Scholarship, ni cuenta con su respaldo o patrocinio. Zotero es una marca registrada
> de la Corporation for Digital Scholarship.

## Instalación
1. Descargue `zentero-6.1.0.xpi` de la
   [última versión publicada](https://github.com/torressalinas/zentero/releases/latest).
   En Firefox, haga clic derecho en el enlace y elija *Guardar enlace como…*; si no, Firefox
   intentará instalar el archivo en sí mismo.
2. En Zotero, abra **Herramientas → Extensiones** (*Tools → Plugins*), pulse el engranaje ⚙ y
   elija **Install Plugin From File…** (*Instalar plugin desde archivo…*). También puede
   arrastrar el archivo a la ventana de extensiones.
3. Si actualiza desde una versión anterior, reinicie Zotero.

Todo está en **Herramientas → Zentero!** y en **Ajustes → Zentero!**.

**Actualizaciones.** Zotero comprueba por sí solo si hay versiones nuevas, mediante el archivo
`updates.json` de este repositorio.

**Si tiene la 6.0.0 o una anterior.** Las versiones anteriores, distribuidas también como
*Temas*, *Neon Noir* y *Neon Zen*, usaban un identificador provisional. Desde la 6.1.0 el
identificador es `zentero@torressalinas`.
- Al arrancar, la 6.1.0 desinstala por sí misma la copia antigua, de modo que nunca aparecen
  dos menús.
- Se conservan los ajustes, las estadísticas y los logros, porque ambas copias usan las mismas
  preferencias.

## Idioma
La interfaz sigue el idioma de Zotero:
- español si Zotero está en español;
- inglés en cualquier otro idioma.

Puede fijarse a mano en **Ajustes → Zentero! → Idioma**. El cambio se aplica al momento, sin
reiniciar.

## Los diez temas
Junto a cada nombre, el menú indica el modo óptimo de Zotero (☾ oscuro / ☀ claro). Por
defecto, Zentero! pone Zotero en ese modo. La apariencia original se restaura al elegir
«Desactivado», al desmarcar la opción o al desinstalar el plugin.

| # | Tema | Modo | Estética | Efecto visual | Sonido del tema |
|---|---|---|---|---|---|
| 1 | **Neón noir** | ☾ | Amarillo, cian y magenta; esquinas cortadas; tipografía de terminal | Líneas de monitor y parpadeo | Secuencias de Berlín |
| 2 | **Lluvia de neón** | ☾ | Ámbar, turquesa y rosa de neón sobre fondo ahumado | Lluvia y niebla | Sintetizador cinematográfico |
| 3 | **Fundación** | ☾ | Oro imperial y azul; Cinzel | Estrellas y halo | Cósmico setentero |
| 4 | **Alta concentración** | ☾ | Grafito cálido de bajo contraste, sin brillos ni mayúsculas | Viñeta que centra la mirada | Ruido marrón |
| 5 | **Océano** | ☾ | Azul profundo, turquesa y coral | Rayos de luz y cáusticas | Mar |
| 6 | **Montaña helada** | ☀ | Blanco glaciar, azul hielo y pizarra; Jost | Nieve azulada y escarcha | Viento de montaña |
| 7 | **Minimalista** | ☀ | Blanco, negro y un único azul | Retícula de puntos | Ruido rosa |
| 8 | **Bauhaus** | ☀ | Crema con rojo, azul y amarillo; filetes gruesos | Formas geométricas | Ambient ligero |
| 9 | **Mindfulness** | ☀ | Salvia, lavanda y arena | Halo que «respira» | Jardín zen |
| 10 | **Biblioteca** | ☀ | Papel sepia, tinta, burdeos y latón; EB Garamond | Luz de lámpara y fibra de papel | Lluvia |

## Sonido y música
**Herramientas → Zentero! → Sonido ambiente** ofrece veinticinco sonidos en cinco grupos:

| Grupo | Sonidos |
|---|---|
| Ruidos | Ruido blanco, rosa y marrón; pulsos binaurales de 10 Hz (con auriculares) |
| Naturaleza y lugares | Mar, lluvia, viento de montaña, bambú, jardín zen, barrio tranquilo |
| Calma y meditación | Ambient ligero, cuencos, meditación con tambor, bucles generativos |
| Electrónica y ambient | Secuencias de Berlín, sintetizador cinematográfico, cósmico setentero, ambient house, ambient dub, ambient oscuro |
| Piano y jazz | Piano lento, jazz suave, jazz noir, jazz del futuro, fusión eléctrica |

**Música original y generativa.**
- Cada estilo se compone en tiempo real con reglas propias (tempo, armonía, timbre y
  técnica), así que nunca suena igual.
- No reproduce melodías, grabaciones ni sonidos de ningún artista.
- Los nombres describen géneros y épocas, no obras concretas.

**Niveles.** Al volumen alto, la música ronda de −17 a −20 dBFS de RMS. Los paisajes sonoros
(jardín zen, bambú, barrio tranquilo) quedan unos 3–6 dB por debajo, como corresponde a un
sonido de fondo. Un limitador de seguridad evita los picos.

**Muestras.** Cada versión publicada incluye `zentero-samples-<versión>.zip`, con un MP3 de
30 segundos de cada sonido. `tools/render-samples.js` las genera con el propio motor del
plugin.

### Mezclador (hasta cuatro sonidos a la vez)
**Sonido ambiente → Mezclador…** combina el **sonido principal** con hasta **tres capas**.
- Cada capa puede ser cualquiera de los veinticinco sonidos.
- Cada una tiene su propio volumen, del 5 % al 100 %.
- Los cambios se oyen al momento.
- El **volumen general** (bajo, medio o alto) actúa sobre toda la mezcla.

**Mezclas predefinidas:**

| Mezcla | Principal | Capas |
|---|---|---|
| Biblioteca bajo la lluvia | Piano lento | Lluvia 40 % · barrio tranquilo 15 % |
| Jardín zen | Jardín zen | Bambú 30 % · cuencos 20 % |
| Noche de neón | Sintetizador cinematográfico | Lluvia 40 % · barrio tranquilo 15 % |
| Viaje cósmico | Secuencias de Berlín | Ambient oscuro 30 % · viento de montaña 15 % |
| Café de jazz | Jazz suave | Lluvia 25 % · barrio tranquilo 10 % |
| Concentración profunda | Ruido marrón | Bucles generativos 35 % · mar 20 % |
| Orilla del mar | Mar | Viento de montaña 25 % · cuencos 15 % |

Las capas también se eligen en **Sonido ambiente → Capas de fondo** y en **Ajustes →
Zentero!**. Un **apagado programado** detiene el sonido a los 15–120 minutos, y el sonido
puede **reanudarse** al abrir Zotero.

Los pulsos binaurales tienen un respaldo empírico limitado y heterogéneo sobre la atención. Se
incluyen como preferencia personal.

## Herramientas de concentración

![Estadísticas, mezclador, Superfocus, modo nuclear, respiración y frases en Zotero 10](docs/focus.png)

### Pomodoro
**Indicador flotante.**
- Muestra el tiempo, el objetivo de la sesión y el progreso diario (p. ej., «3/8»).
- Tiene botones para iniciar o pausar, saltar, detener, respirar, ver una frase y activar el
  modo lectura.
- Se arrastra a cualquier posición. Con doble clic alterna entre la versión **completa** y la
  **mini**.
- En el menú se elige **Completo**, **Mini**, **Solo durante un Pomodoro** u **Oculto**.

**Señal al terminar cada ciclo.** Si el indicador está oculto o Zotero no está a la vista,
suena una campana y Zotero pide atención en la barra de tareas. La notificación del sistema es
opcional.

**Sesiones y pausas.**
- Duraciones configurables: sesiones de 15–90 min, pausa corta y pausa larga cada *n*
  sesiones.
- **Objetivo de la sesión**, que se pregunta al empezar, y **objetivo diario** de pomodoros.
- **Sonido en las pausas**: bajar el volumen, mantenerlo, silenciarlo o cambiar a un sonido de
  descanso.

### Enfoque profundo
**Superfocus.**
- Activa la pantalla completa (opcional), el modo lectura y el indicador mini.
- Antes de que Zotero abra un enlace o un archivo en otra aplicación, pregunta si de verdad
  quiere salir.
- Si cambia a otra aplicación, Zentero! le llama de vuelta y cuenta las salidas y el tiempo
  fuera.
- Se puede pausar o salir cuando se quiera.

**Modo nuclear ☢.**
- Fija un bloque de 25, 50, 90, 120 o 180 minutos que no se puede pausar, saltar ni detener.
- Para salir antes hay que escribir exactamente la frase «Elijo interrumpir mi concentración».
- Al cerrar Zotero se pide confirmación.
- El bloque continúa si se reinicia Zotero.

**Límite técnico.** Ningún plugin puede impedir que el sistema operativo cambie de aplicación
(Alt+Tab, Cmd+Tab). Zentero! avisa, le hace volver y lo registra, pero no puede bloquearlo.

### Modo lectura
Oculta el panel de colecciones, el panel del elemento y el panel lateral del lector.
`Ctrl/Cmd+Alt+L`.

### Respira
Un círculo guiado crece al inspirar y se contrae al espirar.
- Usted elige el número de respiraciones: 3, 5, 10, 15 o 20.
- Patrones: coherente 5-5, calma 4-6, caja 4-4-4-4 o relajante 4-7-8.

`Ctrl/Cmd+Alt+R`.

### Frases inspiradoras
Una tarjeta con una cita aparece:
- cada *x* minutos (5–90, a elegir);
- al empezar cada pausa (opcional);
- cuando se pide (`Ctrl/Cmd+Alt+F`).

Hay 33 citas, en español y en inglés, cada una con su fuente. Los autores y textos son el
*Dhammapada*, el *Aṅguttara Nikāya*, Laozi, Confucio, Séneca, Epicteto, Marco Aurelio,
Montaigne, Francis Bacon, Baltasar Gracián, Pascal, Spinoza, Newton, Thoreau, Tolstói, William
James, Santiago Ramón y Cajal, Rilke, Antonio Machado y Simone Weil.

**Criterios de selección.**
- Solo obras en dominio público en España y en la Unión Europea: textos antiguos o autores
  fallecidos hace más de 80 años (el plazo más largo de la ley española).
- Todas las traducciones son propias, hechas a partir del original: pali, chino clásico,
  latín, griego, francés, alemán, ruso, inglés o español. No se reproduce ninguna traducción
  ajena.
- Cada fuente es identificable (capítulo, verso o carta), y se han excluido las atribuciones
  apócrifas habituales en internet.
- Una o dos frases por obra, siempre con autor y obra.

Las obras póstumas de Simone Weil pueden seguir protegidas en Estados Unidos. De cada una se
cita una sola frase con su referencia.

### Descanso visual y luz
- **Recordatorio 20-20-20**: cada cierto tiempo, mirar a unos 6 m durante 20 segundos.
- **Filtro nocturno** cálido, siempre o en un horario, en tres intensidades.

### Estadísticas
**Herramientas → Zentero! → Estadísticas de concentración…** muestra:
- los pomodoros y minutos de hoy frente al objetivo, y la racha de días;
- los totales;
- las salidas de Zotero y las sesiones interrumpidas;
- la gráfica de 7 días y el mapa de las últimas 12 semanas;
- los **documentos más trabajados** (tiempo de lectura por documento durante las sesiones);
- quince **logros** y los últimos objetivos.

Se pueden copiar en CSV el registro de sesiones y el tiempo por documento.

## Atajos de teclado
| Atajo | Acción |
|---|---|
| `Ctrl/Cmd+Alt+P` | Iniciar o pausar el Pomodoro |
| `Ctrl/Cmd+Alt+L` | Modo lectura |
| `Ctrl/Cmd+Alt+R` | Respirar |
| `Ctrl/Cmd+Alt+F` | Frase inspiradora |
| `Ctrl/Cmd+Alt+M` | Activar o detener el sonido |
| `Ctrl/Cmd+Alt+N` | Siguiente tema |

## Privacidad
Las estadísticas, el registro de sesiones y el tiempo por documento se guardan solo en las
preferencias de este perfil de Zotero. Nada se envía a ningún servidor.

## Compatibilidad y pruebas
Zentero! declara compatibilidad con Zotero 7 a 11. Se ha probado en **Zotero 10.0.11
(Linux)**, con un perfil limpio y la interfaz en español y en inglés:
- los diez temas, con medición de sus colores;
- los menús, las estadísticas, el mezclador, las mezclas predefinidas, Superfocus con su aviso
  de salida y el modo nuclear;
- el panel de Ajustes traducido;
- la desactivación y la reactivación (restaura la apariencia original y no deja restos);
- el cambio de identificador: al instalar la 6.1.0 sobre la 6.0.0 se retira la copia antigua y
  se conservan los ajustes.

El motor de sonido se ha comprobado con renderizado sin conexión (niveles y ausencia de
errores). El equipo de pruebas no tenía dispositivo de audio, así que quedan pendientes la
escucha en altavoces reales y las pruebas en Windows y macOS.

## Limitaciones conocidas
- El lector de PDF y EPUB de Zotero se ejecuta aislado y no hereda el tema; las pestañas sí.
- En modo nuclear, la confirmación al cerrar Zotero es un diálogo modal del sistema.

## Compilar desde el código fuente
```bash
./build.sh
```
Genera `dist/zentero-<versión>.xpi`. Otras herramientas:
- `node tools/gen-prefs.js` regenera el panel de Ajustes (`content/preferences.xhtml`);
- `node tools/render-samples.js` genera las muestras de sonido en `samples/` (requiere
  Playwright y ffmpeg);
- `tools/release.sh` prepara una versión: paquete, `updates.json` y `CITATION.cff`.

## Licencia y material de terceros
- **Código:** © 2026 torressalinas, con la
  [GNU Affero General Public License v3.0 o posterior](LICENSE), la misma familia de licencias
  que Zotero.
- **Fuentes tipográficas:** Orbitron, Share Tech Mono, Cinzel, Jost y EB Garamond, con la SIL
  Open Font License 1.1. Las licencias y el origen de cada archivo están en `content/fonts/`.
- **Citas:** originales en dominio público, en traducción propia (véase *Frases
  inspiradoras*).
- **Música y sonido:** generados por el propio código del plugin; no incluye grabaciones ni
  muestras.

## Cómo citar
Zentero! está archivado en Zenodo, que asigna un DOI a cada versión. El DOI general,
[10.5281/zenodo.25321065](https://doi.org/10.5281/zenodo.25321065), representa todas las
versiones y siempre lleva a la más reciente. Cítelo así (APA 7):

> Torres-Salinas, D. (2026). *Zentero!: visual themes, generative sound and focus tools for
> Zotero* [Software]. Zenodo. https://doi.org/10.5281/zenodo.25321065

Para citar una versión concreta, use su propio DOI. El de la versión 6.1.0 es
[10.5281/zenodo.25321066](https://doi.org/10.5281/zenodo.25321066); los de las versiones
posteriores figuran en la página de Zenodo. El botón *Cite this repository* de GitHub genera los
formatos APA y BibTeX a partir de [`CITATION.cff`](CITATION.cff).

Zentero! · by torressalinas
