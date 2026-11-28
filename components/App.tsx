"use client";

import { Download, FolderOpen, Redo2, Save, Share2, Undo2 } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Panel } from "@/components/Panel";
import { Preview, type CameraView } from "@/components/Preview";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import type { BuildResult } from "@/lib/keycap/geometry";
import { buildKeycap } from "@/lib/keycap/geometry";
import {
  dragContinues,
  pushHistory,
  redoHistory,
  resetGesture,
  undoHistory,
  type EditorSnapshot,
  type HistoryState,
} from "@/lib/keycap/history";
import {
  defaultParams,
  jsonFilename,
  paramsFromJson,
  paramsFromQuery,
  paramsToJson,
  paramsToQuery,
  PREVIEW_COLORS,
  stlFilename,
  templateIdFromJson,
  type KeycapParams,
} from "@/lib/keycap/params";
import { matchingTemplate, templateById } from "@/lib/keycap/templates";
import { meshToBinaryStl } from "@/lib/keycap/stl";
import { meshTo3mf } from "@/lib/keycap/threemf";
import { fontFromBuffer, getCustomFont, loadFont, setCustomFont } from "@/lib/keycap/text";
import type { BuiltinFontId } from "@/lib/keycap/params";
import { getManifold } from "@/lib/manifold";

function formatMm(value: number) {
  return value.toFixed(2);
}

const STORAGE_KEY = "katachi.editor.v1";
const FONT_KEY = "katachi.font.v1";

const VIEWS: Array<{ id: CameraView; label: string; tip: string }> = [
  { id: "iso", label: "斜", tip: "斜め" },
  { id: "top", label: "上", tip: "上面" },
  { id: "side", label: "横", tip: "側面" },
  { id: "bottom", label: "下", tip: "底面" },
];

function templateIdFor(params: KeycapParams, hinted?: string | null): string {
  return matchingTemplate(params)?.id ?? templateById(hinted)?.id ?? "cherry-1u-mx";
}

function bootSnapshot(): EditorSnapshot {
  const fresh = { params: defaultParams(), templateId: "cherry-1u-mx" };
  if (typeof window === "undefined") return fresh;
  const fromQuery = paramsFromQuery(window.location.search);
  if (fromQuery) {
    const hinted = new URLSearchParams(window.location.search).get("tpl");
    return { params: fromQuery, templateId: templateIdFor(fromQuery, hinted) };
  }
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return fresh;
    const params = paramsFromJson(raw);
    return { params, templateId: templateIdFor(params, templateIdFromJson(raw)) };
  } catch {
    return fresh;
  }
}

function Tip({ label, children }: { label: string; children: ReactNode }) {
  return (
    <Tooltip>
      <TooltipTrigger>{children}</TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
}

export default function App() {
  const [history, setHistory] = useState<HistoryState>(() => ({
    past: [],
    present: bootSnapshot(),
    future: [],
  }));
  const params = history.present.params;
  const baseTemplateId = history.present.templateId;
  const [result, setResult] = useState<BuildResult | null>(null);
  const [building, setBuilding] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [wire, setWire] = useState(false);
  const [cameraNonce, setCameraNonce] = useState(0);
  const [view, setView] = useState<CameraView>("iso");
  const [fontVersion, setFontVersion] = useState(0);
  const [toast, setToast] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const fontRef = useRef<HTMLInputElement>(null);
  const scrollerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, paramsToJson(params, baseTemplateId));
    } catch {
      // Storage can be unavailable. The URL still holds the current spec.
    }
    const query = new URLSearchParams(paramsToQuery(params));
    query.set("tpl", baseTemplateId);
    const next = `${window.location.pathname}?${query.toString()}`;
    const current = `${window.location.pathname}${window.location.search}`;
    if (next !== current) window.history.replaceState(null, "", next);
  }, [params, baseTemplateId]);

  useEffect(() => {
    let cancel = false;
    const timer = window.setTimeout(() => {
      setBuilding(true);
      void (async () => {
        try {
          const legend = params.legend.trim();
          if (legend && params.fontId === "custom" && !getCustomFont()) {
            try {
              const raw = localStorage.getItem(FONT_KEY);
              if (raw) {
                const binary = atob(raw);
                const bytes = new Uint8Array(binary.length);
                for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
                setCustomFont(fontFromBuffer(bytes.buffer));
              }
            } catch {
              localStorage.removeItem(FONT_KEY);
            }
          }
          const [wasm, font] = await Promise.all([
            getManifold(),
            legend
              ? params.fontId === "custom"
                ? Promise.resolve(getCustomFont())
                : loadFont(params.fontId as BuiltinFontId)
              : Promise.resolve(null),
          ]);
          if (cancel) return;
          const next = buildKeycap(wasm, params, font);
          if (cancel) return;
          setResult(next);
          setError(null);
        } catch (err) {
          if (!cancel) setError(err instanceof Error ? err.message : "形状を計算できませんでした");
        } finally {
          if (!cancel) setBuilding(false);
        }
      })();
    }, 40);
    return () => {
      cancel = true;
      window.clearTimeout(timer);
    };
  }, [params, fontVersion]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 2200);
    return () => window.clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.altKey) return;
      const target = event.target;
      if (
        target instanceof HTMLElement &&
        target.closest("input, textarea, select, [contenteditable='true']")
      ) {
        return;
      }
      if (!(event.metaKey || event.ctrlKey)) return;
      const key = event.key.toLowerCase();
      if (key === "z" && !event.shiftKey) {
        event.preventDefault();
        resetGesture();
        setHistory((state) => undoHistory(state));
      } else if ((key === "z" && event.shiftKey) || key === "y") {
        event.preventDefault();
        resetGesture();
        setHistory((state) => redoHistory(state));
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const bbox = result?.bbox;
  const size = bbox
    ? {
        x: bbox.max[0] - bbox.min[0],
        y: bbox.max[1] - bbox.min[1],
        z: bbox.max[2] - bbox.min[2],
      }
    : null;
  const fitSpan = Math.max(params.bottomWidth, params.topWidth, params.bottomDepth);
  const distance = Math.max(Math.round(fitSpan / 10) * 13, Math.round(params.height / 2) * 6, 58);
  const lookY = Math.max(4, Math.round(params.height / 2));

  const downloadBlob = (data: BlobPart, name: string, type: string) => {
    const blob = new Blob([data], { type });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = name;
    link.click();
    URL.revokeObjectURL(url);
  };

  const downloadStl = () => {
    if (!result) return;
    downloadBlob(meshToBinaryStl(result.mesh), stlFilename(params), "model/stl");
  };

  const download3mf = () => {
    if (!result) return;
    const bytes = meshTo3mf(result.mesh);
    downloadBlob(new Uint8Array(bytes).buffer, stlFilename(params).replace(/\.stl$/, ".3mf"), "model/3mf");
  };

  const uploadFont = (file: File) => {
    if (file.size > 2_000_000) {
      setToast("フォントは 2MB までです");
      return;
    }
    void file.arrayBuffer().then((buffer) => {
      try {
        setCustomFont(fontFromBuffer(buffer.slice(0)));
        const bytes = new Uint8Array(buffer);
        let binary = "";
        for (let i = 0; i < bytes.length; i += 0x8000) {
          binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
        }
        try {
          localStorage.setItem(FONT_KEY, btoa(binary));
        } catch {
          localStorage.removeItem(FONT_KEY);
        }
        if (params.fontId === "custom") setFontVersion((value) => value + 1);
        else commit({ ...params, fontId: "custom" });
        setToast("カスタムフォントを読み込みました");
      } catch {
        setToast("フォントを読めませんでした");
      }
    });
  };

  const saveJson = () => {
    const blob = new Blob([paramsToJson(params, baseTemplateId)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = jsonFilename(params);
    link.click();
    URL.revokeObjectURL(url);
  };

  const share = async () => {
    const url = window.location.href;
    try {
      await navigator.clipboard.writeText(url);
      setToast("共有リンクをコピーしました");
    } catch {
      setToast(url);
    }
  };

  const commit = (next: KeycapParams, opts?: { coalesce?: boolean; templateId?: string }) => {
    const drag = dragContinues(Boolean(opts?.coalesce));
    const explicit = opts?.templateId;
    setHistory((state) =>
      pushHistory(
        state,
        {
          params: next,
          templateId: explicit ?? matchingTemplate(next)?.id ?? state.present.templateId,
        },
        drag,
      ),
    );
  };

  const scrollPanelToTop = () => {
    scrollerRef.current?.scrollTo({ top: 0 });
  };

  const selectTemplate = (id: string) => {
    const template = templateById(id);
    if (!template) return;
    commit(template.params, { templateId: template.id });
    scrollPanelToTop();
  };

  const resetTemplate = () => {
    const template = templateById(baseTemplateId);
    if (!template) return;
    commit(template.params, { templateId: template.id });
    scrollPanelToTop();
  };

  const undo = () => {
    resetGesture();
    setHistory((state) => undoHistory(state));
  };

  const redo = () => {
    resetGesture();
    setHistory((state) => redoHistory(state));
  };

  const showView = (next: CameraView) => {
    setView(next);
    setCameraNonce((value) => value + 1);
  };

  return (
    <TooltipProvider>
      <div className="flex h-dvh min-w-0 flex-col overflow-hidden bg-background text-[13px] leading-snug text-foreground">
        <header className="flex h-11 shrink-0 items-center justify-between gap-2 border-b border-border px-2 md:h-10 md:px-3">
          <p className="min-w-0 truncate text-[13px]">カタチ</p>
          <div className="flex shrink-0 items-center gap-1">
            <Tip label="元に戻す">
              <Button variant="ghost" size="icon" aria-label="元に戻す" disabled={history.past.length === 0} onClick={undo}>
                <Undo2 className="size-4" />
              </Button>
            </Tip>
            <Tip label="やり直す">
              <Button variant="ghost" size="icon" aria-label="やり直す" disabled={history.future.length === 0} onClick={redo}>
                <Redo2 className="size-4" />
              </Button>
            </Tip>
            <Tip label="JSONを保存">
              <Button variant="ghost" size="icon" aria-label="JSONを保存" onClick={saveJson}>
                <Save className="size-4" />
              </Button>
            </Tip>
            <Tip label="JSONを読み込む">
              <Button
                variant="ghost"
                size="icon"
                aria-label="JSONを読み込む"
                onClick={() => fileRef.current?.click()}
              >
                <FolderOpen className="size-4" />
              </Button>
            </Tip>
            <Tip label="共有リンクをコピー">
              <Button variant="ghost" size="icon" aria-label="共有リンクをコピー" onClick={() => void share()}>
                <Share2 className="size-4" />
              </Button>
            </Tip>
            <Button onClick={downloadStl} disabled={!result} className="px-2.5 md:px-3">
              <Download className="size-4" />
              <span className="hidden sm:inline">STLを書き出す</span>
              <span className="sm:hidden">STL</span>
            </Button>
            <Button variant="outline" size="sm" onClick={download3mf} disabled={!result} className="px-2">
              3MF
            </Button>
          </div>
        </header>

        <div className="grid min-h-0 min-w-0 flex-1 grid-rows-[minmax(240px,42dvh)_minmax(0,1fr)] md:grid-cols-[minmax(0,1fr)_400px] md:grid-rows-1">
          <div className="stage relative min-h-0 min-w-0">
            <Preview
              mesh={result?.mesh ?? null}
              color={params.previewColor}
              wire={wire}
              distance={distance}
              lookY={lookY}
              nonce={cameraNonce}
              view={view}
            />
            <div className="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between gap-2 p-2">
              <p className="max-w-[42%] rounded-sm border border-border bg-background px-2 py-1 text-[11px] text-secondary">
                <span className="hint-fine">ドラッグで回転 · スクロールで拡大</span>
                <span className="hint-coarse">ドラッグで回転 · ピンチで拡大</span>
              </p>
              <div className="pointer-events-auto flex flex-wrap justify-end gap-1">
                {VIEWS.map((item) => (
                  <Tip key={item.id} label={item.tip}>
                    <Button
                      variant={view === item.id ? "default" : "soft"}
                      size="sm"
                      className="px-2"
                      aria-label={item.tip}
                      aria-pressed={view === item.id}
                      onClick={() => showView(item.id)}
                    >
                      {item.label}
                    </Button>
                  </Tip>
                ))}
                <Tip label={wire ? "面で表示" : "ワイヤーフレーム"}>
                  <Button variant="soft" size="sm" onClick={() => setWire((value) => !value)}>
                    {wire ? "面" : "線"}
                  </Button>
                </Tip>
              </div>
            </div>
            <div className="pointer-events-none absolute inset-x-0 bottom-0 flex flex-wrap items-end justify-between gap-2 p-2">
              <div className="rounded-sm border border-border bg-background px-2 py-1 font-mono text-[11px] leading-snug tabular-nums">
                {size ? (
                  <>
                    <p>
                      {formatMm(size.x)} × {formatMm(size.y)} × {formatMm(size.z)} mm
                    </p>
                    <p className="text-secondary">
                      体積 {result ? Math.round(result.volume) : "–"} mm³
                      {building ? " · 更新中" : ""}
                    </p>
                  </>
                ) : (
                  <p className="text-muted">計算中</p>
                )}
              </div>
              <div className="pointer-events-auto flex gap-1 rounded-sm border border-border bg-background p-1">
                {PREVIEW_COLORS.map((swatch) => (
                  <Tip key={swatch.id} label={swatch.label}>
                    <button
                      type="button"
                      aria-label={swatch.label}
                      aria-pressed={params.previewColor === swatch.value}
                      onClick={() => commit({ ...params, previewColor: swatch.value })}
                      className={`size-5 rounded-full border focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent ${
                        params.previewColor === swatch.value
                          ? "border-accent ring-2 ring-accent/50"
                          : "border-border-strong"
                      }`}
                      style={{ background: swatch.value }}
                    />
                  </Tip>
                ))}
              </div>
            </div>
          </div>

          <aside className="flex min-h-0 min-w-0 flex-col border-t border-border bg-panel md:border-t-0 md:border-l">
            <div ref={scrollerRef} className="panel-scroll min-h-0 flex-1 overflow-y-auto">
              {error || (result?.warnings.length ?? 0) > 0 ? (
                <div className="space-y-1 border-b border-border bg-warning px-3 py-2 text-[12px] leading-snug text-warning-foreground">
                  {error ? <p>{error}</p> : null}
                  {result?.warnings.map((warning) => (
                    <p key={warning}>{warning}</p>
                  ))}
                </div>
              ) : null}
              <Panel
                params={params}
                baseTemplateId={baseTemplateId}
                onChange={(next, coalesce) => commit(next, { coalesce })}
                onSelectTemplate={selectTemplate}
                onResetTemplate={resetTemplate}
                onUploadFont={() => fontRef.current?.click()}
              />
            </div>
          </aside>
        </div>

        <input
          ref={fontRef}
          type="file"
          accept=".ttf,.otf,font/ttf,font/otf,application/font-sfnt"
          className="hidden"
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (file) uploadFont(file);
          }}
        />

        <input
          ref={fileRef}
          id="params-file"
          name="params-file"
          type="file"
          accept="application/json,.json"
          className="hidden"
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (!file) return;
            void file.text().then((text) => {
              try {
                const next = paramsFromJson(text);
                const hinted = templateIdFromJson(text);
                commit(next, { templateId: templateIdFor(next, hinted) });
                scrollPanelToTop();
                setToast("パラメータを読み込みました");
              } catch {
                setToast("JSONを読めませんでした");
              }
            });
          }}
        />

        {toast ? (
          <div className="fixed bottom-4 left-1/2 z-50 max-w-[min(92vw,28rem)] -translate-x-1/2 rounded-md border border-border bg-elevated px-3 py-2 text-center text-[13px] break-all text-foreground shadow-md">
            {toast}
          </div>
        ) : null}
      </div>
    </TooltipProvider>
  );
}
