/**
 * 문서 전역 공유 자원 — HWP 문서의 "DocInfo" 쪽 절반.
 *
 * HWP는 서식을 텍스트에 직접 붙이지 않는다. 텍스트는 *글자 모양 id*를
 * 가리키고 문단은 *문단 모양 id*를 가리키며, 그 모양들은 평평한 문서 전역
 * 표에 산다. 이 모듈이 그 표를 모델링한다. HWPX에서는 같은 구조가
 * `Contents/header.xml` 안의 `<hh:charPr>`, `<hh:paraPr>` 등으로 나타난다.
 */

import { rgb, type Rgb } from "./color.js";
import type { HalfHwpUnit, HwpUnit } from "./units.js";

/**
 * HWP는 글꼴을 문자 체계별로 해석한다. 글자 모양의 모든 언어별 배열이 이
 * 열거형으로, 이 순서대로 인덱싱된다.
 */
export enum Lang {
  Hangul = 0,
  Latin = 1,
  Hanja = 2,
  Japanese = 3,
  Other = 4,
  Symbol = 5,
  User = 6,
}

export const LANG_COUNT = 7;
export const LANG_NAMES = [
  "hangul",
  "latin",
  "hanja",
  "japanese",
  "other",
  "symbol",
  "user",
] as const;
export type LangName = (typeof LANG_NAMES)[number];
``;
/** {@link Lang}마다 항목 하나씩, 7개짜리 튜플. */
export type PerLang<T> = [T, T, T, T, T, T, T];

export const perLang = <T>(value: T): PerLang<T> => [
  value,
  value,
  value,
  value,
  value,
  value,
  value,
];

// ---------------------------------------------------------------------------
// 글꼴
// ---------------------------------------------------------------------------

export enum FontFamilyKind {
  Unknown = 0,
  Ttf = 1,
  Hft = 2,
}

/** HWPTAG_FACE_NAME이 담는 Panose-1 방식 분류. */
export interface TypeInfo {
  fontFamily: number;
  serifStyle: number;
  weight: number;
  proportion: number;
  contrast: number;
  strokeVariation: number;
  armStyle: number;
  letterform: number;
  midline: number;
  xHeight: number;
}

export interface FontFace {
  /** 저장된 그대로의 글꼴 이름. 예: `함초롬바탕`, `맑은 고딕`. */
  name: string;
  /** 글꼴 종류 힌트. 현대 문서 대부분은 `Ttf`다. */
  kind?: FontFamilyKind;
  /** {@link name}을 쓸 수 없을 때 쓰는 글꼴. */
  substituteFont?: { name: string; kind: FontFamilyKind };
  /** 한글이 시각적 대체 글꼴을 고를 때 쓰는 Panose 계열 메트릭. */
  typeInfo?: TypeInfo;
  /** "기본 글꼴" 메커니즘을 위한 기본 글꼴 이름. */
  baseFont?: string;
  /**
   * 속성에서 모델이 해석하지 않는 비트(bit 0~4). 쓸 때 OR로 합친다. bit 5~7은 뒤따르는
   * 필드가 있는지를 뜻하므로 여기 두지 않고 필드 유무로 정한다.
   */
  unknownBits?: number;
  /** 알려진 필드 뒤의 바이트. 쓸 때 끝에 그대로 붙인다. */
  trailing?: Uint8Array;
}

// ---------------------------------------------------------------------------
// 테두리 / 채우기
// ---------------------------------------------------------------------------

/**
 * 선 종류의 저장값. 실선 이후 값은 HWP 명세 표 25보다 1 크다.
 * 명세에서 '선 없음 = 0'이 누락된 데 따른 차이로 추정한다.
 * 실제 macOS 한글에서 0~13을 확인했다. 14~17의 3D 계열은 같은 차이를 적용한
 * 값이며, 해당 환경에서는 표시되지 않아 시각적으로 검증하지 못했다.
 */
export enum LineStyle {
  None = 0,
  Solid = 1,
  Dashed = 2,
  Dotted = 3,
  DashDot = 4,
  DashDotDot = 5,
  LongDash = 6,
  Circle = 7,
  DoubleSlim = 8,
  SlimThick = 9,
  ThickSlim = 10,
  SlimThickSlim = 11,
  /** 물결. */
  Wave = 12,
  /** 물결 2중선. */
  DoubleWave = 13,
  /** 두꺼운 3D. */
  Thick3D = 14,
  /** 두꺼운 3D (광원 반대). */
  ThickReverse3D = 15,
  /** 3D 단선. */
  ThreeD = 16,
  /** 3D 단선 (광원 반대). */
  Reverse3D = 17,
}

/** HWP가 지원하는 테두리 굵기. 밀리미터 단위이고 열거형 인덱스로 표현한다. */
export enum LineWidth {
  W0_1mm = 0,
  W0_12mm = 1,
  W0_15mm = 2,
  W0_2mm = 3,
  W0_25mm = 4,
  W0_3mm = 5,
  W0_4mm = 6,
  W0_5mm = 7,
  W0_6mm = 8,
  W0_7mm = 9,
  W1_0mm = 10,
  W1_5mm = 11,
  W2_0mm = 12,
  W3_0mm = 13,
  W4_0mm = 14,
  W5_0mm = 15,
}

export interface BorderLine {
  style: LineStyle;
  width: LineWidth;
  color: Rgb;
}

export const NO_BORDER: BorderLine = {
  style: LineStyle.None,
  width: LineWidth.W0_1mm,
  color: rgb(0, 0, 0),
};

/**
 * 명세 표 29는 1부터 매기지만 실제 값은 0부터다. 한글 파일의 값을 0~6으로 바꿔
 * 렌더링해 확인했다(6은 무늬 없음). 없음은 -1로 저장된다.
 */
export enum HatchStyle {
  None = -1,
  Horizontal = 0,
  Vertical = 1,
  BackSlash = 2,
  Slash = 3,
  Cross = 4,
  CrossDiagonal = 5,
}

export interface ColorFill {
  background: Rgb;
  /**
   * 배경 위에 그려지는 해치 무늬. 무늬가 없으면 style이 {@link HatchStyle.None}이다.
   * 그때도 한글은 무늬 색을 파일에 기록하고 나중에 무늬를 고르면 다시 쓰므로
   * color를 버리지 않는다.
   */
  pattern: { style: HatchStyle; color: Rgb };
  /**
   * 투명도 0~255. 0은 불투명, 255는 완전히 투명하다(보통의 alpha와 방향이 반대다). 채우기 정보 끝에
   * 켜진 종류마다 붙는 1바이트로, 블록과 같은 순서(단색, 그러데이션, 그림)로 각 종류에 적용된다.
   * 한글 2024 그리기 개체 "채우기" 탭의 투명도 칸이고 % × 255로 저장한다(30% → 77, 200 → 78%).
   * 화면에 적용되는 곳은 그리기 개체 채우기뿐이다. 셀·문단·쪽·글자 배경 대화상자에는 이 칸이 없고,
   * 값이 있어도 그리지 않지만 다시 저장할 때 보존한다(정정 92, E41, `experiments/fill-alpha`). HWPX의 `alpha`다. 없으면 0으로 쓴다.
   */
  transparency?: number;
}

export enum GradientKind {
  /** 줄무늬형 */
  Linear = 1,
  /** 원형 */
  Radial = 2,
  /** 원뿔형 */
  Conical = 3,
  /** 사각형 */
  Square = 4,
}

export interface GradientFill {
  type: GradientKind;
  /** 도 단위, 0-359. */
  angle: number;
  /** 중심. 각 축에서 0-100. */
  centerX: number;
  centerY: number;
  /** 번짐/단계 수, 0-100. */
  step: number;
  colors: Rgb[];
  /** 각 색 정지점의 위치, 0-100. 균등 분포면 생략한다. */
  stops?: number[];
  /** 번짐 정도의 중심, 0-100. HWP의 추가 채우기 속성에 담긴다. */
  stepCenter?: number;
  /** {@link ColorFill.transparency} 참조. */
  transparency?: number;
}

export enum ImageFillMode {
  /** 0 바둑판식으로-모두 */
  Tile = 0,
  /** 1 바둑판식으로-가로/위 */
  TileHorizontalTop = 1,
  /** 2 바둑판식으로-가로/아래 */
  TileHorizontalBottom = 2,
  /** 3 바둑판식으로-세로/왼쪽 */
  TileVerticalLeft = 3,
  /** 4 바둑판식으로-세로/오른쪽 */
  TileVerticalRight = 4,
  /** 5 크기에 맞추어 */
  Total = 5,
  /** 6 가운데로 */
  Center = 6,
  /** 7 가운데 위로 */
  CenterTop = 7,
  /** 8 가운데 아래로 */
  CenterBottom = 8,
  /** 9 왼쪽 가운데로 */
  LeftCenter = 9,
  /** 10 왼쪽 위로 */
  LeftTop = 10,
  /** 11 왼쪽 아래로 */
  LeftBottom = 11,
  /** 12 오른쪽 가운데로 */
  RightCenter = 12,
  /** 13 오른쪽 위로 */
  RightTop = 13,
  /** 14 오른쪽 아래로 */
  RightBottom = 14,
  /** 15 NONE(한컴오피스 한글에서는 "원래크기에 비례하여"라고 표기됨) */
  None = 15,
}

export enum ImageEffect {
  /** 효과 없음 */
  RealPicture = 0,
  /** 회색조 */
  GrayScale = 1,
  /** 흑백 */
  BlackWhite = 2,
  /** 미확인 (macos용 한컴오피스 한글 내 드롭다운에서 확인되지 않음) */
  Pattern8x8 = 3,
}

export interface ImageFill {
  mode: ImageFillMode;
  effect?: ImageEffect;
  /** {@link HwpDocument.binData}의 인덱스. 파일의 BinItem ID는 1부터라 1을 뺀 값이다. */
  binDataId: number;
  brightness?: number;
  contrast?: number;
  /** {@link ColorFill.transparency} 참조. */
  transparency?: number;
}

/**
 * 채우기 정보(표 28). 종류 값은 비트 플래그(단색 1, 그림 2, 그러데이션 4)이고, 있는 블록으로
 * 정한다. 블록은 단색, 그러데이션, 그림 순으로 저장된다.
 *
 * Windows용 한글 2024의 셀 배경·그리기 개체 채우기 대화상자는 색 채우기 없음·색·그러데이션 중
 * 하나와 그림(체크박스)을 함께 고를 수 있어 단색 + 그림, 그러데이션 + 그림을 저장한다. 대화상자로
 * 만들 수 없는 단색 + 그러데이션도 열고 다시 저장할 때 그대로 둔다(정정 92, E40,
 * `experiments/fill-multi-kind-priority/windows-2024`). 그릴 때는 그림 > 그러데이션 > 단색 순으로
 * 하나가 보였다(macOS 한글). macOS 한글 대화상자는 셋 중 하나만 고른다.
 */
export interface Fill {
  /** bit 0. */
  color?: ColorFill;
  /** bit 2. */
  gradient?: GradientFill;
  /** bit 1. */
  image?: ImageFill;
  /**
   * 추가 채우기 속성에서 모델이 해석하지 않은 바이트. 그러데이션이면 번짐 중심 1바이트 뒤, 아니면
   * 전부다. 한글은 쓰지 않는다. 그대로 붙인다.
   */
  extraProperties?: Uint8Array;
}

/** 채우기 없음. 종류 0과 추가 속성 길이 0만 쓴다. */
export const NO_FILL: Readonly<Fill> = Object.freeze({});

/**
 * 테두리와 채우기의 쌍. 셀, 문단, 쪽, 도형이 전부 인덱스로 이것을 참조한다.
 */
export interface BorderFill {
  left: BorderLine;
  right: BorderLine;
  top: BorderLine;
  bottom: BorderLine;
  /**
   * 대각선의 선 종류·굵기·색. 명세 표 27은 종류를 Slash/BackSlash/CrookedSlash로
   * 적지만, 실제 값은 네 방향과 같은 LineStyle이다(빈 문서 1=실선, 점선으로 바꾸면 3).
   * 방향과 꺾임은 slashShape/backSlashShape 등 속성 비트가 정한다.
   */
  diagonal?: BorderLine;
  fill?: Fill;
  /** 3D 테두리 효과. */
  threeD?: boolean;
  shadow?: boolean;
  /**
   * Slash 대각선 모양 (HWP 표 24, bit 2~4).
   * 시계 방향으로 각각의 대각선 유무를 나타낸다.
   * - 0b000 (0): 없음.
   * - 0b010 (2): slash.
   * - 0b011 (3): 왼쪽 위 → 아래쪽 변.
   * - 0b110 (6): 왼쪽 위 → 오른쪽 변.
   * - 0b111 (7): 왼쪽 위 → 아래쪽 변 및 오른쪽 변.
   */
  slashShape?: number;
  /**
   * BackSlash 대각선 모양 (HWP 표 24, bit 5~7).
   * 반시계 방향으로 각각의 대각선 유무를 나타낸다.
   * - 0b000 (0): 없음.
   * - 0b010 (2): back slash.
   * - 0b011 (3): 오른쪽 위 → 아래쪽 변.
   * - 0b110 (6): 오른쪽 위 → 왼쪽 변.
   * - 0b111 (7): 오른쪽 위 → 아래쪽 변 및 왼쪽 변.
   */
  backSlashShape?: number;
  /** Slash 꺾은선 유무 (bit 8). macOS 한글의 통제 실험에서 확인했다. */
  slashCrooked?: boolean;
  /** BackSlash 꺾은선 유무 (bit 9). macOS 한글의 통제 실험에서 확인했다. */
  backSlashCrooked?: boolean;
  /**
   * 명세 표 24에서 BackSlash 꺾은선으로 정의한 bit 10.
   * 실제 역할은 미확인이다. 실측한 bit 9와 합치지 않고 별도로 읽고 쓴다.
   */
  backSlashCrookedSpec?: boolean;
  /** Slash 모양 180도 회전 여부 (bit 11). */
  slashRotated?: boolean;
  /** BackSlash 모양 180도 회전 여부 (bit 12). */
  backSlashRotated?: boolean;
  /** 중심선 유무 (HWP bit 13). */
  centerLine?: boolean;
  /** 자동으로 나뉜 표의 경계선 설정. HWPX 속성이며 HWP bit 4와 무관하다. */
  breakCellSeparateLine?: boolean;
}

// ---------------------------------------------------------------------------
// 글자 모양
// ---------------------------------------------------------------------------

export enum UnderlineKind {
  None = 0,
  Bottom = 1,
  Center = 2, // 명세 상 존재하지 않으나, 실제로 이 값을 넣으면 가운데에 줄이 생김. 한컴오피스 한글에서 이 옵션 적용하는 경로 존재하지 않음.
  Top = 3,
}

export enum OutlineKind {
  None = 0,
  Solid = 1,
  Dotted = 2,
  Thick = 3,
  Dashed = 4,
  DashDot = 5,
  DashDotDot = 6,
}

export enum ShadowKind {
  None = 0,
  Drop = 1,
  Continuous = 2,
}

export enum EmphasisMark {
  None = 0,
  DotAbove = 1,
  RingAbove = 2,
  /** 모양은 ˇ. HWPX 이름은 `TILDE`다. */
  Caron = 3,
  /** 모양은 ˜. HWPX 이름은 `CARON`이다. */
  Tilde = 4,
  Side = 5,
  Colon = 6,
  GraveAccent = 7,
  AcuteAccent = 8,
  Circumflex = 9,
  Macron = 10,
  HookAbove = 11,
  DotBelow = 12,
}

/**
 * 글자 서식. 텍스트 run이 {@link HwpDocument.charShapes}의 인덱스로 이것을
 * 참조한다.
 */
export interface CharShape {
  /** 언어별 글꼴 인덱스. `fontIds[언어]`는 {@link HwpDocument.fonts}`[언어]`를 가리킨다. */
  fontIds: PerLang<number>;
  /** 장평, 퍼센트 (50-200). */
  ratios: PerLang<number>;
  /** 자간, 퍼센트 (-50..50). */
  spacings: PerLang<number>;
  /** 상대 크기, 퍼센트 (10-250). */
  relSizes: PerLang<number>;
  /** 기준선 오프셋, 퍼센트 (-100..100). */
  offsets: PerLang<number>;

  /** HWPUNIT 기준 크기. 11pt 글꼴이면 `pt(11)`을 쓴다. 파싱 결과는 pt * 1000 */
  height: HwpUnit;

  bold?: boolean;
  italic?: boolean;
  /** `kind`가 `None`이어도 파일의 선 모양과 색을 담는다. */
  underline: { kind: UnderlineKind; style: LineStyle; color: Rgb };
  /** 꺼져 있어도 파일의 선 모양과 색을 담는다. */
  strikeout: { enabled: boolean; style: LineStyle; color: Rgb };
  outline: OutlineKind;
  /** `kind`가 `None`이어도 파일의 색과 간격을 담는다. */
  shadow: { kind: ShadowKind; color: Rgb; offsetX: number; offsetY: number };
  emboss?: boolean;
  engrave?: boolean;
  superscript?: boolean;
  subscript?: boolean;
  emphasis: EmphasisMark;
  /** 한글과 라틴 문자 사이의 공백 압축을 적용한다. */
  useFontSpace?: boolean;
  useKerning?: boolean;

  textColor: Rgb;
  shadeColor: Rgb;
  /** 테두리를 두른 글자를 위한 {@link HwpDocument.borderFills} 인덱스. */
  borderFillId?: number;
}

// ---------------------------------------------------------------------------
// 문단 모양
// ---------------------------------------------------------------------------

export enum Align {
  Justify = 0,
  Left = 1,
  Right = 2,
  Center = 3,
  Distribute = 4,
  Division = 5,
}

export enum VerticalAlign {
  Baseline = 0,
  Top = 1,
  Center = 2,
  Bottom = 3,
}

export enum LineSpacingKind {
  /** 줄의 자연 높이에 대한 퍼센트 (HWP 기본값. 보통 160). */
  Percent = 0,
  /** 고정 높이. */
  Fixed = 1,
  /** 자연 높이에 고정값을 더한 것. */
  BetweenLines = 2,
  /** 최소 높이. 5.0.2.5 미만용 옛 칸에는 없어서 한글은 옛 칸에 Percent 100을 쓴다(정오표 E20). */
  AtLeast = 3,
}

export enum LineBreakLatin {
  Word = 0,
  Hyphen = 1,
  Char = 2,
}

export enum LineBreakHangul {
  Word = 0,
  Char = 1,
}

export enum HeadingKind {
  None = 0,
  Outline = 1,
  Number = 2,
  Bullet = 3,
}

export interface ParagraphBorder {
  /** {@link HwpDocument.borderFills}의 인덱스. 없으면 참조하지 않는다. */
  borderFillId?: number;
  offsetLeft: HwpUnit;
  offsetRight: HwpUnit;
  offsetTop: HwpUnit;
  offsetBottom: HwpUnit;
  /** 연속된 문단들의 테두리를 하나의 상자로 그린다. */
  connect?: boolean;
  /** 그릴 때 문단 여백을 무시한다. */
  ignoreMargin?: boolean;
}

export interface ParaShape {
  align: Align;
  /** 왼쪽 여백. HWPUNIT이 아니라 그 절반 단위다. */
  marginLeft: HalfHwpUnit;
  marginRight: HalfHwpUnit;
  /** 첫 줄 들여쓰기. 음수면 내어쓰기가 된다. */
  indent: HalfHwpUnit;
  /** 문단 간격 위. */
  marginTop: HalfHwpUnit;
  marginBottom: HalfHwpUnit;
  /** 줄 간격. 값은 Percent면 %, 나머지는 {@link HalfHwpUnit}이다(정오표 E20). */
  lineSpacing: { kind: LineSpacingKind; value: number };

  lineBreakLatin?: LineBreakLatin;
  lineBreakHangul?: LineBreakHangul;

  /** {@link HwpDocument.tabDefs}의 인덱스. */
  tabDefId?: number;
  headingKind?: HeadingKind;
  /** {@link headingKind}에 따라 {@link HwpDocument.numberings} 또는 {@link HwpDocument.bullets}의 인덱스. */
  headingId?: number;
  /** 0부터 센 문단 수준. 한글은 0~9(1~10수준)를 쓴다. */
  headingLevel?: number;

  border?: ParagraphBorder;

  /** 이 문단을 다음 문단과 같은 쪽에 유지한다. */
  keepWithNext?: boolean;
  /** 이 문단을 쪽 경계로 절대 나누지 않는다. */
  keepLines?: boolean;
  /** 이 문단 앞에서 쪽 나눔을 강제한다. */
  pageBreakBefore?: boolean;
  /** 외톨이줄 보호 */
  widowOrphan?: boolean;
  /** 텍스트를 문서 격자에 맞춘다. */
  snapToGrid?: boolean;
  /**
   * 공백 최소값(%). 한글 대화상자 값 25~100이다. 없으면 100.
   * 파일에는 100에서 뺀 값으로 저장된다(정오표 E21).
   */
  condense?: number;
  verticalAlign?: VerticalAlign;
  /** 계산된 줄 높이 대신 글꼴 자체의 줄 높이를 쓴다. */
  fontLineHeight?: boolean;
  /** 한글과 라틴 문자 / 숫자 사이의 자동 자간 조절을 끈다. */
  autoSpaceLatin?: boolean;
  autoSpaceNumber?: boolean;
  /** 한 줄로 입력. 파일의 속성 2 bit 0~1이 1이면 켬, 0이면 끔이다(정오표 정정 46). */
  singleLine?: boolean;

  /**
   * 원본 레코드 형식. 46은 5.0.2.5의 46B(속성 3과 새 줄 간격 없음, 줄 간격 종류는
   * 속성 1 bit 0-1), 54는 5.0.4~5.0.5의 54B다. 둘 다 문단 수준을 7수준까지만 담는다.
   * 없으면 한글 5.1 형식(54B + 문단 수준 4B)으로 쓴다.
   */
  recordLayout?: 46 | 54;
  /** 속성 1·2·3에서 모델이 해석하지 않는 비트. 쓸 때 OR로 합친다. */
  unknownBits1?: number;
  unknownBits2?: number;
  unknownBits3?: number;
  /**
   * 알려진 필드 뒤의 바이트. 쓸 때 끝에 그대로 붙인다. 실물에서는 본 적 없다.
   */
  trailing?: Uint8Array;
}

// ---------------------------------------------------------------------------
// 탭
// ---------------------------------------------------------------------------

export enum TabKind {
  Left = 0,
  Right = 1,
  Center = 2,
  Decimal = 3,
}

export interface TabStop {
  position: HwpUnit;
  kind: TabKind;
  fillStyle: LineStyle;
}

export interface TabDef {
  /** bit 0: 문단 왼쪽 끝 자동 탭(내어쓰기용 자동 탭) 유무 */
  autoTabLeft?: boolean;
  /** bit 1: 문단 오른쪽 끝 자동 탭 유무 */
  autoTabRight?: boolean;
  stops: TabStop[];
}

// ---------------------------------------------------------------------------
// 번호 매기기 / 글머리표
// ---------------------------------------------------------------------------

export enum NumberFormat {
  /** 0: 1, 2, 3 */
  Digit = 0,
  /** 1: 동그라미 쳐진 1, 2, 3 */
  CircledDigit = 1,
  /** 2. I, II, III */
  RomanUpper = 2,
  /** 3: i, ii, iii */
  RomanLower = 3,
  /** 4. A, B, C */
  LatinUpper = 4,
  /** 5. a, b, c */
  LatinLower = 5,
  /** 6. 동그라미 쳐진 A, B, C */
  CircledLatinUpper = 6,
  /** 7. 동그라미 쳐진 a, b, c */
  CircledLatinLower = 7,
  /** 8: 가, 나, 다 */
  HangulSyllable = 8,
  /** 9: 동그라미 쳐진 가, 나, 다 */
  CircledHangulSyllable = 9,
  /** 10: ㄱ, ㄴ, ㄷ */
  HangulJamo = 10,
  /** 11: 동그라미 쳐진 ㄱ, ㄴ, ㄷ */
  CircledHangulJamo = 11,
  /** 12: 일, 이, 삼 */
  HangulPhonetic = 12,
  /** 13: 一, 二, 三 */
  Ideograph = 13,
  /** 14: 동그라미 쳐진 一, 二, 三 */
  CircledIdeograph = 14,
  /** 15: 갑, 을, 병 */
  HeavenlyStemHangul = 15,
  /** 16: 甲, 乙, 丙 */
  HeavenlyStemHanja = 16,
  /** 0x80: *, †, ‡, § 네 문자를 차례로 반복. 8비트 필드(각주/미주 모양 등)에만 들어간다. */
  Symbol = 0x80,
  /** 0x81: 사용자 지정 문자 하나를 반복. 8비트 필드(각주/미주 모양 등)에만 들어간다. */
  UserChar = 0x81,
}

/**
 * 문단 번호(표 40·41)에 쓸 수 있는 번호 모양. 문단 머리 정보 속성의 bit 5~9(5비트)에 저장하므로
 * 0x80·0x81은 들어가지 않는다. 파일에서 읽은 17~31은 원본 비트 보존을 위해 그대로 둔다.
 */
export type ParagraphNumberFormat = Exclude<
  NumberFormat,
  NumberFormat.Symbol | NumberFormat.UserChar
>;

/** 번호 정의의 개요 수준 하나. */
/** 문단 머리의 정렬(표 40). 값의 뜻이 문단 모양의 {@link Align}과 다르다. */
export enum HeadAlign {
  Left = 0,
  Center = 1,
  Right = 2,
}

export interface NumberingLevel {
  /** 예: `^1.` — `^1`..`^7`이 해당 수준의 카운터를 끼워 넣는다. */
  format: string;
  /**
   * 번호 모양(속성 bit 5~9). 한글이 고르는 값은 0~16이다. 0x80·0x81은 5비트에 들어가지 않아
   * 타입에서 뺐고, 쓸 때 0~31 밖의 값은 오류로 막는다.
   */
  numberFormat: ParagraphNumberFormat;
  align: HeadAlign;
  /** 너비 보정값(명세 표 39). HWPUNIT이다. */
  widthAdjust: number;
  /** 본문과의 거리(명세 표 39) */
  distance: number;
  /** 자동 내어 쓰기(명세 표 40 bit 3). */
  autoIndent?: boolean;
  /**
   * {@link distance}의 종류(명세 표 40 bit 4). false면 글자 크기에 대한 상대 비율(%),
   * true면 HWPUNIT 값이다. 한글 UI의 "본문과의 간격"에서 길이 단위를 고르면 true가 된다.
   * 고른 단위(mm, pt 등)는 파일에 저장되지 않는다.
   */
  distanceIsValue?: boolean;
  /** 번호 너비를 실제 인스턴스 문자열의 너비에 따른다(명세 표 40 bit 2). 한글 UI의 "번호 너비를 자릿수에 맞춤". */
  useInstanceWidth?: boolean;
  /** 수준별 시작번호(명세 표 38, 5.0.2.5 이상). 없으면 1. */
  startNumber?: number;
  charShapeId?: number;
}

export interface Numbering {
  /** 1~10수준. 8~10수준은 5.1.0.0 이상의 확장 수준이다. 비어 있는 수준은 쓸 때 기본값을 채운다. */
  levels: NumberingLevel[];
  /**
   * 레코드에 하나 있는 시작 번호 UINT16(명세 표 38). 한글은 1수준 번호를 표시할 때 이 값이
   * 아니라 `levels[0].startNumber`를 쓴다. 뜻은 미확인이며 왕복 보존용이다.
   */
  startNumber?: number;
}

export interface Bullet {
  /** 글머리표 문자 자체. 예: `•`. */
  char: string;
  /** {@link char} 대신 이미지를 쓴다. */
  image?: {
    binDataId: number;
    brightness?: number;
    contrast?: number;
    effect?: ImageEffect;
  };
  checkedChar?: string;
  level: NumberingLevel;
}

// ---------------------------------------------------------------------------
// 스타일
// ---------------------------------------------------------------------------

export enum StyleKind {
  Paragraph = 0,
  Char = 1,
}

export interface Style {
  name: string;
  englishName: string;
  kind: StyleKind;
  /** {@link HwpDocument.paraShapes}의 인덱스. */
  paraShapeId: number;
  /** {@link HwpDocument.charShapes}의 인덱스. */
  charShapeId: number;
  /** 끝에서 엔터를 눌러 만들어지는 문단에 적용되는 스타일. */
  nextStyleId: number;
  /** LCID. 예: ko-KR은 1042. */
  langId?: number;
  /**
   * 속성에서 모델이 해석하지 않는 비트. 쓸 때 OR로 합친다. 스타일 종류 칸(bit 0~2)이 0·1이
   * 아니면 그 값도 여기 있고, 그 칸을 그대로 쓴다(kind는 Paragraph).
   */
  unknownBits?: number;
  /**
   * 글자 모양 아이디 뒤의 바이트(정오표 정정 49). 실물은 모두 0 두 바이트였다. 쓸 때 끝에 그대로
   * 붙이고, 없으면 한글처럼 0 두 바이트를 쓴다.
   */
  trailing?: Uint8Array;
}

// ---------------------------------------------------------------------------
// 바이너리 데이터 (이미지, OLE, 임베드 글꼴)
// ---------------------------------------------------------------------------

/**
 * BIN_DATA 속성 bit 0~3(표 17). 명세대로 0이 LINK, 1이 EMBEDDING이다. 한글 2024가 넣은 그림은 속성
 * `0x0021`(EMBEDDING, 압축 안 함)이다(`experiments/shape-picture/default.hwp`).
 */
export enum BinDataType {
  /** 외부 경로로 참조한다. */
  Link = 0,
  /** 파일 안 `BinData/` 아래에 저장된다. */
  Embedding = 1,
  /** 파일 안에 OLE 저장소로 저장된다. 스트림 내용은 Compound File이다. 한글 2024가 넣은 OLE는 속성 `0x0002`다. */
  Storage = 2,
}

export enum BinDataCompression {
  Default = 0,
  Compressed = 1,
  Uncompressed = 2,
}

export interface BinDataItem {
  type: BinDataType;
  /**
   * 점을 뺀 파일 확장자. 예: `png`, `jpg`. {@link BinDataType.Embedding}일 때 존재한다. 명세에 없지만 한글은
   * {@link BinDataType.Storage}(OLE)에도 `OLE`를 쓴다(정정 122). STORAGE 레코드에 없으면 없다.
   */
  extension?: string;
  /** {@link BinDataType.Embedding}과 {@link BinDataType.Storage}일 때 존재한다. */
  data?: Uint8Array;
  /** {@link BinDataType.Link}일 때 존재한다. */
  absolutePath?: string;
  relativePath?: string;
  /** 페이로드가 컨테이너 안에서 deflate 압축돼 있으면 true. */
  compressed?: boolean;
  /** HWPX가 쓰는 안정적인 id(`binaryItemIDRef`). HWP 5를 쓸 때는 유도한다. */
  id?: string;
}
