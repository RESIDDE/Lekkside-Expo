// An endless, pan-anywhere field of DOM tiles. The world is wrapped on both axes around
// the camera, so it repeats seamlessly in every direction. Drag / wheel / touch / arrow
// keys move the camera with inertia; at rest it drifts. The camera's real speed drives a
// barrel-style bend (tiles shrink and pull in towards the edges) and a slight zoom-out.
// Everything per-frame is written straight to the DOM; React only renders the tiles.

export const FIELD = {
  friction: 0.925, // velocity kept per 60 fps frame after a fling (0–1)
  wheel: 7, // wheel delta → px/s of velocity
  keySpeed: 1300, // px/s top speed from held arrow keys
  drift: 22, // px/s ambient drift when idle (0 = still)
  idleDelay: 1.8, // s without input before the drift takes over
  bend: 0.11, // bend strength per screen/s of speed
  maxBend: 0.2, // bend cap
  speedZoom: 0.045, // zoom-out per screen/s of speed
  maxZoomOut: 0.08, // zoom-out cap (keep in step with LAYOUT.minZoom)
  speedTau: 0.12, // s, low-pass time constant of the measured speed
  flingWindow: 80, // ms of pointer samples used for the release velocity
  dragThreshold: 6, // px before a press becomes a drag
  margin: 160, // px around the viewport before a tile is hidden
};

export interface FieldTile {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

interface LiveTile extends FieldTile {
  el: HTMLElement;
  link: boolean;
  shown: boolean;
  lastTransform: string;
}

export interface FieldOptions {
  stage: HTMLElement;
  label: HTMLElement;
  aim: HTMLElement;
  coordX: HTMLElement;
  coordY: HTMLElement;
  reducedMotion: boolean;
  onActivate: (id: string) => void;
}

const wrap = (v: number, L: number) => ((((v + L / 2) % L) + L) % L) - L / 2;
const mod = (v: number, L: number) => ((v % L) + L) % L;
const easeInOutCubic = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const esc = (s: string) =>
  s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c] as string);

const DIRS: Record<string, [number, number]> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};

export class FieldEngine {
  private o: FieldOptions;
  private tiles: LiveTile[] = [];
  private W = 1;
  private H = 1;
  private origin = { x: 0, y: 0 };
  private cam = { x: 0, y: 0 };
  private vel = { x: 0, y: 0 };
  private driftDir = { x: 0.6, y: 0.8 };
  private vw = 1;
  private vh = 1;
  private zoom = 1;
  private speed = 0; // smoothed, screens per second
  private lastT = 0;
  private lastInput = -Infinity;
  private raf = 0;
  private hasWorld = false;
  private paused = false;

  // pointer
  private pressing = false;
  private dragging = false;
  private pointerId = -1;
  private down = { x: 0, y: 0 };
  private last = { x: 0, y: 0 };
  private samples: { t: number; x: number; y: number }[] = [];
  private suppressClick = false;
  private ptr: { x: number; y: number; mouse: boolean } | null = null;

  // flight
  private flight: { fx: number; fy: number; tx: number; ty: number; t0: number; dur: number } | null = null;

  // keyboard
  private keys = new Set<string>();
  private usingKeys = false;

  // hover label / aim
  private hoverId: string | null = null;
  private hoverCheckAt = 0;
  private labelPos = { x: -999, y: -999 };
  private aimId: string | null = null;
  private coordText = { x: "", y: "" };

  private cleanups: (() => void)[] = [];

  constructor(options: FieldOptions) {
    this.o = options;
    const { stage } = options;
    this.listen(stage, "pointerdown", this.onPointerDown as EventListener);
    this.listen(window, "pointermove", this.onPointerMove as EventListener);
    this.listen(window, "pointerup", this.onPointerUp as EventListener);
    this.listen(window, "pointercancel", this.onPointerUp as EventListener);
    this.listen(stage, "pointerleave", () => {
      if (!this.pressing) this.ptr = null;
    });
    this.listen(stage, "click", this.onClick as EventListener);
    this.listen(stage, "wheel", this.onWheel as EventListener, { passive: false });
    this.listen(window, "keydown", this.onKeyDown as EventListener);
    this.listen(window, "keyup", ((e: KeyboardEvent) => {
      this.keys.delete(e.key);
    }) as EventListener);
    this.listen(window, "blur", () => this.keys.clear());
    this.listen(stage, "dragstart", (e) => e.preventDefault());

    const ro = new ResizeObserver(() => this.measure());
    ro.observe(stage);
    this.cleanups.push(() => ro.disconnect());
    this.measure();

    this.raf = requestAnimationFrame(this.frame);
  }

  destroy() {
    cancelAnimationFrame(this.raf);
    this.cleanups.forEach((fn) => fn());
    this.cleanups = [];
  }

  /** Hand the engine a freshly packed world. The first world centres the camera on `focusId`. */
  setWorld(world: { W: number; H: number; tiles: FieldTile[] }, nodes: Map<string, HTMLElement>, focusId: string) {
    const prevOrigin = this.origin;
    this.W = world.W;
    this.H = world.H;
    this.tiles = [];
    for (const t of world.tiles) {
      const el = nodes.get(t.id);
      if (!el) continue;
      el.style.visibility = "hidden";
      this.tiles.push({ ...t, el, link: el.hasAttribute("data-link"), shown: false, lastTransform: "" });
    }
    const focus = this.tiles.find((t) => t.id === focusId);
    const fx = focus ? focus.x + focus.w / 2 : 0;
    const fy = focus ? focus.y + focus.h / 2 : 0;

    if (!this.hasWorld) {
      this.cam = { x: fx, y: fy };
      this.hasWorld = true;
    } else {
      // Keep the view where it was relative to the focus tile, which only moves on re-pack.
      this.cam = { x: this.cam.x - prevOrigin.x + fx, y: this.cam.y - prevOrigin.y + fy };
    }
    this.origin = { x: fx, y: fy };

    // Stagger the reveal of newly mounted tiles by their distance from the camera.
    for (const t of this.tiles) {
      if (t.el.dataset.revealed) continue;
      t.el.dataset.revealed = "1";
      const d = Math.hypot(wrap(t.x + t.w / 2 - this.cam.x, this.W), wrap(t.y + t.h / 2 - this.cam.y, this.H));
      t.el.style.setProperty("--d", `${Math.min(0.9, d / 2600).toFixed(3)}s`);
    }
    this.flight = null;
    this.measure();
    this.render(this.o.reducedMotion); // place tiles before the browser paints: no flash on re-pack
  }

  setPaused(paused: boolean) {
    this.paused = paused;
    if (paused) {
      this.keys.clear();
      this.endPress(false);
      this.setHover(null);
      this.setAim(null);
    }
  }

  /** True when a click should be ignored because the press was a drag or stopped a fling. */
  takeClickSuppressed() {
    const s = this.suppressClick;
    this.suppressClick = false;
    return s;
  }

  flyTo(id: string) {
    const t = this.tiles.find((x) => x.id === id);
    if (!t) return;
    const tx = this.cam.x + wrap(t.x + t.w / 2 - this.cam.x, this.W);
    const ty = this.cam.y + wrap(t.y + t.h / 2 - this.cam.y, this.H);
    const dist = Math.hypot(tx - this.cam.x, ty - this.cam.y);
    this.vel = { x: 0, y: 0 };
    if (this.o.reducedMotion || dist < 1) {
      this.cam = { x: tx, y: ty };
      this.lastInput = performance.now() / 1000;
      return;
    }
    const dur = Math.min(2.2, Math.max(0.9, 0.9 + dist / 2600));
    this.flight = { fx: this.cam.x, fy: this.cam.y, tx, ty, t0: performance.now() / 1000, dur };
  }

  // ─── internals ────────────────────────────────────────────────────────────
  private listen(
    target: EventTarget,
    type: string,
    fn: EventListener,
    opts?: AddEventListenerOptions,
  ) {
    target.addEventListener(type, fn, opts);
    this.cleanups.push(() => target.removeEventListener(type, fn, opts));
  }

  private measure() {
    const r = this.o.stage.getBoundingClientRect();
    this.vw = Math.max(1, r.width);
    this.vh = Math.max(1, r.height);
  }

  private now() {
    return performance.now() / 1000;
  }

  private onPointerDown = (e: PointerEvent) => {
    if (this.paused || e.button !== 0) return;
    this.pressing = true;
    this.dragging = false;
    this.pointerId = e.pointerId;
    this.down = { x: e.clientX, y: e.clientY };
    this.last = { x: e.clientX, y: e.clientY };
    this.samples = [{ t: e.timeStamp, x: e.clientX, y: e.clientY }];
    // A press on a moving field only stops it, like touching a spinning globe.
    this.suppressClick = this.speed > 0.25 || !!this.flight;
    this.flight = null;
    this.vel = { x: 0, y: 0 };
    this.lastInput = this.now();
    if (e.pointerType === "mouse") this.usingKeys = false;
  };

  private onPointerMove = (e: PointerEvent) => {
    this.ptr = { x: e.clientX, y: e.clientY, mouse: e.pointerType === "mouse" };
    if (e.pointerType === "mouse" && e.movementX + e.movementY !== 0) this.usingKeys = false;
    if (!this.pressing || e.pointerId !== this.pointerId) return;

    if (!this.dragging && Math.hypot(e.clientX - this.down.x, e.clientY - this.down.y) > FIELD.dragThreshold) {
      this.dragging = true;
      this.suppressClick = true;
      this.o.stage.classList.add("is-dragging");
      try {
        this.o.stage.setPointerCapture(e.pointerId);
      } catch {
        /* pointer already gone */
      }
      this.setHover(null);
    }
    if (this.dragging) {
      this.cam.x -= (e.clientX - this.last.x) / this.zoom;
      this.cam.y -= (e.clientY - this.last.y) / this.zoom;
      this.samples.push({ t: e.timeStamp, x: e.clientX, y: e.clientY });
      const cutoff = e.timeStamp - 120;
      while (this.samples.length > 2 && this.samples[0].t < cutoff) this.samples.shift();
    }
    this.last = { x: e.clientX, y: e.clientY };
    this.lastInput = this.now();
  };

  private onPointerUp = (e: PointerEvent) => {
    if (!this.pressing || e.pointerId !== this.pointerId) return;
    this.endPress(e.type === "pointerup", e.timeStamp);
  };

  private endPress(fling: boolean, at = 0) {
    if (!this.pressing) return;
    this.pressing = false;
    if (!this.dragging) return;
    this.dragging = false;
    this.o.stage.classList.remove("is-dragging");
    try {
      this.o.stage.releasePointerCapture(this.pointerId);
    } catch {
      /* already released */
    }
    if (!fling || this.o.reducedMotion) return;
    const recent = this.samples.filter((s) => s.t >= at - FIELD.flingWindow);
    if (recent.length < 2) return;
    const a = recent[0];
    const b = recent[recent.length - 1];
    const dt = Math.max(1, b.t - a.t) / 1000;
    const vx = -(b.x - a.x) / dt / this.zoom;
    const vy = -(b.y - a.y) / dt / this.zoom;
    this.vel = { x: vx, y: vy };
    const m = Math.hypot(vx, vy);
    if (m > 40) this.driftDir = { x: vx / m, y: vy / m };
    this.lastInput = this.now();
  }

  private onClick = (e: MouseEvent) => {
    if (this.takeClickSuppressed() || this.paused) return;
    const el = (e.target as HTMLElement).closest<HTMLElement>("[data-tile]");
    if (el && el.hasAttribute("data-link")) this.o.onActivate(el.dataset.tile as string);
  };

  private onWheel = (e: WheelEvent) => {
    e.preventDefault();
    if (this.paused || e.ctrlKey) return;
    const k = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? this.vh : 1;
    let dx = e.deltaX * k;
    let dy = e.deltaY * k;
    if (e.shiftKey && !dx) {
      dx = dy;
      dy = 0;
    }
    this.flight = null;
    this.lastInput = this.now();
    if (this.o.reducedMotion) {
      this.cam.x += dx / this.zoom;
      this.cam.y += dy / this.zoom;
      return;
    }
    this.vel.x += (dx * FIELD.wheel) / this.zoom;
    this.vel.y += (dy * FIELD.wheel) / this.zoom;
    const m = Math.hypot(this.vel.x, this.vel.y);
    if (m > 40) this.driftDir = { x: this.vel.x / m, y: this.vel.y / m };
  };

  private onKeyDown = (e: KeyboardEvent) => {
    if (this.paused) return;
    const target = e.target as HTMLElement | null;
    if (target?.closest?.("input, textarea, select, [contenteditable], [data-sheet], [data-xf-index]")) return;

    if (e.key === "Enter" || e.key === " ") {
      if (e.repeat || e.altKey || e.ctrlKey || e.metaKey) return;
      if (target?.closest?.("button, a, [tabindex]")) return;
      const t = this.centreTile();
      if (!t || !t.link) return;
      e.preventDefault();
      this.o.onActivate(t.id);
      return;
    }
    if (!DIRS[e.key]) return;
    e.preventDefault();
    this.keys.add(e.key);
    this.usingKeys = true;
    this.flight = null;
    this.lastInput = this.now();
  };

  private centreTile(): LiveTile | null {
    for (const t of this.tiles) {
      if (mod(this.cam.x - t.x, this.W) < t.w && mod(this.cam.y - t.y, this.H) < t.h) return t;
    }
    return null;
  }

  private frame = (ms: number) => {
    this.raf = requestAnimationFrame(this.frame);
    const now = ms / 1000;
    const dt = this.lastT ? Math.min(0.05, Math.max(0.001, now - this.lastT)) : 1 / 60;
    this.lastT = now;
    if (!this.hasWorld) return;

    const px = this.cam.x;
    const py = this.cam.y;
    const reduced = this.o.reducedMotion;

    // Held arrow keys
    let kx = 0;
    let ky = 0;
    this.keys.forEach((k) => {
      kx += DIRS[k]?.[0] ?? 0;
      ky += DIRS[k]?.[1] ?? 0;
    });
    const keyHeld = kx !== 0 || ky !== 0;
    if (keyHeld) this.lastInput = now;

    if (this.flight) {
      const f = this.flight;
      const p = Math.min(1, (performance.now() / 1000 - f.t0) / f.dur);
      const e = easeInOutCubic(p);
      this.cam.x = f.fx + (f.tx - f.fx) * e;
      this.cam.y = f.fy + (f.ty - f.fy) * e;
      if (p >= 1) {
        this.flight = null;
        this.lastInput = now;
      }
    } else if (this.dragging) {
      // the pointer moves the camera directly
    } else if (reduced) {
      if (keyHeld) {
        this.cam.x += (kx * FIELD.keySpeed * 0.6 * dt) / this.zoom;
        this.cam.y += (ky * FIELD.keySpeed * 0.6 * dt) / this.zoom;
      }
    } else {
      if (keyHeld) {
        const m = Math.hypot(kx, ky);
        const k = 1 - Math.exp(-dt / 0.12);
        this.vel.x += ((kx / m) * FIELD.keySpeed - this.vel.x) * k;
        this.vel.y += ((ky / m) * FIELD.keySpeed - this.vel.y) * k;
        this.driftDir = { x: kx / m, y: ky / m };
      } else if (now - this.lastInput > FIELD.idleDelay && !this.pressing) {
        const k = 1 - Math.exp(-dt / 1.2);
        this.vel.x += (this.driftDir.x * FIELD.drift - this.vel.x) * k;
        this.vel.y += (this.driftDir.y * FIELD.drift - this.vel.y) * k;
      } else {
        const f = Math.pow(FIELD.friction, dt * 60);
        this.vel.x *= f;
        this.vel.y *= f;
      }
      this.cam.x += this.vel.x * dt;
      this.cam.y += this.vel.y * dt;
    }

    // Real speed (screens/s), low-passed: drives bend and zoom-out.
    const inst = (Math.hypot(this.cam.x - px, this.cam.y - py) / dt) * this.zoom / Math.max(this.vw, this.vh);
    this.speed += (inst - this.speed) * (1 - Math.exp(-dt / FIELD.speedTau));

    this.render(reduced);
    this.updateHud();
    this.updatePointerUi(now, dt);
  };

  private render(reduced: boolean) {
    const zoom = reduced ? 1 : 1 - Math.min(FIELD.maxZoomOut, this.speed * FIELD.speedZoom);
    const bend = reduced ? 0 : Math.min(FIELD.maxBend, this.speed * FIELD.bend);
    this.zoom = zoom;
    const hw = this.vw / 2;
    const hh = this.vh / 2;
    const m = FIELD.margin;

    for (const t of this.tiles) {
      let sx = wrap(t.x + t.w / 2 - this.cam.x, this.W) * zoom;
      let sy = wrap(t.y + t.h / 2 - this.cam.y, this.H) * zoom;
      const visible = Math.abs(sx) < hw + (t.w * zoom) / 2 + m && Math.abs(sy) < hh + (t.h * zoom) / 2 + m;
      if (!visible) {
        if (t.shown) {
          t.el.style.visibility = "hidden";
          t.shown = false;
        }
        continue;
      }
      let s = zoom;
      if (bend > 0.0005) {
        const nx = sx / hw;
        const ny = sy / hh;
        const f = 1 - bend * Math.min(1.6, (nx * nx + ny * ny) * 0.5);
        sx *= f;
        sy *= f;
        s *= f;
      }
      const transform = `translate3d(${(hw + sx - t.w / 2).toFixed(1)}px, ${(hh + sy - t.h / 2).toFixed(1)}px, 0) scale(${s.toFixed(4)})`;
      if (transform !== t.lastTransform) {
        t.el.style.transform = transform;
        t.lastTransform = transform;
      }
      if (!t.shown) {
        t.el.style.visibility = "visible";
        t.shown = true;
      }
    }
  }

  private updateHud() {
    const fmt = (v: number) => {
      const n = Math.round(v);
      return `${n < 0 ? "−" : "+"}${String(Math.abs(n)).padStart(4, "0")}`;
    };
    const x = fmt(this.cam.x - this.origin.x);
    const y = fmt(-(this.cam.y - this.origin.y));
    if (x !== this.coordText.x) {
      this.o.coordX.textContent = x;
      this.coordText.x = x;
    }
    if (y !== this.coordText.y) {
      this.o.coordY.textContent = y;
      this.coordText.y = y;
    }
  }

  private updatePointerUi(now: number, dt: number) {
    const calm = !this.paused && !this.pressing && !this.flight && this.speed < 0.06;

    // Cursor label: re-check what's under a still pointer, since the field keeps drifting.
    if (calm && this.ptr?.mouse) {
      if (now - this.hoverCheckAt > 0.08) {
        this.hoverCheckAt = now;
        const el = document.elementFromPoint(this.ptr.x, this.ptr.y) as HTMLElement | null;
        const tile = el?.closest<HTMLElement>("[data-tile][data-link]");
        this.setHover(tile && this.o.stage.contains(tile) ? tile : null);
      }
    } else if (this.hoverId) {
      this.setHover(null);
    }
    if (this.hoverId && this.ptr) {
      const tx = this.ptr.x + 18;
      const ty = this.ptr.y + 18;
      const k = this.o.reducedMotion ? 1 : 1 - Math.exp(-dt / 0.07);
      this.labelPos.x += (tx - this.labelPos.x) * k;
      this.labelPos.y += (ty - this.labelPos.y) * k;
      this.o.label.style.transform = `translate3d(${this.labelPos.x.toFixed(1)}px, ${this.labelPos.y.toFixed(1)}px, 0)`;
    }

    // Keyboard aim: what Enter would open.
    const centre = calm && this.usingKeys ? this.centreTile() : null;
    this.setAim(centre && centre.link ? centre : null);
  }

  private setHover(el: HTMLElement | null) {
    const id = el?.dataset.tile ?? null;
    if (id === this.hoverId) return;
    const appearing = !this.hoverId && !!id;
    this.hoverId = id;
    this.o.stage.classList.toggle("is-link", !!id);
    this.o.label.classList.toggle("is-on", !!id);
    if (el && id) {
      this.o.label.innerHTML = `${esc(el.dataset.label ?? "")} <b>${esc(el.dataset.tag ?? "")}</b>`;
      if (appearing && this.ptr) this.labelPos = { x: this.ptr.x + 18, y: this.ptr.y + 18 };
    }
  }

  private setAim(t: LiveTile | null) {
    const id = t?.id ?? null;
    if (id === this.aimId) return;
    this.aimId = id;
    this.o.aim.classList.toggle("is-on", !!t);
    if (t) this.o.aim.innerHTML = `<b>↵</b> ${esc(t.el.dataset.label ?? "")} ${esc(t.el.dataset.tag ?? "")}`;
  }
}
