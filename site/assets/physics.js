/* Pure numerical models. Each routine works on the same row-major ±1 array.
   The browser supplies the three rasterized templates. No trained weights
   or network calls are needed. See tests/physics.cjs for independent checks. */
const Physics = (() => {
  function seed(s) {
    return () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296;
  }
  const J = 1,
    field = 0.14,
    beta = 0.65,
    sweeps = 240,
    noise = 0.29;

  // Periodic square lattice. Each right and downward bond is counted once.
  function isingStats(s, width) {
    let total = 0,
      bonds = 0;
    for (let i = 0; i < s.length; i++) {
      const east = (i + 1) % width === 0 ? i + 1 - width : i + 1;
      bonds += s[i] * (s[east] + s[(i + width) % s.length]);
      total += s[i];
    }
    return { m: total / s.length, e: -(J * bonds + field * total) / s.length };
  }
  // Compute sweeps on demand. A small field selects the positive phase.
  function ising(width, height) {
    const n = width * height,
      rng = seed(3511);
    const x = Int8Array.from({ length: n }, () => (rng() < 0.5 ? 1 : -1));
    const chance = [-4, -2, 0, 2, 4].map((z) => 1 / (1 + Math.exp(-2 * beta * (J * z + field))));
    const left = new Int32Array(n),
      right = new Int32Array(n);
    for (let i = 0; i < n; i++) {
      left[i] = i % width ? i - 1 : i + width - 1;
      right[i] = (i + 1) % width ? i + 1 : i + 1 - width;
    }
    const frames = [];
    function save() {
      frames.push({ s: x.slice(), ...isingStats(x, width) });
    }
    save();
    return (k) => {
      while (frames.length <= k) {
        for (let j = 0; j < n; j++) {
          const i = Math.floor(rng() * n);
          const z = x[left[i]] + x[right[i]] + x[(i + width) % n] + x[(i - width + n) % n];
          x[i] = rng() < chance[2 + z / 2] ? 1 : -1;
        }
        save();
      }
      return frames[k];
    };
  }
  function dot(x, y) {
    let v = 0;
    for (let i = 0; i < x.length; i++) v += x[i] * y[i];
    return v;
  }

  // Projection-rule Hopfield network. Images have shared backgrounds and
  // are correlated. Orthogonalize only for W. Overlaps use the originals.
  function hopfield(patterns) {
    const n = patterns[0].length,
      Q = [],
      diag = new Float64Array(n);
    for (const image of patterns) {
      const v = Float64Array.from(image);
      for (const q of Q) {
        const proj = dot(q, v);
        for (let i = 0; i < n; i++) v[i] -= proj * q[i];
      }
      const norm = Math.sqrt(dot(v, v));
      if (norm < 1e-8) throw Error("Use linearly independent images");
      for (let i = 0; i < n; i++) {
        v[i] /= norm;
        diag[i] += v[i] * v[i];
      }
      Q.push(v);
    }
    // With W = QQᵀ − diag(QQᵀ) and s²=1 the self-term contributes K/(2N).
    function measure(s) {
      const projections = Q.map((q) => dot(s, q));
      return {
        m: patterns.map((x) => dot(x, s) / n),
        e: (Q.length - dot(projections, projections)) / (2 * n),
      };
    }
    function recall(cue, rng) {
      const s = cue.slice(),
        proj = Q.map((q) => dot(q, s)),
        events = [];
      const order = Uint32Array.from({ length: n }, (_, i) => i);
      for (let pass = 0; pass < 6; pass++) {
        for (let i = n - 1; i > 0; i--) {
          const j = Math.floor(rng() * (i + 1)),
            tmp = order[i];
          order[i] = order[j];
          order[j] = tmp;
        }
        const before = events.length;
        for (const i of order) {
          let h = -diag[i] * s[i];
          for (let k = 0; k < Q.length; k++) h += Q[k][i] * proj[k];
          if (h * s[i] >= -1e-12) continue;
          s[i] *= -1;
          for (let k = 0; k < Q.length; k++) proj[k] += 2 * s[i] * Q[k][i];
          events.push(i);
        }
        if (events.length === before) break;
      }
      return { cue, result: s, events };
    }
    const rng = seed(763);
    const trials = patterns.map((x) =>
      recall(
        x.map((a) => (rng() < noise ? -a : a)),
        rng,
      ),
    );
    return { measure, recall, trials };
  }
  return { seed, ising, isingStats, hopfield, sweeps, field, beta, noise };
})();
if (typeof module !== "undefined" && module.exports) module.exports = Physics;
