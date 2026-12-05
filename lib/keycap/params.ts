export const PITCH_MM = 19.05;

export const PROFILES = ["cherry", "oem", "dsa", "xda", "sa"] as const;
export const STEM_TYPES = ["mx", "choc", "alps"] as const;
export const DISH_TYPES = ["cylindrical", "spherical", "flat"] as const;
export const HOMING_MARKS = ["none", "bar", "dot"] as const;
export const SHELL_STYLES = ["plain", "flanged"] as const;
export const MESH_QUALITIES = ["draft", "standard", "fine"] as const;
export const BUILTIN_FONTS = ["sawarabi", "lato", "space-mono"] as const;
export const FONT_IDS = [...BUILTIN_FONTS, "custom"] as const;
export const ROWS = ["r1", "r2", "r3", "r4"] as const;
export const LEGEND_STYLES = ["engrave", "emboss"] as const;
export const LEGEND_FACES = ["top", "front"] as const;
export const MOUNT_MODES = ["low", "normal", "custom"] as const;

export type ProfileId = (typeof PROFILES)[number];
export type StemType = (typeof STEM_TYPES)[number];
export type DishType = (typeof DISH_TYPES)[number];
export type HomingMark = (typeof HOMING_MARKS)[number];
export type ShellStyle = (typeof SHELL_STYLES)[number];
export type MeshQuality = (typeof MESH_QUALITIES)[number];
export type FontId = (typeof FONT_IDS)[number];
export type BuiltinFontId = (typeof BUILTIN_FONTS)[number];
export type RowId = (typeof ROWS)[number];
export type LegendStyle = (typeof LEGEND_STYLES)[number];
export type LegendFace = (typeof LEGEND_FACES)[number];
export type MountMode = (typeof MOUNT_MODES)[number];

export interface KeycapParams {
  profile: ProfileId;
  row: RowId;
  unit: number;
  topTilt: number;
  dishType: DishType;
  bottomWidth: number;
  bottomDepth: number;
  topWidth: number;
  topDepth: number;
  topCornerRadius: number;
  bottomCornerRadius: number;
  height: number;
  wallThickness: number;
  dishDepth: number;
  topSurfaceOffset: number;
  stemType: StemType;
  stemCrossWidth: number;
  stemCrossLength: number;
  stemOuterDiameter: number;
  stemClearance: number;
  /** 0 keeps the designed stem hole. 100 adds STEM_LOOSENESS_SPAN millimetres. */
  stemLooseness: number;
  /** 0 keeps the designed wall. 100 thins to the minimum, −100 thickens to the maximum. */
  wallThinness: number;
  stemLength: number;
  stemLengthOffset: number;
  mount: MountMode;
  socketHeight: number;
  homing: HomingMark;
  shellStyle: ShellStyle;
  stabilizers: boolean;
  /** Fill the void between the outer wall and the stem socket, above the switch body. */
  fillInterior: boolean;
  flangeHeight: number;
  flangeOverhangX: number;
  flangeOverhangY: number;
  flangeCornerRadius: number;
  meshQuality: MeshQuality;
  legend: string;
  fontId: FontId;
  textSize: number;
  engraveDepth: number;
  legendAngle: number;
  legendStyle: LegendStyle;
  legendFace: LegendFace;
  legendX: number;
  legendY: number;
  previewColor: string;
}

interface ShapePreset {
  height: number;
  topTilt: number;
  dishType: DishType;
  dishDepth: number;
  bottomWidth: number;
  bottomDepth: number;
  topWidth: number;
  topDepth: number;
  topCornerRadius: number;
  bottomCornerRadius: number;
  wallThickness: number;
  topSurfaceOffset: number;
}

interface StemPreset {
  stemCrossWidth: number;
  stemCrossLength: number;
  stemOuterDiameter: number;
  stemClearance: number;
  stemLength: number;
  stemLengthOffset: number;
}

export const SHAPE_PRESETS: Record<ProfileId, ShapePreset> = {
  cherry: {
    height: 9.4,
    topTilt: 6,
    dishType: "cylindrical",
    dishDepth: 1,
    bottomWidth: 18,
    bottomDepth: 18,
    topWidth: 12.2,
    topDepth: 14,
    topCornerRadius: 1.25,
    bottomCornerRadius: 0.45,
    wallThickness: 1.2,
    topSurfaceOffset: 0,
  },
  oem: {
    height: 11,
    topTilt: 9,
    dishType: "cylindrical",
    dishDepth: 1.2,
    bottomWidth: 18.05,
    bottomDepth: 18.05,
    topWidth: 12,
    topDepth: 13.2,
    topCornerRadius: 1,
    bottomCornerRadius: 0.4,
    wallThickness: 1.2,
    topSurfaceOffset: 0,
  },
  dsa: {
    height: 7.6,
    topTilt: 0,
    dishType: "spherical",
    dishDepth: 1.1,
    bottomWidth: 18,
    bottomDepth: 18,
    topWidth: 16.5,
    topDepth: 16.5,
    topCornerRadius: 2.4,
    bottomCornerRadius: 0.8,
    wallThickness: 1.1,
    topSurfaceOffset: 0,
  },
  xda: {
    height: 8.8,
    topTilt: 0,
    dishType: "spherical",
    dishDepth: 0.65,
    bottomWidth: 18.16,
    bottomDepth: 18.16,
    topWidth: 17.4,
    topDepth: 17.4,
    topCornerRadius: 1.4,
    bottomCornerRadius: 0.5,
    wallThickness: 1.15,
    topSurfaceOffset: 0,
  },
  sa: {
    height: 13.5,
    topTilt: 11,
    dishType: "spherical",
    dishDepth: 1.85,
    bottomWidth: 18.2,
    bottomDepth: 18.2,
    topWidth: 12.6,
    topDepth: 15.4,
    topCornerRadius: 1.8,
    bottomCornerRadius: 0.55,
    wallThickness: 1.3,
    topSurfaceOffset: 0,
  },
};

/** Extra opening at 100% looseness, added to both hole axes on top of stemClearance. */
export const STEM_LOOSENESS_SPAN = 0.5;

/** Thinnest and thickest shell the wall slider can reach. */
export const WALL_THICKNESS_MIN = 0.6;
export const WALL_THICKNESS_MAX = 3;

export function stemLoosenessClearance(percent: number): number {
  const t = clamp(percent, 0, 100) / 100;
  return round3(t * STEM_LOOSENESS_SPAN);
}

export function effectiveStemClearance(params: Pick<KeycapParams, "stemClearance" | "stemLooseness">): number {
  return round3(params.stemClearance + stemLoosenessClearance(params.stemLooseness));
}

export function effectiveWallThickness(
  params: Pick<KeycapParams, "wallThickness" | "wallThinness">,
): number {
  const t = clamp(params.wallThinness, -100, 100) / 100;
  const target = t >= 0 ? WALL_THICKNESS_MIN : WALL_THICKNESS_MAX;
  return round3(params.wallThickness + (target - params.wallThickness) * Math.abs(t));
}

export const STEM_PRESETS: Record<StemType, StemPreset> = {
  mx: {
    stemCrossWidth: 1.17,
    stemCrossLength: 4,
    stemOuterDiameter: 5.5,
    stemClearance: 0.15,
    stemLength: 4,
    stemLengthOffset: 0,
  },
  choc: {
    stemCrossWidth: 1.2,
    stemCrossLength: 3.1,
    stemOuterDiameter: 4.6,
    stemClearance: 0.12,
    stemLength: 3.2,
    stemLengthOffset: 0,
  },
  alps: {
    stemCrossWidth: 0.6,
    stemCrossLength: 5.5,
    stemOuterDiameter: 2.8,
    stemClearance: 0.15,
    stemLength: 4,
    stemLengthOffset: 0,
  },
};

export const PREVIEW_COLORS = [
  { id: "ivory", label: "生成り", value: "#e4d5bc" },
  { id: "white", label: "白", value: "#f4f1ea" },
  { id: "black", label: "黒", value: "#2b2b28" },
  { id: "gray", label: "グレー", value: "#8e8a83" },
  { id: "red", label: "赤", value: "#c83c32" },
  { id: "navy", label: "紺", value: "#24344a" },
  { id: "green", label: "緑", value: "#1d6a49" },
] as const;

export const UNIT_SHORTCUTS = [1, 1.25, 1.5, 1.75, 2, 2.25, 2.75, 3, 4, 6, 6.25, 7, 8] as const;

const STAB_TABLE: ReadonlyArray<readonly [number, number]> = [
  [2, 23.8],
  [2.25, 23.8],
  [2.75, 23.8],
  [3, 38.1],
  [4, 57.15],
  [5, 76.2],
  [6, 95.25],
  [6.25, 100],
  [7, 114.3],
  [8, 133.35],
  [9, 152.4],
  [10, 171.45],
];

export function stabilizerSpacing(unit: number): number | null {
  if (unit < 2) return null;
  let spacing = STAB_TABLE[0][1];
  for (const [size, value] of STAB_TABLE) {
    if (Math.abs(unit - size) < 0.02) return value;
    if (size <= unit + 1e-6) spacing = value;
  }
  if (unit > 10) return round3(171.45 + (unit - 10) * PITCH_MM);
  return spacing;
}

export function defaultParams(): KeycapParams {
  return {
    profile: "cherry",
    row: "r3",
    unit: 1,
    ...SHAPE_PRESETS.cherry,
    stemType: "mx",
    ...STEM_PRESETS.mx,
    stemLooseness: 0,
    wallThinness: 0,
    homing: "none",
    shellStyle: "plain",
    stabilizers: true,
    fillInterior: false,
    mount: "normal",
    socketHeight: 3.6,
    flangeHeight: 1.3,
    flangeOverhangX: 1.6,
    flangeOverhangY: 1.6,
    flangeCornerRadius: 1.2,
    meshQuality: "standard",
    legend: "",
    fontId: "sawarabi",
    textSize: 4.2,
    engraveDepth: 0.35,
    legendAngle: 0,
    legendStyle: "engrave",
    legendFace: "top",
    legendX: 0,
    legendY: 0.4,
    previewColor: PREVIEW_COLORS[0].value,
  };
}

const SCULPTED = ["cherry", "oem", "sa"] as const;
type SculptedProfile = (typeof SCULPTED)[number];

interface RowDelta {
  height: number;
  topTilt: number;
  dishDepth: number;
  topSurfaceOffset: number;
}

const ZERO_ROW: RowDelta = { height: 0, topTilt: 0, dishDepth: 0, topSurfaceOffset: 0 };

const ROW_DELTA: Record<SculptedProfile, Record<RowId, RowDelta>> = {
  cherry: {
    r1: { height: 1.5, topTilt: 5, dishDepth: -0.1, topSurfaceOffset: 0.15 },
    r2: { height: 0.7, topTilt: 2, dishDepth: 0, topSurfaceOffset: 0.05 },
    r3: ZERO_ROW,
    r4: { height: -0.5, topTilt: -4, dishDepth: 0, topSurfaceOffset: 0 },
  },
  oem: {
    r1: { height: 1.6, topTilt: 6, dishDepth: -0.15, topSurfaceOffset: 0.15 },
    r2: { height: 0.7, topTilt: 3, dishDepth: -0.05, topSurfaceOffset: 0.05 },
    r3: ZERO_ROW,
    r4: { height: -0.7, topTilt: -5, dishDepth: 0.05, topSurfaceOffset: 0 },
  },
  sa: {
    r1: { height: 2.1, topTilt: 5, dishDepth: -0.3, topSurfaceOffset: 0.3 },
    r2: { height: 1, topTilt: 2.5, dishDepth: -0.1, topSurfaceOffset: 0.15 },
    r3: ZERO_ROW,
    r4: { height: -0.8, topTilt: -3, dishDepth: 0.1, topSurfaceOffset: 0 },
  },
};

export function rowAdjusts(profile: ProfileId): boolean {
  return (SCULPTED as readonly string[]).includes(profile);
}

export function applyRow(prev: KeycapParams, row: RowId): KeycapParams {
  const preset = SHAPE_PRESETS[prev.profile];
  const delta = rowAdjusts(prev.profile) ? ROW_DELTA[prev.profile as SculptedProfile][row] : ZERO_ROW;
  return sanitize({
    ...prev,
    row,
    ...preset,
    height: round3(preset.height + delta.height),
    topTilt: round3(preset.topTilt + delta.topTilt),
    dishDepth: round3(preset.dishDepth + delta.dishDepth),
    topSurfaceOffset: round3(preset.topSurfaceOffset + delta.topSurfaceOffset),
    bottomWidth: round3(preset.bottomWidth + (prev.unit - 1) * PITCH_MM),
    topWidth: round3(preset.topWidth + (prev.unit - 1) * PITCH_MM),
  });
}

export function applyProfile(prev: KeycapParams, profile: ProfileId): KeycapParams {
  return applyRow({ ...prev, profile }, prev.row);
}

export function applyUnit(prev: KeycapParams, unit: number): KeycapParams {
  const next = clamp(unit, 1, 10);
  const delta = next - prev.unit;
  return sanitize({
    ...prev,
    unit: next,
    bottomWidth: round3(prev.bottomWidth + delta * PITCH_MM),
    topWidth: round3(prev.topWidth + delta * PITCH_MM),
  });
}

export const SOCKET_HEIGHT = { low: 1.2, normal: 3.6 } as const;

export function mountForStem(stem: StemType): { mount: MountMode; socketHeight: number } {
  if (stem === "choc") return { mount: "low", socketHeight: SOCKET_HEIGHT.low };
  return { mount: "normal", socketHeight: SOCKET_HEIGHT.normal };
}

export function applyMount(prev: KeycapParams, mount: MountMode): KeycapParams {
  if (mount === "custom") return sanitize({ ...prev, mount: "custom" });
  return sanitize({ ...prev, mount, socketHeight: SOCKET_HEIGHT[mount] });
}

export function applyStem(prev: KeycapParams, stemType: StemType): KeycapParams {
  return sanitize({
    ...prev,
    stemType,
    ...STEM_PRESETS[stemType],
    ...mountForStem(stemType),
  });
}

const NUMERIC_RANGES = {
  unit: [1, 10],
  topTilt: [-12, 28],
  bottomWidth: [8, 220],
  bottomDepth: [8, 40],
  topWidth: [6, 220],
  topDepth: [6, 36],
  topCornerRadius: [0, 8],
  bottomCornerRadius: [0, 6],
  height: [4.5, 22],
  wallThickness: [WALL_THICKNESS_MIN, WALL_THICKNESS_MAX],
  wallThinness: [-100, 100],
  dishDepth: [0, 3.5],
  topSurfaceOffset: [-3, 6],
  stemCrossWidth: [0.4, 3.5],
  stemCrossLength: [1.2, 8],
  stemOuterDiameter: [1.6, 10],
  stemClearance: [0, 0.6],
  stemLooseness: [0, 100],
  stemLength: [1, 8],
  stemLengthOffset: [-2, 4],
  socketHeight: [0, 8],
  textSize: [1.2, 14],
  engraveDepth: [0.05, 1.4],
  legendAngle: [-180, 180],
  legendX: [-30, 30],
  legendY: [-20, 20],
  flangeHeight: [0.6, 4],
  flangeOverhangX: [0.3, 5],
  flangeOverhangY: [0.3, 5],
  flangeCornerRadius: [0, 6],
} as const satisfies Record<string, readonly [number, number]>;

export type NumericParam = keyof typeof NUMERIC_RANGES;

export function rangeOf(key: NumericParam): readonly [number, number] {
  return NUMERIC_RANGES[key];
}

function clamp(n: number, min: number, max: number): number {
  if (!Number.isFinite(n)) return min;
  return Math.min(max, Math.max(min, n));
}

function round3(n: number): number {
  return Math.round(n * 1000) / 1000;
}

function flag(value: unknown, fallback: boolean): boolean {
  if (typeof value === "boolean") return value;
  if (value === "1" || value === "true") return true;
  if (value === "0" || value === "false") return false;
  return fallback;
}

function oneOf<T extends string>(value: unknown, allowed: readonly T[], fallback: T): T {
  return typeof value === "string" && (allowed as readonly string[]).includes(value)
    ? (value as T)
    : fallback;
}

export function sanitize(input: Partial<KeycapParams>): KeycapParams {
  const base = defaultParams();
  const merged = { ...base, ...input };
  const numeric = {} as Record<NumericParam, number>;
  (Object.keys(NUMERIC_RANGES) as NumericParam[]).forEach((key) => {
    const [min, max] = NUMERIC_RANGES[key];
    numeric[key] = round3(clamp(Number(merged[key]), min, max));
  });
  const color = PREVIEW_COLORS.some((c) => c.value === merged.previewColor)
    ? merged.previewColor
    : base.previewColor;
  return {
    ...numeric,
    profile: oneOf(merged.profile, PROFILES, base.profile),
    dishType: oneOf(merged.dishType, DISH_TYPES, base.dishType),
    stemType: oneOf(merged.stemType, STEM_TYPES, base.stemType),
    homing: oneOf(merged.homing, HOMING_MARKS, base.homing),
    shellStyle: oneOf(merged.shellStyle, SHELL_STYLES, base.shellStyle),
    stabilizers: flag(merged.stabilizers, base.stabilizers),
    fillInterior: flag(merged.fillInterior, base.fillInterior),
    mount: oneOf(merged.mount, MOUNT_MODES, base.mount),
    meshQuality: oneOf(merged.meshQuality, MESH_QUALITIES, base.meshQuality),
    fontId: oneOf(merged.fontId, FONT_IDS, base.fontId),
    legendStyle: oneOf(merged.legendStyle, LEGEND_STYLES, base.legendStyle),
    legendFace: oneOf(merged.legendFace, LEGEND_FACES, base.legendFace),
    row: oneOf(merged.row, ROWS, base.row),
    legend: String(merged.legend ?? "").slice(0, 32),
    previewColor: color,
  };
}

const SHORT: Record<keyof KeycapParams, string> = {
  profile: "p",
  row: "rw",
  unit: "u",
  topTilt: "tt",
  dishType: "dt",
  bottomWidth: "bw",
  bottomDepth: "bd",
  topWidth: "tw",
  topDepth: "td",
  topCornerRadius: "tcr",
  bottomCornerRadius: "bcr",
  height: "h",
  wallThickness: "w",
  wallThinness: "wtn",
  dishDepth: "dd",
  topSurfaceOffset: "tso",
  stemType: "st",
  stemCrossWidth: "scw",
  stemCrossLength: "scl",
  stemOuterDiameter: "sod",
  stemClearance: "sc",
  stemLooseness: "slu",
  stemLength: "sl",
  stemLengthOffset: "slo",
  mount: "mt",
  socketHeight: "sk",
  homing: "hm",
  shellStyle: "sh",
  stabilizers: "sb",
  fillInterior: "fi",
  flangeHeight: "fh",
  flangeOverhangX: "fox",
  flangeOverhangY: "foy",
  flangeCornerRadius: "fcr",
  meshQuality: "mq",
  legend: "lg",
  fontId: "fn",
  textSize: "ts",
  engraveDepth: "ed",
  legendAngle: "la",
  legendStyle: "ls",
  legendFace: "lf",
  legendX: "lx",
  legendY: "ly",
  previewColor: "c",
};

const LONG = Object.fromEntries(
  Object.entries(SHORT).map(([long, short]) => [short, long]),
) as Record<string, keyof KeycapParams>;

export function paramsToQuery(params: KeycapParams): string {
  const defaults = defaultParams();
  const q = new URLSearchParams();
  q.set("v", "1");
  (Object.keys(SHORT) as (keyof KeycapParams)[]).forEach((key) => {
    if (params[key] === defaults[key]) return;
    q.set(SHORT[key], String(params[key]));
  });
  return q.toString();
}

export function paramsFromQuery(search: string): KeycapParams | null {
  const q = new URLSearchParams(search.startsWith("?") ? search.slice(1) : search);
  const known = [...q.keys()].filter((key) => key === "v" || LONG[key]);
  if (known.length === 0) return null;
  const patch: Partial<KeycapParams> = {};
  q.forEach((value, key) => {
    const long = LONG[key];
    if (!long) return;
    if (long in NUMERIC_RANGES) {
      (patch as Record<string, number>)[long] = Number(value);
    } else {
      (patch as Record<string, string>)[long] = value;
    }
  });
  return sanitize(patch);
}

export function paramsToJson(params: KeycapParams, templateId?: string): string {
  return JSON.stringify(
    { app: "katachi", version: 1, template: templateId, params },
    null,
    2,
  );
}

export function templateIdFromJson(text: string): string | null {
  const data = JSON.parse(text) as { template?: unknown };
  return typeof data.template === "string" ? data.template : null;
}

export function paramsFromJson(text: string): KeycapParams {
  const data = JSON.parse(text) as { params?: Partial<KeycapParams> } | Partial<KeycapParams>;
  const raw =
    data && typeof data === "object" && "params" in data && data.params
      ? data.params
      : (data as Partial<KeycapParams>);
  const patch: Partial<KeycapParams> = {};
  (Object.keys(SHORT) as (keyof KeycapParams)[]).forEach((key) => {
    if (raw && typeof raw === "object" && key in raw) {
      (patch as Record<string, unknown>)[key] = (raw as Record<string, unknown>)[key];
    }
  });
  return sanitize(patch);
}

export function stlFilename(params: KeycapParams): string {
  const legend = params.legend
    .trim()
    .slice(0, 16)
    .replace(/\s+/g, "-")
    .replace(/[^\p{L}\p{N}_-]+/gu, "");
  const parts = [
    "katachi",
    params.profile,
    `${params.unit.toFixed(2)}u`,
    params.stemType,
    legend,
  ].filter(Boolean);
  return `${parts.join("_")}.stl`;
}

export function jsonFilename(params: KeycapParams): string {
  return stlFilename(params).replace(/\.stl$/, ".json");
}

export const PROFILE_LABEL: Record<ProfileId, string> = {
  cherry: "Cherry",
  oem: "OEM",
  dsa: "DSA",
  xda: "XDA",
  sa: "SA",
};

export const FONT_LABEL: Record<FontId, string> = {
  sawarabi: "さわらびゴシック",
  lato: "Lato",
  "space-mono": "Space Mono",
  custom: "カスタム",
};

export const FONT_FILE: Record<BuiltinFontId, string> = {
  sawarabi: "SawarabiGothic-Regular.ttf",
  lato: "Lato-Regular.ttf",
  "space-mono": "SpaceMono-Regular.ttf",
};
