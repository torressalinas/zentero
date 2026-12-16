// SPDX-License-Identifier: AGPL-3.0-or-later · Copyright (C) 2026 torressalinas
/* Zentero! — música generativa original (Web Audio, sin grabaciones ni muestras).
   Cada estilo es una composición propia generada en tiempo real, inspirada en rasgos
   generales de un género o de una estética (tempo, armonía, timbre, técnica); no
   reproduce melodías, grabaciones ni sonidos de ningún artista. */
"use strict";

var ZenteroMusic = (() => {
  const rand = (a, b) => a + Math.random() * (b - a);
  const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
  const chance = (p) => Math.random() < p;
  const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);

  const gain = (c, v) => { const g = c.createGain(); g.gain.value = v; return g; };
  const filt = (c, type, freq, Q) => {
    const f = c.createBiquadFilter();
    f.type = type; f.frequency.value = freq;
    if (Q !== undefined) f.Q.value = Q;
    return f;
  };
  const osc = (c, type, f, t, end, dest, detune = 0) => {
    const o = c.createOscillator();
    o.type = type; o.frequency.value = f; o.detune.value = detune;
    o.connect(dest); o.start(t); o.stop(end);
    return o;
  };
  // Envolvente ADSR sobre una ganancia nueva conectada a dest
  function env(c, dest, t, a, peak, d, sustain, release, dur) {
    const g = c.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(peak, t + a);
    g.gain.setTargetAtTime(peak * sustain, t + a, d / 3);
    g.gain.setValueAtTime(peak * sustain, t + Math.max(dur, a + 0.01));
    g.gain.setTargetAtTime(0, t + Math.max(dur, a + 0.01), release / 4);
    g.connect(dest);
    return g;
  }

  // ---------- Espacios: reverberación por convolución y eco ----------
  const irCache = new WeakMap();
  function reverb(c, dest, seconds = 3, wet = 0.35, tone = 6000) {
    if (!irCache.has(c)) irCache.set(c, {});
    const key = seconds + ":" + tone;
    const cache = irCache.get(c);
    if (!cache[key]) {
      const n = Math.floor(c.sampleRate * seconds);
      const ir = c.createBuffer(2, n, c.sampleRate);
      for (let ch = 0; ch < 2; ch++) {
        const d = ir.getChannelData(ch);
        let lp = 0;
        const k = Math.exp(-2 * Math.PI * tone / c.sampleRate);
        for (let i = 0; i < n; i++) {
          lp = (1 - k) * (Math.random() * 2 - 1) + k * lp;
          d[i] = lp * Math.pow(1 - i / n, 2.2);
        }
      }
      cache[key] = ir;
    }
    const input = gain(c, 1);
    const conv = c.createConvolver();
    conv.buffer = cache[key];
    const w = gain(c, wet);
    input.connect(dest);
    input.connect(conv); conv.connect(w); w.connect(dest);
    return input;
  }
  function echo(c, dest, time = 0.5, fb = 0.4, wet = 0.3, tone = 2500) {
    const input = gain(c, 1);
    const dl = c.createDelay(3); dl.delayTime.value = time;
    const lp = filt(c, "lowpass", tone);
    const f = gain(c, fb), w = gain(c, wet);
    input.connect(dest); input.connect(dl);
    dl.connect(lp); lp.connect(f); f.connect(dl);
    lp.connect(w); w.connect(dest);
    return input;
  }
  function panner(c, dest, p) {
    if (!c.createStereoPanner) return dest;
    const sp = c.createStereoPanner(); sp.pan.value = p; sp.connect(dest);
    return sp;
  }

  // Buffer de ruido corto reutilizable (percusión)
  const noiseCache = new WeakMap();
  function noise(c) {
    if (noiseCache.has(c)) return noiseCache.get(c);
    const n = c.sampleRate * 6, b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    const f = Math.floor(c.sampleRate * 0.05); // fundido entre final e inicio para los bucles
    for (let i = 0; i < f; i++) { const a = i / f; d[n - f + i] = d[n - f + i] * (1 - a) + d[i] * a; }
    noiseCache.set(c, b);
    return b;
  }
  // Fuente de ruido en bucle para lechos continuos (el estilo la registra con «own» para pararla)
  function loopNoise(c) {
    const s = c.createBufferSource();
    s.buffer = noise(c);
    s.loop = true;
    return s;
  }
  // Barrido de ruido con paneo (p. ej., un coche que pasa: el tono baja por efecto Doppler)
  function swell(c, dest, t, dur, { type = "bandpass", f0 = 800, f1 = 300, Q = 1, peak = 0.2, pan0 = 0, pan1 = 0 } = {}) {
    const s = c.createBufferSource();
    s.buffer = noise(c); s.loop = true;
    const f = filt(c, type, f0, Q);
    f.frequency.setValueAtTime(f0, t);
    f.frequency.exponentialRampToValueAtTime(f1, t + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(peak, t + dur * 0.5);
    g.gain.linearRampToValueAtTime(0, t + dur);
    s.connect(f); f.connect(g);
    if (c.createStereoPanner) {
      const p = c.createStereoPanner();
      p.pan.setValueAtTime(pan0, t);
      p.pan.linearRampToValueAtTime(pan1, t + dur);
      g.connect(p); p.connect(dest);
    } else g.connect(dest);
    s.start(t, rand(0, 4)); s.stop(t + dur + 0.1);
  }
  // type = null: sin filtro propio (el destino ya es un bus filtrado compartido, más ligero)
  function noiseHit(c, dest, t, dur, type, freq, Q, peak, attack = 0.002) {
    const s = c.createBufferSource();
    s.buffer = noise(c);
    const g = c.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(peak, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    if (type) { const f = filt(c, type, freq, Q); s.connect(f); f.connect(g); } else s.connect(g);
    g.connect(dest);
    s.start(t, rand(0, 1.5)); s.stop(t + dur + 0.05);
  }

  // ---------- Instrumentos ----------
  const I = {
    // Piano: parciales con ligera inarmonicidad, ataque rápido y caída exponencial
    piano(c, dest, f, t, dur, vel = 0.5) {
      const g = c.createGain();
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(vel * 0.22, t + 0.006);
      g.gain.setTargetAtTime(vel * 0.09, t + 0.006, 0.25);
      g.gain.setTargetAtTime(0, t + dur, 0.35);
      const lp = filt(c, "lowpass", 1200 + vel * 3800);
      lp.frequency.setTargetAtTime(700 + vel * 900, t + 0.01, 0.6);
      lp.connect(g); g.connect(dest);
      const B = 0.0004, end = t + dur + 1.6;
      [[1, 1], [2, 0.45], [3, 0.22], [4, 0.12], [5, 0.06], [6, 0.03]].forEach(([n, a]) => {
        const pg = gain(c, a);
        pg.connect(lp);
        osc(c, "sine", f * n * Math.sqrt(1 + B * n * n), t, end, pg, rand(-2, 2));
      });
    },
    // Piano eléctrico (síntesis FM de dos operadores)
    epiano(c, dest, f, t, dur, vel = 0.5) {
      const end = t + dur + 1.2;
      const g = c.createGain();
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(vel * 0.16, t + 0.004);
      g.gain.setTargetAtTime(vel * 0.07, t + 0.004, 0.5);
      g.gain.setTargetAtTime(0, t + dur, 0.25);
      g.connect(dest);
      const car = c.createOscillator(); car.frequency.value = f;
      const mod = c.createOscillator(); mod.frequency.value = f;
      const idx = c.createGain();
      idx.gain.setValueAtTime(f * (0.8 + vel * 1.6), t);
      idx.gain.setTargetAtTime(f * 0.25, t, 0.25);
      mod.connect(idx); idx.connect(car.frequency);
      // «púa» metálica breve
      const tine = c.createOscillator(); tine.frequency.value = f * 14;
      const tg = c.createGain();
      tg.gain.setValueAtTime(vel * 0.025, t);
      tg.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
      tine.connect(tg); tg.connect(dest);
      car.connect(g);
      for (const o of [car, mod, tine]) { o.start(t); o.stop(end); }
    },
    // Colchón de sierras desafinadas con filtro que se abre lentamente
    pad(c, dest, freqs, t, dur, amp = 0.05, cutoff = 1400, attack = 2.5, release = 3) {
      const lp = filt(c, "lowpass", cutoff * 0.4, 0.4);
      lp.frequency.linearRampToValueAtTime(cutoff, t + attack + dur * 0.3);
      const g = env(c, dest, t, attack, amp, 1, 1, release, dur);
      lp.connect(g);
      for (const f of freqs) for (const det of [-9, 0, 8]) osc(c, "sawtooth", f, t, t + dur + release + 1, lp, det + rand(-2, 2));
    },
    // Órgano de ruedas fónicas con vibrato tipo altavoz rotatorio
    organ(c, dest, freqs, t, dur, amp = 0.035) {
      const g = env(c, dest, t, 0.8, amp, 1, 1, 2, dur);
      const lfo = c.createOscillator(); lfo.frequency.value = 5.8;
      const depth = gain(c, 6); lfo.connect(depth);
      lfo.start(t); lfo.stop(t + dur + 3);
      for (const f of freqs) {
        for (const [r, a] of [[0.5, 0.6], [1, 1], [2, 0.5], [3, 0.25], [4, 0.2]]) {
          const pg = gain(c, a); pg.connect(g);
          const o = osc(c, "sine", f * r, t, t + dur + 3, pg);
          depth.connect(o.detune);
        }
      }
    },
    // Guitarra solista con deslizamientos: sierra saturada, filtro, vibrato y eco
    slideLead(c, dest, notes, t) {
      // notes: [[midi, durSeg, deslizar?]]
      const total = notes.reduce((s, n) => s + n[1], 0);
      const o = c.createOscillator(); o.type = "sawtooth";
      const ws = c.createWaveShaper();
      const curve = new Float32Array(1024);
      for (let i = 0; i < 1024; i++) { const x = i / 512 - 1; curve[i] = Math.tanh(3 * x); }
      ws.curve = curve;
      const lp = filt(c, "lowpass", 1900, 1.5);
      const g = c.createGain();
      g.gain.setValueAtTime(0, t);
      const vib = c.createOscillator(); vib.frequency.value = 5.2;
      const vd = c.createGain(); vd.gain.setValueAtTime(0, t);
      vib.connect(vd); vd.connect(o.detune);
      let tt = t;
      notes.forEach(([m, d, slide], i) => {
        const f = mtof(m);
        if (i === 0) o.frequency.setValueAtTime(f, tt);
        else if (slide) o.frequency.setTargetAtTime(f, tt, 0.09);
        else o.frequency.setValueAtTime(f, tt);
        g.gain.setTargetAtTime(0.06, tt, 0.04);
        g.gain.setTargetAtTime(0.035, tt + 0.15, 0.6);
        vd.gain.setValueAtTime(0, tt);
        vd.gain.linearRampToValueAtTime(d > 1 ? 22 : 8, tt + Math.min(d, 1.2));
        tt += d;
      });
      g.gain.setTargetAtTime(0, tt, 0.5);
      o.connect(ws); ws.connect(lp); lp.connect(g); g.connect(dest);
      for (const x of [o, vib]) { x.start(t); x.stop(t + total + 3); }
    },
    // Trompeta con sordina: sierra por filtro de banda, vibrato tardío
    mutedHorn(c, dest, f, t, dur, vel = 0.5) {
      const o = c.createOscillator(); o.type = "sawtooth"; o.frequency.value = f;
      o.frequency.setValueAtTime(f * 0.985, t);
      o.frequency.linearRampToValueAtTime(f, t + 0.08);
      const bp = filt(c, "bandpass", 1300, 2.2);
      const lp = filt(c, "lowpass", 600, 0.7);
      lp.frequency.linearRampToValueAtTime(2600 * (0.6 + vel * 0.5), t + 0.12);
      lp.frequency.setTargetAtTime(1500, t + 0.15, 0.4);
      const vib = c.createOscillator(); vib.frequency.value = 5;
      const vd = c.createGain(); vd.gain.setValueAtTime(0, t);
      vd.gain.linearRampToValueAtTime(dur > 0.8 ? 14 : 0, t + dur);
      vib.connect(vd); vd.connect(o.detune);
      const g = env(c, dest, t, 0.06, vel * 0.11, 0.3, 0.7, 0.18, dur);
      o.connect(lp); lp.connect(bp); bp.connect(g);
      for (const x of [o, vib]) { x.start(t); x.stop(t + dur + 1); }
    },
    // Vibráfono: fundamental + 4.º parcial, trémolo
    vibes(c, dest, f, t, dur, vel = 0.5) {
      const trem = c.createGain(); trem.gain.value = 0.8; trem.connect(dest);
      const lfo = c.createOscillator(); lfo.frequency.value = 5.5;
      const ld = gain(c, 0.2); lfo.connect(ld); ld.connect(trem.gain);
      lfo.start(t); lfo.stop(t + dur + 2.5);
      const g = c.createGain();
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(vel * 0.12, t + 0.003);
      g.gain.setTargetAtTime(0, t + 0.003, Math.min(dur, 2.2) / 2.5);
      g.connect(trem);
      osc(c, "sine", f, t, t + dur + 2.5, g);
      const g4 = gain(c, 0.12); g4.connect(g);
      osc(c, "sine", f * 4, t, t + 0.6, g4);
    },
    // Contrabajo pulsado
    bass(c, dest, f, t, dur, vel = 0.6) {
      const g = c.createGain();
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(vel * 0.3, t + 0.012);
      g.gain.setTargetAtTime(vel * 0.12, t + 0.012, 0.15);
      g.gain.setTargetAtTime(0, t + dur * 0.92, 0.06);
      const lp = filt(c, "lowpass", 900);
      lp.frequency.setTargetAtTime(300, t, 0.15);
      lp.connect(g); g.connect(dest);
      const end = t + dur + 0.5;
      const o1 = osc(c, "triangle", f, t, end, lp);
      const s = gain(c, 0.6); s.connect(lp);
      const o2 = osc(c, "sine", f, t, end, s);
      for (const o of [o1, o2]) { o.frequency.setValueAtTime(f * 1.01, t); o.frequency.linearRampToValueAtTime(f, t + 0.05); }
    },
    // Bajo sintetizado grave (sub)
    sub(c, dest, f, t, dur, vel = 0.6) {
      const g = env(c, dest, t, 0.01, vel * 0.28, 0.2, 0.75, 0.08, dur);
      const lp = filt(c, "lowpass", 260); lp.connect(g);
      osc(c, "sine", f, t, t + dur + 0.5, lp);
      const s = gain(c, 0.25); s.connect(lp);
      osc(c, "square", f, t, t + dur + 0.5, s);
    },
    kick(c, dest, t, vel = 0.8) {
      const o = c.createOscillator();
      o.frequency.setValueAtTime(130, t);
      o.frequency.exponentialRampToValueAtTime(42, t + 0.12);
      const g = c.createGain();
      g.gain.setValueAtTime(vel * 0.7, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.45);
      o.connect(g); g.connect(dest); o.start(t); o.stop(t + 0.5);
    },
    snare(c, dest, t, vel = 0.6) {
      noiseHit(c, dest, t, 0.2, "bandpass", 2200, 0.8, vel * 0.32);
      const o = c.createOscillator(); o.frequency.value = 190;
      const g = c.createGain();
      g.gain.setValueAtTime(vel * 0.2, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);
      o.connect(g); g.connect(dest); o.start(t); o.stop(t + 0.12);
    },
    rim(c, dest, t, vel = 0.5) {
      noiseHit(c, dest, t, 0.05, "bandpass", 1800, 4, vel * 0.25);
      const o = c.createOscillator(); o.type = "triangle"; o.frequency.value = 420;
      const g = c.createGain();
      g.gain.setValueAtTime(vel * 0.15, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.04);
      o.connect(g); g.connect(dest); o.start(t); o.stop(t + 0.06);
    },
    hat(c, dest, t, vel = 0.4, open = false) {
      noiseHit(c, dest, t, open ? 0.35 : 0.05, "highpass", 7500, 0.7, vel * 0.18);
    },
    // Charles sobre un bus paso alto compartido (crea la mitad de nodos)
    hatBus(c, dest) { const f = filt(c, "highpass", 7500, 0.7); f.connect(dest); return f; },
    hatOn(c, bus, t, vel = 0.4, open = false) {
      noiseHit(c, bus, t, open ? 0.35 : 0.05, null, 0, 0, vel * 0.18);
    },
    // Platillo ride: racimo de cuadradas inarmónicas + ruido agudo
    ride(c, dest, t, vel = 0.4) {
      const hp = filt(c, "highpass", 5200);
      const g = c.createGain();
      g.gain.setValueAtTime(vel * 0.05, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.9);
      hp.connect(g); g.connect(dest);
      for (const f of [263, 400, 421, 474, 587, 845]) osc(c, "square", f * 1.9, t, t + 1, hp);
      noiseHit(c, dest, t, 0.25, "highpass", 9000, 0.5, vel * 0.06);
    },
    // Escobillas: barrido de ruido (suave) y golpe
    brushSweep(c, dest, t, dur, vel = 0.4) {
      noiseHit(c, dest, t, dur, "bandpass", 4500, 0.6, vel * 0.07, dur * 0.6);
    },
    brushTap(c, dest, t, vel = 0.4) {
      noiseHit(c, dest, t, 0.16, "bandpass", 3500, 0.7, vel * 0.16, 0.005);
    },
    // Trompeta abierta (fusión eléctrica): ataque con ligera subida, brillo que se abre, caída opcional
    trumpet(c, dest, f, t, dur, vel = 0.5, fall = false) {
      const o = c.createOscillator(); o.type = "sawtooth";
      o.frequency.setValueAtTime(f * 0.97, t);
      o.frequency.linearRampToValueAtTime(f, t + 0.06);
      if (fall) o.frequency.setTargetAtTime(f * 0.82, t + dur * 0.75, dur * 0.12);
      const lp = filt(c, "lowpass", 500, 0.8);
      lp.frequency.linearRampToValueAtTime(3200 * (0.6 + vel * 0.5), t + 0.08);
      lp.frequency.setTargetAtTime(1700, t + 0.12, 0.5);
      const pk = filt(c, "peaking", 1250, 1.2); pk.gain.value = 6;
      const vib = c.createOscillator(); vib.frequency.value = 5.6;
      const vd = c.createGain(); vd.gain.setValueAtTime(0, t);
      vd.gain.linearRampToValueAtTime(dur > 0.7 ? 18 : 0, t + dur);
      vib.connect(vd); vd.connect(o.detune);
      const g = env(c, dest, t, 0.04, vel * 0.09, 0.25, 0.75, 0.2, dur);
      o.connect(lp); lp.connect(pk); pk.connect(g);
      for (const x of [o, vib]) { x.start(t); x.stop(t + dur + 1); }
    },
    // Tom de batería: seno con caída de tono y golpe de parche
    tom(c, dest, t, f = 110, vel = 0.5) {
      const o = c.createOscillator();
      o.frequency.setValueAtTime(f * 1.6, t);
      o.frequency.exponentialRampToValueAtTime(f, t + 0.08);
      const g = c.createGain();
      g.gain.setValueAtTime(vel * 0.42, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.5);
      o.connect(g); g.connect(dest); o.start(t); o.stop(t + 0.55);
      noiseHit(c, dest, t, 0.05, "bandpass", f * 8, 1, vel * 0.08);
    },
    // Tambor de marco: «dum» grave en el centro del parche o «tek» seco en el borde
    frameDrum(c, dest, t, open = true, vel = 0.6) {
      if (open) {
        const o = c.createOscillator();
        o.frequency.setValueAtTime(96, t);
        o.frequency.exponentialRampToValueAtTime(63, t + 0.25);
        const g = c.createGain();
        g.gain.setValueAtTime(0, t);
        g.gain.linearRampToValueAtTime(vel * 0.6, t + 0.006);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 1.1);
        o.connect(g); g.connect(dest); o.start(t); o.stop(t + 1.2);
        const o2 = c.createOscillator(); o2.frequency.value = 63 * 1.59; // segundo modo de la membrana
        const g2 = c.createGain();
        g2.gain.setValueAtTime(vel * 0.12, t);
        g2.gain.exponentialRampToValueAtTime(0.0001, t + 0.5);
        o2.connect(g2); g2.connect(dest); o2.start(t); o2.stop(t + 0.55);
        noiseHit(c, dest, t, 0.12, "lowpass", 600, 0.7, vel * 0.18);
      } else {
        noiseHit(c, dest, t, 0.09, "bandpass", rand(900, 1300), 2.5, vel * 0.22);
        const o = c.createOscillator(); o.type = "triangle"; o.frequency.value = rand(330, 380);
        const g = c.createGain();
        g.gain.setValueAtTime(vel * 0.07, t);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
        o.connect(g); g.connect(dest); o.start(t); o.stop(t + 0.15);
      }
    },
    // Tanpura: cuerda pulsada con zumbido brillante (paso banda que desciende) y sostén largo
    tanpura(c, dest, f, t, dur = 5, vel = 0.4) {
      const end = t + dur + 1;
      const g = c.createGain();
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(vel * 0.1, t + 0.02);
      g.gain.setTargetAtTime(0, t + 0.05, dur / 3);
      g.connect(dest);
      const bp = filt(c, "bandpass", f * 12, 2);
      bp.frequency.exponentialRampToValueAtTime(f * 4, t + dur);
      const bg = gain(c, 0.8); bp.connect(bg); bg.connect(g);
      osc(c, "sawtooth", f, t, end, bp);
      osc(c, "sawtooth", f, t, end, bp, 4);
      const body = gain(c, 0.9); body.connect(g);
      osc(c, "sine", f, t, end, body);
    },
    // Metales de sintetizador de los 80: sierras desafinadas, filtro que se abre, vibrato creciente
    brass(c, dest, freqs, t, dur, amp = 0.05, bright = 2400, attack = 0.6) {
      const lp = filt(c, "lowpass", 250, 1.2);
      lp.frequency.setValueAtTime(250, t);
      lp.frequency.linearRampToValueAtTime(bright, t + attack);
      lp.frequency.setTargetAtTime(bright * 0.6, t + attack, 1.2);
      lp.frequency.setTargetAtTime(300, t + dur, 0.6);
      const g = env(c, dest, t, attack, amp, 1.5, 0.8, 1.6, dur);
      lp.connect(g);
      const vib = c.createOscillator(); vib.frequency.value = 5.3;
      const vd = c.createGain(); vd.gain.setValueAtTime(0, t); vd.gain.linearRampToValueAtTime(9, t + dur);
      vib.connect(vd);
      vib.start(t); vib.stop(t + dur + 2.5);
      for (const f of freqs) for (const det of [-7, 7]) {
        const o = osc(c, "sawtooth", f, t, t + dur + 2.5, lp, det + rand(-2, 2));
        vd.connect(o.detune);
      }
    },
    // Campana FM (relación inarmónica): destellos, sonar, timbre
    bell(c, dest, f, t, vel = 0.4, decay = 4) {
      const car = c.createOscillator(); car.frequency.value = f;
      const mod = c.createOscillator(); mod.frequency.value = f * 3.5;
      const idx = c.createGain();
      idx.gain.setValueAtTime(f * 2.5, t);
      idx.gain.exponentialRampToValueAtTime(f * 0.05, t + decay);
      mod.connect(idx); idx.connect(car.frequency);
      const g = c.createGain();
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(vel * 0.1, t + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, t + decay);
      car.connect(g); g.connect(dest);
      for (const o of [car, mod]) { o.start(t); o.stop(t + decay + 0.1); }
    },
    // Solista de sintetizador con portamento y vibrato
    synthLead(c, dest, notes, t, amp = 0.05, cutoff = 2200) {
      const total = notes.reduce((sum, n) => sum + n[1], 0);
      const o = c.createOscillator(); o.type = "sawtooth";
      const o2 = c.createOscillator(); o2.type = "square"; o2.detune.value = 5;
      const lp = filt(c, "lowpass", cutoff, 2);
      const g = c.createGain(); g.gain.setValueAtTime(0, t);
      const vib = c.createOscillator(); vib.frequency.value = 5.5;
      const vd = c.createGain(); vd.gain.value = 0;
      vib.connect(vd); vd.connect(o.detune); vd.connect(o2.detune);
      let tt = t;
      notes.forEach(([m, d], i) => {
        const f = mtof(m);
        for (const x of [o, o2]) {
          if (i === 0) x.frequency.setValueAtTime(f, tt);
          else x.frequency.setTargetAtTime(f, tt, 0.08);
        }
        g.gain.setTargetAtTime(amp, tt, 0.15);
        vd.gain.setValueAtTime(0, tt);
        vd.gain.linearRampToValueAtTime(d > 1 ? 14 : 5, tt + Math.min(d, 1.5));
        tt += d;
      });
      g.gain.setTargetAtTime(0, tt, 0.6);
      const sg = gain(c, 0.4); o2.connect(sg); sg.connect(lp);
      o.connect(lp); lp.connect(g); g.connect(dest);
      for (const x of [o, o2, vib]) { x.start(t); x.stop(t + total + 4); }
    },
    // Nota de secuenciador analógico: sierra + subarmónico por un filtro resonante que se cierra
    seq(c, dest, f, t, dur, cutoff = 1200, vel = 0.5) {
      const lp = filt(c, "lowpass", cutoff * 2.5, 6);
      lp.frequency.setValueAtTime(cutoff * 2.5, t);
      lp.frequency.exponentialRampToValueAtTime(Math.max(120, cutoff * 0.5), t + dur * 0.9);
      const g = c.createGain();
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(vel * 0.08, t + 0.004);
      g.gain.setTargetAtTime(0, t + dur * 0.7, 0.03);
      lp.connect(g); g.connect(dest);
      osc(c, "sawtooth", f, t, t + dur + 0.3, lp);
      const sq = gain(c, 0.5); sq.connect(lp);
      osc(c, "square", f / 2, t, t + dur + 0.3, sq);
    },
    // Coro de cinta: sierras por tres formantes de la vocal «a»
    choir(c, dest, freqs, t, dur, amp = 0.04, attack = 1.5) {
      const g = env(c, dest, t, attack, amp, 1, 1, 2.5, dur);
      const sum = gain(c, 1);
      for (const [fq, q, a] of [[730, 8, 1], [1090, 9, 0.5], [2440, 10, 0.25]]) {
        const bp = filt(c, "bandpass", fq, q), ga = gain(c, a * 3);
        sum.connect(bp); bp.connect(ga); ga.connect(g);
      }
      const vib = c.createOscillator(); vib.frequency.value = 4.6;
      const vd = gain(c, 6); vib.connect(vd); vib.start(t); vib.stop(t + dur + 3);
      for (const f of freqs) for (const det of [-6, 6]) {
        const o = osc(c, "sawtooth", f, t, t + dur + 3, sum, det);
        vd.connect(o.detune);
      }
    },
    // Koto: cuerda pulsada (parciales de caída rápida), con inflexión de tono opcional
    koto(c, dest, f, t, vel = 0.5, bend = false) {
      const end = t + 3;
      const g = c.createGain();
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(vel * 0.2, t + 0.003);
      g.gain.setTargetAtTime(0, t + 0.003, 0.5);
      const lp = filt(c, "lowpass", 5000);
      lp.frequency.setTargetAtTime(1200, t, 0.2);
      lp.connect(g); g.connect(dest);
      [[1, 1], [2, 0.5], [3, 0.35], [4, 0.15], [5, 0.1]].forEach(([n, a]) => {
        const pg = gain(c, a); pg.connect(lp);
        const o = osc(c, n % 2 ? "triangle" : "sine", f * n, t, end, pg);
        if (bend) { o.frequency.setValueAtTime(f * n, t + 0.25); o.frequency.linearRampToValueAtTime(f * n * 1.06, t + 0.45); }
      });
      noiseHit(c, dest, t, 0.03, "highpass", 3000, 0.7, vel * 0.05);
    },
    // Flauta de bambú: seno con soplo, ataque suave y vibrato tardío
    flute(c, dest, f, t, dur, vel = 0.4) {
      const g = env(c, dest, t, 0.25, vel * 0.08, 0.5, 0.85, 0.5, dur);
      const o = osc(c, "sine", f, t, t + dur + 1.5, g);
      o.frequency.setValueAtTime(f * 0.96, t);
      o.frequency.linearRampToValueAtTime(f, t + 0.3);
      const h = gain(c, 0.15); h.connect(g);
      osc(c, "triangle", f * 2, t, t + dur + 1.5, h);
      const vib = c.createOscillator(); vib.frequency.value = 4.8;
      const vd = c.createGain(); vd.gain.setValueAtTime(0, t); vd.gain.linearRampToValueAtTime(20, t + dur);
      vib.connect(vd); vd.connect(o.detune); vib.start(t); vib.stop(t + dur + 1.5);
      noiseHit(c, dest, t, dur + 0.3, "bandpass", f * 2, 1.5, vel * 0.03, 0.2);
    },
    // Golpe de caña de bambú (carillón o shishi-odoshi): parciales inarmónicos muy breves
    bambooHit(c, dest, f, t, vel = 0.5, decay = 0.25) {
      [[1, 1], [2.68, 0.45], [4.9, 0.2]].forEach(([r, a]) => {
        const g = c.createGain();
        g.gain.setValueAtTime(0, t);
        g.gain.linearRampToValueAtTime(vel * 0.16 * a, t + 0.002);
        g.gain.exponentialRampToValueAtTime(0.0001, t + decay / Math.pow(r, 0.3));
        g.connect(dest);
        osc(c, "sine", f * r, t, t + decay + 0.1, g);
      });
      noiseHit(c, dest, t, 0.02, "bandpass", f * 3, 1.5, vel * 0.08, 0.001);
    },
    // Crujido de caña: fricción a impulsos
    creak(c, dest, t, dur = 1, vel = 0.3) {
      const o = c.createOscillator(); o.type = "sawtooth";
      o.frequency.setValueAtTime(rand(70, 110), t);
      o.frequency.linearRampToValueAtTime(rand(110, 160), t + dur);
      const bp = filt(c, "bandpass", 900, 2);
      const g = c.createGain(); g.gain.setValueAtTime(0, t);
      for (let k = 0; k < dur / 0.025; k++) g.gain.setTargetAtTime(Math.random() * vel * 0.06, t + k * 0.025, 0.008);
      g.gain.setTargetAtTime(0, t + dur, 0.02);
      o.connect(bp); bp.connect(g); g.connect(dest); o.start(t); o.stop(t + dur + 0.2);
    },
    // Gorjeo de pájaro: barrido rápido de un seno agudo
    chirp(c, dest, t, f0, f1, dur, vel = 0.3) {
      const o = c.createOscillator();
      o.frequency.setValueAtTime(f0, t);
      o.frequency.exponentialRampToValueAtTime(f1, t + dur);
      const g = c.createGain();
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(vel * 0.05, t + dur * 0.2);
      g.gain.linearRampToValueAtTime(0, t + dur);
      o.connect(g); g.connect(dest); o.start(t); o.stop(t + dur + 0.02);
    },
    // Burbuja de agua: seno breve cuyo tono sube
    bubble(c, dest, t, f = 600, vel = 0.3) {
      const d = rand(0.02, 0.06);
      const o = c.createOscillator();
      o.frequency.setValueAtTime(f, t);
      o.frequency.exponentialRampToValueAtTime(f * rand(1.6, 2.6), t + d);
      const g = c.createGain();
      g.gain.setValueAtTime(vel * 0.05, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + d);
      o.connect(g); g.connect(dest); o.start(t); o.stop(t + d + 0.01);
    },
    // Campana de iglesia lejana: zumbido, fundamental, tercera menor, quinta y nominal
    churchBell(c, dest, f, t, vel = 0.3) {
      [[0.5, 0.5, 8], [1, 0.8, 6], [1.2, 0.5, 4], [1.5, 0.3, 3.5], [2, 0.6, 3], [2.5, 0.2, 2], [3, 0.15, 1.8]].forEach(([r, a, d]) => {
        const g = c.createGain();
        g.gain.setValueAtTime(0, t);
        g.gain.linearRampToValueAtTime(vel * 0.06 * a, t + 0.005);
        g.gain.exponentialRampToValueAtTime(0.0001, t + d);
        g.connect(dest);
        osc(c, "sine", f * r, t, t + d + 0.1, g, rand(-3, 3));
      });
    },
    // Crujido de vinilo
    crackle(c, dest, t, until, density = 6) {
      let tt = t;
      while (tt < until) {
        noiseHit(c, dest, tt, rand(0.002, 0.01), "highpass", rand(2000, 6000), 0.7, rand(0.02, 0.09), 0.0005);
        tt += rand(0.2, 2) / density * 3;
      }
    },
  };

  // Acordes en notación MIDI
  const chord = (root, ints) => ints.map((i) => root + i);
  const Q = {
    maj7: [0, 4, 7, 11], maj9: [0, 4, 7, 11, 14], m7: [0, 3, 7, 10], m9: [0, 3, 7, 10, 14],
    m11: [0, 3, 7, 10, 14, 17], dom7: [0, 4, 7, 10], dom9: [0, 4, 7, 10, 14], dom13: [0, 4, 10, 14, 21],
    m6: [0, 3, 7, 9], mMaj7: [0, 3, 7, 11], b9: [0, 4, 7, 10, 13], add9: [0, 4, 7, 14], madd9: [0, 3, 7, 14],
    maj7s11: [0, 4, 7, 11, 18], sus: [0, 5, 7, 10, 14],
  };
  // Disposición cercana en un registro dado
  const voice = (notes, low = 52, high = 72) => notes.slice(1).map((n) => {
    let m = n; while (m < low) m += 12; while (m > high) m -= 12; return m;
  }).sort((a, b) => a - b);

  // Secuenciador por compases: llama a bar(i, t0, beat) hasta «until»
  function bars(c, bpm, beatsPerBar, bar, startDelay = 0.2) {
    const beat = 60 / bpm;
    let t = c.currentTime + startDelay, i = 0;
    return (until) => {
      while (t < until) {
        bar(i++, t, beat);
        t += beat * beatsPerBar;
      }
    };
  }

  // ---------- Estilos ----------
  const STYLES = {};

  // 1 · Cósmico setentero: órgano y colchón amplios, latido, guitarra con deslizamientos en eco largo
  STYLES.cosmic = (c, out) => {
    const rv = reverb(c, out, 4.5, 0.45, 4500);
    const lead = echo(c, rv, 0.72, 0.5, 0.45, 2200);
    const prog = [[43, Q.madd9], [39, Q.maj7], [46, Q.add9], [41, Q.sus], [43, Q.m7], [36, Q.m9], [38, Q.sus], [38, Q.dom7]];
    const scale = [55, 58, 60, 62, 65, 67, 70, 72, 74]; // sol menor pentatónica ampliada
    return bars(c, 63, 8, (i, t, b) => {
      const [root, q] = prog[i % prog.length];
      const ch = chord(root, q), dur = b * 8;
      I.organ(c, rv, voice(ch, 55, 74).map(mtof), t, dur, 0.022);
      I.pad(c, rv, [mtof(root + 12), mtof(root + 19)], t, dur, 0.03, 900, 3, 3);
      for (let k = 0; k < 8; k += 2) {           // latido grave «lub-dub»
        I.kick(c, out, t + k * b, 0.35);
        I.kick(c, out, t + k * b + b * 0.32, 0.18);
      }
      I.bass(c, rv, mtof(root - 12 + (root < 40 ? 12 : 0)), t, b * 3.8, 0.55);
      I.bass(c, rv, mtof(root - 12 + (root < 40 ? 12 : 0) + 7), t + b * 4, b * 3.8, 0.45);
      if (i % 2 === 1 && chance(0.85)) {          // frase de guitarra
        let idx = Math.floor(rand(2, 6));
        const notes = [];
        for (let n = 0, left = dur * 0.8; left > 0.4 && n < 6; n++) {
          idx = Math.max(0, Math.min(scale.length - 1, idx + pick([-2, -1, -1, 1, 1, 2])));
          const d = pick([b, b * 2, b * 3, b * 1.5]);
          notes.push([scale[idx], Math.min(d, left), chance(0.6)]);
          left -= d;
        }
        I.slideLead(c, panner(c, lead, rand(-0.3, 0.3)), notes, t + b * pick([0.5, 1, 2]));
      }
      if (i % 4 === 0) noiseHit(c, rv, t, b * 6, "bandpass", rand(600, 1500), 3, 0.05, b * 3); // ráfaga de viento sintético
    });
  };

  // 2 · Generativo en bucles: notas en ciclos de periodos incommensurables (técnica de cinta en bucle)
  STYLES.loops = (c, out) => {
    const rv = reverb(c, out, 6, 0.6, 3500);
    const voices = [
      [53, 17.8], [56, 20.1], [60, 31.8], [61, 21.3], [63, 22.1], [65, 24.6], [68, 19.6], [72, 29.3],
    ].map(([m, period], k) => ({ m, period, next: c.currentTime + 0.5 + k * rand(1.5, 4) }));
    const pads = [[41, Q.add9], [44, Q.maj7], [37, Q.maj7s11]];
    let padT = c.currentTime + 1, padI = 0;
    return (until) => {
      for (const v of voices) {
        while (v.next < until) {
          I.piano(c, panner(c, rv, rand(-0.6, 0.6)), mtof(v.m), v.next, 3.5, rand(0.18, 0.32));
          v.next += v.period;
        }
      }
      while (padT < until) {
        const [r, q] = pads[padI++ % pads.length];
        I.pad(c, rv, voice(chord(r, q), 48, 67).map(mtof), padT, 22, 0.012, 700, 8, 10);
        padT += 30;
      }
    };
  };

  // 3 · Piano lento en 3/4: bajo y acorde alternos de séptima mayor, melodía modal pausada
  STYLES.gymno = (c, out) => {
    const rv = reverb(c, out, 3.2, 0.38, 5000);
    const A = [[43, Q.maj7], [38, Q.maj7]];                     // alternancia sobre dos acordes
    const B = [[40, Q.m7], [47, Q.m7], [45, Q.sus], [38, Q.add9]]; // sección contrastante
    const scale = [62, 64, 66, 67, 69, 71, 73, 74, 76, 78];       // re mayor (color lidio sobre sol)
    let mel = 5;
    return bars(c, 70, 3, (i, t, b) => {
      const sec = Math.floor(i / 16) % 2 === 0 ? A : B;
      const [root, q] = sec[i % sec.length];
      I.piano(c, rv, mtof(root), t, b * 0.95, 0.42);
      voice(chord(root, q), 55, 69).forEach((m) => I.piano(c, rv, mtof(m), t + b, b * 1.9, 0.26));
      const phrasePos = i % 8;
      if (i >= 4 && phrasePos < 7 && chance(0.8)) {
        mel = Math.max(0, Math.min(scale.length - 1, mel + pick([-1, -1, -2, 1, 1, 0, 2])));
        if (phrasePos === 6) mel = Math.max(0, mel - 1);
        const long = chance(0.55);
        I.piano(c, rv, mtof(scale[mel] + 12), t + (long ? 0 : b), long ? b * 2.9 : b * 1.9, 0.36);
        if (!long && chance(0.4)) {
          const m2 = scale[Math.max(0, mel - 1)] + 12;
          I.piano(c, rv, mtof(m2), t + b * 2, b * 0.95, 0.3);
        }
      }
    });
  };

  // Utilidad jazzística: bajo caminante sobre un acorde hacia el siguiente
  function walk(c, dest, root, q, nextRoot, t, b, beats = 4, vel = 0.6) {
    const ch = chord(root, q);
    const notes = [root, pick([ch[1], ch[2]]), ch[2], nextRoot + pick([-1, 1, -2])];
    for (let k = 0; k < beats; k++) {
      let m = notes[k % 4]; while (m > 50) m -= 12; while (m < 33) m += 12;
      I.bass(c, dest, mtof(m), t + k * b, b * 0.95, vel * rand(0.85, 1));
    }
  }
  const swing = (b, eighth) => (eighth % 2 === 0 ? 0 : b * 0.66) + Math.floor(eighth / 2) * b;

  // 4 · Jazz suave: II-V-I, piano eléctrico, bajo caminante, escobillas y ride en swing, vibráfono
  STYLES.smooth = (c, out) => {
    const rv = reverb(c, out, 2.2, 0.28, 6000);
    const prog = [[53, Q.maj9], [52, Q.m7], [45, Q.dom9], [50, Q.m9], [43, Q.dom13], [48, Q.maj9], [45, Q.m7], [50, Q.m9], [43, Q.dom9]];
    const scale = [72, 74, 76, 77, 79, 81, 83, 84, 86];
    let line = 4;
    return bars(c, 84, 4, (i, t, b) => {
      const [root, q] = prog[i % prog.length], [next] = prog[(i + 1) % prog.length];
      const v = voice(chord(root, q), 57, 74);
      for (const [beat, len, vel] of pick([[[0, 1.5, 0.5], [2.66, 1, 0.38]], [[0.66, 1.2, 0.45], [2, 1.6, 0.45]], [[1, 2.5, 0.48]]])) {
        v.forEach((m) => I.epiano(c, rv, mtof(m), t + beat * b, len * b, vel));
      }
      walk(c, rv, root - 12, q, next - 12, t, b, 4, 0.55);
      for (let e = 0; e < 8; e++) if (e !== 1 && e !== 5) I.ride(c, rv, t + swing(b, e), e % 4 === 3 ? 0.28 : 0.4);
      I.brushSweep(c, out, t, b * 2, 0.35); I.brushSweep(c, out, t + b * 2, b * 2, 0.35);
      I.brushTap(c, rv, t + b, 0.3); I.brushTap(c, rv, t + b * 3, 0.3);
      if (i % 8 >= 4 && chance(0.7)) {
        for (let e = 0; e < 8; e++) {
          if (!chance(0.45)) continue;
          line = Math.max(0, Math.min(scale.length - 1, line + pick([-2, -1, 1, 1, 2])));
          I.vibes(c, panner(c, rv, 0.3), mtof(scale[line]), t + swing(b, e), b * 0.9, rand(0.3, 0.5));
        }
      }
    });
  };

  // 5 · Jazz noir: menor lento, trompeta con sordina, bajo, escobillas, vibráfono y crujido de vinilo
  STYLES.noir = (c, out) => {
    const rv = reverb(c, out, 3.5, 0.42, 4000);
    const prog = [[38, Q.m6], [46, Q.maj7s11], [43, Q.m6], [45, Q.b9], [38, Q.mMaj7], [41, Q.maj7], [40, Q.m7], [45, Q.b9]];
    const blues = [62, 65, 67, 68, 69, 72, 74, 77]; // re menor con quinta disminuida
    let li = 3, crackleT = c.currentTime + 0.2;
    const crackBus = gain(c, 0.5); crackBus.connect(out);
    const sched = bars(c, 58, 4, (i, t, b) => {
      const [root, q] = prog[i % prog.length];
      const v = voice(chord(root, q), 55, 72);
      v.forEach((m) => I.vibes(c, rv, mtof(m), t + (chance(0.5) ? 0 : b * 0.66), b * 3, 0.22));
      I.bass(c, rv, mtof(root - 12 + (root < 40 ? 12 : 0)), t, b * 1.9, 0.6);
      I.bass(c, rv, mtof(root - 12 + (root < 40 ? 12 : 0) + pick([7, 3, -2])), t + b * 2, b * 1.9, 0.5);
      for (let k = 0; k < 4; k++) I.brushSweep(c, out, t + k * b, b, 0.3);
      I.brushTap(c, rv, t + b, 0.25); I.brushTap(c, rv, t + b * 3, 0.25);
      I.ride(c, rv, t, 0.2);
      if (i % 4 < 3 && i >= 2 && chance(0.75)) {
        let tt = t + b * pick([0, 0.66, 1]);
        for (let n = 0; n < pick([2, 3, 4]); n++) {
          li = Math.max(0, Math.min(blues.length - 1, li + pick([-2, -1, 1, 2, -1])));
          const d = b * pick([0.66, 1, 1.5, 2]);
          if (tt + d > t + b * 4.2) break;
          I.mutedHorn(c, panner(c, rv, -0.2), mtof(blues[li]), tt, d * 0.95, rand(0.4, 0.65));
          tt += d;
        }
      }
    });
    return (until) => {
      sched(until);
      if (crackleT < until) { I.crackle(c, crackBus, crackleT, until, 5); crackleT = until; }
    };
  };

  // 6 · Jazz del futuro: ritmo quebrado, acordes extendidos en FM, sub-bajo sincopado
  STYLES.future = (c, out) => {
    const rv = reverb(c, out, 2.6, 0.3, 7000);
    const dly = echo(c, rv, 0.511, 0.35, 0.25, 3500);
    const prog = [[51, Q.maj9], [50, Q.m11], [48, Q.m11], [46, Q.maj9], [44, Q.maj7s11], [43, Q.m11], [41, Q.m9], [46, Q.sus]];
    const KICK = [0, 6, 10], SN = [4, 12], GHOST = [7, 15];
    return bars(c, 88, 4, (i, t, b) => {
      const s = b / 4, sw = (k) => t + k * s + (k % 2 ? s * 0.12 : 0);
      const [root, q] = prog[i % prog.length];
      const v = voice(chord(root, q), 58, 77);
      const comp = pick([[0, 3], [0, 6, 11], [2, 8], [0, 10]]);
      comp.forEach((k, j) => v.forEach((m) => I.epiano(c, rv, mtof(m), sw(k), s * (j === 0 ? 5 : 3), 0.42)));
      I.pad(c, rv, voice(chord(root, q), 60, 76).map(mtof), t, b * 4, 0.012, 2500, 0.8, 1);
      for (const k of KICK) I.kick(c, out, sw(k), 0.65);
      if (chance(0.4)) I.kick(c, out, sw(14), 0.4);
      for (const k of SN) I.snare(c, rv, sw(k), 0.45);
      for (const k of GHOST) if (chance(0.6)) I.rim(c, rv, sw(k), 0.2);
      for (let k = 0; k < 16; k++) I.hat(c, panner(c, out, 0.25), sw(k), k % 4 === 2 ? 0.32 : k % 2 ? 0.14 : 0.22, k === 14 && chance(0.3));
      const rm = root - 24 + (root - 24 < 28 ? 12 : 0);
      [[0, 5], [6, 3], [10, 4]].forEach(([k, len]) => I.sub(c, out, mtof(rm), sw(k), s * len, 0.7));
      if (i % 4 === 3) { // arpegio de campanas en eco
        v.slice().reverse().forEach((m, j) => I.vibes(c, dly, mtof(m + 12), sw(8 + j * 2), s * 2, 0.25));
      }
    });
  };

  // 7 · Ambient oscuro: drones graves desafinados, resonancias metálicas y golpes lejanos
  STYLES.dark = (c, out) => {
    const rv = reverb(c, out, 7, 0.65, 2500);
    let t = c.currentTime + 0.2, boomT = t + 6, metalT = t + 3, k = 0;
    const roots = [24, 24, 22, 25, 24, 20];
    return (until) => {
      while (t < until) {
        const r = roots[k++ % roots.length], dur = 24;
        I.pad(c, rv, [mtof(r), mtof(r + 12), mtof(r + pick([7, 6, 13]))], t, dur, 0.05, 420, 8, 9);
        I.pad(c, rv, [mtof(r + 24 + pick([1, 3, 6])), mtof(r + 31)], t + 6, dur - 6, 0.012, 1200, 9, 9);
        t += dur;
      }
      while (metalT < until) {
        const f = rand(300, 1800);
        for (const ratio of [1, 2.32, 3.87]) noiseHit(c, panner(c, rv, rand(-0.8, 0.8)), metalT, rand(5, 9), "bandpass", f * ratio, 90, 0.18 / ratio, rand(2, 4));
        metalT += rand(7, 15);
      }
      while (boomT < until) {
        noiseHit(c, rv, boomT, 4, "lowpass", 140, 0.7, 0.4, 0.05);
        I.kick(c, rv, boomT, 0.4);
        boomT += rand(20, 40);
      }
    };
  };

  const clampIdx = (i, n) => Math.max(0, Math.min(n - 1, i));

  // 8 · Fusión eléctrica (jazz-rock de 1970): ostinato de bajo eléctrico sobre un pedal modal,
  //     piano eléctrico con wah, batería densa a semicorcheas, toms y trompeta con eco de cinta
  STYLES.fusion = (c, out) => {
    const rv = reverb(c, out, 2.8, 0.3, 5000);
    const tape = echo(c, rv, 0.47, 0.5, 0.4, 2400);
    const wah = filt(c, "bandpass", 900, 3);
    const wahOut = gain(c, 2.4);
    wah.connect(wahOut); wahOut.connect(rv);
    const kit = filt(c, "lowpass", 9000); kit.connect(out);
    const hatP = I.hatBus(c, panner(c, kit, 0.3)), rideP = panner(c, kit, -0.35), tapeP = panner(c, tape, 0.15);
    const tomP = [panner(c, kit, 0.45), panner(c, kit, 0.15), panner(c, kit, -0.15), panner(c, kit, -0.45)];
    const pedals = [36, 36, 36, 36, 39, 39, 36, 36, 41, 41, 38, 38]; // do, mi♭, fa, re (por compás)
    const RIFFS = [
      [[0, 0, 3], [3, 0, 1], [6, 3, 2], [8, 5, 2], [11, 7, 2], [14, 10, 2]],
      [[0, 12, 2], [4, 10, 2], [7, 7, 2], [10, 5, 1], [12, 3, 2], [15, 2, 1]],
    ];
    const dorian = [60, 62, 63, 65, 67, 69, 70, 72, 74, 75];
    let li = 4;
    return bars(c, 96, 4, (i, t, b) => {
      const s = b / 4, root = pedals[i % pedals.length];
      // bajo: ostinato de dos compases
      for (const [k, iv, len] of RIFFS[i % 2]) I.bass(c, out, mtof(root + iv), t + k * s + rand(0, 0.01), s * len * 0.95, 0.72);
      // wah: un «gesto» por pulso
      for (let k = 0; k < 4; k++) {
        wah.frequency.setValueAtTime(rand(1700, 2400), t + k * b);
        wah.frequency.exponentialRampToValueAtTime(rand(450, 650), t + k * b + b * 0.9);
      }
      // piano eléctrico: acordes dorios sueltos
      const v = voice(chord(root + 12, pick([Q.m11, Q.m9, Q.sus])), 55, 72);
      for (const [k, len] of pick([[[0, 3], [6, 2]], [[3, 4], [10, 3]], [[2, 2], [7, 3], [14, 2]], [[0, 6]]])) {
        v.forEach((m) => I.epiano(c, wah, mtof(m), t + k * s, s * len, rand(0.35, 0.55)));
      }
      // batería: dos «baterías» superpuestas (charles y ride), bombo sincopado, caja con notas fantasma
      for (let k = 0; k < 16; k++) {
        I.hatOn(c, hatP, t + k * s + rand(0, 0.006), k % 4 === 2 ? 0.34 : k % 2 ? 0.12 : 0.22, k === 14 && chance(0.25));
        if (k % 8 === 0) I.ride(c, rideP, t + k * s, 0.22);
        if (k !== 4 && k !== 12 && chance(0.3)) I.snare(c, kit, t + k * s, 0.09);
      }
      for (const k of [0, 7, 10]) I.kick(c, kit, t + k * s, 0.6);
      if (chance(0.5)) I.kick(c, kit, t + 14 * s, 0.4);
      I.snare(c, kit, t + 4 * s, 0.4); I.snare(c, kit, t + 12 * s, 0.45);
      if (i % 4 === 3) [[12, 190], [13, 160], [14, 130], [15, 100]].forEach(([k, f], j) => I.tom(c, tomP[j], t + k * s, f, 0.45));
      // trompeta: frases espaciadas, notas largas con caídas, en eco de cinta
      if (i % 2 === 1 && chance(0.65)) {
        let tt = t + s * pick([0, 2, 4]);
        for (let n = 0, N = pick([2, 3, 4, 5]); n < N; n++) {
          li = clampIdx(li + pick([-2, -1, 1, 2, 3, -3]), dorian.length);
          const d = s * pick([2, 3, 4, 6, 8]);
          if (tt + d > t + b * 8) break;
          I.trumpet(c, tapeP, mtof(dorian[li] + (root - 36)), tt, d * 0.9, rand(0.4, 0.7), chance(0.3));
          tt += d + s * pick([0, 1, 2]);
        }
      }
    });
  };

  // 9 · Meditación con tambor: tanpura (quinta, octava, octava, tónica), tambor de marco lento
  //     y címbalos tibetanos ocasionales
  STYLES.drum = (c, out) => {
    const rv = reverb(c, out, 4, 0.4, 3500);
    const PATTERNS = [
      [[0, 1], [3, 0], [4, 1], [6, 0]],
      [[0, 1], [2, 0], [3, 0], [4, 1], [5, 1], [6, 0]],
      [[0, 1], [4, 1], [6, 0], [7, 0]],
    ];
    let pat = PATTERNS[0], tingT = c.currentTime + rand(20, 35);
    const tpL = panner(c, rv, -0.3), tpR = panner(c, rv, 0.3), tgL = panner(c, rv, -0.4), tgR = panner(c, rv, 0.4);
    const sched = bars(c, 60, 4, (i, t, b) => {
      const e = b / 2;
      // tanpura: un ciclo por compás
      [[45, 0], [50, 1], [50, 2], [38, 3]].forEach(([m, k]) => I.tanpura(c, k % 2 ? tpR : tpL, mtof(m), t + k * b, 5, 0.42));
      if (i % 8 === 0) I.pad(c, rv, [mtof(38), mtof(45)], t, b * 32, 0.02, 400, 6, 6);
      if (i % 4 === 0) pat = pick(PATTERNS);
      if (i >= 2) {
        for (const [k, open] of pat) I.frameDrum(c, rv, t + k * e + rand(-0.008, 0.008), !!open, open ? rand(0.5, 0.65) : rand(0.3, 0.45));
        if (i % 8 === 7) for (let k = 0; k < 6; k++) I.frameDrum(c, rv, t + b * 3 + k * e / 3, false, 0.15 + k * 0.05);
      }
    });
    return (until) => {
      sched(until);
      while (tingT < until) { // dos címbalos ligeramente desafinados: batido lento
        for (const f of [2380, 2391]) I.bell(c, f > 2385 ? tgR : tgL, f, tingT, 0.22, 6);
        tingT += rand(35, 60);
      }
    };
  };

  // 10 · Sintetizador cinematográfico (años 80): metales analógicos lentos, gran sala,
  //      melodía con portamento y destellos de campanas
  STYLES.synth = (c, out) => {
    const rv = reverb(c, out, 6.5, 0.55, 5000);
    const dly = echo(c, rv, 0.83, 0.35, 0.25, 3000);
    const prog = [[38, Q.madd9], [46, Q.maj7], [41, Q.add9], [45, Q.sus], [38, Q.m7], [43, Q.m9], [46, Q.maj7s11], [45, Q.sus]];
    const scale = [62, 64, 65, 67, 69, 70, 72, 74, 76, 77];
    return bars(c, 54, 4, (i, t, b) => {
      const [root, q] = prog[i % prog.length], dur = b * 4;
      I.brass(c, rv, voice(chord(root, q), 50, 70).map(mtof), t, dur * 0.98, 0.026, 2200, 0.9);
      I.pad(c, rv, [mtof(root - 12), mtof(root - 5)], t, dur, 0.03, 500, 1.5, 2);
      if (i % 2 === 0 && i >= 2 && chance(0.85)) {
        let idx = Math.floor(rand(2, 7));
        const notes = [];
        for (let n = 0, left = dur * 1.8; left > 0.5 && n < 5; n++) {
          idx = clampIdx(idx + pick([-2, -1, 1, 2, 0]), scale.length);
          const d = pick([b * 2, b * 1.5, b * 3, b]);
          notes.push([scale[idx], Math.min(d, left)]);
          left -= d;
        }
        I.synthLead(c, panner(c, dly, rand(-0.2, 0.2)), notes, t + b * pick([0, 0.5, 1]), 0.035, 2600);
      }
      if (chance(0.5)) for (let k = 0, N = pick([2, 3, 4]); k < N; k++) {
        I.bell(c, panner(c, dly, rand(-0.7, 0.7)), mtof(pick(scale) + 12), t + b * rand(0, 3.5), rand(0.12, 0.25), 3.5);
      }
      if (i % 8 === 0) I.tom(c, rv, t, 55, 0.5);
    });
  };

  // 11 · Ambient house: bombo suave a negras, charles a contratiempo, acordes de novena
  //      filtrados, bajo sincopado y colchones amplios
  STYLES.house = (c, out) => {
    const rv = reverb(c, out, 3, 0.35, 6000);
    const dly = echo(c, rv, 0.402, 0.4, 0.3, 3000);
    const kbus = filt(c, "lowpass", 1400); kbus.connect(out);
    const ohP = I.hatBus(c, panner(c, out, 0.2)), chP = I.hatBus(c, panner(c, out, -0.25)), pnP = panner(c, dly, 0.3);
    const prog = [[45, Q.m9], [41, Q.maj9], [43, Q.add9], [40, Q.m11]];
    const BASS = [[[0, 0, 3], [6, 0, 2], [10, 7, 2], [14, 12, 1]], [[2, 0, 2], [6, 0, 2], [11, 10, 2], [14, 7, 2]]];
    return bars(c, 112, 4, (i, t, b) => {
      const s = b / 4, [root, q] = prog[Math.floor(i / 2) % prog.length];
      const intro = i < 4;
      for (let k = 0; k < 4; k++) {
        if (!intro) I.kick(c, kbus, t + k * b, 0.5);
        I.hatOn(c, ohP, t + k * b + b / 2, 0.26, true);
      }
      if (!intro) { I.snare(c, rv, t + b, 0.2); I.snare(c, rv, t + 3 * b, 0.2); }
      for (let k = 1; k < 16; k += 2) I.hatOn(c, chP, t + k * s, 0.07);
      const rm = root - 12;
      if (!intro) for (const [k, iv, len] of BASS[i % 2]) I.sub(c, out, mtof(rm + iv), t + k * s, s * len, 0.6);
      if (i % 2 === 0) I.pad(c, rv, voice(chord(root, q), 55, 74).map(mtof), t, b * 8, 0.016, 1800, 1.5, 2);
      const v = voice(chord(root, q), 60, 76);
      for (const k of pick([[3, 10], [6, 14], [3, 6, 11]])) v.forEach((m) => I.epiano(c, dly, mtof(m), t + k * s, s * 1.5, 0.3));
      if (i % 8 >= 4 && chance(0.6)) for (let k = 0; k < 4; k++) I.piano(c, pnP, mtof(pick(v) + 12), t + k * b + s * 2, b, 0.25);
    });
  };

  // 12 · Secuencias de Berlín (electrónica de los 70): ostinato de semicorcheas en sintetizador
  //      analógico con filtro que barre lentamente, eco de corchea con puntillo, coro de cinta
  STYLES.berlin = (c, out) => {
    const rv = reverb(c, out, 5, 0.45, 4500);
    const dly = echo(c, rv, 0.375, 0.45, 0.35, 2800);
    const SEQS = [
      [0, 7, 12, 10, 7, 12, 15, 12, 0, 7, 12, 10, 7, 3, 5, 7],
      [0, 3, 7, 12, 3, 7, 10, 15, 0, 3, 7, 12, 10, 7, 3, 7],
      [0, 12, 7, 12, 3, 12, 7, 12, 0, 12, 7, 12, 5, 12, 10, 12],
    ];
    const roots = [45, 45, 41, 43, 45, 45, 40, 43];
    const scale = [69, 71, 72, 74, 76, 77, 79, 81];
    const sL = panner(c, dly, -0.35), sR = panner(c, dly, 0.35), s2 = panner(c, dly, 0.6), ldP = panner(c, rv, -0.3);
    return bars(c, 120, 4, (i, t, b) => {
      const s = b / 4, root = roots[Math.floor(i / 4) % roots.length];
      const pat = SEQS[Math.floor(i / 16) % SEQS.length];
      const cut = 450 + 1500 * (0.5 + 0.5 * Math.sin(i / 5));
      for (let k = 0; k < 16; k++) I.seq(c, k % 2 ? sR : sL, mtof(root + pat[k]), t + k * s, s * 0.9, cut, k % 4 === 0 ? 0.6 : 0.45);
      if (i % 32 >= 8) for (let k = 0; k < 16; k += 2) I.seq(c, s2, mtof(root + 12 + pat[(k + 4) % 16]), t + k * s + s, s * 0.8, cut * 1.4, 0.22);
      if (i % 4 === 0) {
        I.choir(c, rv, voice(chord(root, Q.madd9), 52, 72).map(mtof), t, b * 16, 0.028, 3);
        I.pad(c, rv, [mtof(root - 12)], t, b * 16, 0.035, 300, 2, 2);
      }
      if (i % 8 === 4 && chance(0.7)) {
        let idx = Math.floor(rand(1, 6));
        const notes = [];
        for (let n = 0; n < 4; n++) { idx = clampIdx(idx + pick([-2, -1, 1, 2]), scale.length); notes.push([scale[idx], b * pick([2, 3, 4])]); }
        I.synthLead(c, ldP, notes, t + b, 0.03, 1500);
      }
    });
  };

  // 13 · Ambient dub (años 90): bajo profundo y melódico, «one drop», acordes a contratiempo
  //      en un eco largo, colchones espaciales y destellos de sonar
  STYLES.dub = (c, out) => {
    const rv = reverb(c, out, 3.5, 0.4, 4000);
    const dub = echo(c, rv, 0.608, 0.6, 0.45, 1800);
    const prog = [[43, Q.m7], [41, Q.maj7], [43, Q.m7], [38, Q.m7]];
    const LINES = [
      [[0, 0, 1.5], [1.75, 7, 0.5], [2.5, 10, 0.5], [3, 12, 0.75]],
      [[0, 0, 1], [1.5, 3, 0.5], [2, 5, 1], [3.25, 7, 0.5]],
      [[0.5, 0, 1], [1.75, -2, 0.5], [2.5, 0, 1.25]],
    ];
    const hP = I.hatBus(c, panner(c, out, 0.3));
    return bars(c, 74, 4, (i, t, b) => {
      const [root, q] = prog[Math.floor(i / 2) % prog.length];
      I.kick(c, out, t + 2 * b, 0.7);
      I.rim(c, dub, t + 2 * b, 0.45);
      for (let e = 0; e < 8; e++) if (e !== 0) I.hatOn(c, hP, t + swing(b, e), e % 2 ? 0.12 : 0.18);
      for (const k of [1, 3]) voice(chord(root, q), 60, 72).forEach((m) => I.epiano(c, dub, mtof(m), t + k * b, b * 0.25, 0.32));
      for (const [pos, iv, len] of pick(LINES)) I.sub(c, out, mtof(root - 12 + iv), t + pos * b, len * b, 0.75);
      if (i % 4 === 0) I.pad(c, rv, voice(chord(root, Q.add9), 55, 72).map(mtof), t, b * 16, 0.012, 900, 4, 4);
      if (chance(0.3)) I.bell(c, dub, mtof(pick([79, 84, 86, 91])), t + b * pick([0.5, 1.5, 2.5, 3.5]), 0.18, 1.5);
      if (i % 8 === 7) noiseHit(c, dub, t, b * 4, "bandpass", rand(600, 2000), 6, 0.06, b * 3);
    });
  };

  // 14 · Jardín zen: arroyo con burbujas, shishi-odoshi, koto pentatónico, flauta de bambú
  //      y un pájaro lejano
  STYLES.garden = (c, out, own) => {
    const rv = reverb(c, out, 3.5, 0.35, 5000);
    const src = own(loopNoise(c));
    const bp1 = filt(c, "bandpass", 900, 0.8), bp2 = filt(c, "bandpass", 2600, 1.2);
    const g1 = gain(c, 0.1), g2 = gain(c, 0.05);
    src.connect(bp1); bp1.connect(g1); g1.connect(out);
    src.connect(bp2); bp2.connect(g2); g2.connect(out);
    const now = c.currentTime;
    let tw = now + 0.1, tb = now + 0.2, tk = now + rand(3, 8), ts = now + rand(10, 20), tf = now + rand(20, 35), tbird = now + rand(8, 20);
    const scale = [62, 64, 65, 69, 70, 74, 76, 77, 81]; // re, mi, fa, la, si♭ (escala in)
    const bubP = [panner(c, out, -0.4), panner(c, out, 0), panner(c, out, 0.4)];
    const kotoP = panner(c, rv, -0.25), fluteP = panner(c, rv, 0.25);
    return (until) => {
      while (tw < until) {
        const d = rand(1.5, 4);
        bp1.frequency.linearRampToValueAtTime(rand(600, 1300), tw + d);
        g1.gain.linearRampToValueAtTime(rand(0.07, 0.13), tw + d);
        g2.gain.linearRampToValueAtTime(rand(0.03, 0.06), tw + d);
        tw += d;
      }
      while (tb < until) { I.bubble(c, pick(bubP), tb, rand(400, 1400), rand(0.2, 0.5)); tb += rand(0.08, 0.4); }
      while (ts < until) {
        I.bambooHit(c, rv, rand(380, 460), ts, 0.9, 0.35);
        I.bambooHit(c, rv, rand(390, 470), ts + rand(0.25, 0.4), 0.35, 0.25);
        ts += rand(25, 50);
      }
      while (tk < until) {
        let tt = tk, idx = Math.floor(rand(0, scale.length));
        for (let n = 0, N = pick([1, 2, 3, 4]); n < N; n++) {
          idx = clampIdx(idx + pick([-2, -1, 1, 2]), scale.length);
          I.koto(c, kotoP, mtof(scale[idx]), tt, rand(0.3, 0.55), chance(0.25));
          tt += pick([0.4, 0.6, 0.9, 1.3]);
        }
        tk += rand(7, 16);
      }
      while (tf < until) {
        I.flute(c, fluteP, mtof(pick([62, 65, 69, 70, 74])), tf, rand(3, 5.5), 0.45);
        tf += rand(25, 45);
      }
      while (tbird < until) {
        const f = rand(1800, 2600), p = rand(-0.8, 0.8);
        I.chirp(c, panner(c, rv, p), tbird, f * 0.8, f * 1.05, 0.9, 0.25);
        for (let k = 0; k < 4; k++) I.chirp(c, panner(c, rv, p), tbird + 1 + k * 0.12, f * 1.3, f * 1.1, 0.1, 0.2);
        tbird += rand(15, 35);
      }
    };
  };

  // 15 · Bambú: viento entre las hojas y carillón de cañas que suena con las ráfagas
  STYLES.bamboo = (c, out, own) => {
    const rv = reverb(c, out, 2.5, 0.3, 6000);
    const src = own(loopNoise(c));
    const hp = filt(c, "highpass", 1200), bp = filt(c, "bandpass", 3500, 0.7), leaves = gain(c, 0.05);
    src.connect(hp); hp.connect(bp); bp.connect(leaves); leaves.connect(out);
    const low = filt(c, "lowpass", 400), lowG = gain(c, 0.06);
    src.connect(low); low.connect(lowG); lowG.connect(out);
    const tubes = [392, 440, 523, 587, 659].map((f) => f * rand(0.98, 1.02));
    const tubeP = [panner(c, rv, -0.5), panner(c, rv, -0.15), panner(c, rv, 0.15), panner(c, rv, 0.5)];
    const now = c.currentTime;
    let tw = now + 0.1, tcreak = now + rand(10, 25);
    return (until) => {
      while (tw < until) {
        const d = rand(2, 6), gust = rand(0.2, 1);
        leaves.gain.linearRampToValueAtTime(0.03 + gust * 0.09, tw + d);
        bp.frequency.linearRampToValueAtTime(2500 + gust * 2500, tw + d);
        lowG.gain.linearRampToValueAtTime(0.03 + gust * 0.06, tw + d);
        if (gust > 0.45) {
          let tt = tw + rand(0.2, d * 0.6);
          for (let k = 0, N = Math.floor(3 + gust * 8); k < N; k++) {
            I.bambooHit(c, pick(tubeP), pick(tubes), tt, rand(0.25, 0.6) * gust, rand(0.18, 0.35));
            tt += rand(0.05, 0.35);
          }
        }
        tw += d;
      }
      while (tcreak < until) {
        I.creak(c, panner(c, rv, rand(-0.5, 0.5)), tcreak, rand(0.6, 1.4), 0.35);
        tcreak += rand(15, 35);
      }
    };
  };

  // 16 · Barrio tranquilo: rumor lejano del tráfico, brisa, gorriones, un mirlo, coches que pasan,
  //      una campana lejana y algún timbre de bicicleta
  STYLES.city = (c, out, own) => {
    const rv = reverb(c, out, 2.2, 0.25, 4000);
    const far = filt(c, "lowpass", 1800); far.connect(rv);
    const src = own(loopNoise(c));
    const lp1 = filt(c, "lowpass", 220, 0.7), lp2 = filt(c, "lowpass", 300, 0.7), hum = gain(c, 0.35);
    src.connect(lp1); lp1.connect(lp2); lp2.connect(hum); hum.connect(out);
    const hp = filt(c, "highpass", 2000), breeze = gain(c, 0.012);
    src.connect(hp); hp.connect(breeze); breeze.connect(out);
    const now = c.currentTime;
    let th = now + 0.1, tcar = now + rand(6, 18), tbird = now + rand(2, 6), tsong = now + rand(10, 30), tbell = now + rand(60, 150), tbike = now + rand(90, 200);
    return (until) => {
      while (th < until) {
        const d = rand(3, 8);
        hum.gain.linearRampToValueAtTime(rand(0.25, 0.45), th + d);
        breeze.gain.linearRampToValueAtTime(rand(0.005, 0.02), th + d);
        th += d;
      }
      while (tcar < until) {
        const d = rand(5, 9), dir = chance(0.5) ? 1 : -1;
        swell(c, rv, tcar, d, { f0: rand(700, 1000), f1: rand(280, 380), Q: 0.8, peak: rand(0.08, 0.16), pan0: -0.8 * dir, pan1: 0.8 * dir });
        tcar += rand(18, 60);
      }
      while (tbird < until) {
        let tt = tbird;
        const f = rand(3500, 5500), p = rand(-0.9, 0.9);
        for (let k = 0, N = pick([2, 3, 4, 6]); k < N; k++) {
          I.chirp(c, panner(c, rv, p), tt, f * rand(1, 1.2), f * rand(0.7, 0.9), rand(0.04, 0.09), rand(0.2, 0.4));
          tt += rand(0.08, 0.25);
        }
        tbird += rand(3, 12);
      }
      while (tsong < until) {
        let tt = tsong;
        const p = rand(-0.6, 0.6);
        for (let k = 0, N = pick([3, 4, 5, 6]); k < N; k++) {
          const f = rand(1500, 3000);
          I.chirp(c, panner(c, rv, p), tt, f, f * rand(0.85, 1.25), rand(0.15, 0.4), rand(0.25, 0.4));
          tt += rand(0.18, 0.4);
        }
        tsong += rand(15, 40);
      }
      while (tbell < until) {
        const f = rand(300, 360);
        for (let k = 0, N = pick([1, 2, 3]); k < N; k++) I.churchBell(c, far, f, tbell + k * 2.6, 0.25);
        tbell += rand(120, 300);
      }
      while (tbike < until) {
        const f = rand(2600, 3200), p = rand(-0.5, 0.5);
        for (const dt of [0, 0.18]) I.bell(c, panner(c, rv, p), f, tbike + dt, 0.12, 0.8);
        tbike += rand(150, 360);
      }
    };
  };

  // Clave → [etiqueta, ajuste de nivel]
  const META = {
    cosmic: ["Cósmico setentero (rock espacial)", 0.9],
    loops: ["Bucles generativos (ambient de los 70)", 2.1],
    gymno: ["Piano lento (estilo impresionista francés)", 1.5],
    smooth: ["Jazz suave", 0.8],
    noir: ["Jazz noir", 1.0],
    future: ["Jazz del futuro", 0.54],
    dark: ["Ambient oscuro", 1.0],
    fusion: ["Fusión eléctrica (jazz-rock de 1970)", 0.6],
    drum: ["Meditación con tambor", 1.25],
    synth: ["Sintetizador cinematográfico (años 80)", 1.6],
    house: ["Ambient house", 0.69],
    berlin: ["Secuencias de Berlín (electrónica de los 70)", 2.0],
    dub: ["Ambient dub (años 90)", 0.54],
    garden: ["Jardín zen", 2.0],
    bamboo: ["Bambú (carillón y viento)", 1.6],
    city: ["Barrio tranquilo", 1.5],
  };

  return { STYLES, META, I, reverb, mtof };
})();
