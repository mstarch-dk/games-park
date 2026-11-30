// Små effekter: røg, ild, gnister, tekster der svæver op, og rystelser.
const FX = {
  parts: [],
  texts: [],
  shake: 0,

  clear() { this.parts = []; this.texts = []; this.shake = 0; },

  smoke(x, y, n = 6, size = 10, color = 'rgba(200,200,190,') {
    for (let i = 0; i < n; i++) {
      this.parts.push({ x: x + rnd(-6, 6), y: y + rnd(-6, 6), vx: rnd(-20, 20), vy: rnd(-25, 5), life: rnd(0.6, 1.2), max: 1.2, r: size * rnd(0.6, 1.2), grow: 18, color, kind: 'smoke' });
    }
  },
  fire(x, y, n = 12) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, s = rnd(30, 160);
      this.parts.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: rnd(0.25, 0.6), max: 0.6, r: rnd(4, 10), grow: -6, color: pick(['#ffd23f', '#ff9f1c', '#ff5b2e']), kind: 'fire' });
    }
  },
  sparks(x, y, n = 8) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, s = rnd(60, 220);
      this.parts.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: rnd(0.15, 0.4), max: 0.4, r: 2, grow: 0, color: '#fff3b0', kind: 'fire' });
    }
  },
  dirt(x, y, n = 10) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, s = rnd(40, 140);
      this.parts.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: rnd(0.3, 0.7), max: 0.7, r: rnd(2, 4), grow: 0, color: '#6b5232', kind: 'fire' });
    }
  },
  explosion(x, y, big) {
    this.fire(x, y, big ? 30 : 14);
    this.sparks(x, y, big ? 16 : 8);
    this.smoke(x, y, big ? 14 : 6, big ? 16 : 10, 'rgba(70,70,70,');
    this.shake = Math.max(this.shake, big ? 12 : 4);
  },
  text(x, y, s, color = '#fff') { this.texts.push({ x, y, s, color, life: 1.4 }); },

  update(dt) {
    for (const p of this.parts) {
      p.x += p.vx * dt; p.y += p.vy * dt;
      p.vx *= 1 - 2.5 * dt; p.vy *= 1 - 2.5 * dt;
      p.r = Math.max(0.5, p.r + p.grow * dt);
      p.life -= dt;
    }
    this.parts = this.parts.filter((p) => p.life > 0);
    for (const t of this.texts) { t.y -= 30 * dt; t.life -= dt; }
    this.texts = this.texts.filter((t) => t.life > 0);
    this.shake = Math.max(0, this.shake - 30 * dt);
  },

  draw(ctx) {
    for (const p of this.parts) {
      const a = clamp(p.life / p.max, 0, 1);
      if (p.kind === 'smoke') ctx.fillStyle = p.color + (a * 0.55).toFixed(3) + ')';
      else { ctx.globalAlpha = a; ctx.fillStyle = p.color; }
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
      ctx.globalAlpha = 1;
    }
  },

  drawTexts(ctx) {
    ctx.textAlign = 'center';
    ctx.font = 'bold 22px "Comic Sans MS", sans-serif';
    for (const t of this.texts) {
      ctx.globalAlpha = clamp(t.life, 0, 1);
      ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(0,0,0,0.7)';
      ctx.strokeText(t.s, t.x, t.y);
      ctx.fillStyle = t.color; ctx.fillText(t.s, t.x, t.y);
    }
    ctx.globalAlpha = 1;
  },
};
