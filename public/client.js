(() => {
  const socket = io();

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
    duckNameInput.value = '';
    overlay.classList.remove('hidden');
  }
  function closeDialog() { overlay.classList.add('hidden'); }

  openDrawer.addEventListener('click', openDialog);
  cancelDraw.addEventListener('click', closeDialog);
  clearCanvasBtn.addEventListener('click', () => dctx.clearRect(0, 0, drawCanvas.width, drawCanvas.height));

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

  function resize() {
    W = lake.width = window.innerWidth;
    H = lake.height = window.innerHeight;
    generateDecor();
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

      ctx.save();
      ctx.translate(this.x, this.y + bobOffset);
      ctx.rotate(this.angle + Math.PI / 2);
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

  // ---------- Sunny lake background with lily pads & reeds ----------
  function drawWater(time) {
    const grad = lctx.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, '#7ec8e3');
    grad.addColorStop(0.4, '#3f9fc9');
    grad.addColorStop(1, '#0f5d84');
    lctx.fillStyle = grad;
    lctx.fillRect(0, 0, W, H);

    // sun glow
    const sunX = W * 0.85, sunY = H * 0.12;
    const glow = lctx.createRadialGradient(sunX, sunY, 10, sunX, sunY, 220);
    glow.addColorStop(0, 'rgba(255,244,200,0.9)');
    glow.addColorStop(1, 'rgba(255,244,200,0)');
    lctx.fillStyle = glow;
    lctx.fillRect(0, 0, W, H);
    lctx.save();
    lctx.fillStyle = '#fff6d8';
    lctx.beginPath();
    lctx.arc(sunX, sunY, 34, 0, Math.PI * 2);
    lctx.fill();
    lctx.restore();

    // drifting clouds
    lctx.save();
    lctx.fillStyle = 'rgba(255,255,255,0.75)';
    for (const c of clouds) {
      c.x += c.speed * (1 / 60);
      if (c.x > W + 80) c.x = -80;
      drawCloud(c.x, c.y, c.scale);
    }
    lctx.restore();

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

    const all = Array.from(ducks.values());
    ducks.forEach((d) => {
      d.update(dt, all);
      d.draw(lctx);
    });

    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);
})();
