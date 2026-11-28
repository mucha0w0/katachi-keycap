import type { KeycapParams } from "./params";
import type { KeyEntry, LegendBox } from "./set";

export interface EditorSnapshot {
  params: KeycapParams;
  templateId: string;
  boxes?: LegendBox[];
  keys?: KeyEntry[];
  active?: number;
  box?: number;
}

export interface HistoryState {
  past: EditorSnapshot[];
  present: EditorSnapshot;
  future: EditorSnapshot[];
}

const HISTORY_LIMIT = 80;
const COALESCE_MS = 500;
let gestureAt = 0;

export function dragContinues(requested: boolean): boolean {
  const now = Date.now();
  const drag = requested && now - gestureAt < COALESCE_MS;
  gestureAt = requested ? now : 0;
  return drag;
}

export function resetGesture(): void {
  gestureAt = 0;
}

function sameSnapshot(a: EditorSnapshot, b: EditorSnapshot): boolean {
  if (a.templateId !== b.templateId) return false;
  if ((a.active ?? 0) !== (b.active ?? 0) || (a.box ?? 0) !== (b.box ?? 0)) return false;
  if (JSON.stringify(a.boxes ?? []) !== JSON.stringify(b.boxes ?? [])) return false;
  if (JSON.stringify(a.keys ?? []) !== JSON.stringify(b.keys ?? [])) return false;
  const keys = Object.keys(a.params) as (keyof KeycapParams)[];
  return keys.every((key) => a.params[key] === b.params[key]);
}

export function pushHistory(state: HistoryState, next: EditorSnapshot, coalesce: boolean): HistoryState {
  if (sameSnapshot(state.present, next)) return state;
  if (coalesce && state.past.length > 0) {
    return { past: state.past, present: next, future: [] };
  }
  return {
    past: [...state.past, state.present].slice(-HISTORY_LIMIT),
    present: next,
    future: [],
  };
}

export function undoHistory(state: HistoryState): HistoryState {
  const previous = state.past[state.past.length - 1];
  if (!previous) return state;
  return {
    past: state.past.slice(0, -1),
    present: previous,
    future: [state.present, ...state.future],
  };
}

export function redoHistory(state: HistoryState): HistoryState {
  const next = state.future[0];
  if (!next) return state;
  return {
    past: [...state.past, state.present],
    present: next,
    future: state.future.slice(1),
  };
}
