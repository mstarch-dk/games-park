// Tågen ("fog of war"): det din tank kan se lige nu, det du har set før, og det du aldrig har set.
// Sigtbarheden findes ved at sende hundredvis af stråler ud fra tanken – de stopper ved huse,
// mure, træer og tykke buske.
const FOG_SCALE = 0.125;  // tågen tegnes i lav opløsning og strækkes – så bliver kanterne bløde
const RAYS = 540;
const MINI = 3;
const FOG_MARGIN = 48;     // tågen tegnes lidt større end skærmen, så sløringen ikke giver lyse kanter           // pixels pr. felt på minikortet

const Fog = {
  init(map, W, H) {
    this.map = map;
    this.W = W; this.H = H;
    this.canvas = document.createElement('canvas');
    this.canvas.width = Math.ceil((W + FOG_MARGIN * 2) * FOG_SCALE);
    this.canvas.height = Math.ceil((H + FOG_MARGIN * 2) * FOG_SCALE);
    this.fctx = this.canvas.getContext('2d');
    this.poly = [];
    this.seenComps = new Set();
    this.origin = { x: 0, y: 0 };
    this.R = 300;
    this.buildComponents(map);
    this.buildMini(map);
  },

  // Sammenhængende huse/mure tælles som ét – ser man en del af huset, ser man hele taget.
  buildComponents(map) {
    const comp = new Int32Array(map.w * map.h).fill(-1);
    const comps = [];
    for (let i = 0; i < map.tiles.length; i++) {
      const c = map.tiles[i];
      if (!OPAQUE[c] || comp[i] >= 0) continue;
      const id = comps.length, list = [], st = [i];
      comp[i] = id;
      while (st.length) {
        const j = st.pop();
        list.push(j);
        if (c === 'T') continue; // træer står hver for sig
        const x = j % map.w, y = Math.floor(j / map.w);
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const k = map.idx(x + dx, y + dy);
          if (k >= 0 && comp[k] < 0 && map.tiles[k] === c) { comp[k] = id; st.push(k); }
        }
      }
      comps.push(list);
    }
    map.comp = comp;
    map.comps = comps;
  },

  buildMini(map) {
    const c = document.createElement('canvas');
    c.width = map.w * MINI; c.height = map.h * MINI;
    const x = c.getContext('2d');
    const col = { '.': '#5f8f45', '=': '#8a8a8a', '#': '#b5523f', 'W': '#a3a39a', 'T': '#2f5e2a', 'b': '#3f7a35', '~': '#3d7fc4' };
    for (let ty = 0; ty < map.h; ty++) for (let tx = 0; tx < map.w; tx++) {
      x.fillStyle = col[map.at(tx, ty)] || '#5f8f45';
      x.fillRect(tx * MINI, ty * MINI, MINI, MINI);
    }
    this.mini = c;
    const f = document.createElement('canvas');
    f.width = c.width; f.height = c.height;
    this.miniFog = f;
    this.miniFogCtx = f.getContext('2d');
    this.miniFogCtx.fillStyle = '#111';
    this.miniFogCtx.fillRect(0, 0, f.width, f.height);
  },

  explore(tx, ty) {
    const i = this.map.idx(tx, ty);
    if (i < 0 || this.map.explored[i]) return;
    this.map.explored[i] = 1;
    this.miniFogCtx.clearRect(tx * MINI, ty * MINI, MINI, MINI);
  },

  // Regn ud hvad der kan ses fra viewer lige nu.
  compute(viewer, R) {
    const map = this.map;
    this.origin = { x: viewer.x, y: viewer.y };
    this.R = R;
    this.poly.length = 0;
    this.seenComps.clear();
    const onTile = (tx, ty) => this.explore(tx, ty);
    for (let i = 0; i < RAYS; i++) {
      const a = (i / RAYS) * Math.PI * 2;
      const dx = Math.cos(a), dy = Math.sin(a);
      const r = map.castRay(viewer.x, viewer.y, dx, dy, R, onTile);
      if (r.solid) {
        const ci = map.comp[map.idx(r.tx, r.ty)];
        if (ci >= 0) this.seenComps.add(ci);
      }
      const d = r.solid ? r.d + 2 : r.d;
      this.poly.push(viewer.x + dx * d, viewer.y + dy * d);
    }
  },

  draw(ctx, view, night) {
    const map = this.map, f = this.fctx, s = FOG_SCALE, M = FOG_MARGIN;
    const cam = { x: view.x - M, y: view.y - M };
    f.globalCompositeOperation = 'source-over';
    f.clearRect(0, 0, this.canvas.width, this.canvas.height);
    const tx0 = Math.floor(cam.x / TILE), ty0 = Math.floor(cam.y / TILE);
    const tx1 = Math.ceil((cam.x + this.W + 2 * M) / TILE), ty1 = Math.ceil((cam.y + this.H + 2 * M) / TILE);
    const ts = TILE * s;
    f.fillStyle = night ? 'rgba(6,8,22,0.98)' : 'rgba(14,18,24,0.96)';
    f.beginPath();
    for (let ty = ty0; ty <= ty1; ty++) for (let tx = tx0; tx <= tx1; tx++) {
      const i = map.idx(tx, ty);
      if (i >= 0 && map.explored[i]) continue;
      f.rect((tx * TILE - cam.x) * s, (ty * TILE - cam.y) * s, ts + 0.5, ts + 0.5);
    }
    f.fill();
    f.fillStyle = night ? 'rgba(6,8,22,0.8)' : 'rgba(14,18,24,0.6)';
    f.beginPath();
    for (let ty = ty0; ty <= ty1; ty++) for (let tx = tx0; tx <= tx1; tx++) {
      const i = map.idx(tx, ty);
      if (i < 0 || !map.explored[i]) continue;
      f.rect((tx * TILE - cam.x) * s, (ty * TILE - cam.y) * s, ts + 0.5, ts + 0.5);
    }
    f.fill();

    // Skær det synlige område ud af tågen – blødt mod kanten af synsvidden.
    f.globalCompositeOperation = 'destination-out';
    const ox = (this.origin.x - cam.x) * s, oy = (this.origin.y - cam.y) * s;
    const g = f.createRadialGradient(ox, oy, 0, ox, oy, this.R * s);
    const inner = night ? 'rgba(0,0,0,0.88)' : 'rgba(0,0,0,1)';
    g.addColorStop(0, inner);
    g.addColorStop(0.72, inner);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    f.fillStyle = g;
    f.beginPath();
    const p = this.poly;
    f.moveTo((p[0] - cam.x) * s, (p[1] - cam.y) * s);
    for (let i = 2; i < p.length; i += 2) f.lineTo((p[i] - cam.x) * s, (p[i + 1] - cam.y) * s);
    f.closePath();
    f.fill();
    // Hustage og mure man kan se en side af.
    f.beginPath();
    for (const ci of this.seenComps) {
      for (const i of map.comps[ci]) {
        const tx = i % map.w, ty = Math.floor(i / map.w);
        f.rect((tx * TILE - cam.x) * s, (ty * TILE - cam.y) * s, ts, ts);
      }
    }
    f.fill();

    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.filter = 'blur(6px)'; // bløde tågekanter (browsere uden filter tegner bare skarpt)
    ctx.drawImage(this.canvas, -M, -M, this.W + 2 * M, this.H + 2 * M);
    ctx.restore();
  },

  // Er punktet inde i det synlige område lige nu?
  sees(pt, map) {
    if (dist(pt, this.origin) > this.R) return false;
    return map.los(this.origin, pt);
  },
};
