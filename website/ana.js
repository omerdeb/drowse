import { Scene, follow } from "./derin.js";
import { calm, growBars, headerOnScroll } from "./ust.js";

const $ = (id) => document.getElementById(id);
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const ease = (t) => t * t * (3 - 2 * t);
const IMG = [2048, 1152];

// How far a pinned section has been scrolled, 0 to 1.
const travel = (el) => {
  const r = el.getBoundingClientRect();
  return clamp(-r.top / Math.max(1, r.height - innerHeight));
};

const os = /Windows/.test(navigator.userAgent)
  ? "Windows"
  : /Mac OS X/.test(navigator.userAgent) && !/iPhone|iPad/.test(navigator.userAgent)
    ? "macOS"
    : /Linux/.test(navigator.userAgent) && !/Android/.test(navigator.userAgent)
      ? "Linux"
      : "";
if (os)
  for (const a of document.querySelectorAll("[data-indir]")) {
    a.textContent = `${os} için indir`;
    a.href = `kurulum.html#${os.toLowerCase()}`;
  }

// The burrow: the ground starts under the headline, whatever the window shape.
const burrow = new Scene($("yuva"), {
  a: "yuva.webp",
  depth: "yuva-derin.webp",
  focus: [0.508, 0.735],
  breath: 1,
  fit: (w, h) => {
    const s = Math.max(w / (IMG[0] * clamp(0.36 + (w / h - 0.46) * 0.62, 0.36, 1)), 0.3);
    const ground = h - 0.545 * IMG[1] * s;
    const top = $("giris").offsetHeight + 18;
    return { s, x: w / 2 - 0.505 * IMG[0] * s, y: h - IMG[1] * s + Math.max(0, Math.min(top, h * 0.6) - ground) };
  },
});

// The pantry: eight tabs. Yellow plays music and blue is the one on screen, so both stay up.
const AWAKE = { 2: "müzik çalıyor", 3: "baktığın sekme" };
const ORDER = [4, 1, 7, 0, 5, 6];
const COLOURS = ["Krem", "Adaçayı", "Sarı", "Mavi", "Pembe", "Zeytin", "Kum", "Nane"];
const goal = new Float32Array(8);
let held = -1;
const holes = COLOURS.map((name, i) => {
  const b = document.createElement("button");
  b.type = "button";
  b.setAttribute("aria-label", AWAKE[i] ? `${name} sekme, ${AWAKE[i]}, uyanık` : `${name} sekmeyi uyandır`);
  b.addEventListener("pointerenter", (e) => e.pointerType !== "touch" && (held = i));
  b.addEventListener("pointerleave", (e) => e.pointerType !== "touch" && held === i && (held = -1));
  b.addEventListener("click", () => (held = i));
  b.addEventListener("focus", () => (held = i));
  b.addEventListener("blur", () => held === i && (held = -1));
  $("oyuklar").append(b);
  return b;
});
const pantry = new Scene($("duvar"), {
  a: "kiler.webp",
  b: "kiler-uyku.webp",
  depth: "kiler-derin.webp",
  mode: 1,
  fit: (w, h) => {
    const wide = w / h > 1;
    const s = wide ? Math.max(w / IMG[0], (h * 0.82) / IMG[1]) : (h * 0.66) / IMG[1];
    const box = { s, x: (w - IMG[0] * s) / 2, y: wide ? Math.min(0, h * 0.8 - IMG[1] * s * 0.9) : h * 0.04 };
    box.slack = wide ? 0 : IMG[0] * s - w;
    return box;
  },
});
const placeHoles = () => {
  const { s, x, y } = pantry.box;
  holes.forEach((b, i) => {
    const w = 0.2 * IMG[0] * s;
    const h = 0.35 * IMG[1] * s;
    b.style.cssText = `left:${x + (0.15 + 0.2337 * (i % 4)) * IMG[0] * s - w / 2}px;top:${y + (0.277 + 0.431 * (i >> 2)) * IMG[1] * s - h / 2}px;width:${w}px;height:${h}px`;
  });
};

const mouse = new Scene($("fare"), {
  a: "uyuyan.webp",
  b: "uyanik.webp",
  depth: "uyuyan-derin.webp",
  mode: 2,
  focus: [0.75, 0.52],
  breath: 0.8,
  fit: (w, h) => {
    if (w > 820) {
      const s = Math.max(w / IMG[0], h / IMG[1]);
      return { s, x: w - IMG[0] * s, y: (h - IMG[1] * s) / 2 };
    }
    const s = (w * 1.02) / (0.5 * IMG[0]);
    return { s, x: w * 1.1 - IMG[0] * s, y: h - IMG[1] * s * 0.99 };
  },
});

let wake = 0;
const stir = (on) => {
  wake = on ? 1 : 0;
  $("sonbaslik").textContent = on ? "Bak, uyandı." : "Sessiz ol, uyuyor.";
};
for (const [on, off] of [["pointerenter", "pointerleave"], ["focus", "blur"]]) {
  $("uyandir").addEventListener(on, () => stir(true));
  $("uyandir").addEventListener(off, () => stir(false));
}
$("fare").addEventListener("click", () => stir(!wake));

let sleeping = 0;
const count = () => ($("sayi").textContent = sleeping - (held >= 0 && goal[held] ? 1 : 0));
const steps = [...$("adimlar").children];
const drift = follow([burrow, pantry, mouse]);
const scroll = () => {
  const y = travel($("dalis"));
  const dive = calm ? 0 : ease(clamp((y - 0.04) / 0.9));
  burrow.zoom = Math.pow(dive, 1.7) * 7.5;
  if (burrow.box) {
    // Bring the nest to the middle of the window as we get closer.
    const { s, x, y: top } = burrow.box;
    const pull = clamp(burrow.zoom * 0.8);
    const dx = (0.5 * innerWidth - (x + 0.52 * IMG[0] * s)) * pull;
    const dy = (0.52 * innerHeight - (top + 0.735 * IMG[1] * s)) * pull;
    burrow.gl.uniform2f(burrow.at.off, x + dx, top + dy);
  }
  burrow.shade = ease(clamp((y - 0.66) / 0.3));
  const g = calm ? 0 : clamp(y / 0.34);
  $("giris").style.cssText = `opacity:${1 - g};transform:translateY(${-g * 90}px) scale(${1 + g * 0.12});${g > 0.95 ? "visibility:hidden" : ""}`;

  const flat = document.documentElement.classList.contains("duz");
  const k = flat ? 0.5 : calm ? 1 : travel($("kiler"));
  const lead = $("kiler").getBoundingClientRect().top / innerHeight;
  pantry.shade = calm ? 0 : clamp(lead * 1.3);
  pantry.zoom = calm ? 0 : 0.5 * Math.pow(1 - clamp(k / 0.16), 2);
  let asleep = 0;
  ORDER.forEach((id, n) => {
    goal[id] = k > 0.2 + n * 0.07 ? 1 : 0;
    asleep += goal[id];
  });
  sleeping = asleep;
  count();
  const now = k < 0.17 ? 0 : k < 0.68 ? 1 : 2;
  steps.forEach((el, i) => el.classList.toggle("acik-adim", i === now));
  if (pantry.box?.slack) {
    pantry.box.x = -pantry.box.slack * ease(clamp((k - 0.1) / 0.8));
    pantry.gl.uniform2f(pantry.at.off, pantry.box.x, pantry.box.y);
    placeHoles();
  }
  headerOnScroll();
  $("ust").classList.toggle("karanlik", y > 0.3);
};
burrow.tick = (now) => drift(now);
pantry.tick = (now) => {
  drift(now);
  count();
  for (let i = 0; i < 8; i++) {
    const to = i === held ? 0 : goal[i];
    pantry.nap[i] += (to - pantry.nap[i]) * (calm ? 1 : 0.07);
  }
};
mouse.tick = (now) => {
  drift(now);
  mouse.wake += (wake - mouse.wake) * (calm ? 1 : 0.16);
};

pantry.ready.then(() => {
  const resize = pantry.resize.bind(pantry);
  pantry.resize = () => (resize(), placeHoles(), scroll());
  pantry.resize();
}, () => {});
addEventListener("scroll", scroll, { passive: true });
addEventListener("resize", scroll);
burrow.ready.then(() => {
  const resize = burrow.resize.bind(burrow);
  burrow.resize = () => (resize(), scroll());
  burrow.resize();
}, () => {});
document.fonts?.ready.then(() => burrow.gl && burrow.resize());
Promise.all([burrow.ready, pantry.ready, mouse.ready]).catch((e) => {
  console.warn("Sahneler düz görselle gösteriliyor:", e.message);
  document.documentElement.classList.add("duz");
  scroll();
});
scroll();
growBars($("cubuklar"));
