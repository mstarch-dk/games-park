// Fjendernes "hjerne". Fjenderne følger de samme regler som dig:
// de kan ikke se gennem huse, de ser mest fremad (i tårnets retning), de skal lade kanonen,
// og en tank i en busk kan de kun se helt tæt på. Men de HØRER, når du skyder.
const VIEW_HALF = 1.9;      // hvor bredt fjenden ser til hver side af tårnet (radianer, ≈110°)
const NEAR_SENSE = 95;      // så tæt på mærker fjenden dig altid
const BUSH_HIDE = 90;       // så tæt skal man være for at se en tank i en busk
const HEAR_RANGE = 650;     // så langt væk høres et kanonskud

class Brain {
  constructor(tank, cfg) {
    this.t = tank;
    this.cfg = cfg;
    this.state = 'patrol';  // patrol · hunt · search · attack
    this.path = null;
    this.goal = null;
    this.repath = 0;
    this.lastKnown = null;
    this.seeT = 0;          // hvor længe fjenden har set dig
    this.searchT = 0;
    this.stuckT = 0;
    this.backT = 0;
    this.backTurn = 1;
    this.aimOff = 0;
    this.sweep = Math.random() * 6;
    this.icon = null;       // '!' eller '?'
    this.iconT = 0;
  }

  canSee(game, p) {
    const t = this.t;
    if (!p.alive) return false;
    const d = dist(t, p);
    if (d > game.vision) return false;
    if (game.map.inBush(p) && d > BUSH_HIDE) return false;
    if (d > NEAR_SENSE) {
      const a = Math.atan2(p.y - t.y, p.x - t.x);
      if (Math.abs(angDiff(a, t.ta)) > VIEW_HALF) return false;
    }
    return game.map.los(t, p);
  }

  // Noget er hørt eller set af en anden fjende.
  alert(pos, why) {
    if (this.state === 'attack') return;
    this.lastKnown = { x: pos.x + rnd(-40, 40), y: pos.y + rnd(-40, 40) };
    this.state = 'hunt';
    this.goal = null;
    this.setIcon('?');
    void why;
  }

  setIcon(s) { this.icon = s; this.iconT = 1.8; }

  update(dt, game) {
    const t = this.t, p = game.player;
    if (!t.alive) return;
    this.iconT = Math.max(0, this.iconT - dt);
    this.repath -= dt;

    const sees = this.canSee(game, p);
    if (sees) {
      if (this.state !== 'attack') {
        this.state = 'attack';
        this.seeT = 0;
        this.setIcon('!');
        game.onSpotted(this);
      }
      this.seeT += dt;
      this.lastKnown = { x: p.x, y: p.y };
    } else if (this.state === 'attack') {
      this.state = 'hunt';
      this.goal = null;
      this.setIcon('?');
    }

    let throttle = 0, turn = 0, turret = 0;

    if (this.state === 'attack') {
      const d = dist(t, p);
      const want = Math.atan2(p.y - t.y, p.x - t.x) + this.aimOff;
      turret = clamp(angDiff(want, t.ta) * 4, -1, 1);
      // Hold afstand: kør nærmere hvis langt væk, bak hvis for tæt på.
      if (d > 270) {
        ({ throttle, turn } = this.follow(game, p, dt));
      } else if (d < 140) {
        const away = Math.atan2(t.y - p.y, t.x - p.x);
        const diff = angDiff(away + Math.PI, t.a);
        turn = clamp(diff * 2, -1, 1);
        throttle = -0.6;
      }
      const aimed = Math.abs(angDiff(want, t.ta)) < 0.05;
      if (t.loaded && aimed && this.seeT > this.cfg.react) {
        game.fireShell(t);
        this.aimOff = rnd(-this.cfg.aimErr, this.cfg.aimErr);
      }
    } else if (this.state === 'hunt') {
      if (!this.lastKnown || dist(t, this.lastKnown) < 45) {
        this.state = 'search';
        this.searchT = 3.5;
      } else {
        ({ throttle, turn } = this.follow(game, this.lastKnown, dt));
        const look = Math.atan2(this.lastKnown.y - t.y, this.lastKnown.x - t.x);
        turret = clamp(angDiff(look, t.ta) * 3, -1, 1) * 0.7;
      }
    } else if (this.state === 'search') {
      this.searchT -= dt;
      this.sweep += dt;
      turret = Math.sin(this.sweep * 1.3) > 0 ? 0.6 : -0.6;
      if (this.searchT <= 0) { this.state = 'patrol'; this.goal = null; }
    } else { // patrol
      if (!this.goal || dist(t, this.goal) < 40) {
        this.goal = game.map.randomOpenPoint();
        this.path = null;
      }
      ({ throttle, turn } = this.follow(game, this.goal, dt));
      throttle *= 0.7;
      this.sweep += dt;
      const look = t.a + Math.sin(this.sweep * 0.7) * 1.0;
      turret = clamp(angDiff(look, t.ta) * 2, -1, 1) * 0.6;
    }

    // Sidder fast? Bak lidt og drej.
    if (this.backT > 0) {
      this.backT -= dt;
      throttle = -0.8; turn = this.backTurn;
      if (this.backT <= 0) { this.path = null; this.repath = 0; }
    }
    const moved = t.drive(dt, throttle, turn, turret, game.map, game.tanks);
    if (throttle > 0.2 && moved < 0.3 * dt * t.fwd * throttle) this.stuckT += dt; else this.stuckT = Math.max(0, this.stuckT - dt);
    if (this.stuckT > 0.9) { this.stuckT = 0; this.backT = 0.7; this.backTurn = Math.random() < 0.5 ? -1 : 1; }
  }

  // Kør efter et mål via vejfinding.
  follow(game, target, dt) {
    const t = this.t;
    if (!this.path || this.repath <= 0 || !this.pathTarget || dist(this.pathTarget, target) > 60) {
      this.path = game.map.findPath(t, target, true) || [];
      this.pathTarget = { x: target.x, y: target.y };
      this.repath = 1.2;
    }
    while (this.path.length && dist(t, this.path[0]) < 22) this.path.shift();
    const next = this.path[0] || target;
    void dt;
    const want = Math.atan2(next.y - t.y, next.x - t.x);
    const diff = angDiff(want, t.a);
    const turn = clamp(diff * 3, -1, 1);
    const ad = Math.abs(diff);
    const throttle = ad < 0.4 ? 1 : ad < 1.1 ? 0.35 : 0;
    return { throttle, turn };
  }
}
