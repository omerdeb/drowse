import { Scene, follow } from "./derin.js";
import { growBars, headerOnScroll } from "./ust.js";

const IMG = [2048, 1152];
const cover = (px, py) => (w, h) => {
  const s = Math.max(w / IMG[0], h / IMG[1]);
  return { s, x: (w - IMG[0] * s) * px, y: (h - IMG[1] * s) * py };
};
const SCENES = {
  kiler: { a: "kiler.webp", b: "kiler-uyku.webp", depth: "kiler-derin.webp", mode: 1, fit: (w, h) => ({ ...cover(0.5, 0)(w, h), y: 22 }) },
  yuva: { a: "yuva.webp", depth: "yuva-derin.webp", focus: [0.508, 0.735], breath: 1, fit: cover(0.5, 1) },
  fare: {
    a: "uyuyan.webp",
    b: "uyanik.webp",
    depth: "uyuyan-derin.webp",
    mode: 2,
    focus: [0.75, 0.52],
    breath: 0.8,
    fit: (w, h) => {
      if (w > 820) {
        // Leave the menu its own strip of green.
        const s = Math.min(Math.max(w / IMG[0], h / IMG[1]) * 0.86, (h - 90) / (IMG[1] * 0.95));
        return { s, x: w - IMG[0] * s, y: h - IMG[1] * s };
      }
      const s = (w * 0.86) / (0.5 * IMG[0]);
      return { s, x: w * 1.08 - IMG[0] * s, y: h - IMG[1] * s * 0.99 };
    },
  },
};

const canvas = document.querySelector("canvas[data-sahne]");
if (canvas) {
  const kind = canvas.dataset.sahne;
  const scene = new Scene(canvas, SCENES[kind]);
  if (kind === "kiler") scene.nap.set([1, 1, 0, 0, 1, 1, 1, 1]);
  const drift = follow([scene]);
  let wake = 0;
  scene.tick = (now) => {
    drift(now);
    if (kind === "fare") scene.wake += (wake - scene.wake) * 0.16;
  };
  if (kind === "fare")
    for (const el of document.querySelectorAll(".kapak .dugme")) {
      el.addEventListener("pointerenter", () => (wake = 1));
      el.addEventListener("pointerleave", () => (wake = 0));
      el.addEventListener("focus", () => (wake = 1));
      el.addEventListener("blur", () => (wake = 0));
    }
  scene.ready.catch((e) => console.warn("Sahne düz görselle gösteriliyor:", e.message));
}

for (const b of document.querySelectorAll(".kopya"))
  b.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(b.previousElementSibling.textContent);
      b.textContent = "Kopyalandı";
    } catch {
      getSelection().selectAllChildren(b.previousElementSibling);
      b.textContent = "Seçildi, Ctrl+C";
    }
    setTimeout(() => (b.textContent = "Kopyala"), 1800);
  });
document.querySelectorAll("[data-cubuk]").forEach(growBars);
addEventListener("scroll", headerOnScroll, { passive: true });
