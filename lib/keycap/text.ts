import type { CrossSection, ManifoldToplevel } from "manifold-3d";
import { parse } from "opentype.js";
import { FONT_FILE, type BuiltinFontId } from "./params";

export interface PathCommand {
  type: string;
  x?: number;
  y?: number;
  x1?: number;
  y1?: number;
  x2?: number;
  y2?: number;
}

export interface LegendFont {
  getPath(text: string, x: number, y: number, fontSize: number): { commands: PathCommand[] };
  charToGlyph?(char: string): { unicode?: number | null; name?: string | null };
}

const cache = new Map<BuiltinFontId, Promise<LegendFont>>();
let customFont: LegendFont | null = null;

export function fontFromBuffer(buffer: ArrayBuffer): LegendFont {
  return parse(buffer) as unknown as LegendFont;
}

export function setCustomFont(font: LegendFont | null): void {
  customFont = font;
}

export function getCustomFont(): LegendFont | null {
  return customFont;
}

export function loadFont(id: BuiltinFontId): Promise<LegendFont> {
  const existing = cache.get(id);
  if (existing) return existing;
  const pending = fetch(`${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}/fonts/${FONT_FILE[id]}`)
    .then((res) => {
      if (!res.ok) throw new Error(`フォントを読み込めませんでした (${id})`);
      return res.arrayBuffer();
    })
    .then((buffer) => fontFromBuffer(buffer));
  cache.set(id, pending);
  return pending;
}

function cubic(
  p0: number,
  p1: number,
  p2: number,
  p3: number,
  t: number,
): number {
  const u = 1 - t;
  return u * u * u * p0 + 3 * u * u * t * p1 + 3 * u * t * t * p2 + t * t * t * p3;
}

function quad(p0: number, p1: number, p2: number, t: number): number {
  const u = 1 - t;
  return u * u * p0 + 2 * u * t * p1 + t * t * p2;
}

function contoursFromCommands(commands: PathCommand[], steps: number): [number, number][][] {
  const contours: [number, number][][] = [];
  let current: [number, number][] = [];
  let cx = 0;
  let cy = 0;
  let sx = 0;
  let sy = 0;

  const push = (x: number, y: number) => {
    const point: [number, number] = [x, y];
    const last = current[current.length - 1];
    if (last && Math.hypot(last[0] - point[0], last[1] - point[1]) < 1e-4) return;
    current.push(point);
  };

  const close = () => {
    if (current.length >= 3) contours.push(current);
    current = [];
  };

  for (const cmd of commands) {
    if (cmd.type === "M") {
      close();
      cx = cmd.x ?? 0;
      cy = cmd.y ?? 0;
      sx = cx;
      sy = cy;
      current = [[cx, -cy]];
    } else if (cmd.type === "L") {
      cx = cmd.x ?? cx;
      cy = cmd.y ?? cy;
      push(cx, -cy);
    } else if (cmd.type === "C") {
      const x1 = cmd.x1 ?? cx;
      const y1 = cmd.y1 ?? cy;
      const x2 = cmd.x2 ?? cx;
      const y2 = cmd.y2 ?? cy;
      const x = cmd.x ?? cx;
      const y = cmd.y ?? cy;
      for (let i = 1; i <= steps; i++) {
        const t = i / steps;
        push(cubic(cx, x1, x2, x, t), -cubic(cy, y1, y2, y, t));
      }
      cx = x;
      cy = y;
    } else if (cmd.type === "Q") {
      const x1 = cmd.x1 ?? cx;
      const y1 = cmd.y1 ?? cy;
      const x = cmd.x ?? cx;
      const y = cmd.y ?? cy;
      for (let i = 1; i <= steps; i++) {
        const t = i / steps;
        push(quad(cx, x1, x, t), -quad(cy, y1, y, t));
      }
      cx = x;
      cy = y;
    } else if (cmd.type === "Z" || cmd.type === "z") {
      if (current.length >= 3) {
        const first = current[0];
        const last = current[current.length - 1];
        if (Math.hypot(first[0] - last[0], first[1] - last[1]) < 1e-3) current.pop();
      }
      close();
      cx = sx;
      cy = sy;
    }
  }
  close();
  return contours.filter((ring) => ring.length >= 3);
}

export function textCrossSection(
  api: ManifoldToplevel,
  font: LegendFont,
  text: string,
  fontSize: number,
  offsetX: number,
  offsetY: number,
  angle = 0,
): CrossSection | null {
  const trimmed = text.trim();
  if (!trimmed) return null;
  const path = font.getPath(trimmed, 0, 0, fontSize);
  const rings = contoursFromCommands(path.commands, 8);
  if (rings.length === 0) return null;
  let cs: CrossSection;
  try {
    cs = new api.CrossSection(rings, "EvenOdd");
  } catch {
    return null;
  }
  if (cs.isEmpty() || cs.area() < 0.02) {
    cs.delete();
    return null;
  }
  const bounds = cs.bounds();
  const cx = (bounds.min[0] + bounds.max[0]) / 2;
  const cy = (bounds.min[1] + bounds.max[1]) / 2;
  const centered = cs.translate([-cx, -cy]);
  cs.delete();
  const turned = angle ? centered.rotate(angle) : centered;
  if (turned !== centered) centered.delete();
  const moved = turned.translate([offsetX, offsetY]);
  turned.delete();
  return moved;
}
