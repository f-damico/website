"use strict";
const $ = (q) => document.querySelector(q),
  $$ = (q) => Array.from(document.querySelectorAll(q));
const art = $("#art"),
  cv = $("canvas"),
  g = cv.getContext("2d"),
  paper = "#f8f5ed",
  ink = "#1c1a18",
  red = "#ce3d1c",
  quiet = "#625e56";
const { sin, cos, PI, exp, abs, floor, round, min, max, sqrt } = Math,
  T = 2 * PI;
const cap = (a, b = 0, c = 1) => max(b, min(c, a)),
  lerp = (a, b, t) => a + (b - a) * t,
  smooth = (x) => x * x * (3 - 2 * x),
  ease = (a, b, x) => smooth(cap((x - a) / (b - a)));
const seed = Physics.seed;
const R = seed(38007),
  gaussian = () => sqrt(-2 * Math.log(1 - R())) * cos(T * R());
let w = 0,
  h = 0,
  compact = false,
  t = 0,
  chapterTime = 0,
  phase = 0,
  current = 0;
function size() {
  let r = art.getBoundingClientRect();
  w = r.width;
  h = r.height;
  compact = w < 660;
  const d = min(devicePixelRatio || 1, 2.1);
  cv.width = round(w * d);
  cv.height = round(h * d);
  g.setTransform(d, 0, 0, d, 0, 0);
  g.lineCap = "round";
  g.lineJoin = "round";
  const halo = $("#halo"),
    height = $(".controls").offsetTop,
    width = halo.clientWidth;
  halo.style.height = height + "px";
  halo.width = round(width * d);
  halo.height = round(height * d);
  halo.getContext("2d").setTransform(d, 0, 0, d, 0, 0);
  $("#question").style.fontSize = min(width * 0.95, height * 0.96) * 0.088 + "px";
}
function dot(x, y, r, c) {
  g.fillStyle = c;
  g.beginPath();
  g.arc(x, y, r, 0, T);
  g.fill();
}
function ring(x, y, r, c, b = 1) {
  g.strokeStyle = c;
  g.lineWidth = b;
  g.beginPath();
  g.arc(x, y, r, 0, T);
  g.stroke();
}
function line(x1, y1, x2, y2, c, b = 1) {
  g.strokeStyle = c;
  g.lineWidth = b;
  g.beginPath();
  g.moveTo(x1, y1);
  g.lineTo(x2, y2);
  g.stroke();
}
function label(v, x, y, z, c = ink, align = "center", style = "DM") {
  g.font = z + "px " + style;
  g.fillStyle = c;
  g.textAlign = align;
  g.textBaseline = "middle";
  g.fillText(v, x, y);
}
function wash(bounds, vertical = false) {
  let z = vertical ? h : w,
    fade = g.createLinearGradient(0, 0, vertical ? 0 : z, vertical ? z : 0);
  fade.addColorStop(0, "transparent");
  fade.addColorStop(bounds, "#000");
  fade.addColorStop(1 - bounds, "#000");
  fade.addColorStop(1, "transparent");
  g.save();
  g.globalCompositeOperation = "destination-in";
  g.fillStyle = fade;
  g.fillRect(0, 0, w, h);
  g.restore();
}
const bird = new Path2D(
  "M 109 33 L 103 31 Q 99 27 94 29 L 88 31 Q 85 10 40 2 Q 75 13 70 33 Q 64 38 47 41 L 33 42 Q 15 39 2 37 Q 24 43 40 46 Q 24 53 4 63 Q 30 55 48 51 Q 58 51 71 50 Q 67 68 45 84 Q 89 65 91 44 Q 93 41 99 39 L 104 35 Z",
);

// Projection-rule associative memory. Store three patterns as a low-rank matrix
// W = QQᵀ with the self-couplings removed. Rasterize the shapes at the current resolution.
function images(X, Y) {
  const N = X * Y,
    span = min(108, floor(X * 0.79));
  const box = document.createElement("canvas");
  box.width = X;
  box.height = Y;
  const ctx = box.getContext("2d", { willReadFrequently: true }),
    patterns = [];
  const shapes = [
    bird,
    new Path2D(
      "M24 39 A32 32 0 0 1 88 39 Q56 50 24 39 M24 48 Q56 57 88 48 A32 32 0 0 1 24 48 M21 29 C-21 42 21 51 56 50 C91 51 133 42 91 29 C114 42 78 46 56 46 C34 46 -2 42 21 29Z",
    ),
    new Path2D(
      "M51 3 L51 55 L12 55 Z M56 8 Q81 21 93 55 L56 55 Z M4 60 L106 60 L87 74 L22 74 Z M15 79 H98 L93 82 H19 Z",
    ),
  ];
  for (let k = 0; k < 3; k++) {
    ctx.clearRect(0, 0, X, Y);
    ctx.save();
    ctx.translate(X / 2, Y / 2);
    if (k === 1) ctx.rotate(-0.35);
    ctx.scale(span / 112, min(Y * 0.84, span * 0.7) / 86);
    ctx.translate(-56, -43);
    ctx.fill(shapes[k]);
    ctx.restore();
    const data = ctx.getImageData(0, 0, X, Y).data;
    const xi = Int8Array.from({ length: N }, (_, i) => (data[4 * i + 3] > 127 ? 1 : -1));
    patterns.push(xi);
  }
  return patterns;
}
const wordList = ["The", "bird", "above", "the", "trees", "spreads", "its"];
const cols = 6,
  rows = 7;
function netBox(p) {
  let a = ease(3.06, 3.98, p),
    b = ease(4.09, 4.92, p),
    d = ease(5.05, 5.91, p);
  const broad = { x: w * 0.235, y: h * 0.12, ww: w * 0.61, hh: h * 0.76 };
  const lang = compact
    ? { x: w * 0.17, y: h * 0.04, ww: w * 0.66, hh: h * 0.33 }
    : { x: w * 0.103, y: h * 0.14, ww: w * 0.39, hh: h * 0.72 };
  const env = { x: w * 0.078, y: h * 0.36, ww: w * 0.192, hh: h * 0.28 };
  let out = {};
  for (const k in broad) out[k] = lerp(lerp(broad[k], lang[k], a), env[k], b);
  out.x = lerp(out.x, w * 0.5, d);
  out.y = lerp(out.y, h * 0.5, d);
  out.ww *= 1 - d;
  out.hh *= 1 - d;
  return out;
}
// Five spins clamped by a training signal. Each bond averages local pair products.
const examples = [
  [1, 1, -1, 1, -1],
  [-1, -1, -1, 1, 1],
  [1, -1, 1, 1, 1],
  [-1, -1, 1, -1, 1],
];
const bonds = examples.map(() => [0, 0, 0, 0]);
let J = [0, 0, 0, 0];
for (let i = 0; i < 80; i++) {
  let k = i % 4,
    x = examples[k];
  J = J.map((v, j) => 0.72 * v + 0.28 * x[0] * x[j + 1]);
  bonds[k] = J;
}
function training(s, p) {
  const cx = w / 2,
    cy = h / 2,
    time = chapterTime / 3.3,
    k = floor(time) % 4,
    prev = (k + 3) % 4,
    u = time % 1;
  const flip = ease(0.31, 0.44, u),
    change = ease(0.45, 0.7, u),
    pulse = ease(0.05, 0.35, u);
  g.save();
  g.globalAlpha = 1 - ease(0.02, 0.42, p);
  const size = cap(s * 0.131, 10, 16),
    bx = cx - min(0.315 * w, s * 1.64),
    by = cy - s * 0.84;
  label("Training signal", bx, by - 17, size, red, "center", "DM");
  const ex = cx - 0.27 * s,
    ey = cy - 0.27 * s;
  g.setLineDash([2, 4]);
  line(bx, by, ex, ey, "#cb755e", 1.25);
  g.setLineDash([]);
  dot(lerp(bx, ex, pulse), lerp(by, ey, pulse), s * 0.055 * sin(PI * pulse), red);
  const states = [];
  for (let j = 0; j < 4; j++) {
    const dx = round(cos((j * PI) / 2)),
      dy = round(sin((j * PI) / 2));
    const v = lerp(bonds[prev][j], bonds[k][j], change),
      color = v < 0 ? ink : red;
    const point = (d) => [cx + dx * s * d, cy + dy * s * d],
      end = dx ? 0.83 : 0.66;
    line(...point(0.37), ...point(end), color, 1 + abs(v) * s * 0.054);
    if (change > 0 && change < 1) dot(...point(lerp(0.37, end, change)), s * 0.045, red);
    const [x, y] = point(dx ? 0.62 : 0.52);
    label(
      (v < 0 ? "−" : "+") + abs(v).toFixed(2),
      x + (dy ? s * 0.13 : 0),
      y - (dx ? size * 1.36 : 0),
      size,
      color,
      dy ? "left" : "center",
      "Mono",
    );
  }
  const pulseR = 0.365 + 0.035 * sin(PI * change);
  dot(cx, cy, s * pulseR, "#f3ded0");
  ring(cx, cy, s * pulseR, "#d58461", 1.25);
  for (let i = 0; i < 5; i++) states.push(lerp(examples[prev][i], examples[k][i], flip));
  g.restore();
  return states;
}
// Both chapters share the same coordinates, pixels and drawing surface.
// The *only* model change at the midpoint is the rule for updating the spins.
// Timing is in seconds, independent of the screen refresh rate.
let fieldGrid,
  macroClock = 0,
  recallClock = 0,
  recallAtExit = 0;
const meter = $("#meter"),
  energy = $("#energy"),
  mag = $("#mag"),
  overlaps = $("#overlaps");
const symbols = [$("#m1"), $("#m2"), $("#m3")];
const timing = { ordering: 10, trial: 5.65, recallStart: 0.92, recallEnd: 3.05, nextCue: 4.42 };

function prepareGrid() {
  const H = Math.max(60, h - (compact ? 50 : 39));
  const step = Math.max(w / 222, H / 70);
  const X = max(13, 2 * floor(w / (2 * step) - 0.5) + 1),
    Y = max(13, 2 * floor(H / (2 * step) - 0.5) + 1);
  const top = H / 2;
  if (fieldGrid && X === fieldGrid.X && Y === fieldGrid.Y) {
    fieldGrid.step = step;
    fieldGrid.top = top;
    return fieldGrid;
  }
  const N = X * Y,
    rand = seed(404);
  const noise = Float32Array.from({ length: N }, rand),
    order = Float32Array.from({ length: N }, rand);
  const patterns = images(X, Y);
  const net = Physics.hopfield(patterns);
  const lattice = Physics.ising(X, Y);
  fieldGrid = {
    X,
    Y,
    N,
    step,
    top,
    mx: (X - 1) / 2,
    my: (Y - 1) / 2,
    noise,
    order,
    net,
    lattice,
    frame: lattice(0),
    state: new Int8Array(N),
    prior: new Int8Array(N),
    lastFrame: -1,
  };
  return fieldGrid;
}
function readout(learning, stats, p) {
  meter.style.opacity = ease(0.65, 0.94, p) * (1 - ease(2.03, 2.38, p));
  mag.hidden = learning;
  overlaps.hidden = !learning;
  const fmt = (v) => (Math.abs(v) < 0.005 ? 0 : v).toFixed(2).replace("-", "−");
  if (learning) {
    for (let j = 0; j < 3; j++) symbols[j].textContent = fmt(stats.m[j]);
  } else $("#m").textContent = fmt(stats.m);
  energy.textContent = fmt(stats.e);
}
function updateState(F, p) {
  const { state, net, order, N } = F;
  if (current === 1) {
    if (p < 0.74) macroClock = chapterTime;
    const seconds = max(0, chapterTime - macroClock - 0.28);
    const fraction = cap(seconds / timing.ordering);
    const k = round(Physics.sweeps * (0.035 * fraction + 0.965 * fraction ** 3.8));
    F.frame = F.lattice(k);
  } else if (current === 0) F.frame = F.lattice(0);
  if (p < 1.5) recallAtExit = 0;
  if (current === 2) {
    if (p < 1.84) recallClock = chapterTime;
    recallAtExit = max(0, chapterTime - recallClock);
  }
  const timer = recallAtExit,
    idx = floor(timer / timing.trial) % 3,
    u = timer % timing.trial;
  const trial = net.trials[idx],
    next = net.trials[(idx + 1) % 3];
  const recalled = ease(timing.recallStart, timing.recallEnd, u);
  const replace = ease(timing.nextCue, timing.trial, u);
  // The incoming cue is external. Only after it has loaded does recall start.
  const mix = ease(1.09, 1.84, p);
  if (mix <= 0) state.set(F.frame.s);
  else {
    state.set(trial.cue);
    const flips = round(recalled * trial.events.length);
    for (let j = 0; j < flips; j++) state[trial.events[j]] *= -1;
    for (let i = 0; i < N; i++) {
      if (order[i] >= mix) state[i] = F.frame.s[i];
      else if (F.noise[i] < replace) state[i] = next.cue[i];
    }
  }
  if (p > 0.6 && p < 2.39) {
    const learning = p >= 1.5;
    readout(
      learning,
      learning ? net.measure(state) : mix <= 0 ? F.frame : Physics.isingStats(state, F.X),
      p,
    );
  } else meter.style.opacity = 0;
}

// Cache the regular grid. Only repaint a tile when its spin changes.
const pixels = document.createElement("canvas"),
  paint = pixels.getContext("2d", { willReadFrequently: true });
function showPixels(F) {
  const { X, Y, mx, my, step, top, state, prior } = F;
  if (
    pixels.width !== cv.width ||
    pixels.height !== cv.height ||
    pixels.grid !== F ||
    pixels.spacing !== step
  ) {
    pixels.width = cv.width;
    pixels.height = cv.height;
    pixels.grid = F;
    pixels.spacing = step;
    prior.fill(0);
  }
  const dx = cv.width / w,
    dy = cv.height / h;
  for (let i = 0; i < state.length; i++) {
    if (state[i] === prior[i]) continue;
    const x = w / 2 + ((i % X) - mx) * step,
      y = top + (floor(i / X) - my) * step;
    const x0 = round((x - step / 2) * dx),
      x1 = round((x + step / 2) * dx);
    const y0 = round((y - step / 2) * dy),
      y1 = round((y + step / 2) * dy);
    paint.clearRect(x0, y0, x1 - x0, y1 - y0);
    paint.fillStyle = state[i] > 0 ? red : "#ffffff";
    const side = step * 0.715;
    paint.fillRect((x - 0.5 * side) * dx, (y - 0.5 * side) * dy, side * dx, side * dy);
    prior[i] = state[i];
  }
  g.drawImage(pixels, 0, 0, w, h);
  wash(0.072);
}
function grid(p) {
  const F = prepareGrid();
  updateState(F, p);
  if (p >= 1 && p <= 2.03) {
    showPixels(F);
    return;
  }
  const { step, top, mx, my, X, Y, state, noise, order } = F;
  const a = ease(0, 1, p),
    s = step * Math.pow(min(w / 4.15, h / 3.34) / step, 1 - a);
  const cy = lerp(h / 2, top, a),
    local = p < 0.45 ? training(s, p) : null;
  const tile = ease(0.24, 0.91, p),
    net = netBox(p),
    swish = ease(2.03, 2.86, p);
  const fade = 1 - ease(2.56, 2.94, p),
    merge = ease(2.07, 2.94, p);
  const nx = min(mx, Math.ceil(w / (2 * s)) + 1),
    ny = min(my, Math.ceil(h / (2 * s)) + 1);
  for (let pass = 0; pass < 2; pass++) {
    g.save();
    g.globalAlpha = fade;
    g.fillStyle = pass ? red : "rgb(" + [28, 26, 24].map((v) => round(lerp(v, 255, tile))).join(",") + ")";
    for (let iy = -ny; iy <= ny; iy++) {
      g.beginPath();
      for (let ix = -nx; ix <= nx; ix++) {
        const i = (my + iy) * X + mx + ix,
          r = noise[i],
          q = order[i],
          d = abs(ix) + abs(iy);
        if (d > 1 && (p <= 0.085 || (p < 0.65 && r > ease(0.085, 0.65, p)))) continue;
        let spin = state[i],
          ratio = 1;
        if (local && d <= 1) {
          let z = lerp(
            local[!d ? 0 : ix === 1 ? 1 : iy === 1 ? 2 : ix === -1 ? 3 : 4],
            spin,
            ease(0.26, 0.45, p),
          );
          spin = z >= 0 ? 1 : -1;
          ratio = max(0.06, abs(z));
        }
        if (+(spin > 0) !== pass) continue;
        let x = w / 2 + ix * s,
          y = cy + iy * s;
        if (p > 2.03) {
          const col = cap(floor((ix / (nx * 2) + 0.5) * cols), 0, cols - 1),
            row = cap(floor((iy / (ny * 2) + 0.5) * rows), 0, rows - 1);
          let z = ease(0.12 * r, 0.82 + 0.18 * r, swish),
            curl = sin(z * PI);
          y =
            lerp(y, net.y + (row * net.hh) / (rows - 1), z) +
            curl * s * (2.5 * sin(ix * 0.065) + 2 * (q - 0.5));
          x = lerp(x, net.x + (col * net.ww) / (cols - 1), z) + curl * 4 * s * cos(iy * 0.08);
        }
        const b = 0.3575 * s * (1 - 0.63 * merge);
        if (tile >= 1) {
          g.rect(x - b, y - b, 2 * b, 2 * b);
          continue;
        }
        const dy = spin * s * 0.59 * ratio,
          hw = s * 0.106;
        const points = [
          [0, -0.54, 0, -1],
          [1, -0.065, 1, -1],
          [0.46, -0.139, 1, 0],
          [0.46, 0.455, 1, 1],
          [-0.46, 0.455, -1, 1],
          [-0.46, -0.139, -1, 0],
          [-1, -0.065, -1, -1],
        ];
        points.forEach(([ax, ay, bx, by], j) => {
          const xx = x + lerp(ax * hw, bx * b, tile),
            yy = y + lerp(ay * dy, by * b * spin, tile);
          if (!j) g.moveTo(xx, yy);
          else g.lineTo(xx, yy);
        });
        g.closePath();
      }
      g.fill();
    }
    g.restore();
  }
  wash(0.072 * a + 0.0001);
}
function network(p, box) {
  let alpha = ease(2.41, 2.99, p) * (1 - ease(5.49, 5.92, p));
  if (alpha <= 0) return;
  const { x, y, ww, hh } = box,
    sx = ww / (cols - 1),
    sy = hh / (rows - 1),
    fade = 1 - ease(3.02, 3.77, p);
  let radius = cap(min(sx * 0.11, sy * 0.218), 1.1, 9.2),
    u = (t * 0.59) % (cols + 0.6);
  g.save();
  g.globalAlpha = alpha;
  for (let l = 0; l < cols - 1; l++) {
    for (let k = 0; k < rows; k++) {
      let choices = [k, (k + 1 + l * 2) % rows, (k + 5 + l) % rows];
      for (let j = 0; j < choices.length; j++) {
        const j0 = choices[j];
        let x1 = x + l * sx,
          x2 = x1 + sx,
          y1 = y + k * sy,
          y2 = y + sy * j0;
        line(x1, y1, x2, y2, j ? "#817a705c" : "#756c60a0", j ? 0.7 : 1.04);
      }
    }
  }
  // The highlighted path connects the antecedent to the current token.
  const route = [1, 1, 1, 6, 6, 6];
  for (let l = 0; l < cols - 1; l++) {
    let a = x + l * sx,
      b = y + sy * route[l],
      c = a + sx,
      d = y + sy * route[l + 1];
    line(a, b, c, d, red, max(0.9, radius * 0.225));
    let pos = u - l;
    if (pos >= 0 && pos <= 1) dot(lerp(a, c, pos), lerp(b, d, pos), radius * 0.76 + 1, red);
    let u2 = (u + 2.17) % 5;
    if (u2 >= l && u2 < l + 1) {
      for (let r = 0; r < rows; r += 2)
        dot(
          lerp(a, c, u2 - l),
          y + sy * lerp(r, (r + 1 + l * 2) % rows, u2 - l),
          max(0.77, radius * 0.32),
          ink,
        );
    }
  }
  for (let l = 0; l < cols; l++) {
    for (let k = 0; k < rows; k++) {
      const lit = k === route[l],
        amp = exp(-6 * (u - l) ** 2);
      const cx = x + l * sx,
        cy = y + k * sy;
      dot(cx, cy, radius * (1 + 0.29 * amp), paper);
      ring(cx, cy, radius * (1 + 0.29 * amp), lit ? red : ink, max(0.5, radius * 0.18));
      if (lit || amp > 0.18) dot(cx, cy, radius * (0.5 + 0.32 * amp), lit ? red : ink);
    }
  }
  if (fade > 0.01) {
    g.globalAlpha *= fade;
    let fs = cap(min(sy * 0.46, w * 0.021), compact ? 13 : 14, 21);
    wordList.forEach((v, i) =>
      label(v, x - max(13, radius * 2.7), y + sy * i, fs, i === 1 || i === 6 ? red : ink, "right"),
    );
  }
  g.restore();
}
const words = ["wings", "and", "glides", "away", "."];
const alt = [
  ["wings", "feathers", "tail"],
  ["and", "wide", "to"],
  ["glides", "flies", "turns"],
  ["away", "home", "down"],
  [".", ",", "…"],
];
const probs = [
  [0.78, 0.14, 0.08],
  [0.48, 0.29, 0.23],
  [0.51, 0.3, 0.19],
  [0.6, 0.24, 0.16],
  [0.73, 0.19, 0.08],
];
function generation(p, box) {
  const enter = ease(3.22, 3.94, p),
    exit = ease(4.05, 4.77, p);
  if (enter <= 0 || exit >= 1) return;
  let timer = chapterTime % 10.8,
    idx = min(4, floor(timer / 1.76)),
    f = cap((timer - 1.76 * idx) / 1.76);
  if (p < 3.93) {
    idx = 0;
    f = 0.28;
  }
  if (p > 4.16) {
    idx = 4;
    f = 1;
  }
  const { x, y, ww, hh } = box;
  let x1 = compact ? w * 0.105 : w * 0.62,
    end = compact ? w * 0.9 : w * 0.914,
    yy = compact ? h * 0.735 : h * 0.62;
  let sz = compact ? cap(w * 0.042, 13, 19) : cap(w * 0.017, 15, 23);
  let gap = compact ? min(27, h * 0.092) : min(h * 0.145, 50);
  let left = compact ? w * 0.5 : w * 0.56,
    top = compact ? h * 0.48 : h * 0.22;
  g.save();
  g.globalAlpha = enter * (1 - exit);
  const wordsNow = words
    .slice(0, idx + (f > 0.73 ? 1 : 0))
    .join(" ")
    .replace(" .", ".");
  let sent = "The bird above the trees spreads its";
  let a = compact ? "The bird above the trees" : sent,
    b = compact ? "spreads its " + wordsNow : wordsNow;
  let font = min(compact ? min(21, h * 0.064) : cap(w * 0.0215, 17, 31), compact ? w / 17.6 : w / 45);
  let cx = compact ? w * 0.5 : w * 0.738;
  g.font = font + "px Display";
  font *= min(1, (compact ? w * 0.915 : w * 0.416) / max(g.measureText(a).width, g.measureText(b).width));
  label(a, cx, top, font, ink, "center", "Display");
  label(b, cx, top + font * 1.23, font, red, "center", "Display");
  if (!compact) {
    let x0 = x + ww,
      y0 = y + hh;
    for (let i = 0; i < 3; i++) {
      let yr = yy + gap * i;
      g.strokeStyle = i === 0 ? red : "#988f83";
      g.lineWidth = i === 0 ? 1.6 : 0.85;
      g.beginPath();
      g.moveTo(x0 + 9, y0);
      g.bezierCurveTo(left, y0, left, yr, x1 - 15, yr);
      g.stroke();
    }
  }
  for (let i = 0; i < 3; i++) {
    let c = i === 0 ? red : quiet,
      pct = probs[idx][i];
    label(alt[idx][i], x1, yy + i * gap, sz, c, "left");
    let left = x1 + (end - x1) * 0.39,
      right = end - sz * 2.65;
    line(left, yy + i * gap, right, yy + i * gap, "#d6d0c6", 1.6);
    line(left, yy + i * gap, lerp(left, right, pct * (0.32 + 0.68 * ease(0, 0.35, f))), yy + i * gap, c, 3);
    label(round(pct * 100) + "%", end, yy + i * gap, sz * 0.82, c, "right", "Mono");
  }
  if (f > 0.39 && f < 0.78) {
    let v = ease(0.39, 0.78, f);
    dot(lerp(x1, cx, v) - sin(v * PI) * 18, lerp(yy - 9, top + font * 1.45, v), 3.7, red);
  }
  g.restore();
}
// A route-planning example. Read a forecast, use the result, then fly.
function flight(p, box) {
  const alpha = ease(4.36, 4.95, p) * (1 - ease(5.47, 5.87, p)),
    zoom = 1 - ease(5.04, 5.96, p);
  if (alpha <= 0) return;
  const cycle = chapterTime / 9.3,
    up = floor(cycle) % 2 === 0,
    part = cycle % 1;
  const time = ease(0.49, 0.91, part),
    plan = ease(0.22, 0.47, part);
  const scale = compact ? 0.65 : cap(w / 1220, 0.8, 1.3);
  const baseX = w * 0.32,
    farX = w * 0.871,
    cx = w * 0.626,
    cy = h * 0.5;
  const path = (u, top) => [
    lerp(baseX, farX, u),
    cy + (top ? -1 : 1) * h * (0.238 * sin(PI * u) + 0.108 * u),
  ];
  g.save();
  g.globalAlpha = alpha;
  g.translate(w * 0.5, h * 0.5);
  g.scale(zoom, zoom);
  g.translate(-w * 0.5, -h * 0.5);
  for (let i = 0; i < 13; i++) {
    const r = (i + 1) / 13;
    g.beginPath();
    g.strokeStyle = "#85756573";
    g.lineWidth = 0.85;
    for (let n = 0; n <= 110; n++) {
      let theta = (n / 110) * T,
        m =
          1 +
          0.1 * sin(theta * 3 + r) +
          0.06 * cos(theta * 5 - 1.6 * r) +
          0.034 * sin(theta * 7 + t * 0.62);
      const xx = cx + 0.146 * w * r * m * cos(theta),
        yy = cy + 0.16 * h * r * m * sin(theta);
      g.lineTo(xx, yy);
    }
    g.closePath();
    g.stroke();
  }
  line(w * 0.27 + 3, cy, baseX, cy, ink, 1.2);
  const fs = compact ? cap(w * 0.032, 10, 14) : cap(15 * scale, 13, 19);
  for (let j = 0; j < 2; j++) {
    g.setLineDash([3.5, 5]);
    g.strokeStyle = "#847a6e";
    g.lineWidth = 1.2;
    g.beginPath();
    for (let k = 0; k <= 70; k++) g.lineTo(...path(k / 70, j));
    g.stroke();
    g.setLineDash([]);
    const [x, y] = path(1, j),
      c = up === !!j && plan > 0.25 ? red : quiet;
    dot(x, y, scale * 10, paper);
    ring(x, y, scale * 10, c, 1.4);
    if (up === !!j && time === 1) dot(x, y, scale * 6, c);
  }
  const status = part < 0.22 ? 0 : part < 0.49 ? 1 : 2;
  const labels = ["Check wind", up ? "Go north" : "Go south", time === 1 ? "Arrived" : "Fly"];
  const xs = [0.17, 0.54, 0.866];
  for (let i = 0; i < 3; i++) {
    const x = xs[i] * w,
      y = 0.914 * h,
      c = i <= status ? red : quiet;
    if (i < 2) line(x, y - 1.6 * fs, w * xs[i + 1], y - 1.6 * fs, i < status ? red : "#bfb7aa", 1);
    dot(x, y - 1.6 * fs, 4, paper);
    ring(x, y - 1.6 * fs, 4, c, 1.1);
    if (i <= status) dot(x, y - 1.6 * fs, 2.4, c);
    label(i === 1 && status === 0 ? "Plan route" : labels[i], x, y, fs, c, "center", "Mono");
  }
  const result = up ? "Strong wind south" : "Strong wind north";
  label(
    part < 0.16 ? "Checking forecast…" : result,
    w * 0.17,
    h * 0.21,
    min(fs, w * 0.029),
    ink,
    "center",
    "DM",
  );
  for (let i = 0; i < 3; i++) {
    const x = w * (0.5 + 0.09 * ((part * 6 + i * 0.24) % 1)),
      y = h * ((up ? 0.74 : 0.26) + 0.035 * i - 0.035);
    line(x, y, x + w * 0.055, y, quiet, 1.1);
    line(x, y, x + 4, y - 3, quiet);
    line(x, y, x + 4, y + 3, quiet);
  }
  g.strokeStyle = red;
  g.lineWidth = 1.8;
  g.beginPath();
  for (let n = 0; n <= 70; n++) g.lineTo(...path((plan * n) / 70, up));
  g.stroke();
  const pos = path(time * (1 - max(0.043, (scale * 22) / (farX - baseX))), up);
  g.save();
  g.translate(...pos);
  g.rotate((up ? -1 : 1) * 0.52 * cos(PI * time) + 0.1);
  let s = scale * 0.36;
  g.scale(s, s);
  g.translate(-55, -43);
  g.fillStyle = red;
  g.fill(bird);
  g.restore();
  g.restore();
}
// The same marks bend into a moving ring around the final question.
const swarm = Array.from({ length: 3500 }, () => ({
  u: R(),
  z: gaussian(),
  r: R(),
  a: R(),
  b: R(),
  j: gaussian(),
}));
const halo = $("#halo"),
  question = $("#question"),
  brush = halo.getContext("2d");
let wasWide = false;
function wide(p) {
  const fade = ease(5.24, 5.92, p),
    circle = ease(5.29, 5.97, p);
  if (!fade && !wasWide) return;
  const W = halo.clientWidth,
    H = halo.clientHeight,
    D = min(W * 0.95, H * 0.96);
  const g = brush;
  g.clearRect(0, 0, W, H);
  wasWide = !!fade;
  if (!fade) return;
  question.style.top = lerp(H * 0.2, H * 0.5, ease(5.49, 5.96, p)) + "px";
  question.style.opacity = ease(5.34, 5.78, p);
  g.save();
  g.globalAlpha = fade;
  const scale = cap(D / 700, 0.43, 1.42),
    zoom = 1 + 3.1 * (1 - fade) ** 2,
    ox = art.offsetLeft,
    oy = art.offsetTop;
  for (let pass = 0; pass < 2; pass++) {
    g.beginPath();
    g.fillStyle = pass ? red : ink;
    let count = compact ? 1260 : swarm.length;
    for (let j = 0; j < count; j++) {
      let a = swarm[j],
        z = a.z,
        u = (a.u + t * (0.029 + 0.009 * a.b)) % 1;
      let f = sin(z * 6.4 + u * 7 + a.j * 0.63) > 0.81 || a.r < 0.062;
      if (+f !== pass) continue;
      let v = u - 0.5,
        theta = 3.35 * PI * v - 0.28 * sin(0.64 * t),
        sigma = 0.082 + 0.024 * cos(9 * u + t * 0.36);
      let sy =
        0.23 * sin(theta) + 0.045 * sin(19 * v + 0.49 * t) + z * sigma + 0.012 * sin(26 * u + t + a.j);
      let sx = v + 0.039 * z * sin(theta - 0.6);
      let phi = T * u + 0.063 * sin(5 * T * u - t * 0.41) + 0.023 * sin(9 * T * u - 0.7 * t);
      let r =
        D *
        (0.421 +
          0.012 * cos(phi * 4 - t * 0.66) +
          0.009 * sin(phi * 7 + t * 0.62) +
          0.047 * Math.tanh(z * 0.76 + 0.22 * sin(t + a.j)));
      let x = lerp(ox + w * (0.5 + sx * zoom), W / 2 + r * cos(phi), circle);
      let y = lerp(oy + h * (0.5 + sy * zoom), H / 2 + r * sin(phi), circle);
      if (x < 0 || x > W || y < 0 || y > H) continue;
      if (j % 125 === 0) {
        g.fill();
        g.beginPath();
      }
      let angle = lerp(0.4 * cos(theta), phi + PI * 0.5 + 0.14 * sin(7 * phi + t), circle) + 0.12 * a.j;
      let d = (4 + 7.8 * a.a) * scale * zoom,
        dx = d * cos(angle),
        dy = d * sin(angle);
      g.moveTo(x + dx * 0.74, y + dy * 0.74);
      g.lineTo(x - dx * 0.57 - dy * 0.21, y - dy * 0.57 + dx * 0.21);
      g.lineTo(x - dx * 0.23, y - dy * 0.23);
      g.lineTo(x - dx * 0.57 + dy * 0.21, y - dy * 0.57 - dx * 0.21);
      g.closePath();
    }
    g.fill();
  }
  g.restore();
}
function draw() {
  if (w < 1 || h < 1) return;
  g.clearRect(0, 0, w, h);
  let p = phase;
  if (p < 2.96) grid(p);
  if (p > 2.36 && p < 5.96) {
    const box = netBox(p);
    network(p, box);
    generation(p, box);
    flight(p, box);
  }
  wide(p);
}
