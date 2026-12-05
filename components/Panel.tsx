"use client";

import { ChevronDown } from "lucide-react";
import {
  addBox,
  patchBox,
  removeBox,
  selectBox,
  setText,
  type KeycapSet,
} from "@/lib/keycap/set";
import { useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Hint } from "@/components/ui/hint";
import { Slider } from "@/components/ui/slider";
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger } from "@/components/ui/select";
import {
  applyMount,
  applyProfile,
  applyRow,
  applyStem,
  applyUnit,
  effectiveStemClearance,
  effectiveWallThickness,
  stemLoosenessClearance,
  DISH_TYPES,
  BUILTIN_FONTS,
  FONT_LABEL,
  HOMING_MARKS,
  PROFILE_LABEL,
  PROFILES,
  rangeOf,
  ROWS,
  rowAdjusts,
  PITCH_MM,
  MESH_QUALITIES,
  MOUNT_MODES,
  SHELL_STYLES,
  stabilizerSpacing,
  STEM_TYPES,
  UNIT_SHORTCUTS,
  type DishType,
  type FontId,
  type RowId,
  type HomingMark,
  type KeycapParams,
  type NumericParam,
  type MeshQuality,
  type ShellStyle,
} from "@/lib/keycap/params";
import {
  customTemplateLabel,
  KEYCAP_TEMPLATES,
  matchingTemplate,
  TEMPLATE_GROUPS,
  templateById,
} from "@/lib/keycap/templates";

const STEPS: Record<NumericParam, number> = {
  unit: 0.05,
  topTilt: 0.5,
  bottomWidth: 0.05,
  bottomDepth: 0.05,
  topWidth: 0.05,
  topDepth: 0.05,
  topCornerRadius: 0.05,
  bottomCornerRadius: 0.05,
  height: 0.1,
  wallThickness: 0.05,
  wallThinness: 1,
  dishDepth: 0.05,
  topSurfaceOffset: 0.05,
  stemCrossWidth: 0.01,
  stemCrossLength: 0.01,
  stemOuterDiameter: 0.05,
  stemClearance: 0.01,
  stemLooseness: 1,
  stemLength: 0.05,
  stemLengthOffset: 0.05,
  socketHeight: 0.05,
  textSize: 0.1,
  engraveDepth: 0.05,
  legendX: 0.1,
  legendY: 0.1,
  legendAngle: 1,
  flangeHeight: 0.05,
  flangeOverhangX: 0.05,
  flangeOverhangY: 0.05,
  flangeCornerRadius: 0.05,
};

const QUALITY_LABEL: Record<MeshQuality, string> = {
  draft: "速い",
  standard: "標準",
  fine: "精細",
};

const SHELL_LABEL: Record<ShellStyle, string> = {
  plain: "通常",
  flanged: "段付き（フランジ）",
};

const DISH_LABEL: Record<DishType, string> = {
  cylindrical: "円筒",
  spherical: "球面",
  flat: "平面",
};

const HOMING_LABEL: Record<HomingMark, string> = {
  none: "なし",
  bar: "バー",
  dot: "ドット",
};

const SAMPLES: Array<{ label: string; legend: string; fontId: FontId }> = [
  { label: "A", legend: "A", fontId: "lato" },
  { label: "Esc", legend: "Esc", fontId: "lato" },
  { label: "あ", legend: "あ", fontId: "sawarabi" },
  { label: "無変換", legend: "無変換", fontId: "sawarabi" },
];

const CLEARANCE_NOTE =
  "Bambu Lab A1 mini（0.4mm ノズル）の初期値は 0.15mm。きつければ増やし、ゆるければ減らします。";

function snap(value: number, step: number, min: number, max: number) {
  const clamped = Math.min(max, Math.max(min, value));
  const snapped = Math.round(clamped / step) * step;
  return Math.round(snapped * 1000) / 1000;
}

function Section({
  title,
  hint,
  hintLabel,
  children,
}: {
  title: string;
  hint?: string;
  hintLabel?: string;
  children: ReactNode;
}) {
  return (
    <section className="border-b border-border px-3 py-3">
      <h2 className="mb-2 flex items-center gap-1.5 text-[12px] text-foreground">
        {title}
        {hint ? <Hint label={hintLabel ?? `${title}の補足`} text={hint} /> : null}
      </h2>
      <div className="space-y-2.5">{children}</div>
    </section>
  );
}

function FieldLabel({
  children,
  hint,
  hintLabel,
}: {
  children: ReactNode;
  hint?: string;
  hintLabel?: string;
}) {
  return (
    <div className="mb-1 flex min-h-5 items-center gap-1.5 text-[12px] text-secondary">
      <span>{children}</span>
      {hint ? <Hint label={hintLabel ?? "補足"} text={hint} /> : null}
    </div>
  );
}

function Choice({
  active,
  children,
  onClick,
}: {
  active: boolean;
  children: ReactNode;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`h-7 rounded-sm border px-2 text-xs transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accent ${
        active
          ? "border-accent bg-accent/15 text-foreground"
          : "border-border bg-sunken text-secondary hover:bg-hover hover:text-foreground"
      }`}
    >
      {children}
    </button>
  );
}

function NumField({
  label,
  unit,
  value,
  min,
  max,
  step,
  hint,
  onValue,
}: {
  label: string;
  unit: string;
  value: number;
  min: number;
  max: number;
  step: number;
  hint?: string;
  onValue: (value: number, coalesce?: boolean) => void;
}) {
  const id = `field-${label}`;
  return (
    <label htmlFor={id} className="block">
      <span className="mb-1 flex min-h-5 items-center justify-between gap-2 text-[12px] text-secondary">
        <span className="flex items-center gap-1.5">
          <span>{label}</span>
          {hint ? <Hint label={`${label}の補足`} text={hint} /> : null}
        </span>
        <span className="font-mono text-[11px] text-secondary">{unit}</span>
      </span>
      <span className="grid grid-cols-[minmax(0,1fr)_5.25rem] items-center gap-2">
        <Slider
          aria-label={label}
          min={min}
          max={max}
          step={step}
          value={[value]}
          onValueChange={([next]) => onValue(snap(next, step, min, max), true)}
        />
        <input
          id={id}
          type="number"
          inputMode="decimal"
          min={min}
          max={max}
          step={step}
          value={value}
          onChange={(event) => {
            const next = event.target.valueAsNumber;
            if (Number.isFinite(next)) onValue(snap(next, step, min, max), true);
          }}
          name={id}
          className="h-8 w-full rounded-sm border border-border bg-sunken px-1.5 text-right font-mono text-base text-foreground tabular-nums focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent md:h-7 md:text-xs"
        />
      </span>
    </label>
  );
}

const CUSTOM_VALUE = "__custom__";

export function Panel({
  params,
  baseTemplateId,
  onChange,
  onSelectTemplate,
  onResetTemplate,
  onUploadFont,
  editor,
  onSet,
}: {
  params: KeycapParams;
  baseTemplateId: string;
  onChange: (params: KeycapParams, coalesce?: boolean) => void;
  onSelectTemplate: (id: string) => void;
  onResetTemplate: () => void;
  onUploadFont: () => void;
  editor: KeycapSet;
  onSet: (next: KeycapSet, coalesce?: boolean) => void;
}) {
  const [detailsOpen, setDetailsOpen] = useState(false);
  const setNum = (key: NumericParam, value: number, coalesce?: boolean) => {
    if (key === "unit") {
      onChange(applyUnit(params, value), coalesce);
      return;
    }
    const [min, max] = rangeOf(key);
    onChange({ ...params, [key]: snap(value, STEPS[key], min, max) }, coalesce);
  };

  const field = (key: NumericParam, label: string, unit: string, hint?: string) => {
    const [min, max] = rangeOf(key);
    return (
      <NumField
        label={label}
        unit={unit}
        value={params[key]}
        min={min}
        max={max}
        step={STEPS[key]}
        hint={hint}
        onValue={(value, coalesce) => setNum(key, value, coalesce)}
      />
    );
  };

  const alps = params.stemType === "alps";
  const spacing = stabilizerSpacing(params.unit);
  const clearance = effectiveStemClearance(params);
  const slotW = (params.stemCrossWidth + clearance).toFixed(2);
  const slotL = (params.stemCrossLength + clearance).toFixed(2);
  const stemHint = alps
    ? `角丸の筒です。壁厚とクリアランスで内穴が決まります。${CLEARANCE_NOTE}`
    : `クリアランス込みの穴は ${slotL} × ${slotW} mm（呼び ${params.stemCrossLength.toFixed(2)} × ${params.stemCrossWidth.toFixed(2)}）。${CLEARANCE_NOTE}`;

  const exact = matchingTemplate(params);
  const base = templateById(baseTemplateId) ?? KEYCAP_TEMPLATES[0];
  const diverged = exact?.id !== base.id;
  const selectValue = diverged ? CUSTOM_VALUE : base.id;

  return (
    <div>
      <div className="sticky top-0 z-10 border-b border-border bg-panel">
        <div className="flex items-center gap-1.5 px-2 py-1.5">
        <div className="min-w-0 flex-1">
        <Select
          value={selectValue}
          onValueChange={(id) => {
            if (id === CUSTOM_VALUE) return;
            onSelectTemplate(id);
          }}
        >
          <SelectTrigger label="テンプレート" className="min-h-8 [&>span]:truncate" />
          <SelectContent>
            {diverged ? (
              <SelectItem value={CUSTOM_VALUE}>{customTemplateLabel(base)}</SelectItem>
            ) : null}
            {TEMPLATE_GROUPS.map((group) => (
              <SelectGroup key={group} label={group}>
                {KEYCAP_TEMPLATES.filter((template) => template.group === group).map((template) => (
                  <SelectItem key={template.id} value={template.id}>
                    {template.label}
                  </SelectItem>
                ))}
              </SelectGroup>
            ))}
          </SelectContent>
        </Select>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="shrink-0 px-2 text-muted"
          disabled={!diverged}
          aria-label="テンプレートに戻す"
          onClick={onResetTemplate}
        >
          戻す
        </Button>
        </div>
      </div>
      <Section title="形状">
        <div>
          <FieldLabel>スイッチ位置</FieldLabel>
          <div className="flex flex-wrap gap-1">
            {MOUNT_MODES.map((mode) => (
              <Choice
                key={mode}
                active={params.mount === mode}
                onClick={() => onChange(applyMount(params, mode))}
              >
                {mode === "low" ? "ロープロファイル" : mode === "normal" ? "通常プロファイル" : "自分で設定"}
              </Choice>
            ))}
          </div>
          {params.mount === "custom" ? field("socketHeight", "底面からソケット", "mm") : null}
        </div>
        <div className="flex items-start gap-1.5">
          <div className="flex min-w-0 flex-1 flex-wrap gap-1">
            {PROFILES.map((profile) => (
              <Choice
                key={profile}
                active={params.profile === profile}
                onClick={() => onChange(applyProfile(params, profile))}
              >
                {PROFILE_LABEL[profile]}
              </Choice>
            ))}
          </div>
          <Hint
            label="プロファイルの補足"
            text="形状だけ差し替えます。ステムと刻印は残ります。"
          />
        </div>
        <div>
          <FieldLabel
            hint={rowAdjusts(params.profile) ? undefined : "DSA / XDA は列で高さが変わりません。"}
            hintLabel="列の補足"
          >
            列
          </FieldLabel>
          <div className="flex flex-wrap gap-1">
            {ROWS.map((row) => (
              <Choice
                key={row}
                active={params.row === row}
                onClick={() => onChange(applyRow(params, row as RowId))}
              >
                {row.toUpperCase()}
              </Choice>
            ))}
          </div>
        </div>
        <div>
          <FieldLabel
            hint={
              params.shellStyle === "flanged"
                ? "底は垂直なフランジです。その上に、張り出し分だけ内側の上段が乗ります。高さはフランジを含む全体です。"
                : undefined
            }
            hintLabel="外形の補足"
          >
            外形
          </FieldLabel>
          <div className="flex flex-wrap gap-1">
            {SHELL_STYLES.map((style) => (
              <Choice
                key={style}
                active={params.shellStyle === style}
                onClick={() => {
                  onChange({ ...params, shellStyle: style });
                  if (style === "flanged") setDetailsOpen(true);
                }}
              >
                {SHELL_LABEL[style]}
              </Choice>
            ))}
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          <label className="flex cursor-pointer items-center gap-2 text-xs text-foreground">
            <input
              type="checkbox"
              className="size-3.5 accent-accent"
              checked={params.fillInterior}
              onChange={(event) => onChange({ ...params, fillInterior: event.target.checked })}
            />
            中を埋める
          </label>
          <Hint
            label="中を埋めるの補足"
            text="ソケットより上で、外壁から差込口までのすき間を埋めます。差込口は外径の円柱穴で、その中に十字穴のある円柱があります。スイッチの胴が入る下の空間も残します。"
          />
        </div>
        <div>
          <FieldLabel
            hint={`1U = ${PITCH_MM}mm ピッチ。Uを変えても側面のすき間は維持されます。2U以上ではスタビライザー軸を追加します。`}
            hintLabel="サイズの補足"
          >
            サイズ（U）
          </FieldLabel>
          <div className="flex flex-wrap gap-1">
            {UNIT_SHORTCUTS.map((unit) => (
              <Choice
                key={unit}
                active={Math.abs(params.unit - unit) < 0.001}
                onClick={() => onChange(applyUnit(params, unit))}
              >
                {unit}U
              </Choice>
            ))}
          </div>
        </div>
        {field("unit", "自由サイズ", "U")}
        <div>
          <FieldLabel>ディッシュ</FieldLabel>
          <div className="flex flex-wrap gap-1">
            {DISH_TYPES.map((dish) => (
              <Choice
                key={dish}
                active={params.dishType === dish}
                onClick={() => onChange({ ...params, dishType: dish })}
              >
                {DISH_LABEL[dish]}
              </Choice>
            ))}
          </div>
        </div>
        {field("height", "高さ", "mm")}
        {field(
          "wallThinness",
          "壁のうすさ",
          "%",
          "0% は設計どおりの壁厚です。右へ上げると薄くなり、100% で 0.60mm。左へ下げると厚くなり、−100% で 3.00mm です。",
        )}
        <p className="font-mono text-[11px] text-secondary tabular-nums">
          {params.wallThinness === 0
            ? "壁はそのまま"
            : `壁 ${effectiveWallThickness(params).toFixed(2)} mm`}
        </p>
      </Section>

      <Section title="ステム">
        <div className="flex items-start gap-1.5">
          <div className="flex min-w-0 flex-1 flex-wrap gap-1">
            {STEM_TYPES.map((stem) => (
              <Choice
                key={stem}
                active={params.stemType === stem}
                onClick={() => onChange(applyStem(params, stem))}
              >
                {stem === "mx" ? "MX" : stem === "choc" ? "Choc v1" : "Alps"}
              </Choice>
            ))}
          </div>
          <Hint label="ステムの補足" text={stemHint} />
        </div>
        {field(
          "stemLooseness",
          "差し込みのゆるさ",
          "%",
          "0% は設計どおりのぴったりです。上げると差し込み穴だけが広がり、穴が小さく出るプリンターでも入ります。100% で幅と長さがそれぞれ 0.50mm 広がります。",
        )}
        <p className="font-mono text-[11px] text-secondary tabular-nums">
          {params.stemLooseness === 0
            ? "穴はそのまま"
            : `穴 +${stemLoosenessClearance(params.stemLooseness).toFixed(2)} mm`}
        </p>
        {params.unit >= 2 ? (
          <div>
            <FieldLabel>スタビライザー</FieldLabel>
            <div className="flex flex-wrap gap-1">
              <Choice
                active={params.stabilizers}
                onClick={() => onChange({ ...params, stabilizers: true })}
              >
                あり
              </Choice>
              <Choice
                active={!params.stabilizers}
                onClick={() => onChange({ ...params, stabilizers: false })}
              >
                なし
              </Choice>
            </div>
            {params.stabilizers && spacing ? (
              <p className="mt-1.5 font-mono text-[11px] text-secondary tabular-nums">
                間隔 {spacing.toFixed(2)} mm
              </p>
            ) : null}
          </div>
        ) : null}
      </Section>

      <Section title="レジェンド">
        <div className="flex items-center gap-1">
          <div className="flex min-w-0 flex-1 gap-1">
            {editor.boxes.map((item, index) => (
              <button
                key={item.id}
                type="button"
                aria-pressed={index === editor.box}
                onClick={() => onSet(selectBox(editor, index))}
                className={`h-6 min-w-6 rounded-sm border px-1.5 text-[11px] ${
                  index === editor.box ? "border-accent bg-accent/15" : "border-border text-secondary"
                }`}
              >
                {index + 1}
              </button>
            ))}
          </div>
          <Button type="button" variant="ghost" size="sm" className="px-1.5" onClick={() => onSet(addBox(editor))}>
            追加
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="px-1.5"
            disabled={editor.boxes.length <= 1}
            onClick={() => onSet(removeBox(editor))}
          >
            削除
          </Button>
        </div>
        <label className="block text-[12px] text-secondary">
          刻印テキスト
          <input
            id="legend-text"
            name="legend"
            value={editor.keys[editor.active]?.texts[editor.box] ?? ""}
            maxLength={32}
            placeholder="空欄なら無刻印"
            onChange={(event) => onSet(setText(editor, event.target.value))}
            className="mt-1 h-9 w-full rounded-sm border border-border bg-sunken px-2 text-base text-foreground placeholder:text-faint focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent"
          />
        </label>
        <div className="flex flex-wrap gap-1">
          {SAMPLES.map((sample) => (
            <Choice
              key={sample.label}
              active={
                (editor.keys[editor.active]?.texts[editor.box] ?? "") === sample.legend &&
                editor.boxes[editor.box]?.fontId === sample.fontId
              }
              onClick={() => onSet(setText(patchBox(editor, { fontId: sample.fontId }), sample.legend))}
            >
              {sample.label}
            </Choice>
          ))}
        </div>
        <div>
          <FieldLabel>フォント</FieldLabel>
          <div className="flex items-center gap-1.5">
            <div className="min-w-0 flex-1">
              <Select
                value={editor.boxes[editor.box]?.fontId ?? "sawarabi"}
                onValueChange={(fontId) => {
                  if (fontId === "custom") {
                    onUploadFont();
                    return;
                  }
                  onSet(patchBox(editor, { fontId: fontId as FontId }));
                }}
              >
                <SelectTrigger label="フォント" />
                <SelectContent>
                  {BUILTIN_FONTS.map((id) => (
                    <SelectItem key={id} value={id}>
                      {FONT_LABEL[id]}
                      {id === "sawarabi" ? "（日本語）" : id === "space-mono" ? "（等幅）" : "（欧文）"}
                    </SelectItem>
                  ))}
                  <SelectItem value="custom">
                    {editor.boxes[editor.box]?.fontId === "custom" ? "カスタム" : "ファイル…"}
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>
            <Button type="button" variant="outline" size="sm" onClick={onUploadFont}>
              追加
            </Button>
          </div>
        </div>
        <div>
          <FieldLabel>刻み方</FieldLabel>
          <div className="flex flex-wrap gap-1">
            <Choice
              active={editor.boxes[editor.box]?.style === "engrave"}
              onClick={() => onSet(patchBox(editor, { style: "engrave" }))}
            >
              彫り
            </Choice>
            <Choice
              active={editor.boxes[editor.box]?.style === "emboss"}
              onClick={() => onSet(patchBox(editor, { style: "emboss" }))}
            >
              盛り
            </Choice>
            <Choice
              active={editor.boxes[editor.box]?.face === "top"}
              onClick={() => onSet(patchBox(editor, { face: "top" }))}
            >
              天面
            </Choice>
            <Choice
              active={editor.boxes[editor.box]?.face === "front"}
              onClick={() => onSet(patchBox(editor, { face: "front" }))}
            >
              前面
            </Choice>
          </div>
        </div>
        <NumField
          label="左右"
          unit="mm"
          value={editor.boxes[editor.box]?.x ?? 0}
          min={-30}
          max={30}
          step={0.1}
          onValue={(value, coalesce) => onSet(patchBox(editor, { x: value }), coalesce)}
        />
        <NumField
          label="前後"
          unit="mm"
          value={editor.boxes[editor.box]?.y ?? 0}
          min={-20}
          max={20}
          step={0.1}
          hint="正の値は奥側です。"
          onValue={(value, coalesce) => onSet(patchBox(editor, { y: value }), coalesce)}
        />
        <NumField
          label="サイズ"
          unit="mm"
          value={editor.boxes[editor.box]?.size ?? 4}
          min={1.2}
          max={14}
          step={0.1}
          onValue={(value, coalesce) => onSet(patchBox(editor, { size: value }), coalesce)}
        />
        <NumField
          label="回転"
          unit="度"
          value={editor.boxes[editor.box]?.angle ?? 0}
          min={-180}
          max={180}
          step={1}
          onValue={(value, coalesce) => onSet(patchBox(editor, { angle: value }), coalesce)}
        />
        <div>
          <FieldLabel>ホーミング</FieldLabel>
          <div className="flex flex-wrap gap-1">
            {HOMING_MARKS.map((mark) => (
              <Choice
                key={mark}
                active={params.homing === mark}
                onClick={() => onChange({ ...params, homing: mark })}
              >
                {HOMING_LABEL[mark]}
              </Choice>
            ))}
          </div>
        </div>
      </Section>

      <section className="border-b border-border">
        <div className="flex items-center gap-1.5 px-3 py-1.5">
          <button
            type="button"
            className="flex min-w-0 flex-1 items-center justify-between text-left text-[12px] text-foreground"
            aria-expanded={detailsOpen}
            onClick={() => setDetailsOpen((open) => !open)}
          >
            詳細
            <ChevronDown
              className={`size-3.5 text-muted ${detailsOpen ? "rotate-180" : ""}`}
            />
          </button>
          <Hint
            label="造形の補足"
            text="STL はスカート底面が下です。そのままベッドに置きます。ステムは天面の内側に下がります。ディッシュが深いときは天面のオーバーハングに注意します。"
          />
        </div>
        {detailsOpen ? (
          <div className="space-y-2.5 px-3 pb-3">
            {params.shellStyle === "flanged" ? (
              <>
                {field("flangeHeight", "フランジ高さ", "mm")}
                <div className="grid grid-cols-2 gap-2">
                  {field("flangeOverhangX", "張り出し 左右", "mm")}
                  {field("flangeOverhangY", "張り出し 前後", "mm")}
                </div>
                {field("flangeCornerRadius", "フランジの角R", "mm")}
              </>
            ) : null}
            <div className="grid grid-cols-2 gap-2">
              {field("bottomWidth", "底面の幅", "mm")}
              {field("bottomDepth", "底面の奥行き", "mm")}
              {field("topWidth", "上面の幅", "mm")}
              {field("topDepth", "上面の奥行き", "mm")}
            </div>
            {field("topTilt", "上面の傾斜", "度")}
            {field("dishDepth", "ディッシュ深さ", "mm")}
            {field("topSurfaceOffset", "上面オフセット", "mm")}
            <div className="grid grid-cols-2 gap-2">
              {field("topCornerRadius", "上面の角R", "mm")}
              {field(
                "bottomCornerRadius",
                params.shellStyle === "flanged" ? "上段の下角R" : "底面の角R",
                "mm",
              )}
            </div>
            {field(
              "wallThickness",
              "壁厚",
              "mm",
              "設計上の肉厚です。形状欄の「壁のうすさ」は、この値を 0.60mm から 3.00mm のあいだで変えます。",
            )}
            <div className="grid grid-cols-2 gap-2">
              {field("stemCrossWidth", alps ? "ステム壁厚" : "十字の腕幅", "mm")}
              {field("stemCrossLength", alps ? "外形の長さ" : "十字の長さ", "mm")}
              {field("stemOuterDiameter", alps ? "外形の幅" : "外径", "mm")}
              {field(
                "stemClearance",
                "クリアランス",
                "mm",
                "設計上のすき間です。ステム欄の「差し込みのゆるさ」が、この値に上乗せされます。",
              )}
            </div>
            {field("stemLength", "ステム長さ", "mm")}
            {field("stemLengthOffset", "長さオフセット", "mm")}
            {field("textSize", "文字サイズ", "mm")}
            {field("engraveDepth", "彫り深さ", "mm")}
            <div>
              <FieldLabel
                hint="弦の誤差は速い 0.05mm、標準 0.02mm、精細 0.01mm。プレビューと STL は同じメッシュです。"
                hintLabel="メッシュ品質の補足"
              >
                メッシュ品質
              </FieldLabel>
              <div className="flex flex-wrap gap-1">
                {MESH_QUALITIES.map((quality) => (
                  <Choice
                    key={quality}
                    active={params.meshQuality === quality}
                    onClick={() => onChange({ ...params, meshQuality: quality })}
                  >
                    {QUALITY_LABEL[quality]}
                  </Choice>
                ))}
              </div>
            </div>
          </div>
        ) : null}
      </section>
    </div>
  );
}
