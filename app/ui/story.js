// An Instagram-stories style player: progress bars on top, tap right for next, tap left for back,
// hold to pause, arrow keys and Esc on the keyboard.
import { el } from "./dom.js";
import { renderSlide } from "./slides.js";

const DURATION = { default: 6500, persona: 9000, words: 7500, awards: 9000 };

export class Story {
  constructor(slides, { onShare } = {}) {
    this.slides = slides;
    this.onShare = onShare;
    this.index = 0;
    this.elapsed = 0;
    this.paused = false;
    this.onKey = this.onKey.bind(this);
  }

  open() {
    this.returnFocus = document.activeElement;
    this.fills = this.slides.map(() => el("div", { class: "story-fill" }));
    this.stage = el("div", { class: "story-stage", "aria-live": "polite" });
    this.closeBtn = el("button", { class: "story-close", type: "button", "aria-label": "關閉" }, "×");
    this.frame = el("div", { class: "story-frame" },
      el("div", { class: "story-bars" }, this.fills.map((f) => el("div", { class: "story-bar" }, f))),
      this.closeBtn,
      this.stage);
    this.root = el("div", { class: "story", role: "dialog", "aria-modal": "true", "aria-label": "年度回顧" }, this.frame);
    document.body.append(this.root);
    document.body.classList.add("story-open");
    this.closeBtn.addEventListener("click", () => this.close());
    this.stage.addEventListener("pointerdown", (e) => this.press(e));
    this.stage.addEventListener("pointerup", (e) => this.release(e));
    this.stage.addEventListener("pointercancel", () => { this.paused = false; });
    document.addEventListener("keydown", this.onKey);
    this.closeBtn.focus();
    this.go(0);
    this.last = performance.now();
    this.raf = requestAnimationFrame((t) => this.tick(t));
  }

  close() {
    cancelAnimationFrame(this.raf);
    document.removeEventListener("keydown", this.onKey);
    this.root.remove();
    document.body.classList.remove("story-open");
    this.returnFocus?.focus?.();
  }

  duration() {
    const slide = this.slides[this.index];
    return slide.kind === "share" ? Infinity : DURATION[slide.kind] || DURATION.default;
  }

  go(i) {
    this.index = Math.max(0, Math.min(this.slides.length - 1, i));
    this.elapsed = 0;
    this.fills.forEach((f, k) => f.style.setProperty("--p", k < this.index ? 1 : 0));
    const node = renderSlide(this.slides[this.index]);
    node.addEventListener("click", (e) => {
      const action = e.target.closest("[data-action]")?.dataset.action;
      if (action === "share") this.onShare?.();
      if (action === "restart") this.go(0);
    });
    this.stage.replaceChildren(node);
  }

  tick(now) {
    const dt = now - this.last;
    this.last = now;
    if (!this.paused) {
      this.elapsed += dt;
      const p = Math.min(1, this.elapsed / this.duration());
      this.fills[this.index].style.setProperty("--p", p);
      if (p >= 1 && this.index < this.slides.length - 1) this.go(this.index + 1);
    }
    this.raf = requestAnimationFrame((t) => this.tick(t));
  }

  press(e) {
    if (e.target.closest("button")) return;
    this.pressedAt = performance.now();
    this.holdTimer = setTimeout(() => { this.paused = true; this.root.classList.add("held"); }, 200);
  }

  release(e) {
    clearTimeout(this.holdTimer);
    if (e.target.closest("button") || this.pressedAt === undefined) return;
    const held = this.paused;
    this.paused = false;
    this.root.classList.remove("held");
    this.pressedAt = undefined;
    if (held) return;
    const box = this.stage.getBoundingClientRect();
    if (e.clientX - box.left < box.width / 3) this.go(this.index - 1);
    else this.go(this.index + 1);
  }

  onKey(e) {
    if (e.key === "Escape") this.close();
    else if (e.key === "ArrowRight") this.go(this.index + 1);
    else if (e.key === "ArrowLeft") this.go(this.index - 1);
    else if (e.key === " ") {
      e.preventDefault();
      this.paused = !this.paused;
      this.root.classList.toggle("held", this.paused);
    }
  }
}
