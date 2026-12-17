# Zentero! · by torressalinas

**Visual themes, generative sound and focus tools for Zotero 7–11.**
Version 6.1.0 · tested on Zotero 10.0.11 · interface in English and Spanish ·
[Leer en español](README.es.md)

[![DOI](https://zenodo.org/badge/DOI/10.5281/zenodo.25321065.svg)](https://doi.org/10.5281/zenodo.25321065)

![The ten Zentero! themes in Zotero 10](docs/themes.png)

Zentero! turns Zotero into a calm workspace for academic reading and writing. It adds:
- **ten visual themes** (five dark and five light);
- **twenty-five sounds** generated in real time, with a **three-layer mixer**;
- a **Pomodoro** timer with a floating indicator;
- **deep focus**: Superfocus and nuclear mode;
- **guided breathing**, **quotes**, **eye-rest reminders**, a **night filter** and **statistics**.

It works offline. It contacts no external service and never modifies your library.

> Zentero! is an independent plugin. It is not affiliated with, endorsed by or sponsored by
> Zotero or the Corporation for Digital Scholarship. Zotero is a registered trademark of the
> Corporation for Digital Scholarship.

## Installation
1. Download `zentero-6.1.0.xpi` from the
   [latest release](https://github.com/torressalinas/zentero/releases/latest).
   In Firefox, right-click the link and choose *Save Link As…*; otherwise Firefox tries to
   install the file into itself.
2. In Zotero, open **Tools → Plugins**, click the gear icon ⚙ and choose
   **Install Plugin From File…**. You can also drag the file onto the Plugins window.
3. If you are upgrading from an earlier version, restart Zotero.

Everything is in **Tools → Zentero!** and in **Settings → Zentero!**.

**Updates.** Zotero checks for new versions on its own, using the `updates.json` file in this
repository.

**Upgrading from 6.0.0 or earlier.** Earlier versions, also distributed as *Temas*, *Neon Noir*
and *Neon Zen*, used a provisional identifier. From 6.1.0 the identifier is
`zentero@torressalinas`.
- When 6.1.0 starts, it uninstalls the old copy itself, so you never get two menus.
- Your settings, statistics and achievements are kept, because both copies use the same
  preferences.

## Language
The interface follows Zotero's language:
- Spanish if Zotero is in Spanish;
- English in any other language.

You can set it by hand in **Settings → Zentero! → Language**. The change applies at once,
without restarting.

## The ten themes
Next to each name, the menu shows Zotero's best mode for it (☾ dark / ☀ light). By default,
Zentero! switches Zotero to that mode. Your original appearance comes back when you choose
*Off*, untick the option or uninstall the plugin.

| # | Theme | Mode | Look | Visual effect | Theme sound |
|---|---|---|---|---|---|
| 1 | **Neon Noir** | ☾ | Yellow, cyan and magenta; cut corners; terminal type | Scan lines and flicker | Berlin sequences |
| 2 | **Neon Rain** | ☾ | Amber, turquoise and neon pink on a smoky background | Rain and fog | Cinematic synth |
| 3 | **Foundation** | ☾ | Imperial gold and blue; Cinzel | Stars and halo | Seventies cosmic |
| 4 | **Deep Focus** | ☾ | Warm low-contrast graphite, no glow, no capitals | Vignette that centres the eye | Brown noise |
| 5 | **Ocean** | ☾ | Deep blue, turquoise and coral | Light rays and caustics | Sea |
| 6 | **Frozen Mountain** | ☀ | Glacier white, ice blue and slate; Jost | Bluish snow and frost | Mountain wind |
| 7 | **Minimalist** | ☀ | White, black and a single blue | Dot grid | Pink noise |
| 8 | **Bauhaus** | ☀ | Cream with red, blue and yellow; thick rules | Geometric shapes | Light ambient |
| 9 | **Mindfulness** | ☀ | Sage, lavender and sand | A halo that "breathes" | Zen garden |
| 10 | **Library** | ☀ | Sepia paper, ink, burgundy and brass; EB Garamond | Lamplight and paper grain | Rain |

## Sound and music
**Tools → Zentero! → Ambient sound** offers twenty-five sounds in five groups:

| Group | Sounds |
|---|---|
| Noise | White, pink and brown noise; 10 Hz binaural beats (headphones) |
| Nature & places | Sea, rain, mountain wind, bamboo, zen garden, quiet neighbourhood |
| Calm & meditation | Light ambient, singing bowls, drum meditation, generative loops |
| Electronic & ambient | Berlin sequences, cinematic synth, seventies cosmic, ambient house, ambient dub, dark ambient |
| Piano & jazz | Slow piano, smooth jazz, noir jazz, future jazz, electric fusion |

**Original, generative music.**
- Each style is composed in real time from its own rules (tempo, harmony, timbre and
  technique), so it never sounds the same twice.
- It plays no melodies, recordings or sounds by any artist.
- The names describe genres and periods, not particular works.

**Levels.** At high volume, the music sits around −17 to −20 dBFS RMS. The soundscapes (zen
garden, bamboo, quiet neighbourhood) sit about 3–6 dB lower, as background sound should. A
safety limiter prevents peaks.

**Samples.** Each release includes `zentero-samples-<version>.zip`, with a 30-second MP3 of
every sound. `tools/render-samples.js` renders them with the plugin's own engine.

### Mixer (up to four sounds at once)
**Ambient sound → Mixer…** combines the **main sound** with up to **three layers**.
- Each layer can be any of the twenty-five sounds.
- Each layer has its own volume, from 5 % to 100 %.
- Changes are heard at once.
- The **master volume** (low, medium or high) acts on the whole mix.

**Preset mixes:**

| Mix | Main sound | Layers |
|---|---|---|
| Library in the rain | Slow piano | Rain 40 % · quiet neighbourhood 15 % |
| Zen garden | Zen garden | Bamboo 30 % · singing bowls 20 % |
| Neon night | Cinematic synth | Rain 40 % · quiet neighbourhood 15 % |
| Cosmic voyage | Berlin sequences | Dark ambient 30 % · mountain wind 15 % |
| Jazz café | Smooth jazz | Rain 25 % · quiet neighbourhood 10 % |
| Deep focus | Brown noise | Generative loops 35 % · sea 20 % |
| Seashore | Sea | Mountain wind 25 % · singing bowls 15 % |

You can also pick layers in **Ambient sound → Background layers** and in **Settings →
Zentero!**. A **sleep timer** turns the sound off after 15–120 minutes, and the sound can
**resume** when Zotero opens.

The evidence that binaural beats help attention is limited and mixed. They are included as a
personal preference.

## Focus tools

![Statistics, mixer, Superfocus, nuclear mode, breathing and quotes in Zotero 10](docs/focus.png)

### Pomodoro
**Floating indicator.**
- It shows the time, the session goal and your daily progress (e.g. "3/8").
- It has buttons to start or pause, skip, stop, breathe, show a quote and turn on reading mode.
- You can drag it anywhere. Double-click switches between the **full** and **mini** versions.
- In the menu you choose **Full**, **Mini**, **Only during a Pomodoro** or **Hidden**.

**A signal at the end of each cycle.** If the indicator is hidden or Zotero is not in view, a
bell rings and Zotero asks for attention in the taskbar. A system notification is optional.

**Sessions and breaks.**
- Adjustable lengths: focus sessions of 15–90 min, short breaks, and a long break every *n*
  sessions.
- A **session goal**, asked when you start, and a **daily goal** of pomodoros.
- **Sound during breaks**: lower the volume, keep it, mute it or switch to a break sound.

### Deep focus
**Superfocus.**
- Turns on full screen (optional), reading mode and the mini indicator.
- Before Zotero opens a link or a file in another application, it asks whether you really want
  to leave.
- If you switch to another application, Zentero! calls you back and counts the times you left
  and the time away.
- You can pause or stop whenever you like.

**Nuclear mode ☢.**
- Sets a 25, 50, 90, 120 or 180-minute block that cannot be paused, skipped or stopped.
- To leave early, you must type the exact phrase "I choose to break my focus".
- Closing Zotero asks for confirmation.
- The block carries on if Zotero restarts.

**Technical limit.** No plugin can stop the operating system from switching applications
(Alt+Tab, Cmd+Tab). Zentero! alerts you, calls you back and keeps a record, but it cannot
block the switch.

### Reading mode
Hides the collections pane, the item pane and the reader's side pane. `Ctrl/Cmd+Alt+L`.

### Breathe
A guided circle grows as you breathe in and shrinks as you breathe out.
- You choose the number of breaths: 3, 5, 10, 15 or 20.
- Patterns: coherent 5-5, calm 4-6, box 4-4-4-4 or relaxing 4-7-8.

`Ctrl/Cmd+Alt+R`.

### Quotes
A card with a quote appears:
- every *x* minutes (5–90, your choice);
- at the start of each break (optional);
- on request (`Ctrl/Cmd+Alt+F`).

There are 33 quotes, in English and Spanish, each with its source. The authors and texts are
the *Dhammapada*, the *Aṅguttara Nikāya*, Laozi, Confucius, Seneca, Epictetus, Marcus Aurelius,
Montaigne, Francis Bacon, Baltasar Gracián, Pascal, Spinoza, Newton, Thoreau, Tolstoy, William
James, Santiago Ramón y Cajal, Rilke, Antonio Machado and Simone Weil.

**Selection criteria.**
- Only works in the public domain in Spain and the European Union: ancient texts, or authors
  who died more than 80 years ago (the longest term in Spanish law).
- All translations are our own, made from the original language: Pali, Classical Chinese,
  Latin, Greek, French, German, Russian, English or Spanish. No third-party translation is
  reproduced.
- Each source is identifiable (chapter, verse or letter), and the usual apocryphal attributions
  found online are left out.
- One or two sentences per work, always with author and work.

Simone Weil's posthumous works may still be protected in the United States. Each one is
represented by a single sentence with its reference.

### Eye rest and light
- A **20-20-20 reminder**: every so often, look about 6 m (20 ft) away for 20 seconds.
- A warm **night filter**, always on or on a schedule, in three intensities.

### Statistics
**Tools → Zentero! → Focus statistics…** shows:
- today's pomodoros and minutes against your goal, and your streak of days;
- the totals;
- the times you left Zotero and the interrupted sessions;
- a 7-day chart and a map of the last 12 weeks;
- your **most-worked documents** (reading time per document during sessions);
- fifteen **achievements** and your latest goals.

You can copy the session log and the time per document as CSV.

## Keyboard shortcuts
| Shortcut | Action |
|---|---|
| `Ctrl/Cmd+Alt+P` | Start or pause the Pomodoro |
| `Ctrl/Cmd+Alt+L` | Reading mode |
| `Ctrl/Cmd+Alt+R` | Breathe |
| `Ctrl/Cmd+Alt+F` | Show a quote |
| `Ctrl/Cmd+Alt+M` | Start or stop the sound |
| `Ctrl/Cmd+Alt+N` | Next theme |

## Privacy
Statistics, the session log and the time per document are stored only in the preferences of
your Zotero profile. Nothing is sent to any server.

## Compatibility and testing
Zentero! declares compatibility with Zotero 7 to 11. It has been tested on **Zotero 10.0.11
(Linux)**, with a clean profile and the interface in Spanish and English:
- the ten themes, with their colours measured;
- menus, statistics, the mixer, preset mixes, Superfocus with its exit warning, and nuclear
  mode;
- the translated settings pane;
- disabling and re-enabling the plugin (the original appearance is restored and nothing is
  left behind);
- the move from the old identifier: installing 6.1.0 over 6.0.0 removes the old copy and keeps
  the settings.

The sound engine was checked by rendering offline (levels and absence of errors). The test
machine had no audio device, so listening on real speakers, and testing on Windows and macOS,
is still to be done.

## Known limitations
- Zotero's PDF and EPUB reader runs in isolation and does not inherit the theme; the tabs do.
- In nuclear mode, the confirmation when closing Zotero is a modal system dialog.

## Building from source
```bash
./build.sh
```
This creates `dist/zentero-<version>.xpi`. Other tools:
- `node tools/gen-prefs.js` regenerates the settings pane (`content/preferences.xhtml`);
- `node tools/render-samples.js` renders the sound samples into `samples/` (needs Playwright
  and ffmpeg);
- `tools/release.sh` prepares a release: package, `updates.json` and `CITATION.cff`.

## Licence and third-party material
- **Code:** © 2026 torressalinas, under the
  [GNU Affero General Public License v3.0 or later](LICENSE), the same licence family as
  Zotero.
- **Fonts:** Orbitron, Share Tech Mono, Cinzel, Jost and EB Garamond, under the SIL Open Font
  License 1.1. The licences and the origin of each file are in `content/fonts/`.
- **Quotes:** public-domain originals, in our own translations (see *Quotes* above).
- **Music and sound:** generated by the plugin's own code; no recordings or samples are
  included.

## How to cite
Zentero! is archived on Zenodo, which gives every version a DOI. The general DOI,
[10.5281/zenodo.25321065](https://doi.org/10.5281/zenodo.25321065), stands for all versions and
always resolves to the latest one. Cite it in this form (APA 7):

> Torres-Salinas, D. (2026). *Zentero!: visual themes, generative sound and focus tools for
> Zotero* [Computer software]. Zenodo. https://doi.org/10.5281/zenodo.25321065

To cite a specific version, use its own DOI. The DOI of version 6.1.0 is
[10.5281/zenodo.25321066](https://doi.org/10.5281/zenodo.25321066); the DOIs of later versions
are listed on the Zenodo page. GitHub's *Cite this repository* button produces APA and BibTeX
formats from [`CITATION.cff`](CITATION.cff).

Zentero! · by torressalinas
