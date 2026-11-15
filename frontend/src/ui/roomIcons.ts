/**
 * Room icons come from the SVG files in `src/rooms/`. To add one, drop an SVG
 * into that folder: its file name (without .svg) becomes the icon key, and it
 * shows up in the New room picker automatically.
 *
 * Icons from different sources have different line weights and padding, so
 * each one is evened out in the browser when the app loads:
 *   1. colors become `currentColor` (so icons follow the ink color),
 *   2. the average line thickness is measured on a small canvas,
 *   3. outlined parts get a thicker/thinner stroke and filled parts get an
 *      outline stroke, so every icon lands near TARGET_WEIGHT,
 *   4. the viewBox is cropped to the drawing so all icons look the same size.
 */
import { useSyncExternalStore } from 'react';

const RAW = import.meta.glob('../rooms/*.svg', { eager: true, query: '?raw', import: 'default' }) as Record<string, string>;

/** Line thickness as a share of the icon's drawn size (the app's UI icons are about this weight). */
const TARGET_WEIGHT = 0.08;
/** Empty space kept around the drawing, as a share of the icon box. */
const PADDING = 0.06;

export interface RoomIconFile { key: string; label: string }

/** Nicer names for tooltips and screen readers. Unlisted files use their file name. */
const LABELS: Record<string, string> = {
  bathtub: 'Bathroom (tub)', bed: 'Bedroom', couch: 'Living room', desk: 'Office', door: 'Entryway', dumbell: 'Gym',
  garage: 'Garage', kids: "Kids' room", laundry: 'Laundry', oven: 'Kitchen', plant: 'Outside', toilet: 'Bathroom',
};

const prettify = (key: string) => key.replace(/[-_]+/g, ' ').replace(/^\w/, (c) => c.toUpperCase());

const SOURCES = new Map(Object.entries(RAW).map(([path, text]) => [path.split('/').pop()!.replace(/\.svg$/i, ''), text]));

export const ROOM_ICON_FILES: RoomIconFile[] = [...SOURCES.keys()]
  .map((key) => ({ key, label: LABELS[key] ?? prettify(key) }))
  .sort((a, b) => a.label.localeCompare(b.label));

/** Keys and emoji used by earlier versions, mapped to the current files. */
const ALIASES: Record<string, string> = {
  bath: 'bathtub', sofa: 'couch', washer: 'laundry', pot: 'oven', star: 'kids', blocks: 'kids',
  car: 'garage', yard: 'plant', dumbbell: 'dumbell', '🚪': 'door', stairs: 'door', dining: 'oven',
};
const FALLBACK = SOURCES.has('door') ? 'door' : ROOM_ICON_FILES[0]?.key;

/** The icon file key to draw for a room's `icon` value. */
export function resolveRoomIcon(icon: string): string {
  const key = ALIASES[icon] ?? icon;
  return SOURCES.has(key) ? key : FALLBACK;
}

/* ---------- Normalizing ---------- */

export interface NormalizedIcon { viewBox: string; body: string }

const ready = new Map<string, NormalizedIcon>();
const listeners = new Set<() => void>();
let started = false;

const SHAPES = 'path, rect, circle, ellipse, line, polyline, polygon';
const MEASURE = 192;

function parseViewBox(svg: SVGSVGElement): [number, number, number, number] {
  const vb = svg.getAttribute('viewBox')?.trim().split(/[\s,]+/).map(Number);
  if (vb && vb.length === 4 && vb.every(Number.isFinite)) return vb as [number, number, number, number];
  const w = parseFloat(svg.getAttribute('width') || '24');
  const h = parseFloat(svg.getAttribute('height') || '24');
  return [0, 0, w, h];
}

/** Draws the SVG on a canvas and returns its average line width and ink box, in viewBox units. */
async function measure(svgText: string, vb: [number, number, number, number]) {
  const size = Math.max(vb[2], vb[3]);
  const scale = MEASURE / size;
  const url = URL.createObjectURL(new Blob([svgText], { type: 'image/svg+xml' }));
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = MEASURE;
    const g = canvas.getContext('2d', { willReadFrequently: true })!;
    g.drawImage(img, 0, 0, MEASURE, MEASURE);
    const px = g.getImageData(0, 0, MEASURE, MEASURE).data;
    const ink = (x: number, y: number) => x >= 0 && y >= 0 && x < MEASURE && y < MEASURE && px[(y * MEASURE + x) * 4 + 3] > 128;
    let area = 0, edge = 0, minX = MEASURE, minY = MEASURE, maxX = -1, maxY = -1;
    for (let y = 0; y < MEASURE; y++) {
      for (let x = 0; x < MEASURE; x++) {
        if (!ink(x, y)) continue;
        area++;
        if (!ink(x + 1, y) || !ink(x - 1, y) || !ink(x, y + 1) || !ink(x, y - 1)) edge++;
        if (x < minX) minX = x; if (y < minY) minY = y; if (x > maxX) maxX = x; if (y > maxY) maxY = y;
      }
    }
    if (!area) return null;
    return {
      // For thin lines, area ≈ length × width and edge pixels ≈ 2 × length.
      weight: ((2 * area) / edge) / scale,
      box: { x: vb[0] + minX / scale, y: vb[1] + minY / scale, w: (maxX - minX + 1) / scale, h: (maxY - minY + 1) / scale },
    };
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function normalize(text: string): Promise<NormalizedIcon | null> {
  const doc = new DOMParser().parseFromString(text, 'image/svg+xml');
  const svg = doc.querySelector('svg');
  if (!svg) return null;
  const vb = parseViewBox(svg);

  // Put it in the page (hidden) so CSS classes inside the file resolve, then bake styles inline.
  const host = document.createElement('div');
  host.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden;visibility:hidden';
  const live = document.importNode(svg, true) as SVGSVGElement;
  live.setAttribute('width', '24');
  live.setAttribute('height', '24');
  host.appendChild(live);
  document.body.appendChild(host);
  const shapes = [...live.querySelectorAll<SVGGraphicsElement>(SHAPES)].map((el) => {
    const cs = getComputedStyle(el);
    const stroked = cs.stroke !== 'none' && cs.stroke !== '';
    const filled = cs.fill !== 'none' && cs.fill !== '';
    return { el, stroked, filled, strokeWidth: parseFloat(cs.strokeWidth) || 1, linecap: cs.strokeLinecap, linejoin: cs.strokeLinejoin };
  });
  host.remove();
  live.querySelectorAll('style, title, desc, metadata').forEach((n) => n.remove());

  for (const s of shapes) {
    s.el.removeAttribute('class');
    s.el.removeAttribute('style');
    s.el.setAttribute('fill', s.filled ? 'currentColor' : 'none');
    if (s.stroked) {
      s.el.setAttribute('stroke', 'currentColor');
      s.el.setAttribute('stroke-width', String(s.strokeWidth));
      s.el.setAttribute('stroke-linecap', s.linecap || 'round');
      s.el.setAttribute('stroke-linejoin', s.linejoin || 'round');
    } else {
      s.el.setAttribute('stroke', 'none');
    }
  }
  live.querySelectorAll('[fill]').forEach((n) => { if (!n.matches(SHAPES) && n.getAttribute('fill') !== 'none') n.setAttribute('fill', 'currentColor'); });
  live.querySelectorAll('[stroke]').forEach((n) => { if (!n.matches(SHAPES) && n.getAttribute('stroke') !== 'none') n.setAttribute('stroke', 'currentColor'); });
  live.setAttribute('color', '#000');

  const first = await measure(new XMLSerializer().serializeToString(live), vb);
  if (!first) return null;

  // How much thicker (or thinner) the lines need to be, in the file's own units.
  const drawn = Math.max(first.box.w, first.box.h);
  const delta = TARGET_WEIGHT * drawn - first.weight;
  for (const s of shapes) {
    if (s.stroked) {
      // Outlined parts: change the stroke itself (never below a hairline).
      s.el.setAttribute('stroke-width', String(Math.max(s.strokeWidth * 0.35, s.strokeWidth + delta)));
    } else if (s.filled && delta > 0) {
      // Filled outline shapes: an outline stroke thickens every line by `delta`.
      s.el.setAttribute('stroke', 'currentColor');
      s.el.setAttribute('stroke-width', String(delta));
      s.el.setAttribute('stroke-linejoin', 'round');
      s.el.setAttribute('stroke-linecap', 'round');
    }
  }

  // Crop to the drawing (plus the added thickness) so every icon fills its tile the same way.
  const grow = Math.max(0, delta) / 2;
  const box = { x: first.box.x - grow, y: first.box.y - grow, w: first.box.w + 2 * grow, h: first.box.h + 2 * grow };
  const side = Math.max(box.w, box.h) / (1 - 2 * PADDING);
  const cx = box.x + box.w / 2;
  const cy = box.y + box.h / 2;
  const viewBox = [cx - side / 2, cy - side / 2, side, side].map((n) => +n.toFixed(3)).join(' ');
  return { viewBox, body: live.innerHTML };
}

function start() {
  if (started || typeof document === 'undefined') return;
  started = true;
  (async () => {
    for (const [key, text] of SOURCES) {
      try {
        const n = await normalize(text);
        if (n) ready.set(key, n);
      } catch (e) {
        console.warn(`Room icon "${key}" could not be prepared`, e);
      }
      listeners.forEach((l) => l());
    }
  })();
}

function subscribe(l: () => void) {
  listeners.add(l);
  start();
  return () => { listeners.delete(l); };
}

/** The evened-out icon for a room's `icon` value, or undefined while it's still being prepared. */
export function useRoomIcon(icon: string): NormalizedIcon | undefined {
  const key = resolveRoomIcon(icon);
  return useSyncExternalStore(subscribe, () => ready.get(key), () => undefined);
}
