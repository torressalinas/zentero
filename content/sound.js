// SPDX-License-Identifier: AGPL-3.0-or-later · Copyright (C) 2026 torressalinas
/* Zentero! — motor de sonido: paisajes y música generados en tiempo real con Web Audio
   (sin grabaciones). Una voz principal + una capa de fondo opcional, atenuación en las
   pausas, campanas de aviso y renderizado sin conexión para pruebas. */
"use strict";

var ZenteroSound = (() => {
  const MUSIC = () => (typeof ZenteroMusic !== "undefined" ? ZenteroMusic : globalThis.ZenteroMusic);
  // Grupos para los menús (las etiquetas visibles salen de i18n: «group.<id>» y «sound.<id>»)
  const GROUPS = [
    ["noise", ["white", "pink", "brown", "binaural"]],
    ["nature", ["sea", "rain", "wind", "bamboo", "garden", "city"]],
    ["calm", ["ambient", "bowls", "drum", "loops"]],
    ["electronic", ["berlin", "synth", "cosmic", "house", "dub", "dark"]],
    ["jazz", ["gymno", "smooth", "noir", "future", "fusion"]],
  ];
  const KINDS = GROUPS.flatMap((g) => g[1]);
  // Sugeridos como capa de fondo (cualquier sonido puede serlo)
  const LAYER_KINDS = ["white", "pink", "brown", "sea", "rain", "wind", "bamboo", "garden", "city"];
  // Nombres de reserva en español (la interfaz usa i18n)
  const LABELS = {
    white: "Ruido blanco",
    pink: "Ruido rosa",
    brown: "Ruido marrón (grave)",
    binaural: "Pulsos binaurales 10 Hz (auriculares)",
    sea: "Mar",
    rain: "Lluvia",
    wind: "Viento de montaña",
    bamboo: "Bambú (carillón y viento)",
    garden: "Jardín zen",
    city: "Barrio tranquilo",
    ambient: "Ambient ligero",
    bowls: "Cuencos (mindfulness)",
    drum: "Meditación con tambor",
    loops: "Bucles generativos (ambient de los 70)",
    berlin: "Secuencias de Berlín (electrónica de los 70)",
    synth: "Sintetizador cinematográfico (años 80)",
    cosmic: "Cósmico setentero (rock espacial)",
    house: "Ambient house",
    dub: "Ambient dub (años 90)",
    dark: "Ambient oscuro",
    gymno: "Piano lento (estilo impresionista francés)",
    smooth: "Jazz suave",
    noir: "Jazz noir",
    future: "Jazz del futuro",
    fusion: "Fusión eléctrica (jazz-rock de 1970)",
  };
  const VOLUME = { low: 0.35, medium: 0.6, high: 1.0 };

  const LAYER_LEVEL = { low: 0.25, medium: 0.45, high: 0.7 };
  const SLOTS = 3; // capas de fondo simultáneas, cada una con su volumen
  let ctx = null, master = null, duckNode = null, voice = null;
  let current = "off", volume = "medium", host = null, timer = null, mainLevel = 1;
  const layers = Array.from({ length: SLOTS }, () => ({ kind: "off", voice: null, level: 0.45 }));
  const clamp01 = (v) => Math.max(0, Math.min(1, Number(v) || 0));

  // ---------- Fuentes de ruido (bucles sin chasquido en la unión) ----------
  const bufCache = new WeakMap();
  function noiseBuffer(c, type) {
    if (!bufCache.has(c)) bufCache.set(c, {});
    const cache = bufCache.get(c);
    if (cache[type]) return cache[type];
    const secs = 8, n = c.sampleRate * secs;
    const buf = c.createBuffer(2, n, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0, last = 0;
      for (let i = 0; i < n; i++) {
        const w = Math.random() * 2 - 1;
        if (type === "white") d[i] = w;
        else if (type === "pink") {
          // filtro de Paul Kellet
          b0 = 0.99886 * b0 + w * 0.0555179; b1 = 0.99332 * b1 + w * 0.0750759;
          b2 = 0.969 * b2 + w * 0.153852; b3 = 0.8665 * b3 + w * 0.3104856;
          b4 = 0.55 * b4 + w * 0.5329522; b5 = -0.7616 * b5 - w * 0.016898;
          d[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11;
          b6 = w * 0.115926;
        } else {
          last = (last + 0.02 * w) / 1.02; // integración con fuga (ruido marrón)
          d[i] = last * 3.5;
        }
      }
      // fundido cruzado de 50 ms entre final e inicio
      const f = Math.floor(c.sampleRate * 0.05);
      for (let i = 0; i < f; i++) {
        const a = i / f;
        d[n - f + i] = d[n - f + i] * (1 - a) + d[i] * a;
      }
    }
    cache[type] = buf;
    return buf;
  }

  function loop(c, type) {
    const s = c.createBufferSource();
    s.buffer = noiseBuffer(c, type);
    s.loop = true;
    s.loopStart = 0.05;
    s.loopEnd = s.buffer.duration;
    return s;
  }

  const filt = (c, type, freq, Q) => {
    const f = c.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    if (Q !== undefined) f.Q.value = Q;
    return f;
  };
  const gain = (c, v) => {
    const g = c.createGain();
    g.gain.value = v;
    return g;
  };
  const chain = (...nodes) => {
    for (let i = 0; i < nodes.length - 1; i++) nodes[i].connect(nodes[i + 1]);
    return nodes[nodes.length - 1];
  };
  const rand = (a, b) => a + Math.random() * (b - a);

  // Eco suave compartido (sensación de espacio)
  function space(c, out, time = 0.45, fb = 0.38, wet = 0.35) {
    const input = gain(c, 1);
    const dl = c.createDelay(2);
    dl.delayTime.value = time;
    const fbk = gain(c, fb);
    const lp = filt(c, "lowpass", 2200);
    const w = gain(c, wet);
    input.connect(out);
    input.connect(dl);
    chain(dl, lp, fbk, dl);
    chain(lp, w, out);
    return input;
  }

  // ---------- Construcción de cada paisaje ----------
  // Devuelve { out, sources[], schedule(until) } ; schedule programa eventos hasta «until»
  // Ajuste de nivel por paisaje (medido: todos ≈ −18 dBFS RMS al volumen alto)
  const TRIM = { white: 1, pink: 0.78, brown: 0.56, sea: 0.82, rain: 0.85, wind: 0.85, ambient: 0.55, bowls: 1, binaural: 1 };

  function build(c, kind) {
    const M = MUSIC();
    const out = gain(c, (M && M.META[kind] ? M.META[kind][1] : TRIM[kind]) || 1);
    const sources = [];
    let schedule = () => {};
    const start = (s) => { s.start(); sources.push(s); return s; };

    if (M && M.STYLES[kind]) {
      schedule = M.STYLES[kind](c, out, start);
    } else if (kind === "binaural") {
      // 200 Hz a la izquierda y 210 Hz a la derecha: batido percibido de 10 Hz (banda alfa)
      const merger = c.createChannelMerger(2);
      [[200, 0], [210, 1]].forEach(([f, ch]) => {
        const o = c.createOscillator(); o.frequency.value = f;
        const g = gain(c, 0.12); o.connect(g); g.connect(merger, 0, ch);
        start(o);
      });
      merger.connect(out);
      chain(start(loop(c, "pink")), filt(c, "lowpass", 1200), gain(c, 0.25), out);
    } else if (kind === "white") {
      chain(start(loop(c, "white")), filt(c, "lowpass", 9000), gain(c, 0.16), out);
    } else if (kind === "pink") {
      chain(start(loop(c, "pink")), gain(c, 0.55), out);
    } else if (kind === "brown") {
      chain(start(loop(c, "brown")), filt(c, "lowpass", 900), gain(c, 0.75), out);
    } else if (kind === "sea") {
      // Olas: ruido marrón con filtro y amplitud que suben y bajan; espuma en agudos
      const lp = filt(c, "lowpass", 400, 0.7);
      const am = gain(c, 0.15);
      chain(start(loop(c, "brown")), lp, am, out);
      const hp = filt(c, "highpass", 2500);
      const foam = gain(c, 0);
      chain(start(loop(c, "pink")), hp, foam, out);
      let t = c.currentTime + 0.1;
      schedule = (until) => {
        while (t < until) {
          const period = rand(6.5, 11), rise = period * rand(0.38, 0.5), peak = rand(0.55, 0.95);
          am.gain.setValueAtTime(0.15, t);
          am.gain.linearRampToValueAtTime(peak, t + rise);
          am.gain.linearRampToValueAtTime(0.15, t + period);
          lp.frequency.setValueAtTime(380, t);
          lp.frequency.linearRampToValueAtTime(rand(1200, 1800), t + rise);
          lp.frequency.linearRampToValueAtTime(380, t + period);
          foam.gain.setValueAtTime(0, t + rise * 0.7);
          foam.gain.linearRampToValueAtTime(0.28 * peak, t + rise + 0.6);
          foam.gain.linearRampToValueAtTime(0, t + period * 0.9);
          t += period;
        }
      };
    } else if (kind === "rain") {
      const level = gain(c, 0.5);
      chain(start(loop(c, "pink")), filt(c, "highpass", 600), filt(c, "lowpass", 7000), level, out);
      chain(start(loop(c, "brown")), filt(c, "lowpass", 350), gain(c, 0.35), out);
      let t = c.currentTime + 0.1;
      schedule = (until) => {
        while (t < until) {
          const d = rand(2, 4.5);
          level.gain.linearRampToValueAtTime(rand(0.4, 0.6), t + d);
          t += d;
        }
      };
    } else if (kind === "wind") {
      const bp = filt(c, "bandpass", 500, 0.9);
      const g = gain(c, 0.4);
      chain(start(loop(c, "brown")), bp, g, gain(c, 2.2), out);
      chain(start(loop(c, "pink")), filt(c, "highpass", 3000), gain(c, 0.04), out);
      let t = c.currentTime + 0.1;
      schedule = (until) => {
        while (t < until) {
          const d = rand(3, 7);
          bp.frequency.linearRampToValueAtTime(rand(250, 1100), t + d);
          g.gain.linearRampToValueAtTime(rand(0.25, 1), t + d);
          t += d;
        }
      };
    } else if (kind === "ambient") {
      // Acordes lentos (séptimas) con osciladores suaves y eco
      const lp = filt(c, "lowpass", 1500);
      const bus = space(c, out, 0.6, 0.4, 0.4);
      chain(lp, bus);
      const CHORDS = [
        [220.0, 277.18, 329.63, 415.3],   // La maj7
        [196.0, 246.94, 293.66, 369.99],  // Sol maj7
        [174.61, 220.0, 261.63, 329.63],  // Fa maj7
        [164.81, 246.94, 311.13, 415.3],  // Mi (sus/maj7 abierto)
      ];
      let t = c.currentTime + 0.1, i = 0;
      const dur = 14, attack = 4, release = 6;
      schedule = (until) => {
        while (t < until) {
          const chord = CHORDS[i++ % CHORDS.length];
          const notes = [chord[0] / 2, ...chord];
          notes.forEach((f, j) => {
            const g = gain(c, 0);
            const amp = j === 0 ? 0.09 : 0.055;
            g.gain.setValueAtTime(0, t);
            g.gain.linearRampToValueAtTime(amp, t + attack);
            g.gain.setValueAtTime(amp, t + dur);
            g.gain.linearRampToValueAtTime(0, t + dur + release);
            g.connect(lp);
            for (const [type, det] of [["sine", 0], ["triangle", 5]]) {
              const o = c.createOscillator();
              o.type = type;
              o.frequency.value = f;
              o.detune.value = det + rand(-3, 3);
              o.connect(g);
              o.start(t);
              o.stop(t + dur + release + 0.1);
            }
          });
          t += dur;
        }
      };
    } else if (kind === "bowls") {
      // Cuencos: parciales inarmónicos con batido lento y decaimiento largo
      const bus = space(c, out, 0.7, 0.35, 0.3);
      const ROOTS = [174.61, 196.0, 220.0, 261.63];
      const PARTIALS = [[1, 0.5], [2.76, 0.22], [5.4, 0.09], [8.93, 0.035]];
      let t = c.currentTime + 0.3;
      schedule = (until) => {
        while (t < until) {
          const f0 = ROOTS[Math.floor(Math.random() * ROOTS.length)];
          const decay = rand(9, 13);
          PARTIALS.forEach(([ratio, amp], k) => {
            const g = gain(c, 0);
            const dk = decay / (1 + k * 0.6);
            g.gain.setValueAtTime(0, t);
            g.gain.linearRampToValueAtTime(amp * 0.5, t + 0.015);
            g.gain.exponentialRampToValueAtTime(0.0001, t + dk);
            g.connect(bus);
            for (const det of [-0.6, 0.6]) {
              const o = c.createOscillator();
              o.type = "sine";
              o.frequency.value = f0 * ratio + det;
              o.connect(g);
              o.start(t);
              o.stop(t + dk + 0.1);
            }
          });
          t += rand(9, 16);
        }
      };
    }
    return { out, sources, schedule };
  }

  // Cadena de salida: volumen general + limitador de seguridad
  function outputChain(c) {
    const m = gain(c, 0);
    const duck = gain(c, 1);
    const comp = c.createDynamicsCompressor();
    comp.threshold.value = -10;
    comp.knee.value = 6;
    comp.ratio.value = 12;
    comp.attack.value = 0.005;
    comp.release.value = 0.25;
    chain(m, duck, comp, c.destination);
    m.duck = duck;
    return m;
  }

  // ---------- API en vivo ----------
  function ensure(win) {
    if (!ctx) {
      const AC = win.AudioContext || win.webkitAudioContext;
      ctx = new AC();
      master = outputChain(ctx);
      duckNode = master.duck;
      host = win;
      master.gain.value = VOLUME[volume];
    }
    if (ctx.state === "suspended") ctx.resume();
    if (!timer) {
      timer = host.setInterval(() => {
        try {
          voice?.schedule(ctx.currentTime + 8);
          for (const l of layers) l.voice?.schedule(ctx.currentTime + 8);
        } catch (e) { /* ventana cerrándose */ }
      }, 2000);
    }
  }

  function startVoice(kind, level) {
    const v = build(ctx, kind);
    v.fader = gain(ctx, 0);
    chain(v.out, v.fader, master);
    v.schedule(ctx.currentTime + 8);
    const now = ctx.currentTime;
    v.fader.gain.setValueAtTime(0, now);
    v.fader.gain.linearRampToValueAtTime(level, now + 2.5);
    return v;
  }

  function fadeOut(v, fade) {
    if (!v || !ctx) return;
    const now = ctx.currentTime;
    v.fader.gain.cancelScheduledValues(now);
    v.fader.gain.setValueAtTime(v.fader.gain.value, now);
    v.fader.gain.linearRampToValueAtTime(0, now + fade);
    host.setTimeout(() => {
      for (const s of v.sources) { try { s.stop(); } catch (e) { /* ya parado */ } }
      try { v.fader.disconnect(); } catch (e) { /* ya desconectado */ }
    }, fade * 1000 + 300);
  }

  function rampGain(param, to, secs = 0.4) {
    if (!ctx) return;
    const now = ctx.currentTime;
    param.cancelScheduledValues(now);
    param.setValueAtTime(param.value, now);
    param.linearRampToValueAtTime(to, now + secs);
  }

  function play(kind, win) {
    if (!KINDS.includes(kind)) return stop();
    ensure(win);
    fadeOut(voice, 1.2);
    voice = startVoice(kind, mainLevel);
    current = kind;
    rampMaster(VOLUME[volume], 0.5);
  }

  /** Nivel relativo del sonido principal (0–1). */
  function setMainLevel(v) {
    mainLevel = clamp01(v);
    if (voice) rampGain(voice.fader.gain, mainLevel);
  }

  /** Capa «i» (0–2): cualquier sonido o «off». */
  function setLayerSlot(i, kind, win) {
    const L = layers[i];
    if (!L) return;
    if (!KINDS.includes(kind)) {
      fadeOut(L.voice, 1.2);
      L.voice = null;
      L.kind = "off";
      maybeIdle();
      return;
    }
    if (kind === L.kind && L.voice) return;
    ensure(win);
    fadeOut(L.voice, 1.2);
    L.voice = startVoice(kind, L.level);
    L.kind = kind;
    rampMaster(VOLUME[volume], 0.5);
  }

  /** Volumen de la capa «i» (0–1). */
  function setLayerVolume(i, v) {
    const L = layers[i];
    if (!L) return;
    L.level = clamp01(v);
    if (L.voice) rampGain(L.voice.fader.gain, L.level);
  }

  function stopLayers() {
    for (let i = 0; i < SLOTS; i++) setLayerSlot(i, "off");
  }

  // Compatibilidad con la versión de una sola capa
  function setLayer(kind, win) { setLayerSlot(0, kind, win); }
  function setLayerLevel(level) { if (LAYER_LEVEL[level] !== undefined) setLayerVolume(0, LAYER_LEVEL[level]); }

  function rampMaster(to, secs) {
    if (!ctx) return;
    const now = ctx.currentTime;
    master.gain.cancelScheduledValues(now);
    master.gain.setValueAtTime(master.gain.value, now);
    master.gain.linearRampToValueAtTime(to, now + secs);
  }

  function maybeIdle() {
    if (current === "off" && layers.every((l) => l.kind === "off") && timer) { host.clearInterval(timer); timer = null; }
  }

  function stop() {
    fadeOut(voice, 1.5);
    voice = null;
    current = "off";
    maybeIdle();
  }

  /** Atenúa todo el sonido (p. ej., durante las pausas): factor 0–1 */
  function duck(factor = 1, secs = 2) {
    if (!ctx || !duckNode) return;
    const now = ctx.currentTime;
    duckNode.gain.cancelScheduledValues(now);
    duckNode.gain.setValueAtTime(duckNode.gain.value, now);
    duckNode.gain.linearRampToValueAtTime(factor, now + secs);
  }

  /** Campana breve de aviso: «start» (ascendente), «break» (descendente), «soft» (una nota) */
  function chime(type = "soft", win) {
    try {
      ensure(win);
      const c = ctx, t = c.currentTime + 0.05;
      const out = gain(c, 0.5);
      out.connect(c.destination);
      // start: subida de quinta · break: bajada · achievement: arpegio mayor · alarm: aviso doble insistente
      const SEQ = {
        start: [[523.25, 0], [783.99, 0.45]],
        break: [[783.99, 0], [523.25, 0.45]],
        achievement: [[523.25, 0], [659.25, 0.16], [783.99, 0.32], [1046.5, 0.5]],
        alarm: [[880, 0], [880, 0.22], [698.46, 0.44], [880, 1.2], [880, 1.42], [698.46, 1.64]],
      };
      const notes = SEQ[type] || [[659.25, 0]];
      notes.forEach(([f0, dt]) => {
        [[1, 0.3], [2.76, 0.12], [5.4, 0.05]].forEach(([r, a]) => {
          const g = c.createGain();
          const tt = t + dt;
          g.gain.setValueAtTime(0, tt);
          g.gain.linearRampToValueAtTime(a * (VOLUME[volume] + 0.2), tt + 0.01);
          g.gain.exponentialRampToValueAtTime(0.0001, tt + 3.5 / r);
          const o = c.createOscillator(); o.frequency.value = f0 * r;
          o.connect(g); g.connect(out); o.start(tt); o.stop(tt + 4);
        });
      });
      host.setTimeout(() => { try { out.disconnect(); } catch (e) { /* */ } maybeIdle(); }, 7000);
    } catch (e) { /* sin audio */ }
  }

  function setVolume(level) {
    if (!VOLUME[level]) return;
    volume = level;
    if (current !== "off" || layers.some((l) => l.kind !== "off")) rampMaster(VOLUME[level], 0.4);
  }

  function destroy() {
    try { if (timer) host.clearInterval(timer); } catch (e) { /* sin ventana */ }
    timer = null;
    voice = null;
    current = "off";
    for (const l of layers) { l.voice = null; l.kind = "off"; }
    try { ctx?.close(); } catch (e) { /* ya cerrado */ }
    ctx = null;
    master = null;
    duckNode = null;
  }

  // ---------- Renderizado sin conexión (pruebas) ----------
  async function render(kind, seconds = 20, rate = 44100, OfflineCtx = globalThis.OfflineAudioContext) {
    const c = new OfflineCtx(2, rate * seconds, rate);
    const m = outputChain(c);
    m.gain.value = VOLUME.high;
    const v = build(c, kind);
    v.out.connect(m);
    v.schedule(seconds);
    return c.startRendering();
  }

  return {
    GROUPS, KINDS, LAYER_KINDS, LABELS, SLOTS, play, stop, setMainLevel, setLayerSlot, setLayerVolume, stopLayers,
    setLayer, setLayerLevel, duck, chime, setVolume, destroy, render,
    get current() { return current; },
    get layer() { return layers[0].kind; },
    get layers() { return layers.map((l) => ({ kind: l.kind, level: l.level })); },
    get anyLayer() { return layers.some((l) => l.kind !== "off"); },
    get volume() { return volume; },
    get mainLevel() { return mainLevel; },
  };
})();
