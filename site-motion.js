/* Silicon Mango — shared motion layer (services + home).
   Motion (motion.dev, the vanilla-JS engine behind Framer Motion) + Lenis smooth scroll.
   Progressive enhancement: hidden start states only apply while <html> has
   .svc-motion, which the head script removes if this module never runs. */
import { animate, inView, scroll, stagger } from "https://cdn.jsdelivr.net/npm/motion@11.18.2/+esm";

const root = document.documentElement;
const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const finePointer = window.matchMedia("(hover: hover) and (pointer: fine)").matches;

if (!reduceMotion && root.classList.contains("svc-motion")) {
  window.__svcMotionReady = true;

  const easeOut = [0.22, 1, 0.36, 1];
  const spring = { type: "spring", stiffness: 260, damping: 30, mass: 0.9 };
  const clearTransform = (els) => () => els.forEach((el) => (el.style.transform = ""));
  const targetOf = (a) => (a && a.target) || a;

  /* Split text into word spans (text stays in the DOM, in order) ---------- */
  function splitWords(el) {
    if (el.dataset.split) return el.querySelectorAll(".svc-word");
    // Headings with inline markup (line breaks, highlights) keep their DOM.
    if (el.children.length) return [];
    const words = el.textContent.trim().split(/\s+/);
    el.textContent = "";
    words.forEach((w, i) => {
      const span = document.createElement("span");
      span.className = "svc-word";
      span.textContent = w;
      el.appendChild(span);
      if (i < words.length - 1) el.appendChild(document.createTextNode(" "));
    });
    el.dataset.split = "1";
    return el.querySelectorAll(".svc-word");
  }

  const wordIn = (words, delay = 0) => {
    if (!words.length) return;
    words.forEach((w) => (w.style.opacity = "0"));
    return animate(
      words,
      { opacity: [0, 1], y: ["0.45em", "0em"], filter: ["blur(8px)", "blur(0px)"] },
      { duration: 0.7, ease: easeOut, delay: stagger(0.035, { startDelay: delay }) }
    );
  };

  /* Smooth scroll (Lenis) --------------------------------------------------- */
  let lenis = null;
  if (finePointer) {
    try {
      const { default: Lenis } = await import("https://cdn.jsdelivr.net/npm/lenis@1.3.30/+esm");
      lenis = new Lenis({ autoRaf: true, lerp: 0.1, anchors: { offset: -100 } });
      window.svcLenis = lenis;
    } catch (e) {
      /* native scrolling is fine */
    }
  }

  /* Scroll progress bar + hero parallax ---------------------------------- */
  const bar = document.querySelector(".svc-progress");
  if (bar) scroll(animate(bar, { scaleX: [0, 1] }, { ease: "linear" }));

  const hero = document.querySelector(".svc-hero");
  if (hero) {
    const opts = { target: hero, offset: ["start start", "end start"] };
    const glowA = hero.querySelector(".svc-hero-glow--a");
    const glowB = hero.querySelector(".svc-hero-glow--b");
    if (glowA) scroll(animate(glowA, { y: [0, 160], x: [0, 40] }, { ease: "linear" }), opts);
    if (glowB) scroll(animate(glowB, { y: [0, -80] }, { ease: "linear" }), opts);

  }

  // Cursor spotlight on any [data-spotlight] section
  if (finePointer) {
    document.querySelectorAll("[data-spotlight]").forEach((sec) => {
      sec.addEventListener("pointermove", (e) => {
        const r = sec.getBoundingClientRect();
        sec.style.setProperty("--hx", `${e.clientX - r.left}px`);
        sec.style.setProperty("--hy", `${e.clientY - r.top}px`);
        sec.classList.add("is-pointer");
      });
      sec.addEventListener("pointerleave", () => sec.classList.remove("is-pointer"));
    });
  }

  /* Hero slide entrance: split headline + staggered copy -------------------- */
  function playSlide(slide, isFirst) {
    const title = slide.querySelector(".svc-hero-title");
    const items = Array.from(slide.querySelectorAll("[data-hero-item]")).filter((el) => el !== title);
    const visual = slide.querySelector("[data-hero-visual]");
    const d = isFirst ? 0.15 : 0.05;

    if (title) {
      title.style.opacity = "1";
      wordIn(splitWords(title), d + 0.08);
    }
    animate(
      items,
      { opacity: [0, 1], y: [isFirst ? 24 : 16, 0] },
      { duration: 0.7, ease: easeOut, delay: stagger(0.1, { startDelay: d + 0.35 }) }
    );
    if (visual) {
      animate(visual, { opacity: [0, 1], scale: [0.96, 1], y: [24, 0] }, { ...spring, delay: d + 0.25 });
    }
  }

  // Home page: wait until the puzzle gateway overlay is dismissed so the
  // entrance plays where the visitor can see it.
  const whenPageVisible = (fn) => {
    const body = document.body;
    if (!body.classList.contains("puzzle-active")) return fn();
    const mo = new MutationObserver(() => {
      if (!body.classList.contains("puzzle-active")) {
        mo.disconnect();
        setTimeout(fn, 250);
      }
    });
    mo.observe(body, { attributes: true, attributeFilter: ["class"] });
  };

  const firstSlide = document.querySelector(".svc-slide.is-active") || document.querySelector("[data-hero]");
  if (firstSlide) whenPageVisible(() => playSlide(firstSlide, true));

  const carousel = document.getElementById("svcHeroCarousel");
  if (carousel) carousel.addEventListener("svc:slidechange", (e) => playSlide(e.detail.slide, false));

  /* Count-up numbers ------------------------------------------------------- */
  function countUp(el, delay = 0) {
    const to = Number(el.getAttribute("data-count-to"));
    const suffix = el.getAttribute("data-count-suffix") || "";
    animate(0, to, {
      duration: 1.8,
      delay,
      ease: easeOut,
      onUpdate: (v) => (el.textContent = Math.round(v).toLocaleString("en-IN") + suffix),
    });
  }
  whenPageVisible(() =>
    document.querySelectorAll("[data-count-to]:not([data-count-inview])").forEach((el) => countUp(el, 0.6))
  );
  inView("[data-count-inview]", (a) => countUp(targetOf(a), 0.2), { amount: 0.8 });

  /* Section reveals (headings split into words) ----------------------------- */
  inView(
    "[data-reveal]",
    (a) => {
      const el = targetOf(a);
      const heading = el.querySelector(".svc-heading");
      animate(el, { opacity: [0, 1], y: [24, 0] }, { duration: 0.8, ease: easeOut }).then(clearTransform([el]));
      if (heading) wordIn(splitWords(heading), 0.1);
    },
    { margin: "0px 0px -12% 0px" }
  );

  inView(
    "[data-reveal-group]",
    (a) => {
      const group = targetOf(a);
      const children = Array.from(group.children);
      animate(children, { opacity: [0, 1], y: [32, 0] }, { duration: 0.75, ease: easeOut, delay: stagger(0.08) }).then(
        clearTransform(children)
      );
    },
    { margin: "0px 0px -10% 0px" }
  );

  /* Statement: words light up as you scroll through it ---------------------- */
  document.querySelectorAll("[data-scroll-words]").forEach((el) => {
    const words = Array.from(splitWords(el));
    words.forEach((w) => (w.style.opacity = "0.16"));
    scroll(
      (p) => {
        const lit = p * words.length * 1.15;
        words.forEach((w, i) => (w.style.opacity = String(Math.min(1, Math.max(0.16, lit - i)))));
      },
      { target: el, offset: ["start 0.85", "end 0.5"] }
    );
  });

  /* Ticker: speeds up and leans with scroll velocity ------------------------- */
  const ticker = document.querySelector("[data-velocity]");
  if (ticker && lenis) {
    const track = ticker.querySelector(".svc-marquee-track");
    let vel = 0;
    lenis.on("scroll", ({ velocity }) => {
      vel = Math.max(-40, Math.min(40, velocity));
    });
    (function tick() {
      vel *= 0.92; // ease back to rest once scrolling stops
      const anim = track.getAnimations()[0];
      if (anim) anim.playbackRate = 1 + Math.min(Math.abs(vel) / 6, 5);
      ticker.style.setProperty("--skew", `${(-vel / 4).toFixed(2)}deg`);
      requestAnimationFrame(tick);
    })();
  }

  /* Featured pillar: padlock shackle lifts once in view ----------------------- */
  const shackle = document.querySelector(".svc-lock-shackle");
  if (shackle) {
    inView(
      shackle.closest(".svc-pillar"),
      () => animate(shackle, { y: [0, -3, -1.5], rotate: [0, -14, -8] }, { duration: 0.9, delay: 0.5, ease: easeOut }),
      { amount: 0.6 }
    );
  }

  /* Footer wordmark rises in ------------------------------------------------ */
  const mark = document.querySelector(".svc-wordmark");
  if (mark) {
    inView(
      mark,
      () =>
        animate(mark.querySelectorAll("span"), { transform: ["translateY(105%)", "translateY(0%)"] }, {
          duration: 1.1,
          ease: easeOut,
          delay: stagger(0.12),
        }),
      { amount: 0.4 }
    );
  }

  /* Dialog entrance + pause smooth scroll while open -------------------------- */
  const dialog = document.getElementById("discoveryCallModal");
  if (dialog) {
    dialog.addEventListener("svc:dialogopen", () => {
      if (lenis) lenis.stop();
      animate(dialog, { opacity: [0, 1], scale: [0.95, 1], y: [16, 0] }, { type: "spring", stiffness: 380, damping: 32 });
    });
    dialog.addEventListener("close", () => lenis && lenis.start());
  }
}
