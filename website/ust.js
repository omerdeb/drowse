// Header: out of the way going down, back when you turn around.
const bar = document.getElementById("ust");
let last = 0;
export function headerOnScroll() {
  if (Math.abs(scrollY - last) <= 4) return;
  bar.classList.toggle("gizli", scrollY > last && scrollY > 60);
  bar.classList.toggle("dolu", scrollY > 60);
  last = scrollY;
}
const menu = bar.querySelector(".menu");
addEventListener("click", (e) => menu.contains(e.target) || (menu.open = false));
addEventListener("keydown", (e) => e.key === "Escape" && (menu.open = false));

export const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
export function growBars(box) {
  if (calm || !box) return;
  new IntersectionObserver(
    ([e], o) => {
      if (!e.isIntersecting) return;
      o.disconnect();
      box.querySelectorAll("i").forEach((el, n) =>
        el.animate([{ transform: "scaleX(.02)" }, { transform: "none" }], { duration: 1100, delay: n * 160, easing: "cubic-bezier(.2,.8,.2,1)", fill: "backwards" })
      );
    },
    { threshold: 0.4 }
  ).observe(box);
}
