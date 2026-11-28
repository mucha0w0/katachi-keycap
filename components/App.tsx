"use client";

import { Download, FolderOpen, RotateCcw, Save, Share2 } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Panel } from "@/components/Panel";
import { Preview } from "@/components/Preview";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import type { BuildResult } from "@/lib/keycap/geometry";
import { buildKeycap } from "@/lib/keycap/geometry";
import {
  defaultParams,
  jsonFilename,
  paramsFromJson,
  paramsFromQuery,
  paramsToJson,
  paramsToQuery,
  stlFilename,
  templateIdFromJson,
  type KeycapParams,
} from "@/lib/keycap/params";
import { matchingTemplate, templateById } from "@/lib/keycap/templates";
import { meshToBinaryStl } from "@/lib/keycap/stl";
import { loadFont } from "@/lib/keycap/text";
import { getManifold } from "@/lib/manifold";

function formatMm(value: number) {
  return value.toFixed(2);
}

function bootParams(): KeycapParams {
  if (typeof window === "undefined") return defaultParams();
  return paramsFromQuery(window.location.search) ?? defaultParams();
}

function bootTemplateId(params: KeycapParams): string {
  if (typeof window === "undefined") return "cherry-1u-mx";
  const hinted = new URLSearchParams(window.location.search).get("tpl");
  return matchingTemplate(params)?.id ?? templateById(hinted)?.id ?? "cherry-1u-mx";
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
  const [params, setParams] = useState<KeycapParams>(bootParams);
  const [baseTemplateId, setBaseTemplateId] = useState(() => bootTemplateId(bootParams()));
  const [result, setResult] = useState<BuildResult | null>(null);
  const [building, setBuilding] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [wire, setWire] = useState(false);
  const [cameraNonce, setCameraNonce] = useState(0);
  const [toast, setToast] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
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
          const [wasm, font] = await Promise.all([
            getManifold(),
            legend ? loadFont(params.fontId) : Promise.resolve(null),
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
  }, [params]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 2200);
    return () => window.clearTimeout(timer);
  }, [toast]);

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

  const downloadStl = () => {
    if (!result) return;
    const blob = new Blob([meshToBinaryStl(result.mesh)], { type: "model/stl" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = stlFilename(params);
    link.click();
    URL.revokeObjectURL(url);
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

  const commitParams = (next: KeycapParams) => {
    setParams(next);
    const match = matchingTemplate(next);
    if (match) setBaseTemplateId(match.id);
  };

  const selectTemplate = (id: string) => {
    const template = templateById(id);
    if (!template) return;
    setParams(template.params);
    setBaseTemplateId(template.id);
  };

  return (
    <TooltipProvider>
      <div className="flex h-dvh min-w-0 flex-col overflow-hidden bg-background text-[13px] leading-snug text-foreground">
        <header className="flex h-11 shrink-0 items-center justify-between gap-2 border-b border-border px-2 md:h-10 md:px-3">
          <p className="min-w-0 truncate text-[13px]">カタチ</p>
          <div className="flex shrink-0 items-center gap-1">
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
            />
            <div className="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between gap-2 p-2">
              <p className="rounded-sm border border-border bg-background px-2 py-1 text-[11px] text-secondary">
                <span className="hint-fine">ドラッグで回転 · スクロールで拡大</span>
                <span className="hint-coarse">ドラッグで回転 · ピンチで拡大</span>
              </p>
              <div className="pointer-events-auto flex gap-1">
                <Tip label={wire ? "面で表示" : "ワイヤーフレーム"}>
                  <Button variant="soft" size="sm" onClick={() => setWire((value) => !value)}>
                    {wire ? "面" : "線"}
                  </Button>
                </Tip>
                <Tip label="視点を戻す">
                  <Button
                    variant="soft"
                    size="icon"
                    aria-label="視点を戻す"
                    onClick={() => setCameraNonce((value) => value + 1)}
                  >
                    <RotateCcw className="size-3.5" />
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
            </div>
          </div>

          <aside className="flex min-h-0 min-w-0 flex-col border-t border-border bg-panel md:border-t-0 md:border-l">
            <div className="flex h-9 shrink-0 items-center justify-between border-b border-border px-3">
              <p className="text-[12px] text-muted">仕様</p>
              <Button variant="ghost" size="sm" className="text-muted" onClick={() => selectTemplate("cherry-1u-mx")}>
                初期値
              </Button>
            </div>
            <div className="panel-scroll min-h-0 flex-1 overflow-y-auto">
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
                onChange={commitParams}
                onSelectTemplate={selectTemplate}
                onResetTemplate={() => {
                  const template = templateById(baseTemplateId);
                  if (template) setParams(template.params);
                }}
              />
            </div>
          </aside>
        </div>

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
                setParams(next);
                setBaseTemplateId(
                  matchingTemplate(next)?.id ?? templateById(hinted)?.id ?? "cherry-1u-mx",
                );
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
