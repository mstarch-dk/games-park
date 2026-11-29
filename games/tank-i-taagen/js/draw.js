// Tegning: landskabet (tegnes én gang pr. bane), verden, HUD og skærmbilleder.
const FONT = '"Comic Sans MS", "Trebuchet MS", sans-serif';
const PLAYER_COLORS = { body: '#4f9a3c', dark: '#2f6125', turret: '#62b34d' };
const ENEMY_COLORS = { body: '#a8584a', dark: '#5e2b24', turret: '#c46a58' };
const WRECK_COLORS = { body: '#3a3632', dark: '#1d1b19', turret: '#46413c' };
const ROOFS = ['#c44536', '#9c5b3b', '#5a6c8a', '#b86a4b', '#7b4d6e', '#a33b2f'];
const GROUNDS = {
  gras: { base: '#6fa84a', spot: ['#669e43', '#78b153', '#82b85a'], road: '#62656b', roadEdge: '#7d8087' },
  skov: { base: '#5f9442', spot: ['#578a3c', '#69a04a', '#4f8237'], road: '#9c7a4c', roadEdge: '#b08d5c' },
  by:   { base: '#7fa35c', spot: ['#78995a', '#86ab62'], road: '#55585e', roadEdge: '#a7a7a0' },
  mark: { base: '#93ad55', spot: ['#a3b85e', '#879f4d', '#b0bf6a'], road: '#9c7a4c', roadEdge: '#b08d5c' },
};

const Draw = {
  // ---------- Landskab (én gang pr. bane) ----------
  prerender(map, style) {
    const G = GROUNDS[style] || GROUNDS.gras;
    const g = document.createElement('canvas');
    g.width = map.pw; g.height = map.ph;
    const c = g.getContext('2d');
    c.fillStyle = G.base;
    c.fillRect(0, 0, map.pw, map.ph);
    if (style === 'mark') { // pløjede striber
      c.fillStyle = 'rgba(120,90,40,0.10)';
      for (let y = 0; y < map.ph; y += 14) c.fillRect(0, y, map.pw, 5);
    }
    for (let i = 0; i < map.w * map.h * 3; i++) {
      c.fillStyle = pick(G.spot);
      c.beginPath();
      c.ellipse(Math.random() * map.pw, Math.random() * map.ph, rnd(3, 12), rnd(2, 7), Math.random() * 3, 0, Math.PI * 2);
      c.fill();
    }
    const at = (x, y) => map.at(x, y);
    // veje og vand
    for (let ty = 0; ty < map.h; ty++) for (let tx = 0; tx < map.w; tx++) {
      const t = at(tx, ty), x = tx * TILE, y = ty * TILE;
      if (t === '=') {
        c.fillStyle = G.road;
        c.fillRect(x, y, TILE, TILE);
        c.fillStyle = G.roadEdge;
        const e = 4;
        if (at(tx, ty - 1) !== '=') c.fillRect(x, y, TILE, e);
        if (at(tx, ty + 1) !== '=') c.fillRect(x, y + TILE - e, TILE, e);
        if (at(tx - 1, ty) !== '=') c.fillRect(x, y, e, TILE);
        if (at(tx + 1, ty) !== '=') c.fillRect(x + TILE - e, y, e, TILE);
      } else if (t === '~') {
        c.fillStyle = '#3d7fc4';
        c.fillRect(x, y, TILE, TILE);
        c.strokeStyle = 'rgba(255,255,255,0.25)';
        c.lineWidth = 2;
        for (let k = 0; k < 2; k++) {
          const wy = y + 12 + k * 16 + rnd(-3, 3);
          c.beginPath(); c.moveTo(x + 6, wy); c.quadraticCurveTo(x + 14, wy - 4, x + 22, wy); c.stroke();
        }
        c.fillStyle = '#d9c98f';
        if (at(tx, ty - 1) !== '~' && at(tx, ty - 1) !== 'X') c.fillRect(x, y, TILE, 3);
        if (at(tx, ty + 1) !== '~' && at(tx, ty + 1) !== 'X') c.fillRect(x, y + TILE - 3, TILE, 3);
      }
    }
    // Broer: vej med vand på begge sider.
    for (let ty = 0; ty < map.h; ty++) for (let tx = 0; tx < map.w; tx++) {
      if (at(tx, ty) !== '=') continue;
      const x = tx * TILE, y = ty * TILE;
      c.fillStyle = '#8a6a44';
      if (at(tx - 1, ty) === '~' || at(tx + 1, ty) === '~') {
        if (at(tx - 1, ty) === '~') c.fillRect(x, y, 5, TILE);
        if (at(tx + 1, ty) === '~') c.fillRect(x + TILE - 5, y, 5, TILE);
      }
      if (at(tx, ty - 1) === '~') c.fillRect(x, y, TILE, 5);
      if (at(tx, ty + 1) === '~') c.fillRect(x, y + TILE - 5, TILE, 5);
    }
    // skygger af huse og mure
    c.fillStyle = 'rgba(0,0,0,0.25)';
    for (let ty = 0; ty < map.h; ty++) for (let tx = 0; tx < map.w; tx++) {
      const t = at(tx, ty);
      if (t === '#') c.fillRect(tx * TILE + 9, ty * TILE + 9, TILE, TILE);
      if (t === 'W') c.fillRect(tx * TILE + 4, ty * TILE + 4, TILE, TILE);
    }
    // huse og mure
    (map.comps || []).forEach((list, id) => {
      const t = map.tiles[list[0]];
      if (t === '#') this.house(c, map, list, id);
      else if (t === 'W') for (const i of list) this.wall(c, map, i % map.w, Math.floor(i / map.w));
    });

    // Øverste lag: træer og buske (tegnes over tankene).
    const top = document.createElement('canvas');
    top.width = map.pw; top.height = map.ph;
    const tc = top.getContext('2d');
    for (let ty = 0; ty < map.h; ty++) for (let tx = 0; tx < map.w; tx++) {
      const t = at(tx, ty), x = tx * TILE + TILE / 2, y = ty * TILE + TILE / 2;
      if (t === 'T') {
        c.fillStyle = 'rgba(0,0,0,0.28)';
        c.beginPath(); c.arc(x + 7, y + 7, 21, 0, Math.PI * 2); c.fill();
        tc.fillStyle = '#2f5e2a';
        tc.beginPath(); tc.arc(x, y, 22, 0, Math.PI * 2); tc.fill();
        tc.fillStyle = '#3f7a35';
        tc.beginPath(); tc.arc(x - 5, y - 5, 15, 0, Math.PI * 2); tc.fill();
        tc.fillStyle = '#52934a';
        tc.beginPath(); tc.arc(x - 8, y - 8, 7, 0, Math.PI * 2); tc.fill();
      } else if (t === 'b') {
        for (let k = 0; k < 5; k++) {
          const bx = x + rnd(-11, 11), by = y + rnd(-11, 11), r = rnd(11, 15);
          tc.fillStyle = 'rgba(40,95,40,0.92)';
          tc.beginPath(); tc.arc(bx, by, r, 0, Math.PI * 2); tc.fill();
          tc.fillStyle = 'rgba(95,160,75,0.9)';
          tc.beginPath(); tc.arc(bx - 3, by - 3, r * 0.5, 0, Math.PI * 2); tc.fill();
        }
      }
    }
    return { ground: g, top };
  },

  house(c, map, list, id) {
    let x0 = Infinity, y0 = Infinity, x1 = -1, y1 = -1;
    for (const i of list) {
      const tx = i % map.w, ty = Math.floor(i / map.w);
      x0 = Math.min(x0, tx); y0 = Math.min(y0, ty); x1 = Math.max(x1, tx); y1 = Math.max(y1, ty);
    }
    const roof = ROOFS[id % ROOFS.length];
    const rect = (x1 - x0 + 1) * (y1 - y0 + 1) === list.length;
    if (!rect) {
      for (const i of list) {
        const tx = i % map.w, ty = Math.floor(i / map.w);
        c.fillStyle = roof; c.fillRect(tx * TILE, ty * TILE, TILE, TILE);
        c.strokeStyle = 'rgba(0,0,0,0.25)'; c.strokeRect(tx * TILE + 0.5, ty * TILE + 0.5, TILE - 1, TILE - 1);
      }
      return;
    }
    const X = x0 * TILE, Y = y0 * TILE, Wd = (x1 - x0 + 1) * TILE, Ht = (y1 - y0 + 1) * TILE;
    c.fillStyle = roof;
    c.fillRect(X, Y, Wd, Ht);
    const horiz = Wd >= Ht;
    // to tagflader: den ene lidt mørkere
    c.fillStyle = 'rgba(0,0,0,0.18)';
    if (horiz) c.fillRect(X, Y + Ht / 2, Wd, Ht / 2); else c.fillRect(X + Wd / 2, Y, Wd / 2, Ht);
    // tagsten
    c.strokeStyle = 'rgba(0,0,0,0.15)';
    c.lineWidth = 1;
    c.beginPath();
    if (horiz) for (let y = Y + 7; y < Y + Ht; y += 7) { c.moveTo(X, y); c.lineTo(X + Wd, y); }
    else for (let x = X + 7; x < X + Wd; x += 7) { c.moveTo(x, Y); c.lineTo(x, Y + Ht); }
    c.stroke();
    // rygning
    c.strokeStyle = 'rgba(255,255,255,0.35)';
    c.lineWidth = 3;
    c.beginPath();
    if (horiz) { c.moveTo(X + 4, Y + Ht / 2); c.lineTo(X + Wd - 4, Y + Ht / 2); }
    else { c.moveTo(X + Wd / 2, Y + 4); c.lineTo(X + Wd / 2, Y + Ht - 4); }
    c.stroke();
    // skorsten
    c.fillStyle = '#5a4a42';
    const cx = horiz ? X + Wd * 0.7 : X + Wd * 0.25, cy = horiz ? Y + Ht * 0.25 : Y + Ht * 0.7;
    c.fillRect(cx - 5, cy - 5, 10, 10);
    c.strokeStyle = 'rgba(0,0,0,0.4)';
    c.lineWidth = 2;
    c.strokeRect(X + 1, Y + 1, Wd - 2, Ht - 2);
  },

  wall(c, map, tx, ty) {
    const x = tx * TILE, y = ty * TILE;
    c.fillStyle = '#9a9a90';
    c.fillRect(x, y, TILE, TILE);
    c.strokeStyle = 'rgba(0,0,0,0.25)';
    c.lineWidth = 1;
    for (let r = 0; r < 4; r++) {
      const yy = y + r * 10;
      c.beginPath(); c.moveTo(x, yy); c.lineTo(x + TILE, yy); c.stroke();
      const off = r % 2 ? 10 : 0;
      for (let xx = x + off; xx < x + TILE; xx += 20) { c.beginPath(); c.moveTo(xx, yy); c.lineTo(xx, yy + 10); c.stroke(); }
    }
    c.fillStyle = 'rgba(255,255,255,0.15)';
    c.fillRect(x, y, TILE, 3);
  },

  track(layer, t) {
    const c = layer.getContext('2d');
    c.save();
    c.translate(t.x, t.y);
    c.rotate(t.a);
    c.fillStyle = 'rgba(45,35,25,0.16)';
    c.fillRect(-3, -16, 6, 7);
    c.fillRect(-3, 9, 6, 7);
    c.restore();
  },

  // ---------- Ting i verden ----------
  mine(ctx, m, t) {
    ctx.save();
    ctx.translate(m.x, m.y);
    if (m.owner === 'player') {
      ctx.fillStyle = '#2e4f2a';
      ctx.beginPath(); ctx.arc(0, 0, 9, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = m.arm > 0 ? '#ffd23f' : '#7dff8a';
      ctx.beginPath(); ctx.arc(0, 0, 3.5, 0, Math.PI * 2); ctx.fill();
    } else {
      const blink = Math.sin(t * 6) > 0;
      ctx.fillStyle = '#3b3b3b';
      ctx.beginPath(); ctx.arc(0, 0, 9, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = blink ? '#ff4040' : '#992020';
      ctx.beginPath(); ctx.arc(0, 0, 3.5, 0, Math.PI * 2); ctx.fill();
      // advarselstrekant
      ctx.translate(0, -22);
      ctx.fillStyle = '#ffd23f';
      ctx.strokeStyle = '#000';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(0, -9); ctx.lineTo(10, 8); ctx.lineTo(-10, 8); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#000';
      ctx.font = 'bold 13px ' + FONT;
      ctx.textAlign = 'center';
      ctx.fillText('!', 0, 6);
    }
    ctx.restore();
  },

  repair(ctx, r, t) {
    ctx.save();
    ctx.translate(r.x, r.y + Math.sin(t * 3) * 2);
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.fillRect(-11, -7, 24, 20);
    ctx.fillStyle = '#f4f1e8';
    ctx.fillRect(-12, -10, 24, 20);
    ctx.fillStyle = '#e63946';
    ctx.fillRect(-3, -7, 6, 14);
    ctx.fillRect(-8, -3, 16, 6);
    ctx.restore();
  },

  shell(ctx, s) {
    ctx.save();
    ctx.strokeStyle = 'rgba(255,230,150,0.5)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(s.x, s.y);
    ctx.lineTo(s.x - s.vx * 0.03, s.y - s.vy * 0.03);
    ctx.stroke();
    ctx.fillStyle = '#fff3b0';
    ctx.beginPath(); ctx.arc(s.x, s.y, 3.5, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  },

  viewCone(ctx, t, R) {
    ctx.save();
    ctx.fillStyle = 'rgba(255,90,60,0.10)';
    ctx.beginPath();
    ctx.moveTo(t.x, t.y);
    ctx.arc(t.x, t.y, R, t.ta - VIEW_HALF, t.ta + VIEW_HALF);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  },

  aimLine(ctx, map, t) {
    const m = t.muzzle();
    const dx = Math.cos(t.ta), dy = Math.sin(t.ta);
    const r = map.castRay(m.x, m.y, dx, dy, SHELL_RANGE);
    ctx.save();
    ctx.strokeStyle = t.loaded ? 'rgba(255,255,255,0.45)' : 'rgba(255,180,80,0.18)';
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 8]);
    ctx.beginPath(); ctx.moveTo(m.x, m.y); ctx.lineTo(m.x + dx * r.d, m.y + dy * r.d); ctx.stroke();
    ctx.restore();
  },

  icon(ctx, x, y, s, color) {
    ctx.save();
    ctx.font = 'bold 26px ' + FONT;
    ctx.textAlign = 'center';
    ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(0,0,0,0.75)';
    ctx.strokeText(s, x, y);
    ctx.fillStyle = color; ctx.fillText(s, x, y);
    ctx.restore();
  },

  ghost(ctx, g, age) {
    const a = clamp(1 - age / 10, 0, 1) * 0.8;
    ctx.save();
    ctx.globalAlpha = a;
    ctx.strokeStyle = '#ff8a70';
    ctx.lineWidth = 2;
    ctx.setLineDash([5, 5]);
    ctx.beginPath(); ctx.arc(g.x, g.y, 20, 0, Math.PI * 2); ctx.stroke();
    ctx.setLineDash([]);
    ctx.font = 'bold 22px ' + FONT;
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ff8a70';
    ctx.fillText('?', g.x, g.y + 8);
    ctx.restore();
  },

  ping(ctx, p) {
    const k = 1 - p.life / 1.6;
    ctx.save();
    ctx.globalAlpha = clamp(p.life / 1.6, 0, 1);
    ctx.strokeStyle = '#ff5b4a';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(p.x, p.y, 12 + k * 40, 0, Math.PI * 2); ctx.stroke();
    ctx.font = 'bold 20px ' + FONT;
    ctx.textAlign = 'center';
    ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(0,0,0,0.7)';
    ctx.strokeText(p.text, p.x, p.y - 22);
    ctx.fillStyle = '#ffd0c8';
    ctx.fillText(p.text, p.x, p.y - 22);
    ctx.restore();
  },

  // ---------- HUD ----------
  heart(ctx, x, y, s, full) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(s / 20, s / 20);
    ctx.beginPath();
    ctx.moveTo(0, 6);
    ctx.bezierCurveTo(-12, -4, -6, -14, 0, -6);
    ctx.bezierCurveTo(6, -14, 12, -4, 0, 6);
    ctx.closePath();
    ctx.fillStyle = full ? '#ff4d6d' : 'rgba(255,255,255,0.15)';
    ctx.fill();
    ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(0,0,0,0.5)'; ctx.stroke();
    ctx.restore();
  },

  panel(ctx, x, y, w, h) {
    ctx.fillStyle = 'rgba(10,14,18,0.7)';
    roundRect(ctx, x, y, w, h, 12);
    ctx.fill();
  },

  hud(ctx, game, W, H) {
    const p = game.player;
    // nederst til venstre: hjerter, kanon, miner
    this.panel(ctx, 12, H - 92, 300, 80);
    for (let i = 0; i < p.maxHp; i++) this.heart(ctx, 34 + i * 34, H - 66, 30, i < p.hp);
    ctx.font = 'bold 16px ' + FONT;
    ctx.textAlign = 'left';
    ctx.fillStyle = '#e8efe6';
    ctx.fillText('Kanon', 24, H - 26);
    ctx.fillStyle = 'rgba(255,255,255,0.15)';
    ctx.fillRect(84, H - 40, 130, 16);
    ctx.fillStyle = p.loaded ? '#7dff8a' : '#ffb347';
    ctx.fillRect(84, H - 40, 130 * p.loadFrac, 16);
    ctx.fillStyle = p.loaded ? '#7dff8a' : '#ffcf8a';
    ctx.fillText(p.loaded ? 'KLAR!' : 'lader…', 222, H - 26);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#e8efe6';
    ctx.fillText('Miner (X):', 150, H - 60);
    for (let i = 0; i < 3; i++) {
      ctx.fillStyle = i < game.minesLeft ? '#7dff8a' : 'rgba(255,255,255,0.15)';
      ctx.beginPath(); ctx.arc(244 + i * 20, H - 66, 7, 0, Math.PI * 2); ctx.fill();
    }

    // øverst i midten: bane og fjender
    const alive = game.enemies.filter((e) => e.t.alive).length;
    this.panel(ctx, W / 2 - 160, 10, 320, 46);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffe08a';
    ctx.font = 'bold 18px ' + FONT;
    ctx.fillText(`Bane ${game.levelIndex + 1}: ${game.level.name}`, W / 2, 30);
    ctx.font = '15px ' + FONT;
    ctx.fillStyle = '#e8efe6';
    ctx.fillText(`Fjender tilbage: ${'🎯'.repeat(alive)}${alive ? '' : ' ingen!'}`, W / 2, 49);

    // gemt i busk
    if (game.map.inBush(p) && p.alive) {
      this.panel(ctx, 324, H - 52, 220, 40);
      ctx.fillStyle = '#9be37f';
      ctx.font = 'bold 17px ' + FONT;
      ctx.textAlign = 'center';
      ctx.fillText('🌿 Du er gemt i busken', 434, H - 26);
    }

    this.minimap(ctx, game, W);
    if (Sound.muted) { ctx.font = '18px ' + FONT; ctx.textAlign = 'right'; ctx.fillStyle = '#fff'; ctx.fillText('🔇', W - 14, H - 14); }
  },

  minimap(ctx, game, W) {
    const map = game.map, mw = map.w * MINI, mh = map.h * MINI;
    const x = W - mw - 14, y = 12;
    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    ctx.fillRect(x - 4, y - 4, mw + 8, mh + 8);
    ctx.drawImage(Fog.mini, x, y);
    ctx.drawImage(Fog.miniFog, x, y);
    const s = MINI / TILE;
    for (const m of game.mines) {
      if (m.owner === 'player' || m.known) {
        ctx.fillStyle = m.owner === 'player' ? '#7dff8a' : '#ff4040';
        ctx.fillRect(x + m.x * s - 1, y + m.y * s - 1, 3, 3);
      }
    }
    for (const e of game.enemies) {
      if (!e.t.alive) continue;
      if (e.visible) { ctx.fillStyle = '#ff5b4a'; ctx.beginPath(); ctx.arc(x + e.t.x * s, y + e.t.y * s, 3.5, 0, Math.PI * 2); ctx.fill(); }
      else if (e.ghost && e.ghostAge < 10) { ctx.fillStyle = 'rgba(255,138,112,0.6)'; ctx.beginPath(); ctx.arc(x + e.ghost.x * s, y + e.ghost.y * s, 2.5, 0, Math.PI * 2); ctx.fill(); }
    }
    const p = game.player;
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.arc(x + p.x * s, y + p.y * s, 3.5, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(x + p.x * s, y + p.y * s); ctx.lineTo(x + (p.x + Math.cos(p.ta) * 140) * s, y + (p.y + Math.sin(p.ta) * 140) * s); ctx.stroke();
    ctx.restore();
  },

  // ---------- Skærmbilleder ----------
  card(ctx, W, H, w, h) {
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = 'rgba(20,28,26,0.95)';
    roundRect(ctx, (W - w) / 2, (H - h) / 2, w, h, 22);
    ctx.fill();
    ctx.strokeStyle = '#ffe08a';
    ctx.lineWidth = 3;
    ctx.stroke();
  },

  text(ctx, s, x, y, size, color = '#fff', align = 'center', bold = true) {
    ctx.font = `${bold ? 'bold ' : ''}${size}px ${FONT}`;
    ctx.textAlign = align;
    ctx.fillStyle = color;
    ctx.fillText(s, x, y);
  },

  wrap(ctx, s, x, y, maxW, lineH, size, color) {
    ctx.font = `${size}px ${FONT}`;
    const words = s.split(' ');
    let line = '', yy = y;
    for (const w of words) {
      const test = line ? line + ' ' + w : w;
      if (ctx.measureText(test).width > maxW && line) {
        this.text(ctx, line, x, yy, size, color, 'center', false);
        line = w; yy += lineH;
      } else line = test;
    }
    if (line) this.text(ctx, line, x, yy, size, color, 'center', false);
  },

  stars(ctx, x, y, n, got, size = 40) {
    for (let i = 0; i < n; i++) {
      this.text(ctx, '★', x + (i - (n - 1) / 2) * size * 1.1, y, size, i < got ? '#ffd23f' : 'rgba(255,255,255,0.2)');
    }
  },

  title(ctx, game, W, H) {
    ctx.fillStyle = 'rgba(8,12,14,0.55)';
    ctx.fillRect(0, 0, W, H);
    const g = ctx.createRadialGradient(W / 2, H / 2, 100, W / 2, H / 2, 560);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(1, 'rgba(0,0,0,0.75)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);

    ctx.save();
    ctx.lineWidth = 8; ctx.strokeStyle = '#1b2420';
    ctx.font = 'bold 74px ' + FONT;
    ctx.textAlign = 'center';
    ctx.strokeText('Tank i Tågen', W / 2, 106);
    ctx.fillStyle = '#ffe08a';
    ctx.fillText('Tank i Tågen', W / 2, 106);
    ctx.restore();
    this.text(ctx, 'Find fjenden, før den finder dig!', W / 2, 146, 24, '#e8efe6', 'center', false);

    this.panel(ctx, W / 2 - 330, 172, 660, 250);
    const rows = [
      ['↑ ↓', 'kør frem og tilbage'],
      ['← →', 'drej tanken'],
      ['A  D', 'drej kanontårnet'],
      ['MELLEMRUM', 'skyd – når ringen er grøn'],
      ['X', 'læg en mine bag dig'],
      ['P · M · ESC', 'pause · lyd · menu'],
    ];
    rows.forEach(([k, v], i) => {
      this.text(ctx, k, W / 2 - 30, 210 + i * 36, 22, '#7dff8a', 'right');
      this.text(ctx, v, W / 2 - 10, 210 + i * 36, 22, '#e8efe6', 'left', false);
    });

    // banevælger
    const L = LEVELS[game.startLevel];
    const y = 470;
    this.text(ctx, '◀', W / 2 - 250, y, 34, game.startLevel > 0 ? '#ffe08a' : 'rgba(255,255,255,0.2)');
    this.text(ctx, '▶', W / 2 + 250, y, 34, game.startLevel < game.unlocked - 1 ? '#ffe08a' : 'rgba(255,255,255,0.2)');
    this.text(ctx, `Bane ${game.startLevel + 1}: ${L.name}`, W / 2, y, 32, '#fff');
    this.stars(ctx, W / 2, y + 42, 3, game.stars[game.startLevel] || 0, 28);
    const blink = Math.sin(game.t * 4) > -0.3;
    if (blink) this.text(ctx, 'Tryk MELLEMRUM for at køre ud!', W / 2, 580, 28, '#7dff8a');
    this.text(ctx, '← → vælg bane', W / 2, 614, 16, 'rgba(255,255,255,0.6)', 'center', false);
  },

  intro(ctx, game, W, H) {
    this.card(ctx, W, H, 620, 300);
    this.text(ctx, `Bane ${game.levelIndex + 1}`, W / 2, H / 2 - 92, 24, '#ffe08a');
    this.text(ctx, game.level.name, W / 2, H / 2 - 48, 46, '#fff');
    const n = game.enemies.length;
    this.text(ctx, `${n} fjendtlig${n > 1 ? 'e' : ''} tank${n > 1 ? 's' : ''} gemmer sig i tågen`, W / 2, H / 2 - 8, 20, '#ffb3a6', 'center', false);
    this.wrap(ctx, game.level.tip, W / 2, H / 2 + 30, 540, 26, 19, '#e8efe6');
    if (Math.sin(game.t * 4) > -0.3) this.text(ctx, 'Tryk MELLEMRUM for at starte', W / 2, H / 2 + 125, 24, '#7dff8a');
  },

  paused(ctx, W, H) {
    this.card(ctx, W, H, 420, 180);
    this.text(ctx, 'Pause', W / 2, H / 2 - 10, 48, '#ffe08a');
    this.text(ctx, 'P fortsæt · ESC menu', W / 2, H / 2 + 40, 20, '#e8efe6', 'center', false);
  },

  won(ctx, game, W, H) {
    this.card(ctx, W, H, 560, 300);
    this.text(ctx, 'Sejr! 🎉', W / 2, H / 2 - 80, 50, '#ffe08a');
    this.text(ctx, `Du klarede ${game.level.name}`, W / 2, H / 2 - 36, 22, '#e8efe6', 'center', false);
    const shown = game.wonStars.filter((s) => s.shown).length;
    this.stars(ctx, W / 2, H / 2 + 30, 3, Math.min(shown, game.wonCount), 52);
    const msg = game.hitsTaken === 0 ? 'Ikke en eneste skramme!' : game.hitsTaken === 1 ? 'Kun én skramme!' : `Du blev ramt ${game.hitsTaken} gange`;
    this.text(ctx, msg, W / 2, H / 2 + 76, 20, '#e8efe6', 'center', false);
    if (game.stateTime > 1.2) {
      const last = game.levelIndex + 1 >= LEVELS.length;
      this.text(ctx, last ? 'MELLEMRUM: videre' : 'MELLEMRUM: næste bane', W / 2, H / 2 + 118, 22, '#7dff8a');
      this.text(ctx, 'R: prøv igen · ESC: menu', W / 2, H / 2 + 142, 15, 'rgba(255,255,255,0.6)', 'center', false);
    }
  },

  lost(ctx, game, W, H) {
    this.card(ctx, W, H, 540, 250);
    this.text(ctx, 'Øv – tanken gik i stykker', W / 2, H / 2 - 50, 34, '#ffb3a6');
    this.wrap(ctx, 'Tip: Skyd først, når ringen er grøn – og gem dig bag et hus, mens kanonen lader.', W / 2, H / 2 - 6, 460, 24, 18, '#e8efe6');
    if (game.stateTime > 1) this.text(ctx, 'MELLEMRUM: prøv igen', W / 2, H / 2 + 80, 24, '#7dff8a');
    this.text(ctx, 'ESC: menu', W / 2, H / 2 + 106, 15, 'rgba(255,255,255,0.6)', 'center', false);
  },

  finale(ctx, game, W, H) {
    this.card(ctx, W, H, 640, 300);
    this.text(ctx, '🏆 Tank-mester! 🏆', W / 2, H / 2 - 70, 48, '#ffe08a');
    const total = game.stars.reduce((a, b) => a + (b || 0), 0);
    this.text(ctx, `Du har klaret alle ${LEVELS.length} baner`, W / 2, H / 2 - 20, 24, '#e8efe6', 'center', false);
    this.text(ctx, `★ ${total} af ${LEVELS.length * 3} stjerner`, W / 2, H / 2 + 26, 30, '#ffd23f');
    if (game.stateTime > 2) this.text(ctx, 'MELLEMRUM: til menuen', W / 2, H / 2 + 100, 22, '#7dff8a');
  },
};
