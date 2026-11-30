// En tank: kørsel, kollision, kanontårn, ladning og tegning. Bruges af både dig og fjenderne.
const TANK_R = 15;
const SHELL_SPEED = 440;
const SHELL_RANGE = 520;

class Tank {
  constructor(x, y, angle, opts) {
    this.x = x; this.y = y;
    this.a = angle;            // vognens retning
    this.ta = angle;           // kanontårnets retning (i verden – tårnet bliver ved med at sigte samme vej)
    this.isPlayer = !!opts.isPlayer;
    this.maxHp = opts.hp;
    this.hp = opts.hp;
    this.reloadTime = opts.reload;
    this.reload = opts.startLoaded ? 0 : opts.reload * 0.5;
    this.fwd = opts.fwd || 95;
    this.rev = opts.rev || 60;
    this.rot = opts.rot || 2.3;
    this.turretRot = opts.turretRot || 1.9;
    this.speed = 0;
    this.alive = true;
    this.recoil = 0;
    this.hurtT = 0;
    this.trackAcc = 0;
    this.tread = 0;
    this.colors = opts.colors;
  }

  get loaded() { return this.reload <= 0; }
  get loadFrac() { return 1 - clamp(this.reload / this.reloadTime, 0, 1); }

  // throttle: -1 (bak) … 1 (frem). turn: -1 … 1. turret: -1 … 1.
  drive(dt, throttle, turn, turret, map, others) {
    const tile = map.tileAt(this.x, this.y);
    const mult = tile === '=' ? 1.3 : tile === 'b' ? 0.8 : 1;
    const target = throttle > 0 ? throttle * this.fwd * mult : throttle * this.rev * mult;
    const acc = (Math.abs(target) > Math.abs(this.speed) ? 260 : 380) * dt;
    this.speed += clamp(target - this.speed, -acc, acc);

    const oldA = this.a;
    this.a += turn * this.rot * dt;
    if (map.circleHits(this.x, this.y, TANK_R)) this.a = oldA;
    this.ta += turret * this.turretRot * dt;

    const dx = Math.cos(this.a) * this.speed * dt, dy = Math.sin(this.a) * this.speed * dt;
    const moved = this.tryMove(dx, 0, map, others) + this.tryMove(0, dy, map, others);
    if (moved < Math.abs(this.speed * dt) * 0.3) this.speed *= 0.6;
    this.tread += this.speed * dt;
    this.trackAcc += Math.abs(this.speed * dt);
    return moved;
  }

  tryMove(dx, dy, map, others) {
    if (!dx && !dy) return 0;
    const nx = this.x + dx, ny = this.y + dy;
    if (map.circleHits(nx, ny, TANK_R)) return 0;
    for (const o of others) {
      if (o === this || !o.alive) continue;
      const d0 = Math.hypot(this.x - o.x, this.y - o.y);
      const d1 = Math.hypot(nx - o.x, ny - o.y);
      if (d1 < TANK_R * 2 && d1 < d0) return 0;
    }
    this.x = nx; this.y = ny;
    return Math.abs(dx) + Math.abs(dy);
  }

  update(dt) {
    if (this.reload > 0) this.reload = Math.max(0, this.reload - dt);
    this.recoil = Math.max(0, this.recoil - dt * 4);
    this.hurtT = Math.max(0, this.hurtT - dt);
  }

  muzzle() { return { x: this.x + Math.cos(this.ta) * 27, y: this.y + Math.sin(this.ta) * 27 }; }

  // Skyd hvis kanonen er ladt. Returnerer en granat, eller null.
  fire(dir) {
    if (!this.loaded || !this.alive) return null;
    const a = dir === undefined ? this.ta : dir;
    const m = this.muzzle();
    this.reload = this.reloadTime;
    this.recoil = 1;
    FX.smoke(m.x, m.y, 5, 8);
    FX.fire(m.x, m.y, 5);
    return { x: m.x, y: m.y, vx: Math.cos(a) * SHELL_SPEED, vy: Math.sin(a) * SHELL_SPEED, owner: this, travelled: 0, sx: this.x, sy: this.y };
  }

  damage(n) {
    this.hp -= n;
    this.hurtT = 0.4;
    if (this.hp <= 0) { this.hp = 0; this.alive = false; }
  }

  draw(ctx, alpha = 1) {
    const c = this.colors;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(this.x, this.y);
    // skygge
    ctx.save();
    ctx.rotate(this.a);
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.fillRect(-17, -13, 38, 32);
    ctx.restore();

    ctx.save();
    ctx.rotate(this.a);
    // larvefødder
    ctx.fillStyle = '#2b2b2b';
    ctx.fillRect(-19, -16, 38, 8);
    ctx.fillRect(-19, 8, 38, 8);
    ctx.fillStyle = '#555';
    const off = ((this.tread % 6) + 6) % 6;
    for (let x = -19 + off; x < 19; x += 6) { ctx.fillRect(x, -16, 2, 8); ctx.fillRect(x, 8, 2, 8); }
    // skrog
    ctx.fillStyle = this.hurtT > 0 && Math.floor(this.hurtT * 20) % 2 ? '#fff' : c.body;
    roundRect(ctx, -16, -10, 32, 20, 4); ctx.fill();
    ctx.fillStyle = c.dark;
    ctx.fillRect(10, -8, 5, 16); // front
    ctx.restore();

    // tårn
    ctx.save();
    ctx.rotate(this.ta);
    const rc = this.recoil * 5;
    ctx.fillStyle = c.dark;
    ctx.fillRect(4 - rc, -3, 23, 6);
    ctx.fillStyle = '#222';
    ctx.fillRect(24 - rc, -3.5, 4, 7);
    ctx.fillStyle = c.turret;
    ctx.beginPath(); ctx.arc(0, 0, 9.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = c.dark;
    ctx.beginPath(); ctx.arc(-2, -2, 3, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    ctx.restore();
  }

  // Ring om tårnet der fyldes op, mens kanonen lades.
  drawReloadRing(ctx) {
    if (!this.alive) return;
    ctx.save();
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(0,0,0,0.4)';
    ctx.beginPath(); ctx.arc(this.x, this.y, 25, 0, Math.PI * 2); ctx.stroke();
    if (this.loaded) {
      ctx.strokeStyle = '#7dff8a';
      ctx.globalAlpha = 0.65 + 0.3 * Math.sin(performance.now() / 150);
      ctx.beginPath(); ctx.arc(this.x, this.y, 25, 0, Math.PI * 2); ctx.stroke();
    } else {
      ctx.strokeStyle = '#ffb347';
      ctx.beginPath(); ctx.arc(this.x, this.y, 25, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * this.loadFrac); ctx.stroke();
    }
    ctx.restore();
  }
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
