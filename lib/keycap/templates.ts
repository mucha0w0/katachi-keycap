import {
  applyProfile,
  applyStem,
  applyUnit,
  defaultParams,
  PREVIEW_COLORS,
  sanitize,
  type KeycapParams,
} from "./params";

export interface KeycapTemplate {
  id: string;
  label: string;
  group: string;
  blurb: string;
  params: KeycapParams;
}

const ivory = PREVIEW_COLORS[0].value;
const black = PREVIEW_COLORS[2].value;
const red = PREVIEW_COLORS[4].value;
const navy = PREVIEW_COLORS[5].value;

function shape(patch: Partial<KeycapParams>): KeycapParams {
  return sanitize({ ...defaultParams(), ...patch });
}

export const KEYCAP_TEMPLATES: KeycapTemplate[] = [
  {
    id: "cherry-1u-mx",
    label: "Cherry 1U MX",
    group: "1U",
    blurb: "標準的な彫刻 1U。MX 十字、クリアランス 0.15mm。",
    params: defaultParams(),
  },
  {
    id: "oem-1u-mx",
    label: "OEM 1U MX",
    group: "1U",
    blurb: "Cherry より高く、前面への傾斜が強い 1U。",
    params: applyProfile(defaultParams(), "oem"),
  },
  {
    id: "dsa-1u-mx",
    label: "DSA 1U MX",
    group: "1U",
    blurb: "低い均一球面。列による高さの差はありません。",
    params: applyProfile(defaultParams(), "dsa"),
  },
  {
    id: "xda-1u-mx",
    label: "XDA 1U MX",
    group: "1U",
    blurb: "天面が広く、浅い球面の 1U。",
    params: applyProfile(defaultParams(), "xda"),
  },
  {
    id: "sa-1u-r3",
    label: "SA 1U R3",
    group: "1U",
    blurb: "ホーム列向けの SA。背が高く、球面が深いです。",
    params: applyProfile(defaultParams(), "sa"),
  },
  {
    id: "sa-1u-r1",
    label: "SA 1U R1",
    group: "1U",
    blurb: "数字列向けの SA。R3 より高く、傾斜も強めです。",
    params: shape({
      ...applyProfile(defaultParams(), "sa"),
      height: 15.6,
      topTilt: 16,
      dishDepth: 1.55,
      topSurfaceOffset: 0.3,
    }),
  },
  {
    id: "cherry-2u-mx",
    label: "Cherry 2U MX",
    group: "ロング",
    blurb: "2U。スタビライザー軸は間隔 23.8mm。",
    params: applyUnit(defaultParams(), 2),
  },
  {
    id: "cherry-2-25u-mx",
    label: "Cherry 2.25U MX",
    group: "ロング",
    blurb: "左 Shift などで使う 2.25U。スタブ間隔は 23.8mm。",
    params: applyUnit(defaultParams(), 2.25),
  },
  {
    id: "cherry-6-25u-space",
    label: "Cherry 6.25U スペース",
    group: "ロング",
    blurb: "標準スペースバー。スタビライザー間隔は 100mm。",
    params: applyUnit(defaultParams(), 6.25),
  },
  {
    id: "flange-1u-low",
    label: "段付き 1U ロープロ",
    group: "ロープロファイル",
    blurb: "薄いフランジの上に、一回り小さいロープロファイルの天面。MX 十字。",
    params: shape({
      ...applyStem(defaultParams(), "mx"),
      shellStyle: "flanged",
      height: 7,
      topTilt: 3,
      dishType: "cylindrical",
      dishDepth: 0.65,
      bottomWidth: 18,
      bottomDepth: 18,
      topWidth: 12.6,
      topDepth: 13.4,
      topCornerRadius: 1.35,
      bottomCornerRadius: 1.05,
      flangeHeight: 1.35,
      flangeOverhangX: 1.85,
      flangeOverhangY: 1.7,
      flangeCornerRadius: 1.6,
      wallThickness: 1.15,
      stemLength: 3.4,
      meshQuality: "fine",
      previewColor: black,
    }),
  },
  {
    id: "choc-1u",
    label: "Choc 1U ロープロ",
    group: "ロープロファイル",
    blurb: "背の低い 1U に Kailh Choc v1 の十字を付けたもの。",
    params: applyStem(
      shape({
        height: 6.3,
        topTilt: 2,
        dishType: "cylindrical",
        dishDepth: 0.55,
        topWidth: 15.4,
        topDepth: 15.2,
        topCornerRadius: 1.6,
        bottomCornerRadius: 0.6,
        wallThickness: 1.05,
        previewColor: ivory,
      }),
      "choc",
    ),
  },
  {
    id: "homing-fj",
    label: "ホーミング F/J",
    group: "刻印",
    blurb: "F/J 用。天面手前にバー、ラテン文字 F。J も同じ型です。",
    params: shape({
      ...defaultParams(),
      homing: "bar",
      legend: "F",
      fontId: "lato",
      textSize: 5,
      legendY: 1.1,
    }),
  },
  {
    id: "artisan-a",
    label: "アーティザン「あ」",
    group: "刻印",
    blurb: "さわらびゴシックの「あ」を、やや深めに彫った例。",
    params: shape({
      ...defaultParams(),
      legend: "あ",
      fontId: "sawarabi",
      textSize: 5.6,
      engraveDepth: 0.45,
      legendY: 0.2,
      previewColor: red,
    }),
  },
  {
    id: "esc",
    label: "Esc キー",
    group: "刻印",
    blurb: "1U Cherry に Lato の Esc。",
    params: shape({
      ...defaultParams(),
      legend: "Esc",
      fontId: "lato",
      textSize: 3.4,
      engraveDepth: 0.4,
      previewColor: navy,
    }),
  },
];

const TEMPLATE_INDEX = new Map(KEYCAP_TEMPLATES.map((template) => [template.id, template]));

export function templateById(id: string | null | undefined): KeycapTemplate | undefined {
  if (!id) return undefined;
  return TEMPLATE_INDEX.get(id);
}

const TEMPLATE_IGNORED = new Set<keyof KeycapParams>(["previewColor", "meshQuality"]);

export function paramsMatch(a: KeycapParams, b: KeycapParams): boolean {
  return (Object.keys(a) as (keyof KeycapParams)[]).every(
    (key) => TEMPLATE_IGNORED.has(key) || a[key] === b[key],
  );
}

export function matchingTemplate(params: KeycapParams): KeycapTemplate | undefined {
  return KEYCAP_TEMPLATES.find((template) => paramsMatch(params, template.params));
}

export function customTemplateLabel(base: KeycapTemplate): string {
  return `カスタム（${base.label}ベース）`;
}

export const TEMPLATE_GROUPS = [...new Set(KEYCAP_TEMPLATES.map((template) => template.group))];
