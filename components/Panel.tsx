"use client";

import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Hint } from "@/components/ui/hint";
import { Slider } from "@/components/ui/slider";
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger } from "@/components/ui/select";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import {
  applyProfile,
  applyStem,
  applyUnit,
  DISH_TYPES,
  FONT_IDS,
  FONT_LABEL,
  HOMING_MARKS,
  PREVIEW_COLORS,
  PROFILE_LABEL,
  PROFILES,
  rangeOf,
  PITCH_MM,
  MESH_QUALITIES,
  SHELL_STYLES,
  stabilizerSpacing,
  STEM_TYPES,
  UNIT_SHORTCUTS,
  type DishType,
  type FontId,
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
  dishDepth: 0.05,
  topSurfaceOffset: 0.05,
  stemCrossWidth: 0.01,
  stemCrossLength: 0.01,
  stemOuterDiameter: 0.05,
  stemClearance: 0.01,
  stemLength: 0.05,
  stemLengthOffset: 0.05,
  textSize: 0.1,
  engraveDepth: 0.05,
  legendX: 0.1,
  legendY: 0.1,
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
  onValue: (value: number) => void;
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
          onValueChange={([next]) => onValue(snap(next, step, min, max))}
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
            if (Number.isFinite(next)) onValue(snap(next, step, min, max));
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
}: {
  params: KeycapParams;
  baseTemplateId: string;
  onChange: (params: KeycapParams) => void;
  onSelectTemplate: (id: string) => void;
  onResetTemplate: () => void;
}) {
  const setNum = (key: NumericParam, value: number) => {
    if (key === "unit") {
      onChange(applyUnit(params, value));
      return;
    }
    const [min, max] = rangeOf(key);
    onChange({ ...params, [key]: snap(value, STEPS[key], min, max) });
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
        onValue={(value) => setNum(key, value)}
      />
    );
  };

  const alps = params.stemType === "alps";
  const spacing = stabilizerSpacing(params.unit);
  const slotW = (params.stemCrossWidth + params.stemClearance).toFixed(2);
  const slotL = (params.stemCrossLength + params.stemClearance).toFixed(2);
  const stemHint = alps
    ? `角丸の筒です。壁厚とクリアランスで内穴が決まります。${CLEARANCE_NOTE}`
    : `クリアランス込みの穴は ${slotL} × ${slotW} mm（呼び ${params.stemCrossLength.toFixed(2)} × ${params.stemCrossWidth.toFixed(2)}）。${CLEARANCE_NOTE}`;

  const exact = matchingTemplate(params);
  const base = templateById(baseTemplateId) ?? KEYCAP_TEMPLATES[0];
  const diverged = exact?.id !== base.id;
  const selectValue = diverged ? CUSTOM_VALUE : base.id;

  return (
    <div>
      <div className="sticky top-0 z-10 border-b border-border bg-panel px-3 py-2">
        <div className="mb-1.5 flex items-center justify-between gap-2">
          <p className="text-[12px] text-secondary">テンプレート</p>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="text-muted"
            disabled={!diverged}
            onClick={onResetTemplate}
          >
            テンプレートに戻す
          </Button>
        </div>
        <Select
          value={selectValue}
          onValueChange={(id) => {
            if (id === CUSTOM_VALUE) return;
            onSelectTemplate(id);
          }}
        >
          <SelectTrigger label="テンプレート" className="[&>span]:line-clamp-2" />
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
      <Section title="形状">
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
                onClick={() => onChange({ ...params, shellStyle: style })}
              >
                {SHELL_LABEL[style]}
              </Choice>
            ))}
          </div>
        </div>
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
        <div className="grid grid-cols-2 gap-2">
          {field("bottomWidth", "底面の幅", "mm")}
          {field("bottomDepth", "底面の奥行き", "mm")}
          {field("topWidth", "上面の幅", "mm")}
          {field("topDepth", "上面の奥行き", "mm")}
        </div>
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
        {field("topTilt", "上面の傾斜", "度")}
        {field("dishDepth", "ディッシュ深さ", "mm")}
        {field("height", "高さ", "mm")}
        {field("topSurfaceOffset", "上面オフセット", "mm")}
        <div className="grid grid-cols-2 gap-2">
          {field("topCornerRadius", "上面の角R", "mm")}
          {field(
            "bottomCornerRadius",
            params.shellStyle === "flanged" ? "上段の下角R" : "底面の角R",
            "mm",
          )}
        </div>
        {field("wallThickness", "壁厚", "mm")}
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
        <div className="grid grid-cols-2 gap-2">
          {field("stemCrossWidth", alps ? "ステム壁厚" : "十字の腕幅", "mm")}
          {field("stemCrossLength", alps ? "外形の長さ" : "十字の長さ", "mm")}
          {field("stemOuterDiameter", alps ? "外形の幅" : "外径", "mm")}
          {field("stemClearance", "クリアランス", "mm")}
        </div>
        {field("stemLength", "ステム長さ", "mm")}
        {field("stemLengthOffset", "長さオフセット", "mm")}
        {spacing ? (
          <p className="font-mono text-[11px] text-secondary tabular-nums">
            スタビライザー {spacing.toFixed(2)} mm
          </p>
        ) : null}
      </Section>

      <Section title="レジェンド">
        <label className="block text-[12px] text-secondary">
          刻印テキスト
          <input
            id="legend-text"
            name="legend"
            value={params.legend}
            maxLength={32}
            placeholder="空欄なら無刻印"
            onChange={(event) => onChange({ ...params, legend: event.target.value.slice(0, 32) })}
            className="mt-1 h-9 w-full rounded-sm border border-border bg-sunken px-2 text-base text-foreground placeholder:text-faint focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent"
          />
        </label>
        <div className="flex flex-wrap gap-1">
          {SAMPLES.map((sample) => (
            <Choice
              key={sample.label}
              active={params.legend === sample.legend && params.fontId === sample.fontId}
              onClick={() =>
                onChange({ ...params, legend: sample.legend, fontId: sample.fontId })
              }
            >
              {sample.label}
            </Choice>
          ))}
        </div>
        <div>
          <FieldLabel>フォント</FieldLabel>
          <Select
            value={params.fontId}
            onValueChange={(fontId) => onChange({ ...params, fontId: fontId as FontId })}
          >
            <SelectTrigger label="フォント" />
            <SelectContent>
              {FONT_IDS.map((id) => (
                <SelectItem key={id} value={id}>
                  {FONT_LABEL[id]}
                  {id === "sawarabi" ? "（日本語）" : id === "space-mono" ? "（等幅）" : "（欧文）"}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        {field("textSize", "文字サイズ", "mm")}
        {field("engraveDepth", "彫り深さ", "mm")}
        <div className="grid grid-cols-2 gap-2">
          {field("legendX", "左右オフセット", "mm")}
          {field("legendY", "前後オフセット", "mm", "正の値は奥側です。")}
        </div>
      </Section>

      <Section
        title="その他"
        hintLabel="造形の補足"
        hint="STL はスカート底面が下です。そのままベッドに置きます。ステムは天面の内側に下がります。ディッシュが深いときは天面のオーバーハングに注意します。"
      >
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
        <div>
          <FieldLabel>プレビュー色</FieldLabel>
          <div className="flex flex-wrap gap-1.5">
            {PREVIEW_COLORS.map((swatch) => (
              <Tooltip key={swatch.id}>
                <TooltipTrigger>
                  <button
                    type="button"
                    aria-label={swatch.label}
                    aria-pressed={params.previewColor === swatch.value}
                    onClick={() => onChange({ ...params, previewColor: swatch.value })}
                    className={`size-6 rounded-full border focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent ${
                      params.previewColor === swatch.value
                        ? "border-accent ring-2 ring-accent/50"
                        : "border-border-strong"
                    }`}
                    style={{ background: swatch.value }}
                  />
                </TooltipTrigger>
                <TooltipContent>{swatch.label}</TooltipContent>
              </Tooltip>
            ))}
          </div>
        </div>
      </Section>
    </div>
  );
}
