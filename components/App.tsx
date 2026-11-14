"use client";

import { Download, FolderOpen, RotateCcw, Save, Share2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Panel } from "@/components/Panel";
import { Preview } from "@/components/Preview";
import { Button } from "@/components/ui/button";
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
    if (!params) return;
    const query = new URLSearchParams(paramsToQuery(params));
    query.set("tpl", baseTemplateId);
    const next = `${window.location.pathname}?${query.toString()}`;
    const current = `${window.location.pathname}${window.location.search}`;
    if (next !== current) window.history.replaceState(null, "", next);
  }, [params, baseTemplateId]);

  useEffect(() => {
    if (!params) return;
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

  if (!params) {
    return (
      <div className="grid h-dvh place-items-center bg-[#12110e] text-[#f4efe6]">
        <p className="text-sm tracking-[0.28em]">仕様を読んでいます</p>
      </div>
    );
  }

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
    <div className="flex h-dvh flex-col bg-[#12110e] text-[#f4efe6]">
      <header className="flex h-14 shrink-0 items-center justify-between gap-3 border-b border-[#343028] px-3 sm:px-4">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="grid size-8 place-items-center rounded-lg bg-[#ff4d1c] text-[11px] font-bold text-[#1a0904]">
            形
          </span>
          <div className="min-w-0">
            <p className="truncate text-sm tracking-[0.22em]">カタチ</p>
            <p className="truncate font-mono text-[10px] tracking-[0.14em] text-[#8d8274]">
              KEYCAP LATHE
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1.5 sm:gap-2">
          <Button variant="ghost" size="icon" aria-label="JSONを保存" onClick={saveJson}>
            <Save className="size-4" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            aria-label="JSONを読み込む"
            onClick={() => fileRef.current?.click()}
          >
            <FolderOpen className="size-4" />
          </Button>
          <Button variant="ghost" size="icon" aria-label="共有リンクをコピー" onClick={() => void share()}>
            <Share2 className="size-4" />
          </Button>
          <Button onClick={downloadStl} disabled={!result} className="px-3 sm:px-4">
            <Download className="size-4" />
            <span className="hidden sm:inline">STLを書き出す</span>
            <span className="sm:hidden">STL</span>
          </Button>
        </div>
      </header>

      <div className="grid min-h-0 flex-1 grid-rows-[minmax(240px,42dvh)_minmax(0,1fr)] md:grid-cols-[minmax(0,1fr)_400px] md:grid-rows-1">
        <div className="stage relative min-h-0">
          <Preview
            mesh={result?.mesh ?? null}
            color={params.previewColor}
            wire={wire}
            distance={distance}
            lookY={lookY}
            nonce={cameraNonce}
          />
          <div className="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between p-3">
            <p className="rounded-full bg-black/35 px-3 py-1 text-[11px] text-[#e7dfd2] backdrop-blur-sm">
              ドラッグで回転 · ピンチで拡大
            </p>
            <div className="pointer-events-auto flex gap-1.5">
              <Button variant="soft" size="sm" onClick={() => setWire((value) => !value)}>
                {wire ? "面" : "線"}
              </Button>
              <Button
                variant="soft"
                size="icon"
                aria-label="視点を戻す"
                onClick={() => setCameraNonce((value) => value + 1)}
              >
                <RotateCcw className="size-4" />
              </Button>
            </div>
          </div>
          <div className="pointer-events-none absolute inset-x-0 bottom-0 flex flex-wrap items-end justify-between gap-2 p-3">
            <div className="rounded-2xl bg-black/45 px-3 py-2 text-[12px] leading-relaxed backdrop-blur-sm">
              {size ? (
                <>
                  <p className="font-mono text-[13px] text-[#f4efe6] tabular-nums">
                    {formatMm(size.x)} × {formatMm(size.y)} × {formatMm(size.z)} mm
                  </p>
                  <p className="text-[#cfc6b8]">
                    体積 {result ? Math.round(result.volume) : "–"} mm³
                    {building ? " · 更新中" : ""}
                  </p>
                </>
              ) : (
                <p>形状を計算しています</p>
              )}
            </div>
          </div>
        </div>

        <aside className="flex min-h-0 flex-col border-t border-[#343028] bg-[#1a1814] md:border-t-0 md:border-l">
          <div className="flex items-center justify-between border-b border-[#343028] px-4 py-2">
            <p className="text-[11px] tracking-[0.2em] text-[#8d8274]">仕様</p>
            <Button variant="ghost" size="sm" onClick={() => selectTemplate("cherry-1u-mx")}>
              初期値
            </Button>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto">
            {(error || (result?.warnings.length ?? 0) > 0) && (
              <div className="space-y-1 border-b border-[#343028] bg-[#2a2118] px-4 py-3 text-[12px] leading-relaxed text-[#f0d7a8]">
                {error ? <p>{error}</p> : null}
                {result?.warnings.map((warning) => (
                  <p key={warning}>{warning}</p>
                ))}
              </div>
            )}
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
        <div className="fixed bottom-4 left-1/2 z-50 max-w-[min(92vw,28rem)] -translate-x-1/2 rounded-full bg-[#f4efe6] px-4 py-2 text-center text-sm break-all text-[#1a1814] shadow-xl">
          {toast}
        </div>
      ) : null}
    </div>
  );
}
