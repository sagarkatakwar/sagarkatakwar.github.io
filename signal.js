// A sensor signal you can cut. A Kalman filter fills the part that is missing.
//
// The signal is simulated: a slow wobble pushed around by random noise. The filter
// is told how the signal behaves, but it only ever sees the readings.

const STEP = 0.1;           // seconds
const LENGTH = 30;          // seconds shown
const STEPS = LENGTH / STEP;
const EVERY = 3;            // one reading every 0.3 s
const NOISE = 0.25;         // spread of the reading error
const PERIOD = 6, DAMPING = 0.12;

const W = (2 * Math.PI) / PERIOD;
const DRIVE = Math.sqrt(4 * DAMPING * W ** 3); // keeps the signal's usual size near 1
const DECAY = 1 - 2 * DAMPING * W * STEP;

function randomSource(seed) {
  const uniform = () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return () => Math.sqrt(-2 * Math.log(1 - uniform())) * Math.cos(2 * Math.PI * uniform());
}

function makeSignal(seed) {
  const normal = randomSource(seed);
  const real = [], readings = [];
  let x = normal(), v = normal() * W;
  for (let i = 0; i <= STEPS; i++) {
    if (i) {
      v = -W * W * STEP * x + DECAY * v + DRIVE * Math.sqrt(STEP) * normal();
      x += STEP * v;
    }
    real.push(x);
    readings.push(i % EVERY === 0 ? x + NOISE * normal() : null);
  }
  return { real, readings };
}

// Returns the estimate and its standard deviation at every step.
function follow(readings, hidden) {
  const q = DRIVE * DRIVE * STEP;
  let x = 0, v = 0, pxx = 1, pxv = 0, pvv = W * W;
  return readings.map((reading, i) => {
    if (i) {
      const a = -W * W * STEP;
      const newV = a * x + DECAY * v;
      const vv = a * a * pxx + 2 * a * DECAY * pxv + DECAY * DECAY * pvv + q;
      const xv = a * pxx + DECAY * pxv;
      x += STEP * newV;
      v = newV;
      pxx += 2 * STEP * xv + STEP * STEP * vv;
      pxv = xv + STEP * vv;
      pvv = vv;
    }
    if (reading !== null && !hidden(i)) {
      const total = pxx + NOISE * NOISE, kx = pxx / total, kv = pxv / total, miss = reading - x;
      x += kx * miss;
      v += kv * miss;
      pvv -= kv * pxv;
      pxv -= kx * pxv;
      pxx -= kx * pxx;
    }
    return { x, spread: Math.sqrt(pxx) };
  });
}

if (typeof document !== "undefined") start();

function start() {
  const $ = (id) => document.getElementById(id);
  const plot = $("plot"), from = $("from"), size = $("size"), tip = $("tip");
  let seed = 1, signal = makeSignal(seed);
  let gap = [11, 17], hover = null, dragFrom = null, estimate = [];

  const left = 6, right = 6, top = 10, bottom = 26, high = 3.6;
  let width = 0, height = 0;
  const x = (seconds) => left + (seconds / LENGTH) * (width - left - right);
  const y = (value) => top + ((high - value) / (2 * high)) * (height - top - bottom);
  const line = (values, a, b) => {
    const points = [];
    for (let i = a; i <= b; i++) points.push(`${x(i * STEP).toFixed(1)} ${y(values(i)).toFixed(1)}`);
    return points.join("L");
  };

  function draw() {
    width = plot.clientWidth;
    height = width < 560 ? 230 : 300;
    const hidden = (i) => i * STEP >= gap[0] && i * STEP <= gap[1];
    estimate = follow(signal.readings, hidden);
    const cut = gap[1] - gap[0] > 0.05;
    const parts = [];

    if (cut) {
      parts.push(`<rect class="gap" x="${x(gap[0])}" y="${top}" width="${x(gap[1]) - x(gap[0])}" height="${height - top - bottom}"/>`);
      if (x(gap[1]) - x(gap[0]) > 100) {
        parts.push(`<text class="gap-label" x="${(x(gap[0]) + x(gap[1])) / 2}" y="${height - bottom - 9}" text-anchor="middle">Sensor hidden</text>`);
      }
    }
    for (let t = 0; t <= LENGTH; t += 5) {
      const anchor = t === 0 ? "start" : t === LENGTH ? "end" : "middle";
      parts.push(`<path class="tick" d="M${x(t)} ${height - bottom}v5"/><text x="${x(t)}" y="${height - 6}" text-anchor="${anchor}">${t} s</text>`);
    }
    parts.push(`<path class="axis" d="M${left} ${height - bottom}H${width - right}"/>`);

    const upper = line((i) => Math.min(high, estimate[i].x + 2 * estimate[i].spread), 0, STEPS);
    const lower = [];
    for (let i = STEPS; i >= 0; i--) lower.push(`${x(i * STEP).toFixed(1)} ${y(Math.max(-high, estimate[i].x - 2 * estimate[i].spread)).toFixed(1)}`);
    parts.push(`<path class="band" d="M${upper}L${lower.join("L")}z"/>`);
    parts.push(`<path class="real" d="M${line((i) => signal.real[i], 0, STEPS)}"/>`);
    signal.readings.forEach((r, i) => {
      if (r !== null && !hidden(i)) parts.push(`<circle class="reading" cx="${x(i * STEP).toFixed(1)}" cy="${y(r).toFixed(1)}" r="2.2"/>`);
    });
    parts.push(`<path class="estimate" d="M${line((i) => estimate[i].x, 0, STEPS)}"/>`);

    if (hover !== null && dragFrom === null) {
      const at = x(hover * STEP);
      parts.push(`<path class="cross" d="M${at} ${top}V${height - bottom}"/><circle class="dot" cx="${at}" cy="${y(estimate[hover].x)}" r="4.5"/>`);
      tip.textContent = `${(hover * STEP).toFixed(1)} s: estimate ${estimate[hover].x.toFixed(2)}, real ${signal.real[hover].toFixed(2)}`;
      tip.hidden = false;
      tip.style.left = `${Math.max(0, Math.min(width - tip.offsetWidth, at - tip.offsetWidth / 2))}px`;
    } else {
      tip.hidden = true;
    }
    plot.innerHTML = `<svg viewBox="0 0 ${width} ${height}" height="${height}" aria-hidden="true">${parts.join("")}</svg>`;

    from.value = gap[0];
    size.value = gap[1] - gap[0];
    $("from-value").textContent = `${gap[0].toFixed(1)} s`;
    $("size-value").textContent = `${(gap[1] - gap[0]).toFixed(1)} s`;
    describe(hidden, cut);
  }

  function describe(hidden, cut) {
    if (!cut) {
      $("result").textContent = "The sensor is never hidden. Drag across the plot to cut it.";
      return;
    }
    let worst = 0, inside = 0, n = 0;
    estimate.forEach((e, i) => {
      if (!hidden(i)) return;
      const miss = Math.abs(e.x - signal.real[i]);
      worst = Math.max(worst, miss);
      inside += miss <= 2 * e.spread;
      n++;
    });
    $("result").textContent = `Sensor hidden for ${(gap[1] - gap[0]).toFixed(1)} s. The estimate was off by ${worst.toFixed(2)} at worst, `
      + `and the real signal was inside the shaded range ${Math.round((100 * inside) / n)}% of that time.`;
  }

  const secondsAt = (event) => {
    const box = plot.getBoundingClientRect();
    const t = ((event.clientX - box.left - left) / (box.width - left - right)) * LENGTH;
    return Math.min(LENGTH, Math.max(0, Math.round(t * 10) / 10));
  };
  plot.addEventListener("pointerdown", (e) => {
    if (e.button) return;
    dragFrom = secondsAt(e);
    plot.setPointerCapture(e.pointerId);
  });
  plot.addEventListener("pointermove", (e) => {
    const t = secondsAt(e);
    hover = Math.round(t / STEP);
    if (dragFrom !== null && Math.abs(t - dragFrom) > 0.2) gap = [Math.min(dragFrom, t), Math.max(dragFrom, t)];
    draw();
  });
  const release = () => { dragFrom = null; draw(); };
  plot.addEventListener("pointerup", release);
  plot.addEventListener("pointercancel", release);
  plot.addEventListener("pointerleave", () => { hover = null; draw(); });

  // The sliders do the same job for keyboards and screen readers.
  from.addEventListener("input", () => {
    const length = gap[1] - gap[0], a = Math.min(Number(from.value), LENGTH - length);
    gap = [a, a + length];
    draw();
  });
  size.addEventListener("input", () => {
    const length = Number(size.value), a = Math.min(gap[0], LENGTH - length);
    gap = [a, a + length];
    draw();
  });
  $("another").addEventListener("click", () => {
    signal = makeSignal(++seed);
    draw();
  });
  new ResizeObserver(() => { if (plot.clientWidth !== width) draw(); }).observe(plot);
  draw();
}
