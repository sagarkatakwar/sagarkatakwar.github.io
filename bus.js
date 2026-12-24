// The GPS cut on the home page. The filter is the one from my bus app, moved from Dart to JavaScript.
// Distances are in metres and times in seconds.

class Route {
  constructor(points) {
    this.p = points;
    this.d = [0];
    for (let i = 1; i < points.length; i++) {
      this.d.push(this.d[i - 1] + Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]));
    }
    this.length = this.d.at(-1);
  }

  at(along) {
    const d = Math.min(Math.max(along, 0), this.length);
    let lo = 1, hi = this.d.length - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (this.d[mid] < d) lo = mid + 1; else hi = mid;
    }
    const [a, b] = [this.p[lo - 1], this.p[lo]];
    const t = (d - this.d[lo - 1]) / (this.d[lo] - this.d[lo - 1]);
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  }

  nearest([x, y], from = 0, to = this.length) {
    let best = null;
    for (let i = 1; i < this.p.length; i++) {
      if (this.d[i] < from || this.d[i - 1] > to) continue;
      const [ax, ay] = this.p[i - 1], dx = this.p[i][0] - ax, dy = this.p[i][1] - ay, size = this.d[i] - this.d[i - 1];
      const t = Math.min(Math.max(((x - ax) * dx + (y - ay) * dy) / (size * size), 0), 1);
      const off = Math.hypot(x - ax - t * dx, y - ay - t * dy);
      if (!best || off < best.off) best = { off, along: Math.min(Math.max(this.d[i - 1] + t * size, from), to) };
    }
    return best;
  }
}

const SETTLE = 20; // seconds for the speed to return to usual
const SPREAD = 6;

class Filter {
  constructor(route) {
    Object.assign(this, { route, s: null, v: 0, t: 0, lastGps: 0, pss: 0, psv: 0, pvv: 0, usual: 6 });
  }

  addGps(point, t, speed, accuracy) {
    if (this.s === null) {
      const match = this.route.nearest(point);
      return Object.assign(this, { s: match.along, v: speed, t, lastGps: t, pss: accuracy ** 2, psv: 0, pvv: 2.25 });
    }
    this.advance(t);
    const reach = 100 + 4 * Math.sqrt(this.pss);
    const match = this.route.nearest(point, Math.max(0, this.s - reach), Math.min(this.route.length, this.s + reach));
    if (!match || match.off > Math.max(50, 3 * accuracy)) return this;
    this.lastGps = t;
    this.correct(match.along - this.s, Math.max(3, accuracy) ** 2, true);
    this.correct(speed - this.v, 2.25, false);
    this.usual += (speed - this.usual) * 0.003;
    return this;
  }

  at(t) {
    const f = Object.assign(new Filter(this.route), this);
    if (t > f.t) f.advance(t);
    return { along: f.s, error: Math.sqrt(f.pss), quiet: Math.max(0, t - this.lastGps) };
  }

  advance(t) {
    const dt = t - this.t, a = Math.exp(-dt / SETTLE), reach = SETTLE * (1 - a), q = SPREAD ** 2;
    const { pss, psv, pvv } = this;
    this.t = t;
    this.s += this.usual * dt + (this.v - this.usual) * reach;
    this.v = this.usual + (this.v - this.usual) * a;
    this.pss = pss + 2 * reach * psv + reach ** 2 * pvv + q * SETTLE * (2 * dt - SETTLE * (3 - 4 * a + a * a));
    this.psv = a * (psv + reach * pvv) + q * SETTLE * (1 - a) ** 2;
    this.pvv = a * a * pvv + q * (1 - a * a);
    this.keepOnRoute();
  }

  correct(difference, noise, position) {
    const { pss, psv, pvv } = this;
    const total = (position ? pss : pvv) + noise;
    const ks = (position ? pss : psv) / total, kv = (position ? psv : pvv) / total;
    this.s += ks * difference;
    this.v += kv * difference;
    this.pss = pss - ks * (position ? pss : psv);
    this.psv = psv - ks * (position ? psv : pvv);
    this.pvv = pvv - kv * (position ? psv : pvv);
    this.keepOnRoute();
  }

  keepOnRoute() {
    this.s = Math.min(Math.max(this.s, 0), this.route.length);
    if (this.v < 0) this.v = 0;
  }
}

class Ride {
  constructor(route, along = 0) {
    Object.assign(this, { route, along, speed: 6, target: 8, change: 40, t: 0, east: 0, north: 0 });
  }

  // One second of driving. Returns what the GPS would say.
  step() {
    const normal = () => Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(2 * Math.PI * Math.random());
    if (this.t >= this.change) {
      const stop = Math.random() < 0.25;
      this.target = stop ? 0 : 5 + Math.random() * 9;
      this.change = this.t + (stop ? 15 + Math.random() * 45 : 30 + Math.random() * 70);
    }
    this.speed += Math.min(Math.max(this.target - this.speed, -1.5), 1);
    this.along += this.speed;
    this.t++;
    // GPS errors wander slowly, they are not fresh noise every second.
    this.east = 0.95 * this.east + 1.55 * normal();
    this.north = 0.95 * this.north + 1.55 * normal();
    const [x, y] = this.route.at(this.along);
    return { point: [x + this.east, y + this.north], speed: Math.max(0, this.speed + 0.3 * normal()) };
  }
}

const GIVE_UP = 300;
const RATE = 20; // times normal speed

function startMap(map) {
  const $ = (id) => document.getElementById(id);
  const { points, scale, left, top } = JSON.parse($("route-data").textContent);
  const route = new Route(points);
  const place = ([x, y]) => [left + x * scale, top - y * scale];
  const lens = $("lens"), near = $("near"), cut = $("cut"), pause = $("pause"), say = $("say"), news = $("news");
  const LENS = { x: 138, y: 296, r: 112 };
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let ride, filter, lost = false, gaveUp = false, running = !calm, visible = true, last = 0, spare = 0, before;

  function begin(along) {
    ride = new Ride(route, along);
    filter = new Filter(route);
    for (let i = 0; i < 60; i++) tick();
  }
  function tick() {
    before = ride.along;
    const gps = ride.step();
    if (!lost) filter.addGps(gps.point, ride.t, gps.speed, 5);
  }
  const put = (el, [x, y]) => { el.setAttribute("cx", x); el.setAttribute("cy", y); };

  function draw() {
    const real = route.at(before + (ride.along - before) * spare);
    const guess = filter.at(ride.t - 1 + spare);
    const [bx, by] = place(route.at(lost ? guess.along : before + (ride.along - before) * spare));
    if (!lost || !gaveUp) put($("thebus"), [bx, by]);
    if (!lost) return;
    const [gx, gy] = route.at(guess.along), off = Math.hypot(real[0] - gx, real[1] - gy);
    const quiet = Math.round(guess.quiet);
    if (quiet >= GIVE_UP) {
      if (!gaveUp) {
        gaveUp = true;
        lens.classList.remove("on");
        say.textContent = news.textContent = "Five minutes without GPS. That is too long to guess, so the app stops and says GPS is lost.";
      }
      return;
    }
    // Zoom out as the circle grows, so it always fits.
    const zoom = LENS.r / Math.max(420, 2.5 * guess.error);
    near.setAttribute("transform", `scale(${zoom}) translate(${-gx} ${gy})`);
    $("unsure").setAttribute("r", 2 * guess.error * zoom);
    put($("truth"), [(real[0] - gx) * zoom, -(real[1] - gy) * zoom]);
    const dx = bx - LENS.x, dy = by - LENS.y, far = Math.hypot(dx, dy) || 1, line = $("pointer");
    line.setAttribute("x1", LENS.x + (dx / far) * LENS.r);
    line.setAttribute("y1", LENS.y + (dy / far) * LENS.r);
    line.setAttribute("x2", bx);
    line.setAttribute("y2", by);
    line.style.display = far > LENS.r ? "" : "none";
    say.textContent = `No GPS for ${quiet} s. Yellow is my estimate, white is where the bus really is. They are ${Math.round(off)} m apart.`;
    return { off, quiet };
  }

  function setLost(on) {
    const end = on || gaveUp ? null : draw();
    lost = on;
    gaveUp = false;
    lens.classList.toggle("on", on);
    cut.textContent = on ? "Bring GPS back" : "Cut the GPS";
    if (on) document.documentElement.dataset.gps = "lost"; else delete document.documentElement.dataset.gps;
    if (on) {
      // The drawing runs up to a second behind the ride, so move on once before measuring the gap.
      for (let i = 0; i < (calm ? 61 : 1); i++) tick();
      draw();
      news.textContent = calm ? say.textContent : "GPS is off. The filter is estimating where the bus is.";
    } else {
      say.textContent = end ? `GPS is back. After ${end.quiet} s without it, the estimate was ${Math.round(end.off)} m off.` : "GPS is back.";
      news.textContent = say.textContent;
      tick();
      draw();
    }
  }

  function frame(now) {
    if (!running || !visible || document.hidden) return (last = 0);
    if (last) spare += (Math.min(now - last, 250) / 1000) * RATE;
    last = now;
    while (spare >= 1) {
      spare--;
      tick();
      if (ride.along > route.length - 60) {
        if (lost) setLost(false);
        begin(0);
      }
    }
    draw();
    requestAnimationFrame(frame);
  }
  const go = () => { if (!last && running) requestAnimationFrame(frame); };

  cut.onclick = () => { setLost(!lost); };
  pause.onclick = () => {
    running = !running;
    pause.textContent = running ? "Pause the bus" : "Move the bus";
    go();
  };
  pause.textContent = running ? "Pause the bus" : "Move the bus";
  $("gps").hidden = false;
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; go(); }).observe(map);
  document.addEventListener("visibilitychange", go);
  begin(route.length * 0.62);
  draw();
  go();
}

const map = document.getElementById("map");
if (map) startMap(map);
