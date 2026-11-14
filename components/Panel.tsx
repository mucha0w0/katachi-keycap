"use client";

import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger } from "@/components/ui/select";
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
  type ProfileId,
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

const PROFILE_NOTE: Record<ProfileId, string> = {
  cherry: "円筒ディッシュの彫刻。1Uの底面は約18mmです。",
  oem: "Cherryより背が高く、前面への傾斜が強めです。",
  dsa: "列の差が少ない低い球面。側面はほぼ直立です。",
  xda: "天面が広く、浅い球面の均一プロファイルです。",
  sa: "背が高く、球面ディッシュと傾斜が強いプロファイルです。",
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

function snap(value: number, step: number, min: number, max: number) {
  const clamped = Math.min(max, Math.max(min, value));
  const snapped = Math.round(clamped / step) * step;
  return Math.round(snapped * 1000) / 1000;
}

function Section({
  index,
  title,
  children,
}: {
  index: string;
  title: string;
  children: ReactNode;
}) {
  return (
    <section className="border-b border-[#343028] px-4 py-4">
      <h2 className="mb-3 flex items-baseline gap-2 text-[13px] tracking-[0.18em] text-[#a89b8c]">
        <span className="text-[#ff4d1c]">{index}</span>
        {title}
      </h2>
      <div className="space-y-3">{children}</div>
    </section>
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
      className={`h-9 rounded-full px-3 text-xs tracking-wide transition-colors ${
        active
          ? "bg-[#ff4d1c] text-[#1a0904]"
          : "bg-[#241f1a] text-[#f4efe6] hover:bg-[#322b24]"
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
  onValue,
}: {
  label: string;
  unit: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onValue: (value: number) => void;
}) {
  const id = `field-${label}`;
  return (
    <label htmlFor={id} className="block">
      <span className="mb-1 flex items-baseline justify-between gap-2 text-[12px] text-[#cfc6b8]">
        <span>{label}</span>
        <span className="font-mono text-[10px] tracking-wider text-[#8d8274]">{unit}</span>
      </span>
      <span className="grid grid-cols-[minmax(0,1fr)_5.5rem] items-center gap-2">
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
          className="h-9 w-full rounded-lg border border-[#3a342c] bg-[#141311] px-2 text-right font-mono text-base text-[#f4efe6] tabular-nums focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#ff4d1c] md:text-sm"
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

  const field = (key: NumericParam, label: string, unit: string) => {
    const [min, max] = rangeOf(key);
    return (
      <NumField
        label={label}
        unit={unit}
        value={params[key]}
        min={min}
        max={max}
        step={STEPS[key]}
        onValue={(value) => setNum(key, value)}
      />
    );
  };

  const alps = params.stemType === "alps";
  const spacing = stabilizerSpacing(params.unit);
  const slotW = (params.stemCrossWidth + params.stemClearance).toFixed(2);
  const slotL = (params.stemCrossLength + params.stemClearance).toFixed(2);

  const exact = matchingTemplate(params);
  const base = templateById(baseTemplateId) ?? KEYCAP_TEMPLATES[0];
  const diverged = exact?.id !== base.id;
  const selectValue = diverged ? CUSTOM_VALUE : base.id;

  return (
    <div>
      <div className="sticky top-0 z-10 border-b border-[#343028] bg-[#1a1814] px-4 py-3">
        <div className="mb-1.5 flex items-center justify-between gap-2">
          <p className="text-[12px] tracking-[0.16em] text-[#cfc6b8]">テンプレート</p>
          <Button
            type="button"
            variant="ghost"
            size="sm"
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
        <p className="mt-2 text-[12px] leading-relaxed text-[#8d8274]">
          {diverged ? `${customTemplateLabel(base)}。数値は手で変わっています。` : base.blurb}
        </p>
      </div>
      <Section index="01" title="形状">
        <div className="flex flex-wrap gap-1.5">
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
        <p className="text-[12px] leading-relaxed text-[#8d8274]">
          {PROFILE_NOTE[params.profile]}
          この列は形状だけ差し替え、ステムと刻印は残します。
        </p>
        <div>
          <p className="mb-1.5 text-[12px] text-[#cfc6b8]">外形</p>
          <div className="flex flex-wrap gap-1.5">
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
            <p className="text-[12px] leading-relaxed text-[#8d8274]">
              底面は垂直なフランジ板です。その上に、張り出し分だけ内側へ入った上段が乗り、段差が棚になります。高さはフランジを含む全体です。
            </p>
            {field("flangeHeight", "フランジ高さ", "mm")}
            <div className="grid grid-cols-2 gap-3">
              {field("flangeOverhangX", "張り出し 左右", "mm")}
              {field("flangeOverhangY", "張り出し 前後", "mm")}
            </div>
            {field("flangeCornerRadius", "フランジの角R", "mm")}
          </>
        ) : null}
        <div>
          <p className="mb-1.5 text-[12px] text-[#cfc6b8]">サイズ（U）</p>
          <div className="flex flex-wrap gap-1.5">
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
        <p className="text-[12px] leading-relaxed text-[#8d8274]">
          1U = {PITCH_MM}mm ピッチ。Uを変えると、いまの側面すき間を保ったまま幅が伸びます。
        </p>
        <div className="grid grid-cols-2 gap-3">
          {field("bottomWidth", "底面の幅", "mm")}
          {field("bottomDepth", "底面の奥行き", "mm")}
          {field("topWidth", "上面の幅", "mm")}
          {field("topDepth", "上面の奥行き", "mm")}
        </div>
        <div>
          <p className="mb-1.5 text-[12px] text-[#cfc6b8]">ディッシュ</p>
          <div className="flex flex-wrap gap-1.5">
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
        <div className="grid grid-cols-2 gap-3">
          {field("topCornerRadius", "上面の角R", "mm")}
          {field(
            "bottomCornerRadius",
            params.shellStyle === "flanged" ? "上段の下角R" : "底面の角R",
            "mm",
          )}
        </div>
        {field("wallThickness", "壁厚", "mm")}
      </Section>

      <Section index="02" title="ステム">
        <div className="flex flex-wrap gap-1.5">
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
        <p className="text-[12px] leading-relaxed text-[#8d8274]">
          {alps
            ? "Alpsは角丸の筒状ステムです。壁厚とクリアランスで内穴が決まります。"
            : `十字穴の呼びは ${params.stemCrossLength.toFixed(2)} × ${params.stemCrossWidth.toFixed(2)} mm。クリアランス込みで ${slotL} × ${slotW} mm です。`}
        </p>
        <div className="grid grid-cols-2 gap-3">
          {field("stemCrossWidth", alps ? "ステム壁厚" : "十字の腕幅", "mm")}
          {field("stemCrossLength", alps ? "外形の長さ" : "十字の長さ", "mm")}
          {field("stemOuterDiameter", alps ? "外形の幅" : "外径", "mm")}
          {field("stemClearance", "クリアランス", "mm")}
        </div>
        {field("stemLength", "ステム長さ", "mm")}
        {field("stemLengthOffset", "長さオフセット", "mm")}
        <p className="text-[12px] leading-relaxed text-[#8d8274]">
          {spacing
            ? `2U以上なので、スタビライザー軸を間隔 ${spacing.toFixed(2)} mm で追加します。`
            : "2U未満です。中央のステムだけを付けます。"}
        </p>
      </Section>

      <Section index="03" title="レジェンド">
        <label className="block text-[12px] text-[#cfc6b8]">
          刻印テキスト
          <input
            value={params.legend}
            maxLength={32}
            placeholder="空欄なら無刻印"
            onChange={(event) => onChange({ ...params, legend: event.target.value.slice(0, 32) })}
            className="mt-1 h-10 w-full rounded-xl border border-[#3a342c] bg-[#141311] px-3 text-base text-[#f4efe6] placeholder:text-[#6f675c] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#ff4d1c]"
          />
        </label>
        <div className="flex flex-wrap gap-1.5">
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
          <p className="mb-1.5 text-[12px] text-[#cfc6b8]">フォント</p>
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
        <div className="grid grid-cols-2 gap-3">
          {field("legendX", "左右オフセット", "mm")}
          {field("legendY", "前後オフセット", "mm")}
        </div>
        <p className="text-[12px] leading-relaxed text-[#8d8274]">
          文字は天面の曲面に沿って彫られます。正のYは奥側です。
        </p>
      </Section>

      <Section index="04" title="その他">
        <div>
          <p className="mb-1.5 text-[12px] text-[#cfc6b8]">メッシュ品質</p>
          <div className="flex flex-wrap gap-1.5">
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
          <p className="mt-1.5 text-[12px] leading-relaxed text-[#8d8274]">
            角とディッシュを弦の誤差で分割します。速い 0.05mm、標準 0.02mm、精細 0.01mm。プレビューとSTLは同じメッシュです。
          </p>
        </div>
        <div>
          <p className="mb-1.5 text-[12px] text-[#cfc6b8]">ホーミング</p>
          <div className="flex flex-wrap gap-1.5">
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
          <p className="mb-1.5 text-[12px] text-[#cfc6b8]">プレビュー色</p>
          <div className="flex flex-wrap gap-2">
            {PREVIEW_COLORS.map((swatch) => (
              <button
                key={swatch.id}
                type="button"
                aria-label={swatch.label}
                aria-pressed={params.previewColor === swatch.value}
                title={swatch.label}
                onClick={() => onChange({ ...params, previewColor: swatch.value })}
                className={`size-8 rounded-full border ${
                  params.previewColor === swatch.value
                    ? "border-[#ff4d1c] ring-2 ring-[#ff4d1c]/40"
                    : "border-white/20"
                }`}
                style={{ background: swatch.value }}
              />
            ))}
          </div>
        </div>
        <div className="rounded-xl bg-[#241f1a] px-3 py-3 text-[12px] leading-relaxed text-[#cfc6b8]">
          Bambu Lab A1 mini（0.4mmノズル）向けの初期クリアランスは 0.15mm
          です。きつければ増やし、ゆるければ減らしてください。STLはスカート底面が下です。そのままベッドに置き、ステムは天面から内部にぶら下がります。ディッシュが深いときは天面側のオーバーハングに注意してください。
        </div>
      </Section>
    </div>
  );
}
