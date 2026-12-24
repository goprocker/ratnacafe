const toggle = document.querySelector(".nav-toggle");
const nav = document.querySelector("#site-nav");
const progress = document.querySelector(".progress span");

if (toggle && nav) {
  toggle.addEventListener("click", () => {
    const open = toggle.getAttribute("aria-expanded") === "true";
    toggle.setAttribute("aria-expanded", String(!open));
    nav.classList.toggle("is-open", !open);
  });

  nav.querySelectorAll("a").forEach((link) => {
    link.addEventListener("click", () => {
      toggle.setAttribute("aria-expanded", "false");
      nav.classList.remove("is-open");
    });
  });
}

function updateProgress() {
  if (!progress) return;
  const max = document.documentElement.scrollHeight - window.innerHeight;
  const value = max > 0 ? window.scrollY / max : 0;
  progress.style.width = `${Math.min(1, Math.max(0, value)) * 100}%`;
}

const plates = document.querySelectorAll(".plate");
const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

if (reduceMotion) {
  plates.forEach((plate) => plate.classList.add("is-in"));
} else if ("IntersectionObserver" in window) {
  const reveal = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add("is-in");
          reveal.unobserve(entry.target);
        }
      });
    },
    { threshold: 0.2 }
  );
  plates.forEach((plate) => reveal.observe(plate));
} else {
  plates.forEach((plate) => plate.classList.add("is-in"));
}

function updateDepth() {
  updateProgress();
  if (reduceMotion) return;
  plates.forEach((plate) => {
    const rect = plate.getBoundingClientRect();
    const offset = (rect.top + rect.height / 2 - window.innerHeight / 2) / window.innerHeight;
    const img = plate.querySelector("img");
    if (img) img.style.transform = `translateY(${offset * -16}px)`;
  });
}

updateDepth();
window.addEventListener("scroll", updateDepth, { passive: true });
window.addEventListener("resize", updateDepth);
