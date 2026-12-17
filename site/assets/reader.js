"use strict";
const cards = $$(".copy article, #question"),
  stops = $$(".timeline a"),
  sections = $$(".points>div"),
  anchors = $$('#main-nav a[href^="#"]');
// Text equivalents for the changing figures.
const desc = [
  "An incoming training signal sets five spins. The signed strengths of the four bonds to the central spin change.",
  "Domains grow on an Ising lattice. The readouts show signed magnetization and energy per spin.",
  "An associative memory reconstructs a swallow, a ringed planet and a sailboat from noisy images.",
  "The marks regroup into layers. A red path connects “bird” with “its”.",
  "The word “wings” is selected and becomes part of the context for the next prediction.",
  "A route planner checks a wind forecast, chooses a path around a ridge and guides the bird along it.",
  "The moving arrows form a circle around the question “Will we have a theory of intelligence?”",
];
// The Model notes button opens the corresponding item.
const notes = [
  [
    "Microscopic learning",
    "Each example sets the five spins to +1 or −1. A local learning rule then changes each bond according to whether the two spins agree. A thicker line means a stronger coupling.",
    "Here we use a simple Hebbian update with decay, Jᵢⱼ ← 0.72 Jᵢⱼ + 0.28 sᵢsⱼ. Red bonds favour alignment and black bonds favour opposite directions. The question is how such small updates can change what a whole network can do.",
  ],
  [
    "Collective order",
    "Each square is a spin on a periodic lattice. Orange means +1 and white means −1. A small positive field selects the orange phase. The magnetization is the mean spin, m = Σᵢ sᵢ / N.",
    "The heat-bath dynamics use J = 1, β = 0.65 and h = 0.14. The energy per spin is E/N = −(Σ⟨ij⟩ sᵢ sⱼ + h Σᵢ sᵢ) / N, counting each neighbouring pair once.",
  ],
  [
    "Associative memory",
    "Here, learning is measured by recall performance. The grid stays fixed. The couplings now store a swallow, a ringed planet and a sailboat. The three Mattis magnetizations m₁, m₂ and m₃ measure the overlaps with these images in order. Each is the mean of sᵢ ξᵢ over all pixels. Shared backgrounds can give the other images positive overlaps too.",
    "The projection rule gives W = Q Qᵀ with the diagonal removed. The columns of Q are an orthonormal basis for the three patterns. Energy per spin is −sᵀ W s / (2N). Starting from a cue with about 29% flipped pixels, one spin at a time aligns with its local field. Energy can rise when a new cue is imposed.",
  ],
  [
    "Depth and attention",
    "The dots regroup into layers. The red line suggests how a representation of “bird” can influence the representation of “its”.",
    "This is a schematic drawing of information flow. It leaves out the internal structure of a transformer and uses an illustrative connection instead of measured attention weights.",
  ],
  [
    "Autoregressive generation",
    "A model can use the tokens so far to predict a distribution over the next token, then append one choice and repeat.",
    "The sentence and probabilities here are scripted. Each displayed word plays the part of a token. Actual tokenizers may divide words into smaller units. No language model runs in this sketch.",
  ],
  [
    "From a prompt to a plan",
    "A language model can sometimes infer a task from examples in its prompt without changing its weights. This is called in-context learning. Learning how to adapt across tasks is the broader idea of meta-learning.",
    "The flight illustrates a separate capability, acting in several steps. A simulated forecast tells the agent where the wind is strongest. It chooses the calmer route and flies it. The forecast changes on the next flight. This sequence is scripted.",
  ],
  [
    "The open question",
    "Statistical mechanics can predict collective order without tracking every spin. Which quantities would let us predict when a trained network can generalize to a new task?",
    "This is the connection I want to understand, from the microscopic changes made during training to the capabilities that emerge at the scale of a whole system.",
  ],
];
const modal = $("dialog");
function panel(name, copy) {
  $("#modal-heading").textContent = name;
  $("#body").innerHTML = copy;
  modal.showModal();
  $("#close").focus({ preventScroll: true });
}
$("#notes").onclick = () => {
  let [h, ...rest] = notes[current];
  panel(h, rest.map((a) => "<p>" + a + "</p>").join(""));
};
$("#welcome-cv").onclick = $("#cvopen").onclick = () => {
  hideMenu();
  panel("Curriculum vitae", $("#career .refs").outerHTML);
};
$("#close").onclick = () => modal.close();
modal.onclick = (e) => {
  if (e.target === modal) modal.close();
};
const mainNav = $("#main-nav"),
  menu = $("#menu");
function hideMenu() {
  mainNav.classList.remove("open");
  menu.setAttribute("aria-expanded", "false");
}
menu.onclick = () =>
  menu.setAttribute("aria-expanded", mainNav.classList.toggle("open") ? "true" : "false");
document.addEventListener("click", (ev) => {
  if (!ev.target.closest("#menu") && !ev.target.closest("#cvopen")) hideMenu();
});
document.addEventListener("keydown", (ev) => {
  if (ev.key === "Escape" && mainNav.classList.contains("open")) {
    hideMenu();
    menu.focus();
  }
});
const buttons = $$(".filters button"),
  entries = $$("#paperlist details");
function filter(topic) {
  for (const b of buttons) b.setAttribute("aria-pressed", String(b.dataset.filter === topic));
  let first = true;
  for (const entry of entries) {
    entry.hidden = topic !== "all" && !entry.dataset.topics.split(" ").includes(topic);
    entry.open = first && !entry.hidden;
    if (entry.open) first = false;
  }
}
for (const button of buttons) button.onclick = () => filter(button.dataset.filter);
function openReference() {
  const id = location.hash.slice(1);
  if (id.startsWith("ref-")) {
    const entry = document.getElementById(id);
    if (!entry) return;
    filter("all");
    for (const item of entries) item.open = item === entry;
    entry.scrollIntoView();
  }
  if (id.startsWith("talks-")) {
    const year = document.getElementById(id);
    if (year) year.open = true;
  }
}
addEventListener("hashchange", openReference);
openReference();
let motion = matchMedia("(prefers-reduced-motion: reduce)"),
  paused = motion.matches;
function pauseUI() {
  document.body.classList.toggle("paused", paused);
  const b = $("#pause");
  b.classList.toggle("off", paused);
  b.querySelector("span").textContent = paused ? "Resume motion" : "Pause motion";
  b.setAttribute("aria-label", b.textContent);
}
$("#pause").onclick = () => {
  paused = !paused;
  pauseUI();
  dirty = true;
};
motion.addEventListener("change", (ev) => {
  paused = ev.matches;
  pauseUI();
  dirty = true;
});
pauseUI();
let furthest = 0;
let dirty = true,
  active = true,
  last = 0,
  unit = 1,
  topY = 0,
  lastChapter = -1,
  rail = [],
  cuts = [];
stops.forEach((b) => {
  b.dataset.name = b.textContent;
  b.setAttribute("aria-label", b.textContent);
});
function measure() {
  const head = $("header").offsetHeight;
  topY = $("#story").getBoundingClientRect().top + scrollY - head;
  unit = sections[0].getBoundingClientRect().height;
  rail = stops.map(
    (b, i) => b.offsetLeft + (i === 0 ? 5 : i === 6 ? b.offsetWidth - 5 : b.offsetWidth / 2),
  );
  cuts = anchors.map((b) => $(b.hash).getBoundingClientRect().top + scrollY - head - 60);
  size();
  dirty = true;
}
const go = $("#next");
// The article number changes halfway between anchors. Phase varies continuously.
function move() {
  let x = cap((scrollY - topY) / unit, 0, 6),
    n = min(floor(x), 5),
    f = x - n;
  current = round(x);
  phase = motion.matches ? current : n + ease(0.075, 0.925, f);
  if (
    current !== lastChapter ||
    (current === 6 && furthest < 6 && scrollY < topY + unit * 6 + innerHeight * 0.9)
  ) {
    const previous = lastChapter;
    if (current === 3 && previous !== 2) recallAtExit = 3.3;
    cards.forEach((card, i) => {
      card.style.visibility = i === current ? "visible" : "hidden";
      card.style.opacity = i === current ? "1" : "0";
      card.setAttribute("aria-hidden", i === current ? "false" : "true");
    });
    if (current !== 6 && previous >= 0 && !paused && !motion.matches && abs(previous - current) === 1) {
      const shift = current > previous ? 12 : -12;
      cards[current].animate(
        [
          { opacity: 0.38, transform: "translateY(" + shift + "px)" },
          { opacity: 1, transform: "translateY(0px)" },
        ],
        { duration: 270, easing: "ease-out" },
      );
    }
    macroClock = 0;
    recallClock = 0;
    lastChapter = current;
    chapterTime = paused ? [1.6, 5.5, 3.3, 0, 1.15, 5.4, 0][current] : 0;
    if (scrollY < topY + unit * 6 + innerHeight * 0.9) furthest = max(current, furthest);
    stops.forEach((b, i) => {
      b.classList.toggle("seen", i <= furthest);
      if (i === current) b.setAttribute("aria-current", "step");
      else b.removeAttribute("aria-current");
    });
    art.setAttribute("aria-label", desc[current]);
    go.href = current < 6 ? stops[current + 1].hash : "#research";
    go.querySelector("span").textContent =
      current === 0 ? "Scroll to zoom out" : current === 6 ? "Explore my research" : "Continue";
  }
  $(".rail span").style.width = lerp(rail[n], rail[n + 1], f) + "px";
  let k = 0;
  cuts.forEach((v, i) => {
    if (scrollY >= v) k = i;
  });
  if (scrollY + innerHeight >= document.documentElement.scrollHeight - 4) k = anchors.length - 1;
  anchors.forEach((a, i) => {
    if (k === i) a.setAttribute("aria-current", "location");
    else a.removeAttribute("aria-current");
  });
  active = scrollY + innerHeight > topY && scrollY < topY + unit * 6 + innerHeight * 1.17;
}
function frame(now) {
  let dt = (now - last) / 1000;
  if (dirty || dt > (phase >= 1.6 && phase < 2.32 ? 1 / 20 : 1 / 36)) {
    let changed = dirty;
    if (dirty) {
      move();
      dirty = false;
    }
    last = now;
    let animate = active && !paused && !document.hidden && !modal.open;
    if (animate) {
      dt = cap(dt, 0, 0.75);
      t += dt;
      chapterTime += dt;
    }
    if (active && (animate || changed)) {
      // Rest between the last sweep and the next scroll. At a static cue,
      // wake only for corruption, retrieval, user input or a new trial.
      const u = (chapterTime - recallClock) % timing.trial;
      const holdingMemory =
        phase >= 1.94 &&
        phase <= 2.03 &&
        u > dt + 0.01 &&
        (u <= timing.recallStart || (u > timing.recallEnd + dt && u <= timing.nextCue));
      const ordered = phase === 1 && chapterTime - macroClock > timing.ordering + 0.4 + dt;
      if (changed || (!holdingMemory && !ordered)) draw();
    }
  }
  requestAnimationFrame(frame);
}
addEventListener(
  "scroll",
  () => {
    dirty = true;
  },
  { passive: true },
);
addEventListener("resize", measure);
document.addEventListener("visibilitychange", () => {
  last = performance.now();
  dirty = true;
});
const observer = new ResizeObserver(measure);
observer.observe($("#welcome"));
observer.observe(art);
observer.observe($("#publications"));
observer.observe($("#talks"));
document.fonts.ready.then(measure);
measure();
move();
draw();
requestAnimationFrame(frame);
