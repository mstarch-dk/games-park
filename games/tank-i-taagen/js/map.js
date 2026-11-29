// Kortet: felter, kollision, synslinjer (stråler) og vejfinding for fjenderne.
const TILE = 40;
const SOLID = { '#': 1, 'W': 1, 'T': 1, '~': 1, 'X': 1 }; // kan ikke køres igennem
const OPAQUE = { '#': 1, 'W': 1, 'T': 1, 'X': 1 };        // kan ikke ses eller skydes igennem

function angDiff(a, b) { // korteste vinkel fra b til a
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}
function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
function dist(a, b) { return Math.hypot(a.x - b.x, a.y - b.y); }
function rnd(a, b) { return a + Math.random() * (b - a); }
function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }

class GameMap {
  constructor(def) {
    const rows = def.map;
    this.h = rows.length;
    this.w = Math.max(...rows.map((r) => r.length));
    this.pw = this.w * TILE;
    this.ph = this.h * TILE;
    this.tiles = new Array(this.w * this.h);
    this.mines = [];
    this.repairs = [];
    this.enemyStarts = [];
    this.playerStart = { x: TILE * 1.5, y: TILE * 1.5 };
    for (let y = 0; y < this.h; y++) {
      for (let x = 0; x < this.w; x++) {
        let c = rows[y][x] || '.';
        const cx = (x + 0.5) * TILE, cy = (y + 0.5) * TILE;
        if (c === 'P') { this.playerStart = { x: cx, y: cy }; c = '.'; }
        else if (c === 'E') { this.enemyStarts.push({ x: cx, y: cy }); c = '.'; }
        else if (c === 'm') { this.mines.push({ x: cx, y: cy, owner: 'map', arm: 0, known: false }); c = '.'; }
        else if (c === '+') { this.repairs.push({ x: cx, y: cy, taken: false }); c = '.'; }
        // Mine/kasse/start på en vej: behold vejen under den.
        if (c === '.' && this.roadNeighbours(rows, x, y) >= 2 && rows[y][x] !== '.') c = '=';
        this.tiles[y * this.w + x] = c;
      }
    }
    this.explored = new Uint8Array(this.w * this.h);
    this.mineCost = new Uint8Array(this.w * this.h);
    for (const m of this.mines) {
      const tx = Math.floor(m.x / TILE), ty = Math.floor(m.y / TILE);
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const i = this.idx(tx + dx, ty + dy);
        if (i >= 0) this.mineCost[i] = Math.max(this.mineCost[i], dx === 0 && dy === 0 ? 40 : 4);
      }
    }
  }

  roadNeighbours(rows, x, y) {
    let n = 0;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const r = rows[y + dy];
      if (r && r[x + dx] === '=') n++;
    }
    return n;
  }

  idx(tx, ty) { return tx < 0 || ty < 0 || tx >= this.w || ty >= this.h ? -1 : ty * this.w + tx; }
  at(tx, ty) { const i = this.idx(tx, ty); return i < 0 ? 'X' : this.tiles[i]; }
  tileAt(px, py) { return this.at(Math.floor(px / TILE), Math.floor(py / TILE)); }
  solidAt(px, py) { return !!SOLID[this.tileAt(px, py)]; }
  opaqueAt(px, py) { return !!OPAQUE[this.tileAt(px, py)]; }

  // Rammer en cirkel (tank) noget fast?
  circleHits(x, y, r) {
    const x0 = Math.floor((x - r) / TILE), x1 = Math.floor((x + r) / TILE);
    const y0 = Math.floor((y - r) / TILE), y1 = Math.floor((y + r) / TILE);
    for (let ty = y0; ty <= y1; ty++) {
      for (let tx = x0; tx <= x1; tx++) {
        if (!SOLID[this.at(tx, ty)]) continue;
        const nx = clamp(x, tx * TILE, tx * TILE + TILE), ny = clamp(y, ty * TILE, ty * TILE + TILE);
        if ((x - nx) * (x - nx) + (y - ny) * (y - ny) < r * r) return true;
      }
    }
    return false;
  }

  // Stråle fra (x0,y0) i retningen (dx,dy) (enhedsvektor). Stopper ved huse/mure/træer,
  // og når den er gået ind i en busk nr. 2 i træk. onTile(tx,ty) kaldes for hvert felt den ser.
  castRay(x0, y0, dx, dy, maxD, onTile) {
    let tx = Math.floor(x0 / TILE), ty = Math.floor(y0 / TILE);
    const stepX = dx > 0 ? 1 : -1, stepY = dy > 0 ? 1 : -1;
    const tdx = dx !== 0 ? Math.abs(TILE / dx) : Infinity;
    const tdy = dy !== 0 ? Math.abs(TILE / dy) : Infinity;
    let tmx = dx > 0 ? ((tx + 1) * TILE - x0) / dx : dx < 0 ? (tx * TILE - x0) / dx : Infinity;
    let tmy = dy > 0 ? ((ty + 1) * TILE - y0) / dy : dy < 0 ? (ty * TILE - y0) / dy : Infinity;
    let inStartBush = this.at(tx, ty) === 'b';
    let bushes = 0;
    if (onTile) onTile(tx, ty);
    for (let n = 0; n < 200; n++) {
      let t;
      if (tmx < tmy) { t = tmx; tmx += tdx; tx += stepX; } else { t = tmy; tmy += tdy; ty += stepY; }
      if (t >= maxD) return { d: maxD, tx: -1, ty: -1 };
      const c = this.at(tx, ty);
      if (onTile) onTile(tx, ty);
      if (OPAQUE[c]) return { d: t, tx, ty, solid: true };
      if (c === 'b') {
        if (inStartBush) continue;
        bushes++;
        if (bushes >= 2) return { d: t, tx, ty, solid: false };
      } else {
        inStartBush = false;
        bushes = 0;
      }
    }
    return { d: maxD, tx: -1, ty: -1 };
  }

  // Kan man se fra a til b?
  los(a, b) {
    const d = dist(a, b);
    if (d < 1) return true;
    const r = this.castRay(a.x, a.y, (b.x - a.x) / d, (b.y - a.y) / d, d);
    return r.d >= d - 0.5;
  }

  inBush(p) { return this.tileAt(p.x, p.y) === 'b'; }

  // A*-vejfinding på felterne. avoidMines: fjenderne kender deres egne minefelter.
  findPath(from, to, avoidMines) {
    const w = this.w, h = this.h;
    const sx = Math.floor(from.x / TILE), sy = Math.floor(from.y / TILE);
    let gx = Math.floor(to.x / TILE), gy = Math.floor(to.y / TILE);
    if (SOLID[this.at(gx, gy)]) {
      const near = this.nearestOpen(gx, gy);
      if (!near) return null;
      gx = near.x; gy = near.y;
    }
    const start = sy * w + sx, goal = gy * w + gx;
    const g = new Float32Array(w * h).fill(Infinity);
    const came = new Int32Array(w * h).fill(-1);
    const closed = new Uint8Array(w * h);
    const open = [start];
    g[start] = 0;
    const hfun = (i) => Math.hypot((i % w) - gx, Math.floor(i / w) - gy);
    const f = new Float32Array(w * h).fill(Infinity);
    f[start] = hfun(start);
    const dirs = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.41], [1, -1, 1.41], [-1, 1, 1.41], [-1, -1, 1.41]];
    while (open.length) {
      let bi = 0;
      for (let i = 1; i < open.length; i++) if (f[open[i]] < f[open[bi]]) bi = i;
      const cur = open[bi];
      open[bi] = open[open.length - 1];
      open.pop();
      if (cur === goal) break;
      if (closed[cur]) continue;
      closed[cur] = 1;
      const cx = cur % w, cy = Math.floor(cur / w);
      for (const [dx, dy, cost] of dirs) {
        const nx = cx + dx, ny = cy + dy;
        if (SOLID[this.at(nx, ny)]) continue;
        if (dx && dy && (SOLID[this.at(cx + dx, cy)] || SOLID[this.at(cx, cy + dy)])) continue;
        const ni = ny * w + nx;
        if (closed[ni]) continue;
        let c = cost + this.wallCost(nx, ny);
        if (avoidMines) c += this.mineCost[ni];
        const ng = g[cur] + c;
        if (ng < g[ni]) {
          g[ni] = ng; came[ni] = cur; f[ni] = ng + hfun(ni);
          open.push(ni);
        }
      }
    }
    if (came[goal] < 0 && goal !== start) return null;
    const path = [];
    for (let i = goal; i !== start && i >= 0; i = came[i]) path.push({ x: (i % w + 0.5) * TILE, y: (Math.floor(i / w) + 0.5) * TILE });
    path.reverse();
    return path;
  }

  // Lidt dyrere at køre helt op ad mure – så sidder fjenderne ikke fast i hjørner.
  wallCost(x, y) {
    let n = 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (SOLID[this.at(x + dx, y + dy)]) n++;
    return n ? 0.6 : 0;
  }

  nearestOpen(tx, ty) {
    for (let r = 1; r < 6; r++) {
      for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
        if (!SOLID[this.at(tx + dx, ty + dy)]) return { x: tx + dx, y: ty + dy };
      }
    }
    return null;
  }

  randomOpenPoint() {
    for (let n = 0; n < 200; n++) {
      const tx = Math.floor(Math.random() * this.w), ty = Math.floor(Math.random() * this.h);
      const i = this.idx(tx, ty);
      if (!SOLID[this.tiles[i]] && !this.mineCost[i]) return { x: (tx + 0.5) * TILE, y: (ty + 0.5) * TILE };
    }
    return { x: this.playerStart.x, y: this.playerStart.y };
  }
}
