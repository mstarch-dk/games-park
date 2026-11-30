// Selve spillet: skærme, regler og game loop.
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const W = canvas.width, H = canvas.height;

const KEY = { unlocked: 'tankitaagen-unlocked', stars: 'tankitaagen-stars' };
function load(k, d) {
  try { const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch (e) { return d; }
}
function save(k, v) {
  try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* ingen lagring */ }
}

const PLAYER = { hp: 3, reload: 2.5, fwd: 100, rev: 65, rot: 2.3, turretRot: 2.0 };
const MINES_PER_LEVEL = 3;
const DETECT = 105;        // minesøgerens rækkevidde
const MINE_TRIGGER = 22;   // to miner med ét felts mellemrum spærrer for en tank
const AIM_ASSIST = 0.12;   // lidt sigtehjælp: er tårnet næsten rettet mod en fjende, rammer skuddet præcist

const Game = {
  state: 'title',
  stateTime: 0,
  t: 0,
  startLevel: 0,
  cam: { x: 0, y: 0 },

  init() {
    this.unlocked = clamp(load(KEY.unlocked, 1) || 1, 1, LEVELS.length);
    this.stars = load(KEY.stars, []);
    if (!Array.isArray(this.stars)) this.stars = [];
    this.startLevel = this.unlocked - 1;
    Input.init(canvas);
    this.loadLevel(0, true);
    let last = performance.now();
    const loop = (now) => {
      const dt = Math.min((now - last) / 1000, 1 / 30);
      last = now;
      this.update(dt);
      this.draw();
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  },

  setState(s) { this.state = s; this.stateTime = 0; },

  loadLevel(i, forTitle) {
    this.levelIndex = i;
    this.level = LEVELS[i];
    this.map = new GameMap(this.level);
    this.vision = this.level.vision;
    Fog.init(this.map, W, H);
    this.layers = Draw.prerender(this.map, this.level.ground);
    const ps = this.map.playerStart;
    const toward = (p) => Math.atan2(this.map.ph / 2 - p.y, this.map.pw / 2 - p.x);
    this.player = new Tank(ps.x, ps.y, toward(ps), { isPlayer: true, startLoaded: true, colors: PLAYER_COLORS, ...PLAYER });
    const ec = this.level.enemy;
    this.enemies = this.map.enemyStarts.map((s) => {
      const a = Math.atan2(ps.y - s.y, ps.x - s.x);
      const t = new Tank(s.x, s.y, a, { hp: ec.hp, reload: ec.reload, turretRot: ec.turn, fwd: 78, rev: 55, rot: 1.9, colors: ENEMY_COLORS });
      const e = new Brain(t, ec);
      e.visible = false; e.ghost = null; e.ghostAge = 99;
      return e;
    });
    this.tanks = [this.player, ...this.enemies.map((e) => e.t)];
    this.mines = this.map.mines;
    this.repairs = this.map.repairs;
    this.shells = [];
    this.pings = [];
    this.minesLeft = MINES_PER_LEVEL;
    this.hitsTaken = 0;
    this.endT = 0;
    this.wasLoaded = true;
    this.noLoadNag = 0;
    FX.clear();
    this.snapCamera();
    Fog.compute(this.player, this.vision);
    if (forTitle) {
      this.map.explored.fill(1);
      this.titlePan = 0;
    } else this.setState('intro');
  },

  snapCamera() {
    this.cam.x = clamp(this.player.x - W / 2, 0, this.map.pw - W);
    this.cam.y = clamp(this.player.y - H / 2, 0, this.map.ph - H);
  },

  // ---------- Opdatering ----------
  update(dt) {
    this.t += dt;
    this.stateTime += dt;
    if (Input.hit('KeyM')) { Sound.muted = !Sound.muted; if (Sound.muted) Sound.engineOff(); }
    if (this.state !== 'playing') Sound.engineOff();

    switch (this.state) {
      case 'title': this.updateTitle(dt); break;
      case 'intro':
        if (this.stateTime > 0.4 && Input.confirm()) { Sound.start(); this.setState('playing'); }
        else if (Input.hit('Escape')) this.toTitle();
        break;
      case 'playing': this.updatePlaying(dt); break;
      case 'paused':
        if (Input.hit('KeyP', 'Space', 'Enter') || Input.taps.length) this.setState('playing');
        else if (Input.hit('Escape')) this.toTitle();
        break;
      case 'won':
        FX.update(dt);
        this.wonStars.forEach((s, i) => {
          if (!s.shown && this.stateTime > 0.5 + i * 0.35) { s.shown = true; if (i < this.wonCount) Sound.star(i); }
        });
        if (this.stateTime > 1.2 && Input.confirm()) {
          if (this.levelIndex + 1 < LEVELS.length) this.loadLevel(this.levelIndex + 1);
          else { this.setState('finale'); Sound.finale(); }
        } else if (this.stateTime > 0.5 && Input.hit('KeyR')) this.loadLevel(this.levelIndex);
        else if (Input.hit('Escape')) this.toTitle();
        break;
      case 'lost':
        FX.update(dt);
        if (this.stateTime > 1 && Input.confirm()) this.loadLevel(this.levelIndex);
        else if (Input.hit('Escape')) this.toTitle();
        break;
      case 'finale':
        FX.update(dt);
        if (Math.random() < 0.2) FX.fire(this.cam.x + rnd(0, W), this.cam.y + rnd(0, H * 0.7), 10);
        if (this.stateTime > 2 && Input.confirm()) this.toTitle();
        break;
    }
    Input.endFrame();
  },

  toTitle() {
    this.startLevel = Math.min(this.levelIndex, this.unlocked - 1);
    this.loadLevel(0, true);
    this.setState('title');
  },

  updateTitle(dt) {
    // Langsom kamerapanorering hen over banen.
    this.titlePan += dt * 0.08;
    this.cam.x = (Math.sin(this.titlePan) * 0.5 + 0.5) * (this.map.pw - W);
    this.cam.y = (Math.cos(this.titlePan * 0.7) * 0.5 + 0.5) * (this.map.ph - H);
    const dx = (Input.hit('ArrowRight', 'KeyD') ? 1 : 0) - (Input.hit('ArrowLeft', 'KeyA') ? 1 : 0);
    if (dx) {
      const n = clamp(this.startLevel + dx, 0, this.unlocked - 1);
      if (n !== this.startLevel) { this.startLevel = n; Sound.tick(); }
    }
    for (const tap of Input.taps) {
      if (tap.y > 430 && tap.y < 500) {
        if (tap.x < W / 2 - 200) { this.startLevel = Math.max(0, this.startLevel - 1); Input.taps.length = 0; Sound.tick(); return; }
        if (tap.x > W / 2 + 200) { this.startLevel = Math.min(this.unlocked - 1, this.startLevel + 1); Input.taps.length = 0; Sound.tick(); return; }
      }
    }
    if (Input.confirm()) { Sound.start(); this.loadLevel(this.startLevel); }
  },

  updatePlaying(dt) {
    if (Input.hit('KeyP')) { this.setState('paused'); return; }
    if (Input.hit('Escape')) { this.toTitle(); return; }
    const p = this.player;

    // --- din tank ---
    if (p.alive) {
      const throttle = (Input.down('ArrowUp') ? 1 : 0) - (Input.down('ArrowDown') ? 1 : 0);
      let turn = (Input.down('ArrowRight') ? 1 : 0) - (Input.down('ArrowLeft') ? 1 : 0);
      const turret = (Input.down('KeyD') ? 1 : 0) - (Input.down('KeyA') ? 1 : 0);
      p.drive(dt, throttle, turn, turret, this.map, this.tanks);
      if (Input.hit('Space')) {
        if (p.loaded) this.playerFire();
        else { Sound.empty(); if (this.noLoadNag <= 0) { FX.text(p.x, p.y - 34, 'Lader…', '#ffcf8a'); this.noLoadNag = 1; } }
      }
      if (Input.hit('KeyX')) this.layMine();
      Sound.engine(Math.abs(p.speed) / p.fwd);
    } else Sound.engineOff();
    this.noLoadNag -= dt;
    for (const t of this.tanks) t.update(dt);
    if (p.loaded && !this.wasLoaded && p.alive) Sound.loaded();
    this.wasLoaded = p.loaded;
    if (p.trackAcc > 9) { p.trackAcc = 0; Draw.track(this.layers.ground, p); }

    // --- fjender ---
    for (const e of this.enemies) {
      e.update(dt, this);
      if (e.t.trackAcc > 9) { e.t.trackAcc = 0; if (e.visible) Draw.track(this.layers.ground, e.t); }
    }

    this.updateShells(dt);
    this.updateMines(dt);
    for (const r of this.repairs) {
      if (!r.taken && p.alive && p.hp < p.maxHp && dist(p, r) < 26) {
        r.taken = true; p.hp++;
        Sound.repair();
        FX.text(r.x, r.y - 20, '+1 ❤', '#ff8fa3');
      }
    }

    // --- sigtbarhed ---
    Fog.compute(p, this.vision);
    for (const e of this.enemies) {
      const t = e.t;
      const was = e.visible;
      e.visible = t.alive && this.playerSees(t, true);
      if (e.visible) { e.ghost = { x: t.x, y: t.y }; e.ghostAge = 0; }
      else e.ghostAge += dt;
      if (e.visible && !was && t.alive) FX.text(t.x, t.y - 40, 'Fjende!', '#ff8a70');
      // Vragene ryger
      if (!t.alive && Math.random() < 0.2) FX.smoke(t.x, t.y, 1, 8, 'rgba(60,60,60,');
    }
    for (const pg of this.pings) pg.life -= dt;
    this.pings = this.pings.filter((pg) => pg.life > 0);

    FX.update(dt);
    this.updateCamera(dt);

    // --- slut på banen? ---
    if (this.endT > 0) {
      this.endT -= dt;
      if (this.endT <= 0) this.finishLevel();
    } else if (!p.alive || this.enemies.every((e) => !e.t.alive)) this.endT = 1.8;
  },

  // Kan du se dette punkt/denne tank lige nu?
  playerSees(pt, isTank) {
    const d = dist(pt, this.player);
    if (d > this.vision) return false;
    if (isTank && this.map.inBush(pt) && d > BUSH_HIDE) return false;
    return this.map.los(this.player, pt);
  },

  playerFire() {
    const p = this.player;
    const m = p.muzzle();
    let dir = p.ta, best = AIM_ASSIST;
    for (const e of this.enemies) {
      if (!e.t.alive || !e.visible) continue;
      const a = Math.atan2(e.t.y - m.y, e.t.x - m.x);
      const d = Math.abs(angDiff(a, p.ta));
      if (d < best) { best = d; dir = a; }
    }
    const s = p.fire(dir);
    if (!s) return;
    this.shells.push(s);
    Sound.fire();
    FX.shake = Math.max(FX.shake, 3);
    // Braget høres langt væk – fjenderne ved nu cirka hvor du er.
    for (const e of this.enemies) if (e.t.alive && dist(e.t, p) < HEAR_RANGE) e.alert(p, 'hørt');
  },

  fireShell(t) {
    const s = t.fire();
    if (!s) return;
    this.shells.push(s);
    const seen = this.playerSees(t, true);
    Sound.enemyFire(!seen);
    if (!seen) this.pings.push({ x: t.x + rnd(-25, 25), y: t.y + rnd(-25, 25), life: 1.6, text: 'BANG!' });
  },

  onSpotted(brain) {
    Sound.spotted();
    // Fjenderne taler sammen over radioen.
    for (const e of this.enemies) if (e !== brain && e.t.alive && dist(e.t, brain.t) < 900) e.alert(this.player, 'radio');
  },

  updateShells(dt) {
    const p = this.player;
    for (const s of this.shells) {
      const steps = Math.ceil(Math.hypot(s.vx, s.vy) * dt / 8);
      for (let k = 0; k < steps && !s.dead; k++) {
        s.x += s.vx * dt / steps; s.y += s.vy * dt / steps;
        s.travelled += Math.hypot(s.vx, s.vy) * dt / steps;
        if (this.map.opaqueAt(s.x, s.y)) {
          s.dead = true;
          FX.explosion(s.x, s.y, false);
          if (this.playerSees(s)) Sound.thud();
          break;
        }
        for (const t of this.tanks) {
          if (t === s.owner || !t.alive) continue;
          if (Math.hypot(t.x - s.x, t.y - s.y) < TANK_R + 4) {
            s.dead = true;
            this.hitTank(t, 1, s);
            break;
          }
        }
        if (!s.dead && s.travelled > SHELL_RANGE) {
          s.dead = true;
          FX.dirt(s.x, s.y, 8);
          FX.smoke(s.x, s.y, 2, 6);
          if (this.playerSees(s)) Sound.plop();
        }
      }
    }
    this.shells = this.shells.filter((s) => !s.dead);
    void p;
  },

  hitTank(t, n, src) {
    t.damage(n);
    FX.explosion(t.x, t.y, !t.alive);
    if (t.isPlayer) {
      this.hitsTaken += n;
      Sound.ouch();
      FX.shake = Math.max(FX.shake, 10);
      FX.text(t.x, t.y - 36, t.alive ? 'Av! −1 ❤' : 'Bum!', '#ff8fa3');
      if (!t.alive) { Sound.boom(); t.colors = WRECK_COLORS; }
      return;
    }
    const e = this.enemies.find((b) => b.t === t);
    if (!t.alive) {
      Sound.boom();
      FX.text(t.x, t.y - 36, 'Ramt! 💥', '#ffe08a');
      t.colors = WRECK_COLORS;
      return;
    }
    Sound.hit();
    FX.text(t.x, t.y - 36, 'Træffer!', '#ffe08a');
    // Den ramte fjende vender sig mod der, hvor skuddet kom fra.
    if (e && src && src.sx !== undefined) e.alert({ x: src.sx, y: src.sy }, 'ramt');
  },

  layMine() {
    const p = this.player;
    const x = p.x - Math.cos(p.a) * 30, y = p.y - Math.sin(p.a) * 30;
    if (this.minesLeft <= 0 || this.map.solidAt(x, y) || this.mines.some((m) => Math.hypot(m.x - x, m.y - y) < 30)) {
      Sound.empty();
      if (this.minesLeft <= 0) FX.text(p.x, p.y - 34, 'Ingen miner tilbage', '#ffcf8a');
      return;
    }
    this.mines.push({ x, y, owner: 'player', arm: 1.0, known: true });
    this.minesLeft--;
    Sound.layMine();
    FX.text(x, y - 20, 'Mine lagt', '#7dff8a');
  },

  updateMines(dt) {
    const p = this.player;
    for (const m of this.mines) {
      if (m.arm > 0) m.arm -= dt;
      if (m.owner === 'map' && !m.known && p.alive && dist(p, m) < DETECT) {
        m.known = true;
        if (this.t - (this.mineMsgT || -9) > 1.5) {
          this.mineMsgT = this.t;
          Sound.beep();
          FX.text(m.x, m.y - 34, '⚠ Mine!', '#ffd23f');
        }
      }
      for (const t of this.tanks) {
        if (!t.alive || m.dead) continue;
        if (t.isPlayer && m.owner === 'player') continue; // dine egne miner er sikre for dig
        if (m.arm > 0 || dist(t, m) > MINE_TRIGGER) continue;
        m.dead = true;
        const seen = t.isPlayer || this.playerSees(m);
        FX.explosion(m.x, m.y, true);
        if (seen) Sound.boom(); else { Sound.thud(); this.pings.push({ x: m.x, y: m.y, life: 1.6, text: 'BUM!' }); }
        if (t.isPlayer) {
          FX.text(m.x, m.y - 50, 'En mine!', '#ffd23f');
          this.hitTank(t, 1);
        } else {
          if (m.owner === 'player') FX.text(m.x, m.y - 56, 'Din mine virkede!', '#7dff8a');
          this.hitTank(t, 2);
        }
      }
    }
    this.mines = this.mines.filter((m) => !m.dead);
  },

  updateCamera(dt) {
    const p = this.player;
    const tx = clamp(p.x + Math.cos(p.ta) * 70 - W / 2, 0, this.map.pw - W);
    const ty = clamp(p.y + Math.sin(p.ta) * 70 - H / 2, 0, this.map.ph - H);
    const k = 1 - Math.exp(-dt * 5);
    this.cam.x += (tx - this.cam.x) * k;
    this.cam.y += (ty - this.cam.y) * k;
  },

  finishLevel() {
    Sound.engineOff();
    if (!this.player.alive) { Sound.lose(); this.setState('lost'); return; }
    const got = this.hitsTaken === 0 ? 3 : this.hitsTaken === 1 ? 2 : 1;
    this.wonCount = got;
    this.wonStars = [{}, {}, {}];
    this.stars[this.levelIndex] = Math.max(this.stars[this.levelIndex] || 0, got);
    save(KEY.stars, this.stars);
    if (this.levelIndex + 2 > this.unlocked && this.levelIndex + 1 < LEVELS.length) {
      this.unlocked = this.levelIndex + 2;
      save(KEY.unlocked, this.unlocked);
    }
    Sound.win();
    this.setState('won');
  },

  // ---------- Tegning ----------
  draw() {
    const cam = this.cam;
    const sx = FX.shake ? rnd(-FX.shake, FX.shake) : 0, sy = FX.shake ? rnd(-FX.shake, FX.shake) : 0;
    const ox = Math.round(cam.x + sx), oy = Math.round(cam.y + sy);
    ctx.fillStyle = '#1b2420';
    ctx.fillRect(0, 0, W, H);
    ctx.save();
    ctx.translate(-ox, -oy);
    ctx.drawImage(this.layers.ground, ox, oy, W, H, ox, oy, W, H);

    const title = this.state === 'title';
    if (!title) {
      for (const r of this.repairs) if (!r.taken) Draw.repair(ctx, r, this.t);
      for (const m of this.mines) if (m.owner === 'player' || m.known) Draw.mine(ctx, m, this.t);
      // fjendernes synsfelt (kun når du kan se dem)
      for (const e of this.enemies) if (e.visible) Draw.viewCone(ctx, e.t, this.vision);
      for (const e of this.enemies) if (!e.t.alive && Fog.sees(e.t, this.map)) e.t.draw(ctx);
      for (const e of this.enemies) if (e.t.alive && e.visible) e.t.draw(ctx);
      if (this.player.alive) this.player.draw(ctx); else this.player.draw(ctx, 0.6);
      for (const s of this.shells) if (s.owner === this.player || this.playerSees(s)) Draw.shell(ctx, s);
    }
    ctx.drawImage(this.layers.top, ox, oy, W, H, ox, oy, W, H);
    if (!title) {
      const p = this.player;
      if (p.alive && this.map.inBush(p)) p.draw(ctx, 0.45); // du kan altid se din egen tank
      for (const e of this.enemies) if (e.visible && this.map.inBush(e.t)) e.t.draw(ctx, 0.45);
      FX.draw(ctx);
      if (p.alive) { Draw.aimLine(ctx, this.map, p); p.drawReloadRing(ctx); }
    }
    ctx.restore();

    if (!title) {
      if (this.level.night) { ctx.fillStyle = 'rgba(10,20,60,0.28)'; ctx.fillRect(0, 0, W, H); }
      Fog.draw(ctx, { x: ox, y: oy }, this.level.night);
      ctx.save();
      ctx.translate(-ox, -oy);
      for (const e of this.enemies) {
        if (!e.t.alive) continue;
        if (!e.visible && e.ghost && e.ghostAge < 10) Draw.ghost(ctx, e.ghost, e.ghostAge);
        if (e.visible && e.iconT > 0 && e.icon) Draw.icon(ctx, e.t.x, e.t.y - 30, e.icon, e.icon === '!' ? '#ff5b4a' : '#ffd23f');
      }
      for (const pg of this.pings) Draw.ping(ctx, pg);
      FX.drawTexts(ctx);
      ctx.restore();
      Draw.hud(ctx, this, W, H);
    }

    switch (this.state) {
      case 'title': Draw.title(ctx, this, W, H); break;
      case 'intro': Draw.intro(ctx, this, W, H); break;
      case 'paused': Draw.paused(ctx, W, H); break;
      case 'won': Draw.won(ctx, this, W, H); break;
      case 'lost': Draw.lost(ctx, this, W, H); break;
      case 'finale': Draw.finale(ctx, this, W, H); break;
    }
  },
};

Game.init();
