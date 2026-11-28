import { describe, expect, it } from "vitest";
import { pushHistory, redoHistory, undoHistory, type HistoryState } from "../lib/keycap/history";
import { defaultParams } from "../lib/keycap/params";
import { KEYCAP_TEMPLATES, matchingTemplate, paramsMatch } from "../lib/keycap/templates";

function state(height = defaultParams().height): HistoryState {
  return {
    past: [],
    present: { params: { ...defaultParams(), height }, templateId: "cherry-1u-mx" },
    future: [],
  };
}

describe("history", () => {
  it("undo and redo a discrete edit", () => {
    let history = pushHistory(
      state(),
      { params: { ...defaultParams(), height: 12 }, templateId: "cherry-1u-mx" },
      false,
    );
    expect(history.past).toHaveLength(1);
    expect(history.present.params.height).toBe(12);
    history = undoHistory(history);
    expect(history.present.params.height).toBe(defaultParams().height);
    expect(history.future).toHaveLength(1);
    history = redoHistory(history);
    expect(history.present.params.height).toBe(12);
    expect(history.future).toHaveLength(0);
  });

  it("coalesces a drag into one undo step", () => {
    let history = pushHistory(
      state(),
      { params: { ...defaultParams(), height: 10 }, templateId: "cherry-1u-mx" },
      false,
    );
    history = pushHistory(
      history,
      { params: { ...defaultParams(), height: 11 }, templateId: "cherry-1u-mx" },
      true,
    );
    expect(history.past).toHaveLength(1);
    expect(history.present.params.height).toBe(11);
    history = undoHistory(history);
    expect(history.present.params.height).toBe(defaultParams().height);
  });

  it("does not coalesce the first edit", () => {
    const history = pushHistory(
      state(),
      { params: { ...defaultParams(), height: 10 }, templateId: "cherry-1u-mx" },
      true,
    );
    expect(history.past).toHaveLength(1);
    expect(undoHistory(history).present.params.height).toBe(defaultParams().height);
  });

  it("drops redo history after a new edit", () => {
    let history = pushHistory(
      state(),
      { params: { ...defaultParams(), height: 12 }, templateId: "cherry-1u-mx" },
      false,
    );
    history = undoHistory(history);
    history = pushHistory(
      history,
      { params: { ...defaultParams(), unit: 2 }, templateId: "cherry-1u-mx" },
      false,
    );
    expect(history.future).toHaveLength(0);
    expect(redoHistory(history)).toBe(history);
  });
});

describe("template identity", () => {
  it("ignores preview color and mesh quality", () => {
    const tweaked = { ...defaultParams(), previewColor: "#111111", meshQuality: "fine" as const };
    expect(paramsMatch(tweaked, defaultParams())).toBe(true);
    expect(matchingTemplate(tweaked)?.id).toBe("cherry-1u-mx");
    expect(matchingTemplate({ ...defaultParams(), height: 10 })).toBeUndefined();
  });

  it("still tells templates apart after ignoring color and quality", () => {
    for (const template of KEYCAP_TEMPLATES) {
      const hit = matchingTemplate({
        ...template.params,
        previewColor: "#111111",
        meshQuality: "draft",
      });
      expect(hit?.id, template.id).toBe(template.id);
    }
  });
});
