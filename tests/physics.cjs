// Run with node tests/physics.cjs. No third-party packages.
const assert = require("node:assert/strict");
const P = require("../site/assets/physics.js");
function close(a, b) {
  assert.ok(Math.abs(a - b) < 1e-9, a + " differs from " + b);
}
for (const [w, h] of [
  [221, 61],
  [61, 69],
  [43, 69],
]) {
  const evolve = P.ising(w, h);
  const initial = evolve(0),
    final = evolve(P.sweeps);
  assert.ok(Math.abs(initial.m) < 0.08 && final.m > 0.9);
  assert.ok(final.e < initial.e);
  for (const frame of [initial, evolve(35), final]) {
    let e = 0,
      m = 0;
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const spin = frame.s[y * w + x];
        m += spin;
        e -= spin * (P.field + frame.s[y * w + ((x + w - 1) % w)] + frame.s[((y + h - 1) % h) * w + x]);
      }
    close(frame.e, e / (w * h));
    close(frame.m, m / (w * h));
  }
}
// Independent small dense projection using inverse of a correlated Gram matrix.
const K = 3,
  N = 48;
const images = Array.from({ length: K }, (_, k) =>
  Int8Array.from({ length: N }, (_, i) => (i >= k * 8 && i < (k + 1) * 8 ? 1 : -1)),
);
const net = P.hopfield(images);
const W = Array.from({ length: N }, (_, i) =>
  Array.from({ length: N }, (_, j) => {
    if (i === j) return 0;
    let value = 0;
    // Gram = 32 I + 16 ones. Inverse = (I - ones/5)/32.
    for (let k = 0; k < K; k++)
      for (let l = 0; l < K; l++) value += (images[k][i] * images[l][j] * ((k === l ? 1 : 0) - 0.2)) / 32;
    return value;
  }),
);
for (const [k, image] of images.entries()) {
  const cue = image.slice();
  for (let i of [1, 13, 16, 24, 27, 42]) cue[i] *= -1;
  const run = net.recall(cue, P.seed(73)),
    s = cue.slice();
  let previous = Infinity;
  for (const index of [-1, ...run.events]) {
    if (index >= 0) s[index] *= -1;
    const stats = net.measure(s);
    let e = 0;
    for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) e -= (s[i] * W[i][j] * s[j]) / (2 * N);
    close(e, stats.e);
    for (let j = 0; j < K; j++)
      close(stats.m[j], images[j].reduce((a, v, i) => a + (v === s[i] ? 1 : -1), 0) / N);
    assert.ok(e <= previous + 1e-10);
    previous = e;
  }
  assert.deepEqual(run.result, image);
  close(net.measure(s).m[k], 1);
}
console.log("Passed Ising and Hopfield energy, magnetization and recall checks.");
