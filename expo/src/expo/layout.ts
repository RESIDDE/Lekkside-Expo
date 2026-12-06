import { COPY, shortTitle, type ExpoEvent } from "./content";

// ─── Tiles ─────────────────────────────────────────────────────────────────
export type FillerVariant = "further" | "glyph" | "define" | "compass" | "steps";

export type TileSpec =
  | { kind: "hero"; id: string }
  | { kind: "intro"; id: string }
  | { kind: "section"; id: string; which: "upcoming" | "past"; count: number }
  | { kind: "event"; id: string; event: ExpoEvent; past: boolean; n: number; total: number }
  | { kind: "skeleton"; id: string }
  | { kind: "regions"; id: string }
  | { kind: "partners"; id: string }
  | { kind: "portal"; id: string }
  | { kind: "contact"; id: string }
  | { kind: "countdown"; id: string; event: ExpoEvent }
  | { kind: "notice"; id: string; tone: "error" | "empty" }
  | { kind: "filler"; id: string; variant: FillerVariant };

export type PlacedTile = TileSpec & { x: number; y: number; w: number; h: number };

export interface World {
  tiles: PlacedTile[];
  W: number; // world width, the horizontal wrap period
  H: number; // world height, the vertical wrap period
  cw: number; // column width
  gap: number;
  heroId: string;
}

/** Whether a tile opens something, and the cursor label shown over it. */
export function tileMeta(t: TileSpec): { link: boolean; label?: string; tag?: string } {
  switch (t.kind) {
    case "event":
      return { link: true, label: shortTitle(t.event), tag: t.past ? COPY.tagView : COPY.tagRegister };
    case "countdown":
      return { link: true, label: shortTitle(t.event), tag: COPY.tagRegister };
    case "contact":
      return { link: true, label: COPY.labelContact, tag: "↗" };
    case "portal":
      return { link: true, label: COPY.labelPortal, tag: "↗" };
    case "section":
      return { link: true, label: "See all fairs", tag: "↓" };
    case "notice":
      return t.tone === "error" ? { link: true, label: COPY.labelRetry, tag: "↻" } : { link: false };
    default:
      return { link: false };
  }
}

// ─── Tunables ──────────────────────────────────────────────────────────────
export const LAYOUT = {
  minZoom: 0.9, // the engine zooms out to this at full speed; the world must still cover the screen
  margin: 160, // px kept around the viewport before a tile is culled
  centreBias: 0.45, // × column width: how strongly content clusters around the hero
  fillerMin: 0.5, // × column width
  fillerMax: 1.25, // × column width
  seed: 20260,
};

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

export function columnWidth(vw: number) {
  return Math.round(clamp(150 + vw * 0.11, 250, 400));
}

export function captionHeight(cw: number) {
  return Math.round(clamp(cw * 0.22, 58, 86));
}

// Minimum height (× column width) each filler variant needs to lay out its content.
const FILLER_MIN: Record<FillerVariant, number> = {
  further: 0.4,
  glyph: 0.45,
  define: 0.5,
  compass: 0.72,
  steps: 0.78,
};
const FILLER_ORDER: FillerVariant[] = ["further", "compass", "define", "glyph", "steps"];

function heightOf(spec: TileSpec, cw: number, heroSpan: number): number {
  switch (spec.kind) {
    case "hero":
      return Math.round(cw * (heroSpan === 2 ? 1.3 : 1.6));
    case "intro":
      return Math.round(cw * 1.04);
    case "section":
      return Math.round(cw * 0.62);
    case "event":
    case "skeleton":
      return cw + captionHeight(cw);
    case "regions":
      return Math.round(cw * 1.24);
    case "partners":
      return Math.round(cw * 1.0);
    case "portal":
      return Math.round(cw * 0.98);
    case "contact":
      return Math.round(cw * 0.86);
    case "countdown":
      return Math.round(cw * 0.7);
    case "notice":
      return Math.round(cw * 0.8);
    case "filler":
      return Math.round(cw * 0.8);
  }
}

// Small deterministic PRNG so the field looks the same on every visit.
function mulberry32(seed: number) {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Packs tiles into columns (shortest column first, pulled towards the hero), then closes
 * every column with fillers so all columns end at the same height. The result wraps
 * seamlessly on both axes. The world is always at least one screen plus one tile larger
 * than the viewport, so each tile is visible at most once at any moment.
 */
export function packWorld(specs: TileSpec[], vw: number, vh: number): World {
  const cw = columnWidth(vw);
  const gap = Math.round(cw * 0.085);
  const heroSpan = vw < 640 ? 1 : 2;
  const heroW = heroSpan * cw + (heroSpan - 1) * gap;
  const { minZoom, margin } = LAYOUT;

  const columns = Math.max(5, Math.ceil((vw / minZoom + heroW + 2 * margin) / (cw + gap)));
  const colX = (c: number) => c * (cw + gap);
  const heights = new Array<number>(columns).fill(0);
  const tiles: PlacedTile[] = [];

  const [hero, ...rest] = specs;
  const heroCol = Math.floor(columns / 2) - (heroSpan === 2 ? 1 : 0);
  const heroH = heightOf(hero, cw, heroSpan);
  tiles.push({ ...hero, x: colX(heroCol), y: 0, w: heroW, h: heroH });
  for (let c = heroCol; c < heroCol + heroSpan; c++) heights[c] = heroH + gap;
  const heroMid = heroCol + (heroSpan - 1) / 2;

  for (const spec of rest) {
    let best = 0;
    let bestScore = Infinity;
    for (let c = 0; c < columns; c++) {
      const score = heights[c] + Math.abs(c - heroMid) * cw * LAYOUT.centreBias;
      if (score < bestScore) {
        bestScore = score;
        best = c;
      }
    }
    const h = heightOf(spec, cw, heroSpan);
    tiles.push({ ...spec, x: colX(best), y: heights[best], w: cw, h });
    heights[best] += h + gap;
  }

  // World height: room for at least one filler under the tallest column, and tall enough
  // to cover the screen. vh is bucketed so a phone's URL bar showing/hiding never re-packs.
  const vhBucket = Math.ceil(vh / 200) * 200;
  const maxTileH = Math.max(...tiles.map((t) => t.h));
  const fillMin = Math.round(cw * LAYOUT.fillerMin);
  const fillMax = Math.round(cw * LAYOUT.fillerMax);
  const H = Math.ceil(
    Math.max(Math.max(...heights) + fillMin + gap, vhBucket / minZoom + maxTileH + 2 * margin),
  );

  const rand = mulberry32(LAYOUT.seed);
  const fillersIn: { y: number; h: number; variant: FillerVariant }[][] = Array.from({ length: columns }, () => []);
  // Variants already used by fillers level with this slot within two columns either side
  // (wrapping), and the filler just above, so twins never sit close together.
  const neighbours = (c: number, y: number, h: number) => {
    const near = new Set<FillerVariant>();
    for (const d of [-2, -1, 1, 2]) {
      const n = (c + d + columns) % columns;
      for (const f of fillersIn[n]) if (f.y < y + h + gap && y < f.y + f.h + gap) near.add(f.variant);
    }
    const above = fillersIn[c][fillersIn[c].length - 1];
    if (above) near.add(above.variant);
    return near;
  };
  let pick = 0;
  for (let c = 0; c < columns; c++) {
    let left = H - heights[c];
    let i = 0;
    while (left > 0) {
      let h: number;
      if (left - gap <= fillMax) {
        h = left - gap; // the last filler closes the column exactly
      } else {
        const maxHere = Math.min(fillMax, left - gap - (fillMin + gap));
        h = Math.round(fillMin + rand() * (maxHere - fillMin));
      }
      const y = heights[c];
      const fits = FILLER_ORDER.filter((v) => FILLER_MIN[v] * cw <= h);
      const near = neighbours(c, y, h);
      const fresh = fits.filter((v) => !near.has(v));
      const pool = fresh.length ? fresh : fits.length ? fits : (["further"] as FillerVariant[]);
      const variant = pool[pick++ % pool.length];
      fillersIn[c].push({ y, h, variant });
      tiles.push({ kind: "filler", id: `f-${c}-${i++}`, variant, x: colX(c), y, w: cw, h });
      heights[c] += h + gap;
      left -= h + gap;
    }
  }

  return { tiles, W: columns * (cw + gap), H, cw, gap, heroId: hero.id };
}
