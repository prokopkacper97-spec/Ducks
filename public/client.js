(() => {
  const socket = io();

  // ---------- Audio (generated in-browser, no files) ----------
  const muteToggle = document.getElementById('muteToggle');
  let audioCtx = null;
  let masterGain = null;
  let musicStarted = false;
  let muted = false;
  let rainGain = null;
  let windGain = null;

  function ensureAudio() {
    if (audioCtx) return;
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    masterGain = audioCtx.createGain();
    masterGain.gain.value = muted ? 0 : 0.35;
    masterGain.connect(audioCtx.destination);
  }

  function resumeAudio() {
    ensureAudio();
    if (audioCtx.state === 'suspended') audioCtx.resume();
    if (!musicStarted) { musicStarted = true; startMusic(); startAmbience(); }
  }

  ['pointerdown', 'keydown'].forEach((evt) => document.addEventListener(evt, resumeAudio, { once: true }));

  muteToggle.addEventListener('click', () => {
    muted = !muted;
    muteToggle.textContent = muted ? '🔇' : '🔊';
    resumeAudio();
    masterGain.gain.setTargetAtTime(muted ? 0 : 0.35, audioCtx.currentTime, 0.05);
  });

  function startMusic() {
    // low warm drone — like a distant hurdy-gurdy/bagpipe anchor under a meadow tune
    const droneGain = audioCtx.createGain();
    droneGain.gain.value = 0.05;
    const drone = audioCtx.createOscillator();
    drone.type = 'triangle';
    drone.frequency.value = 98.0; // G2
    drone.connect(droneGain);
    droneGain.connect(masterGain);
    drone.start();

    // soft, slowly shifting pad (woody triangle tone instead of bare sine)
    const padGain = audioCtx.createGain();
    padGain.gain.value = 0.2;
    const filter = audioCtx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 900;
    padGain.connect(filter);
    filter.connect(masterGain);

    [196.0, 246.94, 293.66].forEach((freq, i) => { // G3, B3, D4 — warm G major pastoral chord
      const osc = audioCtx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.value = freq;
      osc.detune.value = (i - 1) * 3;
      osc.connect(padGain);
      osc.start();
    });

    const lfo = audioCtx.createOscillator();
    lfo.frequency.value = 0.03;
    const lfoGain = audioCtx.createGain();
    lfoGain.gain.value = 220;
    lfo.connect(lfoGain);
    lfoGain.connect(filter.frequency);
    lfo.start();

    // gentle shepherd's-flute melody drifting in every so often
    const scale = [392.0, 440.0, 493.88, 587.33, 659.25, 698.46]; // G A B D E F# — G major pentatonic-ish
    function scheduleMelody() {
      setTimeout(playPhrase, 9000 + Math.random() * 10000);
    }
    function playPhrase() {
      if (!muted) {
        const noteCount = 3 + Math.floor(Math.random() * 3);
        let t = audioCtx.currentTime + 0.1;
        for (let i = 0; i < noteCount; i++) {
          const freq = scale[Math.floor(Math.random() * scale.length)];
          const osc = audioCtx.createOscillator();
          const g = audioCtx.createGain();
          osc.type = 'triangle';
          osc.frequency.value = freq;

          // light vibrato for a breathy flute/recorder feel
          const vibrato = audioCtx.createOscillator();
          vibrato.frequency.value = 5;
          const vibratoGain = audioCtx.createGain();
          vibratoGain.gain.value = 4;
          vibrato.connect(vibratoGain);
          vibratoGain.connect(osc.frequency);
          vibrato.start(t);
          vibrato.stop(t + 0.9);

          g.gain.setValueAtTime(0.0001, t);
          g.gain.linearRampToValueAtTime(0.08, t + 0.08);
          g.gain.exponentialRampToValueAtTime(0.0001, t + 0.8);
          osc.connect(g);
          g.connect(masterGain);
          osc.start(t);
          osc.stop(t + 0.85);
          t += 0.55 + Math.random() * 0.25;
        }
      }
      scheduleMelody();
    }
    scheduleMelody();
  }

  function makeNoiseBuffer(brown) {
    const size = audioCtx.sampleRate * 2;
    const buffer = audioCtx.createBuffer(1, size, audioCtx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < size; i++) {
      const white = Math.random() * 2 - 1;
      if (brown) { last = (last + 0.02 * white) / 1.02; data[i] = last * 3.5; }
      else data[i] = white;
    }
    return buffer;
  }

  function startAmbience() {
    // continuous soft water hum, always on at low volume
    const waterSrc = audioCtx.createBufferSource();
    waterSrc.buffer = makeNoiseBuffer(true);
    waterSrc.loop = true;
    const waterFilter = audioCtx.createBiquadFilter();
    waterFilter.type = 'lowpass';
    waterFilter.frequency.value = 500;
    const waterGain = audioCtx.createGain();
    waterGain.gain.value = 0.05;
    waterSrc.connect(waterFilter);
    waterFilter.connect(waterGain);
    waterGain.connect(masterGain);
    waterSrc.start();

    // rain layer — silent until weather turns rainy (see setWeather)
    const rainSrc = audioCtx.createBufferSource();
    rainSrc.buffer = makeNoiseBuffer(false);
    rainSrc.loop = true;
    const rainFilter = audioCtx.createBiquadFilter();
    rainFilter.type = 'highpass';
    rainFilter.frequency.value = 1500;
    rainGain = audioCtx.createGain();
    rainGain.gain.value = weather === 'rain' ? 0.05 : 0;
    rainSrc.connect(rainFilter);
    rainFilter.connect(rainGain);
    rainGain.connect(masterGain);
    rainSrc.start();

    // soft gusting wind — swells in during cloudy/rainy weather
    const windSrc = audioCtx.createBufferSource();
    windSrc.buffer = makeNoiseBuffer(false);
    windSrc.loop = true;
    const windFilter = audioCtx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 700;
    windFilter.Q.value = 0.7;
    const windLfo = audioCtx.createOscillator();
    windLfo.frequency.value = 0.08;
    const windLfoGain = audioCtx.createGain();
    windLfoGain.gain.value = 250;
    windLfo.connect(windLfoGain);
    windLfoGain.connect(windFilter.frequency);
    windLfo.start();
    windGain = audioCtx.createGain();
    windGain.gain.value = weather === 'sunny' ? 0.01 : 0.045;
    windSrc.connect(windFilter);
    windFilter.connect(windGain);
    windGain.connect(masterGain);
    windSrc.start();
  }

  function playChirp() {
    const now = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    osc.type = 'sine';
    const base = 1800 + Math.random() * 800;
    osc.frequency.setValueAtTime(base, now);
    osc.frequency.exponentialRampToValueAtTime(base * 1.4, now + 0.06);
    osc.frequency.exponentialRampToValueAtTime(base * 0.8, now + 0.12);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.05, now + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.15);
    osc.connect(g);
    g.connect(masterGain);
    osc.start(now);
    osc.stop(now + 0.16);
  }

  function quackSyllable(startTime, baseFreq, gainPeak) {
    const osc = audioCtx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(baseFreq, startTime);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.5, startTime + 0.1);

    // nasal "quack" formant — bandpass sweep gives it that buzzy honk instead of a plain beep
    const filter = audioCtx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = 4;
    filter.frequency.setValueAtTime(baseFreq * 2.4, startTime);
    filter.frequency.exponentialRampToValueAtTime(baseFreq * 1.1, startTime + 0.1);

    const g = audioCtx.createGain();
    g.gain.setValueAtTime(0.0001, startTime);
    g.gain.linearRampToValueAtTime(gainPeak, startTime + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.13);

    osc.connect(filter);
    filter.connect(g);
    g.connect(masterGain);
    osc.start(startTime);
    osc.stop(startTime + 0.15);
  }

  function playQuack() {
    resumeAudio();
    const now = audioCtx.currentTime;
    quackSyllable(now, 480, 0.55); // "quack"
    quackSyllable(now + 0.12, 410, 0.4); // "-quack" (softer, slightly lower echo syllable)
  }

  // ---------- Drawing UI ----------
  const overlay = document.getElementById('overlay');
  const openDrawer = document.getElementById('openDrawer');
  const cancelDraw = document.getElementById('cancelDraw');
  const releaseDuck = document.getElementById('releaseDuck');
  const clearCanvasBtn = document.getElementById('clearCanvas');
  const drawCanvas = document.getElementById('drawCanvas');
  const guideCanvas = document.getElementById('guideCanvas');
  const colorPicker = document.getElementById('colorPicker');
  const brushSize = document.getElementById('brushSize');
  const duckNameInput = document.getElementById('duckName');
  const duckCountEl = document.getElementById('duckCount');

  const dctx = drawCanvas.getContext('2d');
  const gctx = guideCanvas.getContext('2d');
  let drawing = false;
  let lastPoint = null;
  const undoBtn = document.getElementById('undoBtn');
  let undoStack = [];

  function pushUndo() {
    undoStack.push(dctx.getImageData(0, 0, drawCanvas.width, drawCanvas.height));
    if (undoStack.length > 25) undoStack.shift();
  }

  function undo() {
    if (!undoStack.length) return;
    dctx.putImageData(undoStack.pop(), 0, 0);
  }
  undoBtn.addEventListener('click', undo);

  // No-draw-required accessories — positioned & sized to match the fixed template's
  // anatomy (head circle centered at 158,95 r34; neck junction ~y128; body centered 115,165).
  const accessoryGroupDefs = [
    {
      label: 'Nakrycia głowy',
      items: [
        { emoji: '🎩', x: 159, y: 50, size: 46 },
        { emoji: '👑', x: 159, y: 52, size: 40 },
        { emoji: '🧢', x: 160, y: 55, size: 42 },
        { emoji: '👒', x: 160, y: 54, size: 48 },
        { emoji: '🎓', x: 159, y: 53, size: 42 },
        { emoji: '🪖', x: 159, y: 55, size: 42 },
      ],
    },
    {
      label: 'Okulary',
      items: [
        { emoji: '🕶️', x: 164, y: 89, size: 32 },
        { emoji: '👓', x: 164, y: 89, size: 28 },
        { emoji: '🥽', x: 163, y: 88, size: 32 },
      ],
    },
    {
      label: 'Szyja',
      items: [
        { emoji: '🎀', x: 140, y: 124, size: 24 },
        { emoji: '👔', x: 140, y: 128, size: 28 },
        { emoji: '🧣', x: 137, y: 130, size: 34 },
        { emoji: '📿', x: 137, y: 130, size: 32 },
        { emoji: '🏅', x: 137, y: 132, size: 28 },
      ],
    },
    {
      label: 'Tors',
      items: [
        { emoji: '🎽', x: 113, y: 175, size: 56 },
        { emoji: '🦺', x: 113, y: 175, size: 54 },
      ],
    },
  ];
  const accessoryGroupsEl = document.getElementById('accessoryGroups');
  accessoryGroupDefs.forEach((group) => {
    const wrap = document.createElement('div');
    const label = document.createElement('div');
    label.className = 'accessory-group-label';
    label.textContent = group.label;
    wrap.appendChild(label);
    const row = document.createElement('div');
    row.className = 'accessory-row';
    group.items.forEach((acc) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'accessory-btn';
      btn.textContent = acc.emoji;
      btn.addEventListener('click', () => {
        pushUndo();
        dctx.save();
        dctx.font = `${acc.size}px sans-serif`;
        dctx.textAlign = 'center';
        dctx.textBaseline = 'middle';
        dctx.fillText(acc.emoji, acc.x, acc.y);
        dctx.restore();
      });
      row.appendChild(btn);
    });
    wrap.appendChild(row);
    accessoryGroupsEl.appendChild(wrap);
  });

  // Fixed rubber-duck base shape. Every duck shares this exact template — users
  // only add color/patterns on the transparent layer on top of it.
  function drawGuide() {
    gctx.clearRect(0, 0, guideCanvas.width, guideCanvas.height);
    gctx.save();
    gctx.lineJoin = 'round';
    gctx.lineCap = 'round';
    gctx.strokeStyle = '#3a2c14';

    // body
    gctx.beginPath();
    gctx.ellipse(115, 165, 68, 48, 0, 0, Math.PI * 2);
    gctx.fillStyle = '#fff3c4';
    gctx.fill();
    gctx.lineWidth = 4;
    gctx.stroke();

    // wing
    gctx.beginPath();
    gctx.ellipse(96, 170, 30, 20, -0.3, 0, Math.PI * 2);
    gctx.lineWidth = 3;
    gctx.stroke();

    // head
    gctx.beginPath();
    gctx.arc(158, 95, 34, 0, Math.PI * 2);
    gctx.fillStyle = '#fff3c4';
    gctx.fill();
    gctx.lineWidth = 4;
    gctx.stroke();

    // beak
    gctx.beginPath();
    gctx.moveTo(186, 88);
    gctx.quadraticCurveTo(218, 90, 214, 102);
    gctx.quadraticCurveTo(214, 110, 186, 104);
    gctx.closePath();
    gctx.fillStyle = '#ff9f1c';
    gctx.fill();
    gctx.lineWidth = 3;
    gctx.stroke();

    // eye
    gctx.beginPath();
    gctx.arc(168, 87, 4, 0, Math.PI * 2);
    gctx.fillStyle = '#241a0a';
    gctx.fill();

    gctx.restore();
  }
  drawGuide();

  function canvasPoint(e) {
    const rect = drawCanvas.getBoundingClientRect();
    const t = e.touches ? e.touches[0] : e;
    return {
      x: (t.clientX - rect.left) * (drawCanvas.width / rect.width),
      y: (t.clientY - rect.top) * (drawCanvas.height / rect.height),
    };
  }

  function startDraw(e) {
    drawing = true;
    pushUndo();
    lastPoint = canvasPoint(e);
    e.preventDefault();
  }

  function moveDraw(e) {
    if (!drawing) return;
    const p = canvasPoint(e);
    dctx.strokeStyle = colorPicker.value;
    dctx.lineWidth = brushSize.value;
    dctx.lineCap = 'round';
    dctx.lineJoin = 'round';
    dctx.beginPath();
    dctx.moveTo(lastPoint.x, lastPoint.y);
    dctx.lineTo(p.x, p.y);
    dctx.stroke();
    lastPoint = p;
    e.preventDefault();
  }

  function endDraw() { drawing = false; }

  drawCanvas.addEventListener('mousedown', startDraw);
  drawCanvas.addEventListener('mousemove', moveDraw);
  window.addEventListener('mouseup', endDraw);
  drawCanvas.addEventListener('touchstart', startDraw, { passive: false });
  drawCanvas.addEventListener('touchmove', moveDraw, { passive: false });
  drawCanvas.addEventListener('touchend', endDraw);

  function openDialog() {
    dctx.clearRect(0, 0, drawCanvas.width, drawCanvas.height);
    undoStack = [];
    duckNameInput.value = '';
    overlay.classList.remove('hidden');
  }
  function closeDialog() { overlay.classList.add('hidden'); }

  openDrawer.addEventListener('click', openDialog);
  cancelDraw.addEventListener('click', closeDialog);
  clearCanvasBtn.addEventListener('click', () => {
    pushUndo();
    dctx.clearRect(0, 0, drawCanvas.width, drawCanvas.height);
  });

  releaseDuck.addEventListener('click', () => {
    // Bake the fixed template and the user's own strokes into one image
    const composite = document.createElement('canvas');
    composite.width = drawCanvas.width;
    composite.height = drawCanvas.height;
    const cctx = composite.getContext('2d');
    cctx.drawImage(guideCanvas, 0, 0);
    cctx.drawImage(drawCanvas, 0, 0);

    // Trim to the drawn content, then downscale for network/storage efficiency
    const trimmed = trimCanvas(composite);
    const out = document.createElement('canvas');
    const maxDim = 90;
    const scale = Math.min(1, maxDim / Math.max(trimmed.width, trimmed.height));
    out.width = Math.max(1, Math.round(trimmed.width * scale));
    out.height = Math.max(1, Math.round(trimmed.height * scale));
    out.getContext('2d').drawImage(trimmed, 0, 0, out.width, out.height);

    const image = out.toDataURL('image/png');
    const name = duckNameInput.value.trim() || 'Kaczka';
    socket.emit('newDuck', { image, name });
    closeDialog();
  });

  function trimCanvas(source) {
    const w = source.width, h = source.height;
    const ctx = source.getContext('2d');
    const data = ctx.getImageData(0, 0, w, h).data;
    let minX = w, minY = h, maxX = -1, maxY = -1;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const alpha = data[(y * w + x) * 4 + 3];
        if (alpha > 10) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }
    if (maxX < 0) return source; // shouldn't happen, guarded above
    const pad = 4;
    minX = Math.max(0, minX - pad);
    minY = Math.max(0, minY - pad);
    maxX = Math.min(w - 1, maxX + pad);
    maxY = Math.min(h - 1, maxY + pad);
    const tw = maxX - minX + 1, th = maxY - minY + 1;
    const out = document.createElement('canvas');
    out.width = tw; out.height = th;
    out.getContext('2d').drawImage(source, minX, minY, tw, th, 0, 0, tw, th);
    return out;
  }

  // ---------- Lake simulation ----------
  const lake = document.getElementById('lake');
  const lctx = lake.getContext('2d');
  let W = 0, H = 0;
  let lilyPads = [];
  let reeds = [];
  let clouds = [];

  // ---------- Weather & random lake events ----------
  const weatherPalette = {
    sunny: { top: '#7ec8e3', mid: '#3f9fc9', bottom: '#0f5d84', dim: 0, cloudColor: '#ffffff', cloudAlpha: 0.75 },
    cloudy: { top: '#7c93a3', mid: '#4a6d85', bottom: '#173f54', dim: 0.18, cloudColor: '#c7ccd1', cloudAlpha: 0.85 },
    rain: { top: '#546776', mid: '#324e5f', bottom: '#0b2836', dim: 0.4, cloudColor: '#8b9096', cloudAlpha: 0.9 },
  };
  let weather = 'sunny';
  let prevWeather = 'sunny';
  let weatherBlendStart = 0;
  const WEATHER_BLEND_MS = 4000;
  let raindrops = [];
  let events = []; // fish jumps, butterflies, bird flocks
  let fisherman = null;
  let rainbowUntil = 0;

  function hexToRgb(hex) {
    const v = parseInt(hex.slice(1), 16);
    return { r: (v >> 16) & 255, g: (v >> 8) & 255, b: v & 255 };
  }
  function lerpColor(a, b, t) {
    const pa = hexToRgb(a), pb = hexToRgb(b);
    return `rgb(${Math.round(pa.r + (pb.r - pa.r) * t)},${Math.round(pa.g + (pb.g - pa.g) * t)},${Math.round(pa.b + (pb.b - pa.b) * t)})`;
  }

  function setWeather(next) {
    if (next === weather) return;
    if (weather === 'rain' && next === 'sunny') rainbowUntil = performance.now() + 16000;
    prevWeather = weather;
    weather = next;
    weatherBlendStart = performance.now();
    if (weather === 'rain') generateRaindrops();
    if (audioCtx && rainGain) rainGain.gain.setTargetAtTime(weather === 'rain' ? 0.05 : 0, audioCtx.currentTime, 2);
    if (audioCtx && windGain) windGain.gain.setTargetAtTime(weather === 'sunny' ? 0.01 : 0.045, audioCtx.currentTime, 2);
  }

  function generateRaindrops() {
    const count = Math.round((W * H) / 9000);
    raindrops = Array.from({ length: count }, () => ({
      x: Math.random() * W,
      y: Math.random() * H,
      len: 10 + Math.random() * 10,
      speed: 400 + Math.random() * 200,
    }));
  }

  function scheduleWeather() {
    setTimeout(() => {
      const roll = Math.random();
      setWeather(roll < 0.5 ? 'sunny' : roll < 0.78 ? 'cloudy' : 'rain');
      scheduleWeather();
    }, 25000 + Math.random() * 35000);
  }

  function scheduleFishJump() {
    setTimeout(() => {
      events.push({
        type: 'fish',
        x: 60 + Math.random() * Math.max(1, W - 120),
        y: 60 + Math.random() * Math.max(1, H - 160),
        t: 0,
        duration: 0.7,
      });
      scheduleFishJump();
    }, 6000 + Math.random() * 14000);
  }

  function scheduleButterfly() {
    setTimeout(() => {
      if (weather === 'sunny') {
        const fromLeft = Math.random() < 0.5;
        events.push({
          type: 'butterfly',
          x: fromLeft ? -20 : W + 20,
          y: 40 + Math.random() * 150,
          vx: (fromLeft ? 1 : -1) * (20 + Math.random() * 15),
          phase: Math.random() * Math.PI * 2,
        });
      }
      scheduleButterfly();
    }, 15000 + Math.random() * 25000);
  }

  function scheduleChirp() {
    setTimeout(() => {
      if (weather !== 'rain' && !muted && audioCtx) playChirp();
      scheduleChirp();
    }, 5000 + Math.random() * 9000);
  }

  function scheduleBirdFlock() {
    setTimeout(() => {
      if (weather !== 'rain') {
        const fromLeft = Math.random() < 0.5;
        events.push({
          type: 'birds',
          x: fromLeft ? -40 : W + 40,
          y: 40 + Math.random() * 80,
          vx: (fromLeft ? 1 : -1) * (50 + Math.random() * 20),
          count: 4 + Math.floor(Math.random() * 4),
        });
      }
      scheduleBirdFlock();
    }, 20000 + Math.random() * 30000);
  }

  function scheduleFrog() {
    setTimeout(() => {
      if (lilyPads.length) {
        const pad = lilyPads[Math.floor(Math.random() * lilyPads.length)];
        events.push({ type: 'frog', x: pad.x, y: pad.y, t: 0, duration: 5 + Math.random() * 3 });
        playCroak();
      }
      scheduleFrog();
    }, 25000 + Math.random() * 35000);
  }

  function scheduleFisherman() {
    setTimeout(() => {
      if (!fisherman) {
        const side = Math.random() < 0.5 ? 'left' : 'right';
        fisherman = {
          side,
          x: side === 'left' ? 34 : W - 34,
          y: H - 50 - Math.random() * Math.min(140, H * 0.3),
          t: 0,
          duration: 20 + Math.random() * 12,
          bob: Math.random() * Math.PI * 2,
        };
      }
      scheduleFisherman();
    }, 70000 + Math.random() * 100000);
  }

  function playCroak() {
    if (!audioCtx || muted) return;
    const now = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(180, now);
    osc.frequency.exponentialRampToValueAtTime(90, now + 0.15);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.06, now + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.2);
    osc.connect(g);
    g.connect(masterGain);
    osc.start(now);
    osc.stop(now + 0.22);
  }

  function drawFisherman(dt) {
    if (!fisherman) return;
    fisherman.t += dt;
    if (fisherman.t > fisherman.duration) { fisherman = null; return; }
    const f = fisherman;
    const dir = f.side === 'left' ? 1 : -1;
    const bobberX = f.x + dir * 70;
    const bobberY = f.y + 60 + Math.sin(performance.now() * 0.002 + f.bob) * 3;

    lctx.save();
    lctx.translate(f.x, f.y);
    lctx.fillStyle = '#3a2c1e';
    lctx.beginPath(); lctx.ellipse(0, 4, 14, 18, 0, 0, Math.PI * 2); lctx.fill(); // body
    lctx.beginPath(); lctx.arc(0, -20, 9, 0, Math.PI * 2); lctx.fill(); // head
    lctx.fillStyle = '#8a2b2b';
    lctx.beginPath(); lctx.ellipse(0, -26, 11, 6, 0, Math.PI, Math.PI * 2); lctx.fill(); // hat
    lctx.strokeStyle = '#5c4326';
    lctx.lineWidth = 2;
    lctx.beginPath();
    lctx.moveTo(dir * 8, -8);
    lctx.lineTo(dir * 50, -30);
    lctx.stroke();
    lctx.restore();

    lctx.save();
    lctx.strokeStyle = 'rgba(255,255,255,0.5)';
    lctx.beginPath();
    lctx.moveTo(f.x + dir * 50, f.y - 30);
    lctx.lineTo(bobberX, bobberY);
    lctx.stroke();
    lctx.fillStyle = '#e63946';
    lctx.beginPath();
    lctx.arc(bobberX, bobberY, 4, 0, Math.PI * 2);
    lctx.fill();
    lctx.restore();
  }

  function drawRainbow() {
    const remain = rainbowUntil - performance.now();
    if (remain <= 0) return;
    const total = 16000;
    const elapsed = total - remain;
    let alpha = 1;
    if (elapsed < 1000) alpha = elapsed / 1000;
    else if (remain < 1500) alpha = remain / 1500;

    const cx = W * 0.5, cy = H * 0.62;
    const colors = ['#ff5252', '#ffb703', '#f9f871', '#4caf50', '#3aa0ff', '#7b5cff'];
    lctx.save();
    lctx.globalAlpha = Math.max(0, Math.min(0.55, alpha * 0.55));
    colors.forEach((c, i) => {
      lctx.strokeStyle = c;
      lctx.lineWidth = 6;
      lctx.beginPath();
      lctx.arc(cx, cy, 220 - i * 8, Math.PI, Math.PI * 2);
      lctx.stroke();
    });
    lctx.restore();
  }

  function drawRain(dt) {
    const elapsed = performance.now() - weatherBlendStart;
    let alpha = 0;
    if (weather === 'rain') alpha = Math.min(1, elapsed / WEATHER_BLEND_MS);
    else if (prevWeather === 'rain') alpha = Math.max(0, 1 - elapsed / WEATHER_BLEND_MS);
    if (alpha <= 0) return;

    lctx.save();
    lctx.strokeStyle = `rgba(210,230,255,${0.35 * alpha})`;
    lctx.lineWidth = 1.5;
    for (const d of raindrops) {
      d.y += d.speed * dt;
      if (d.y > H) { d.y = -20; d.x = Math.random() * W; }
      lctx.beginPath();
      lctx.moveTo(d.x, d.y);
      lctx.lineTo(d.x - 4, d.y + d.len);
      lctx.stroke();
    }
    lctx.restore();
  }

  function drawEvents(dt) {
    for (let i = events.length - 1; i >= 0; i--) {
      const e = events[i];
      if (e.type === 'fish') {
        e.t += dt;
        const p = e.t / e.duration;
        if (p >= 1) { events.splice(i, 1); continue; }
        const arcY = -Math.sin(p * Math.PI) * 40;
        lctx.save();
        lctx.translate(e.x, e.y + arcY);
        lctx.rotate(-p * 0.6 + 0.3);
        lctx.fillStyle = '#6fa8c9';
        lctx.beginPath();
        lctx.ellipse(0, 0, 14, 6, 0, 0, Math.PI * 2);
        lctx.fill();
        lctx.beginPath();
        lctx.moveTo(-12, 0); lctx.lineTo(-20, -6); lctx.lineTo(-20, 6); lctx.closePath();
        lctx.fill();
        lctx.restore();
        if (p < 0.08 || p > 0.92) {
          lctx.save();
          lctx.strokeStyle = 'rgba(255,255,255,0.5)';
          lctx.beginPath();
          lctx.ellipse(e.x, e.y, 10, 4, 0, 0, Math.PI * 2);
          lctx.stroke();
          lctx.restore();
        }
      } else if (e.type === 'butterfly') {
        e.x += e.vx * dt;
        e.phase += dt * 6;
        if (e.x < -30 || e.x > W + 30) { events.splice(i, 1); continue; }
        const y = e.y + Math.sin(e.phase) * 10;
        lctx.save();
        lctx.translate(e.x, y);
        const flap = Math.sin(e.phase * 2) * 0.6 + 0.6;
        lctx.fillStyle = '#f4a742';
        lctx.beginPath();
        lctx.ellipse(-4, 0, 5 * flap + 2, 6, 0.3, 0, Math.PI * 2);
        lctx.fill();
        lctx.beginPath();
        lctx.ellipse(4, 0, 5 * flap + 2, 6, -0.3, 0, Math.PI * 2);
        lctx.fill();
        lctx.restore();
      } else if (e.type === 'birds') {
        e.x += e.vx * dt;
        if (e.x < -60 || e.x > W + 60) { events.splice(i, 1); continue; }
        lctx.save();
        lctx.strokeStyle = 'rgba(40,40,55,0.6)';
        lctx.lineWidth = 2;
        lctx.lineCap = 'round';
        for (let b = 0; b < e.count; b++) {
          const offset = b * 16 * (e.vx > 0 ? -1 : 1);
          const yy = e.y + Math.abs(b - e.count / 2) * 7;
          const bx = e.x + offset;
          lctx.beginPath();
          lctx.moveTo(bx - 7, yy);
          lctx.lineTo(bx, yy - 5);
          lctx.lineTo(bx + 7, yy);
          lctx.stroke();
        }
        lctx.restore();
      } else if (e.type === 'frog') {
        e.t += dt;
        if (e.t > e.duration) { events.splice(i, 1); continue; }
        const squash = 1 + Math.sin(e.t * 6) * 0.05;
        lctx.save();
        lctx.translate(e.x, e.y - 6);
        lctx.scale(1, squash);
        lctx.fillStyle = '#4caf50';
        lctx.beginPath(); lctx.ellipse(0, 0, 10, 7, 0, 0, Math.PI * 2); lctx.fill();
        lctx.beginPath(); lctx.arc(-4, -5, 3, 0, Math.PI * 2); lctx.fill();
        lctx.beginPath(); lctx.arc(4, -5, 3, 0, Math.PI * 2); lctx.fill();
        lctx.fillStyle = '#1b1b1b';
        lctx.beginPath(); lctx.arc(-4, -5, 1.3, 0, Math.PI * 2); lctx.fill();
        lctx.beginPath(); lctx.arc(4, -5, 1.3, 0, Math.PI * 2); lctx.fill();
        lctx.restore();
      }
    }
  }

  function resize() {
    W = lake.width = window.innerWidth;
    H = lake.height = window.innerHeight;
    generateDecor();
    if (weather === 'rain') generateRaindrops();
  }

  function generateDecor() {
    const rand = mulberry32(42); // fixed seed so decor doesn't jump around on resize

    const padCount = Math.max(4, Math.round((W * H) / 140000));
    lilyPads = Array.from({ length: padCount }, () => ({
      x: rand() * W,
      y: rand() * H,
      r: 14 + rand() * 16,
      rot: rand() * Math.PI * 2,
      phase: rand() * Math.PI * 2,
    }));

    const reedCount = Math.max(6, Math.round(W / 140));
    reeds = Array.from({ length: reedCount }, () => {
      const edge = rand() < 0.5 ? 'bottom' : (rand() < 0.5 ? 'left' : 'right');
      let x, y;
      if (edge === 'bottom') { x = rand() * W; y = H + 6; }
      else if (edge === 'left') { x = -6; y = H * 0.5 + rand() * H * 0.5; }
      else { x = W + 6; y = H * 0.5 + rand() * H * 0.5; }
      return { x, y, h: 40 + rand() * 50, sway: rand() * Math.PI * 2, blades: 2 + Math.floor(rand() * 3) };
    });

    clouds = Array.from({ length: 4 }, () => ({
      x: rand() * W,
      y: 30 + rand() * 100,
      scale: 0.7 + rand() * 1,
      speed: 3 + rand() * 4,
    }));
  }

  function mulberry32(seed) {
    return function () {
      seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  window.addEventListener('resize', resize);
  resize();
  scheduleWeather();
  scheduleFishJump();
  scheduleButterfly();
  scheduleChirp();
  scheduleBirdFlock();
  scheduleFrog();
  scheduleFisherman();

  class Duck {
    constructor(data) {
      this.id = data.id;
      this.name = data.name || '';
      this.img = new Image();
      this.img.src = data.image;
      this.ready = false;
      this.img.onload = () => { this.ready = true; };

      this.x = Math.random() * W;
      this.y = Math.random() * H;
      this.angle = Math.random() * Math.PI * 2;
      this.baseSpeed = 16 + Math.random() * 12; // px/sec
      this.wander = Math.random() * Math.PI * 2;
      this.size = 46 + Math.random() * 18;
      this.bob = Math.random() * Math.PI * 2;
      this.quackTimer = 2 + Math.random() * 6;
      this.quackUntil = 0;
    }

    update(dt, neighbors) {
      // gentle random steering (random walk on heading)
      this.wander += (Math.random() - 0.5) * 1.6;
      let turn = Math.sin(this.wander) * 0.9 * dt;
      let speedMod = 1;

      // ---- light flocking: separation, alignment, cohesion with nearby ducks ----
      if (neighbors.length) {
        let sepX = 0, sepY = 0;
        let alignX = 0, alignY = 0;
        let cohX = 0, cohY = 0;
        let count = 0;

        for (const other of neighbors) {
          const dx = other.x - this.x, dy = other.y - this.y;
          const dist = Math.hypot(dx, dy) || 0.001;
          if (dist > 90) continue;
          count++;

          if (dist < 26) { sepX -= dx / dist; sepY -= dy / dist; }
          alignX += Math.cos(other.angle); alignY += Math.sin(other.angle);
          cohX += other.x; cohY += other.y;

          // close encounter: chance to quack at each other
          if (dist < 30 && performance.now() > this.quackUntil && Math.random() < 0.006) {
            this.quackUntil = performance.now() + 1100;
          }
        }

        if (count > 0) {
          const desired = Math.atan2(
            alignY / count + sepY * 2.2 + (cohX / count - this.x) * 0.01,
            alignX / count + sepX * 2.2 + (cohY / count - this.y) * 0.01
          );
          let diff = desired - this.angle;
          diff = Math.atan2(Math.sin(diff), Math.cos(diff));
          turn += diff * 0.7 * dt;
          speedMod = 1 + Math.min(0.4, count * 0.08); // groups paddle a little faster
        }
      }

      // steer back toward center when close to the edges so ducks stay on the lake
      const margin = 80;
      const cx = W / 2, cy = H / 2;
      if (this.x < margin || this.x > W - margin || this.y < margin || this.y > H - margin) {
        const toCenter = Math.atan2(cy - this.y, cx - this.x);
        let diff = toCenter - this.angle;
        diff = Math.atan2(Math.sin(diff), Math.cos(diff));
        turn += diff * 1.5 * dt;
      }

      // keep a respectful distance from the fisherman
      if (fisherman) {
        const fdx = this.x - fisherman.x, fdy = this.y - fisherman.y;
        const fdist = Math.hypot(fdx, fdy);
        if (fdist < 140) {
          const away = Math.atan2(fdy, fdx);
          let diff = away - this.angle;
          diff = Math.atan2(Math.sin(diff), Math.cos(diff));
          turn += diff * 0.8 * dt * (1 - fdist / 140);
        }
      }

      this.angle += turn;

      const speed = this.baseSpeed * speedMod;
      this.x += Math.cos(this.angle) * speed * dt;
      this.y += Math.sin(this.angle) * speed * dt;

      this.x = Math.max(-20, Math.min(W + 20, this.x));
      this.y = Math.max(-20, Math.min(H + 20, this.y));

      this.bob += dt * 3;
    }

    draw(ctx) {
      if (!this.ready) return;
      const bobOffset = Math.sin(this.bob) * 2;

      // ripple under the duck
      ctx.save();
      ctx.globalAlpha = 0.25;
      ctx.strokeStyle = '#eaf6ff';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.ellipse(this.x, this.y + this.size * 0.32, this.size * 0.55, this.size * 0.18, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      // always drawn head-up — only mirrored left/right to hint at swim direction
      ctx.save();
      ctx.translate(this.x, this.y + bobOffset);
      if (Math.cos(this.angle) < 0) ctx.scale(-1, 1);
      const ratio = this.img.width / this.img.height || 1;
      const h = this.size;
      const w = h * ratio;
      ctx.drawImage(this.img, -w / 2, -h / 2, w, h);
      ctx.restore();

      if (this.name) {
        ctx.save();
        ctx.font = '12px -apple-system, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillStyle = 'rgba(255,255,255,0.9)';
        ctx.shadowColor = 'rgba(0,0,0,0.6)';
        ctx.shadowBlur = 3;
        ctx.fillText(this.name, this.x, this.y - this.size / 2 - 6);
        ctx.restore();
      }

      if (performance.now() < this.quackUntil) {
        ctx.save();
        ctx.font = '13px -apple-system, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillStyle = '#fff8e0';
        ctx.shadowColor = 'rgba(0,0,0,0.5)';
        ctx.shadowBlur = 2;
        ctx.fillText('kwa!', this.x, this.y - this.size / 2 - (this.name ? 22 : 6));
        ctx.restore();
      }
    }
  }

  const ducks = new Map();

  function addDuck(data) {
    if (ducks.has(data.id)) return;
    ducks.set(data.id, new Duck(data));
    duckCountEl.textContent = `${ducks.size} ${pluralDucks(ducks.size)} na jeziorze`;
  }

  function pluralDucks(n) {
    if (n === 1) return 'kaczka';
    const mod10 = n % 10, mod100 = n % 100;
    if (mod10 >= 2 && mod10 <= 4 && !(mod100 >= 12 && mod100 <= 14)) return 'kaczki';
    return 'kaczek';
  }

  socket.on('init', (list) => list.forEach(addDuck));
  socket.on('duckAdded', addDuck);

  // click a duck to make it quack
  lake.addEventListener('pointerdown', (e) => {
    const rect = lake.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    let closest = null, closestDist = Infinity;
    ducks.forEach((d) => {
      const dist = Math.hypot(d.x - x, d.y - y);
      if (dist < d.size * 0.7 && dist < closestDist) { closest = d; closestDist = dist; }
    });
    if (closest) {
      closest.quackUntil = performance.now() + 1100;
      playQuack();
    }
  });

  // ---------- Sunny lake background with lily pads & reeds ----------
  function drawWater(time) {
    const blend = Math.min(1, (performance.now() - weatherBlendStart) / WEATHER_BLEND_MS);
    const pa = weatherPalette[prevWeather], pb = weatherPalette[weather];
    const top = lerpColor(pa.top, pb.top, blend);
    const mid = lerpColor(pa.mid, pb.mid, blend);
    const bottom = lerpColor(pa.bottom, pb.bottom, blend);
    const dim = pa.dim + (pb.dim - pa.dim) * blend;
    const cloudColor = lerpColor(pa.cloudColor, pb.cloudColor, blend);
    const cloudAlpha = pa.cloudAlpha + (pb.cloudAlpha - pa.cloudAlpha) * blend;

    const grad = lctx.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, top);
    grad.addColorStop(0.4, mid);
    grad.addColorStop(1, bottom);
    lctx.fillStyle = grad;
    lctx.fillRect(0, 0, W, H);

    // sun glow — fades out as weather turns overcast
    const sunAlpha = Math.max(0, 1 - dim * 3);
    if (sunAlpha > 0) {
      const sunX = W * 0.85, sunY = H * 0.12;
      lctx.save();
      lctx.globalAlpha = sunAlpha;
      const glow = lctx.createRadialGradient(sunX, sunY, 10, sunX, sunY, 220);
      glow.addColorStop(0, 'rgba(255,244,200,0.9)');
      glow.addColorStop(1, 'rgba(255,244,200,0)');
      lctx.fillStyle = glow;
      lctx.fillRect(0, 0, W, H);
      lctx.fillStyle = '#fff6d8';
      lctx.beginPath();
      lctx.arc(sunX, sunY, 34, 0, Math.PI * 2);
      lctx.fill();
      lctx.restore();
    }

    // drifting clouds — thicken and darken as weather turns stormy
    lctx.save();
    lctx.fillStyle = cloudColor;
    lctx.globalAlpha = cloudAlpha;
    const windMod = weather === 'rain' ? 2.2 : weather === 'cloudy' ? 1.4 : 1;
    for (const c of clouds) {
      c.x += c.speed * windMod * (1 / 60);
      if (c.x > W + 80) c.x = -80;
      drawCloud(c.x, c.y, c.scale);
    }
    lctx.restore();

    // overall dimming for overcast/rainy weather
    if (dim > 0) {
      lctx.save();
      lctx.fillStyle = `rgba(5,15,25,${dim})`;
      lctx.fillRect(0, 0, W, H);
      lctx.restore();
    }

    drawRainbow();

    // shimmering wave lines
    lctx.save();
    lctx.globalAlpha = 0.12;
    lctx.strokeStyle = '#eaf9ff';
    lctx.lineWidth = 2;
    const spacing = 60;
    for (let y = -spacing; y < H + spacing; y += spacing) {
      lctx.beginPath();
      for (let x = 0; x <= W; x += 20) {
        const wave = Math.sin(x * 0.02 + time * 0.0012 + y) * 6;
        if (x === 0) lctx.moveTo(x, y + wave);
        else lctx.lineTo(x, y + wave);
      }
      lctx.stroke();
    }
    lctx.restore();

    // lily pads
    for (const p of lilyPads) {
      const bob = Math.sin(time * 0.0009 + p.phase) * 2;
      lctx.save();
      lctx.translate(p.x, p.y + bob);
      lctx.rotate(p.rot);
      lctx.fillStyle = '#2f8f4e';
      lctx.beginPath();
      lctx.arc(0, 0, p.r, 0.35, Math.PI * 2 - 0.35);
      lctx.lineTo(0, 0);
      lctx.closePath();
      lctx.fill();
      lctx.fillStyle = 'rgba(255,255,255,0.15)';
      lctx.beginPath();
      lctx.arc(-p.r * 0.3, -p.r * 0.3, p.r * 0.3, 0, Math.PI * 2);
      lctx.fill();
      lctx.restore();
    }

    // reeds along the shore
    for (const r of reeds) {
      const sway = Math.sin(time * 0.0012 + r.sway) * 6;
      lctx.save();
      lctx.strokeStyle = '#3f7d3a';
      lctx.lineWidth = 3;
      lctx.lineCap = 'round';
      for (let i = 0; i < r.blades; i++) {
        const offset = (i - (r.blades - 1) / 2) * 6;
        lctx.beginPath();
        lctx.moveTo(r.x + offset, r.y);
        lctx.quadraticCurveTo(r.x + offset + sway * 0.6, r.y - r.h * 0.6, r.x + offset + sway, r.y - r.h);
        lctx.stroke();
      }
      lctx.fillStyle = '#8a5a3b';
      for (let i = 0; i < r.blades; i++) {
        const offset = (i - (r.blades - 1) / 2) * 6;
        lctx.beginPath();
        lctx.ellipse(r.x + offset + sway, r.y - r.h, 3, 9, 0, 0, Math.PI * 2);
        lctx.fill();
      }
      lctx.restore();
    }
  }

  function drawCloud(x, y, scale) {
    lctx.save();
    lctx.translate(x, y);
    lctx.scale(scale, scale);
    lctx.beginPath();
    lctx.arc(0, 0, 18, 0, Math.PI * 2);
    lctx.arc(20, -6, 14, 0, Math.PI * 2);
    lctx.arc(-18, -4, 13, 0, Math.PI * 2);
    lctx.arc(6, 6, 16, 0, Math.PI * 2);
    lctx.fill();
    lctx.restore();
  }

  let lastTime = performance.now();
  function loop(now) {
    const dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;

    drawWater(now);
    drawFisherman(dt);

    const all = Array.from(ducks.values());
    ducks.forEach((d) => {
      d.update(dt, all);
      d.draw(lctx);
    });

    drawEvents(dt);
    drawRain(dt);

    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);
})();
