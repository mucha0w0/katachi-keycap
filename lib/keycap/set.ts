import { deflateSync, inflateSync, strFromU8, strToU8 } from "fflate";
import {
  defaultParams,
  paramsFromJson,
  paramsToJson,
  sanitize,
  type FontId,
  type KeycapParams,
  type LegendFace,
  type LegendStyle,
} from "./params";

export interface LegendBox {
  id: string;
  x: number;
  y: number;
  size: number;
  angle: number;
  fontId: FontId;
  style: LegendStyle;
  face: LegendFace;
}

export interface KeyEntry {
  id: string;
  texts: string[];
}

export interface KeycapSet {
  params: KeycapParams;
  templateId: string;
  boxes: LegendBox[];
  keys: KeyEntry[];
  active: number;
  box: number;
}

function nid(prefix: string): string {
  return `${prefix}${Math.random().toString(36).slice(2, 8)}`;
}

export function boxFromParams(params: KeycapParams, id = "b1"): LegendBox {
  return {
    id,
    x: params.legendX,
    y: params.legendY,
    size: params.textSize,
    angle: params.legendAngle,
    fontId: params.fontId,
    style: params.legendStyle,
    face: params.legendFace,
  };
}

export function setFromParams(params: KeycapParams, templateId = "cherry-1u-mx"): KeycapSet {
  return {
    params,
    templateId,
    boxes: [boxFromParams(params)],
    keys: [{ id: "k1", texts: [params.legend] }],
    active: 0,
    box: 0,
  };
}

export function defaultSet(): KeycapSet {
  return setFromParams(defaultParams());
}

function alignTexts(texts: string[], count: number): string[] {
  const next = texts.slice(0, count);
  while (next.length < count) next.push("");
  return next;
}

export function withParams(set: KeycapSet, params: KeycapParams, templateId?: string): KeycapSet {
  const boxes = set.boxes.map((item, index) =>
    index === 0
      ? {
          ...item,
          x: params.legendX,
          y: params.legendY,
          size: params.textSize,
          angle: params.legendAngle,
          fontId: params.fontId,
          style: params.legendStyle,
          face: params.legendFace,
        }
      : item,
  );
  const keys = set.keys.map((key, index) =>
    index === set.active ? { ...key, texts: alignTexts([params.legend, ...key.texts.slice(1)], boxes.length) } : key,
  );
  return {
    ...set,
    params,
    templateId: templateId ?? set.templateId,
    boxes,
    keys,
  };
}

export function mirrorActive(set: KeycapSet): KeycapParams {
  const box = set.boxes[set.box] ?? set.boxes[0];
  const text = set.keys[set.active]?.texts[set.box] ?? "";
  if (!box || set.box !== 0) {
    return { ...set.params, legend: set.keys[set.active]?.texts[0] ?? set.params.legend };
  }
  return sanitize({
    ...set.params,
    legend: text,
    legendX: box.x,
    legendY: box.y,
    textSize: box.size,
    legendAngle: box.angle,
    fontId: box.fontId,
    legendStyle: box.style,
    legendFace: box.face,
  });
}

export function selectKey(set: KeycapSet, index: number): KeycapSet {
  const active = Math.min(Math.max(0, index), set.keys.length - 1);
  const next = { ...set, active };
  return { ...next, params: mirrorActive(next) };
}

export function addKey(set: KeycapSet): KeycapSet {
  const keys = [...set.keys, { id: nid("k"), texts: set.boxes.map(() => "") }];
  return selectKey({ ...set, keys }, keys.length - 1);
}

export function duplicateKey(set: KeycapSet): KeycapSet {
  const current = set.keys[set.active];
  const keys = [...set.keys];
  keys.splice(set.active + 1, 0, { id: nid("k"), texts: [...current.texts] });
  return selectKey({ ...set, keys }, set.active + 1);
}

export function removeKey(set: KeycapSet): KeycapSet {
  if (set.keys.length <= 1) return set;
  const keys = set.keys.filter((_, index) => index !== set.active);
  return selectKey({ ...set, keys }, Math.min(set.active, keys.length - 1));
}

export function selectBox(set: KeycapSet, index: number): KeycapSet {
  const box = Math.min(Math.max(0, index), set.boxes.length - 1);
  const next = { ...set, box };
  return { ...next, params: mirrorActive(next) };
}

export function addBox(set: KeycapSet): KeycapSet {
  const boxes = [
    ...set.boxes,
    {
      ...boxFromParams(set.params, nid("b")),
      x: 0,
      y: set.boxes.length * -1.6,
    },
  ];
  const keys = set.keys.map((key) => ({ ...key, texts: alignTexts(key.texts, boxes.length) }));
  return selectBox({ ...set, boxes, keys }, boxes.length - 1);
}

export function removeBox(set: KeycapSet): KeycapSet {
  if (set.boxes.length <= 1) return set;
  const boxes = set.boxes.filter((_, index) => index !== set.box);
  const keys = set.keys.map((key) => ({
    ...key,
    texts: key.texts.filter((_, index) => index !== set.box),
  }));
  return selectBox({ ...set, boxes, keys }, Math.min(set.box, boxes.length - 1));
}

export function patchBox(set: KeycapSet, patch: Partial<LegendBox>): KeycapSet {
  const boxes = set.boxes.map((item, index) => (index === set.box ? { ...item, ...patch, id: item.id } : item));
  const next = { ...set, boxes };
  return { ...next, params: mirrorActive(next) };
}

export function setText(set: KeycapSet, text: string): KeycapSet {
  const keys = set.keys.map((key, index) => {
    if (index !== set.active) return key;
    const texts = alignTexts(key.texts, set.boxes.length);
    texts[set.box] = text.slice(0, 32);
    return { ...key, texts };
  });
  const next = { ...set, keys };
  return { ...next, params: mirrorActive(next) };
}

export interface SharePayload {
  params: KeycapParams;
  templateId: string;
  boxes: LegendBox[];
  keys: KeyEntry[];
  active: number;
  box: number;
}

export function encodeShare(set: KeycapSet): string {
  const payload: SharePayload = {
    params: set.params,
    templateId: set.templateId,
    boxes: set.boxes,
    keys: set.keys,
    active: set.active,
    box: set.box,
  };
  const packed = deflateSync(strToU8(JSON.stringify(payload)), { level: 9 });
  let binary = "";
  for (let i = 0; i < packed.length; i += 0x8000) {
    binary += String.fromCharCode(...packed.subarray(i, i + 0x8000));
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

export function decodeShare(token: string): KeycapSet | null {
  try {
    const padded = token.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((token.length + 3) % 4);
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    const data = JSON.parse(strFromU8(inflateSync(bytes))) as SharePayload;
    const params = sanitize(paramsFromJson(paramsToJson(data.params)));
    const boxes = (data.boxes ?? []).filter((item) => item && typeof item.id === "string");
    const safeBoxes = boxes.length > 0 ? boxes : [boxFromParams(params)];
    const keys = (data.keys ?? [])
      .filter((item) => item && typeof item.id === "string")
      .map((item) => ({ id: item.id, texts: alignTexts(item.texts ?? [], safeBoxes.length).map((text) => String(text).slice(0, 32)) }));
    const safeKeys = keys.length > 0 ? keys : [{ id: "k1", texts: alignTexts([params.legend], safeBoxes.length) }];
    const active = Math.min(Math.max(0, data.active || 0), safeKeys.length - 1);
    const box = Math.min(Math.max(0, data.box || 0), safeBoxes.length - 1);
    const set: KeycapSet = {
      params,
      templateId: data.templateId || "cherry-1u-mx",
      boxes: safeBoxes,
      keys: safeKeys,
      active,
      box,
    };
    return { ...set, params: mirrorActive(set) };
  } catch {
    return null;
  }
}
