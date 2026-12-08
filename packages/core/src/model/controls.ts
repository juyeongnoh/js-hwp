/**
 * 컨트롤 — HWP 문서에서 평문이 아닌 모든 것.
 *
 * 바이너리 포맷에서 컨트롤은 문단 텍스트 안의 제어 문자에 더해, 네 글자 id
 * (`tbl `, `gso `, `secd`, …)로 식별되는 `CTRL_HEADER` 레코드다. HWPX에서는
 * 같은 것들이 `<hp:run>` 안의 요소다. 이 모듈은 그것들을 나타나는 run에
 * 고정시켜 균일하게 모델링한다.
 */

import type { Rgb } from "./color.js";
import type {
  Align,
  Fill,
  ImageEffect,
  LineStyle,
  NumberFormat,
  VerticalAlign,
} from "./docinfo.js";
import type { TextDirection } from "./section.js";
import type { HwpUnit, SHwpUnit } from "./units.js";

// ---------------------------------------------------------------------------
// 떠 있는 개체의 배치
// ---------------------------------------------------------------------------

/** 떠 있는 개체의 위치를 무엇에 대해 재는지. */
export enum RelativeTo {
  Paper = 0,
  Page = 1,
  Column = 2,
  Paragraph = 3,
}

export enum HorzAlign {
  Left = 0,
  Center = 1,
  Right = 2,
  Inside = 3,
  Outside = 4,
}

/**
 * 세로 정렬(개체 공통 속성 bit 5~7).
 *
 * 명세 표 70은 3 inside, 4 outside도 적었지만 한글 2024는 세로 정렬에 이 값을
 * 만들지 않는다(정정 79). 안쪽·바깥쪽은 가로 정렬({@link HorzAlign})의 값이다.
 * 파일에 3, 4가 있으면 숫자 그대로 읽고 다시 쓴다.
 */
export enum VertAlign {
  Top = 0,
  Center = 1,
  Bottom = 2,
}

/**
 * 떠 있는 개체 주위로 텍스트가 어떻게 흐르는지(본문과의 배치).
 *
 * 명세 표 70은 0~5(Square, Tight, Through, TopAndBottom, BehindText,
 * InFrontOfText)라고 적었지만, 한글 2024가 저장한 값은 아래 넷이다
 * (정오표 73).
 */
export enum TextWrap {
  /** 어울림. */
  Square = 0,
  /** 자리 차지. */
  TopAndBottom = 1,
  /** 글 뒤로. */
  BehindText = 2,
  /** 글 앞으로. */
  InFrontOfText = 3,
}

/** 개체의 번호 종류. 캡션 번호를 어느 번호 체계로 매길지 정한다. */
export enum NumberingKind {
  None = 0,
  Figure = 1,
  Table = 2,
  Equation = 3,
}

export enum TextFlowSide {
  Both = 0,
  Left = 1,
  Right = 2,
  Largest = 3,
}

export enum WidthCriterion {
  Paper = 0,
  Page = 1,
  Column = 2,
  Paragraph = 3,
  Absolute = 4,
}

export enum HeightCriterion {
  Paper = 0,
  Page = 1,
  Absolute = 2,
}

export enum CaptionSide {
  Left = 0,
  Right = 1,
  Top = 2,
  Bottom = 3,
}

/**
 * 개체 캡션(표 71~73). 파일에서는 개체 CTRL_HEADER의 첫 자식 LIST_HEADER와 그 뒤 문단이고,
 * 개체 공통 속성 bit 29가 켜진다.
 *
 * 캡션 리스트는 문단 리스트 헤더(표 65)로 시작하는 {@link ParagraphList}다.
 *
 * 한글 대화상자(개체 속성 › 여백/캡션)는 3×3 격자에서 8방향을 고르지만 파일에는 방향이
 * 따로 없다. 4방향 {@link side}(표 72 bit 0~1)와 리스트 세로 정렬
 * {@link ParagraphList.verticalAlign}(표 65 bit 5~6)의 조합이다. "왼쪽 위·가운데·아래",
 * "오른쪽 위·가운데·아래"의 위·가운데·아래가 세로 정렬이고, 위·아래 캡션은 세로 정렬을
 * 고를 수 없어 한글이 0(위)으로 쓴다(E34, E55). 세로 정렬이 없으면 위로 쓴다.
 *
 * 대화상자의 "한 줄로 입력"은 리스트 줄바꿈 {@link ParagraphList.lineWrap} = 자간 조정
 * (bit 3)이다(E55).
 */
export interface Caption extends ParagraphList {
  side: CaptionSide;
  /**
   * 여백 부분까지 너비 확대(bit 2). 한글은 위·아래 캡션에서만 고를 수 있고, 켜면 텍스트
   * 최대 길이가 개체 폭 + 왼쪽·오른쪽 바깥 여백이 된다(E55).
   */
  fullSize?: boolean;
  /** 캡션 폭(대화상자 "크기", 한글 기본값 30mm). 왼쪽·오른쪽 캡션일 때만 쓴다. */
  width: HwpUnit;
  /** 캡션과 개체 사이 간격(한글 기본값 3mm). */
  gap: HwpUnit;
  /**
   * 텍스트의 최대 길이. 한글은 왼쪽·오른쪽 캡션이면 캡션 폭, 위·아래 캡션이면 개체 폭
   * (여백 부분까지 너비 확대면 바깥 여백 포함)을 쓴다(E55). 없으면 쓸 때 그렇게 계산한다.
   */
  maxWidth?: HwpUnit;

  /** 캡션 속성(표 72)에서 bit 0~2 밖의 비트. */
  unknownBits?: number;
  /** 캡션 정보(14B) 뒤에 남은 바이트. 한글 2024는 0을 8바이트 쓴다. */
  trailing?: number[];
}

/**
 * 텍스트 안에 떠 있을 수 있는 모든 개체(표, 이미지, 그리기 개체, 수식 등)가
 * 공유하는 속성.
 */
export interface ObjectPlacement {
  /** 개체를 큰 글자 하나처럼 줄 안에 배치한다. */
  treatAsChar?: boolean;
  /** {@link treatAsChar}일 때 개체가 줄 높이를 밀어 올리게 한다. */
  affectLineSpacing?: boolean;

  vertRelTo: RelativeTo;
  vertAlign?: VertAlign;
  horzRelTo: RelativeTo;
  horzAlign?: HorzAlign;
  /**
   * 쪽 영역 안으로 제한(bit 13). 세로 기준이 문단일 때 개체가 쪽 밖으로
   * 나가지 않게 다음 쪽으로 넘긴다. 이름은 HWPX 속성 이름을 따랐다.
   */
  flowWithText?: boolean;
  /** 서로 겹침 허용(bit 14). */
  allowOverlap?: boolean;
  /** 크기 고정(bit 20). */
  fixedSize?: boolean;

  offsetX: SHwpUnit;
  offsetY: SHwpUnit;
  /**
   * 폭. {@link widthCriterion}이 Absolute가 아니면 HWPUNIT가 아니라 기준에 대한
   * 백분율×100이다(32.42% → 3242. 정정 80). {@link height}도 같다.
   */
  width: HwpUnit;
  height: HwpUnit;
  widthCriterion?: WidthCriterion;
  heightCriterion?: HeightCriterion;

  /** 떠 있는 개체들 사이의 쌓임 순서. */
  zOrder?: number;
  textWrap?: TextWrap;
  textFlowSide?: TextFlowSide;

  marginLeft?: HwpUnit;
  marginRight?: HwpUnit;
  marginTop?: HwpUnit;
  marginBottom?: HwpUnit;

  /** 개체가 쪽 경계를 넘어 나뉘도록 허용한다. */
  allowPageSplit?: boolean;
  /** 개체 보호하기(bit 30, 명세에 없음). 보호된 개체는 한글에서 선택되지 않는다. */
  locked?: boolean;
  /** 번호 종류(bit 26~28). 없으면 쓸 때 개체 종류의 기본값을 쓴다. */
  numberingKind?: NumberingKind;
  /** "개체와 조판 부호를 항상 같은 쪽에 놓기"(명세의 쪽나눔 방지, 오프셋 40). */
  keepWithAnchor?: boolean;

  caption?: Caption;
  /** 개체 설명문. */
  description?: string;
  name?: string;
  instanceId?: number;

  /** 속성 중 뜻을 모르는 비트(bit 1, 31). 다시 쓸 때 그대로 넣는다. */
  unknownBits?: number;
  /**
   * 설명문 뒤에 남은 바이트. 한글 2024는 `00 00` 두 바이트를 쓴다.
   * 없으면 명세대로 아무것도 쓰지 않는다.
   * `null`이면 원본에 설명문 길이 필드부터 없었다(옛 44B 형식).
   */
  trailing?: number[] | null;
}

export const DEFAULT_PLACEMENT: ObjectPlacement = {
  treatAsChar: true,
  vertRelTo: RelativeTo.Paragraph,
  horzRelTo: RelativeTo.Column,
  offsetX: 0,
  offsetY: 0,
  width: 0,
  height: 0,
};

// ---------------------------------------------------------------------------
// 표
// ---------------------------------------------------------------------------

/** 표의 쪽 경계에서 나눔(표 76 bit 0~1, 정정 88). 설명의 앞은 한글 대화상자 표기, 괄호는 HWPX `pageBreak` 값이다(KS X 6101 표 194). */
export enum PageBreakInTable {
  /** 나누지 않음(`NONE`). */
  None = 0,
  /** 셀 단위로 나눔(`TABLE`). 표는 나뉘지만 셀은 나뉘지 않는다. */
  Cell = 1,
  /** 나눔(`CELL`). 셀 안의 텍스트도 나뉜다. 한글이 새 표에 쓰는 값이다. */
  Split = 2,
}

export interface CellMargins {
  left: HwpUnit;
  right: HwpUnit;
  top: HwpUnit;
  bottom: HwpUnit;
}

/** 문단 리스트의 줄바꿈(표 65 bit 3~4). HWPX `lineWrap`의 순서와 같다. */
export enum ListLineWrap {
  /** 일반적인 줄바꿈. HWPX `BREAK`. */
  Break = 0,
  /** 자간을 조정하여 한 줄을 유지. HWPX `SQUEEZE`. */
  Squeeze = 1,
  /** 내용에 따라 폭이 늘어남. HWPX `KEEP`. */
  Keep = 2,
}

/**
 * 문단 리스트. 셀, 캡션, 머리말·꼬리말, 각주·미주, 숨은 설명, 바탕쪽, 메모가 이를 확장한다.
 *
 * HWP에서는 문단 리스트 헤더(표 65, LIST_HEADER 앞 8바이트: 문단 수 UINT32, 리스트 속성 UINT32)와
 * 그 뒤의 형제 문단 레코드다(정정 53, 83). 문단 수는 {@link paragraphs}의 길이로 쓴다. 리스트
 * 속성의 bit 0~6이 아래 세 필드이고, HWPX `hp:subList`의 `textDirection`, `lineWrap`,
 * `vertAlign`에 해당한다. 비트 위치는 셀로 확인했다(정정 85, `experiments/list-header-properties`).
 */
export interface ParagraphList {
  /**
   * 글자 방향(bit 0~2). 없으면 가로. 한글이 쓰지 않는 3~7도 다시 저장할 때 그대로 남으므로
   * 읽은 값을 그대로 둔다.
   */
  textDirection?: TextDirection;
  /** 줄바꿈(bit 3~4). 없으면 일반 줄바꿈. 3도 그대로 둔다. */
  lineWrap?: ListLineWrap;
  /**
   * 세로 정렬(bit 5~6, 파일 값 0 위, 1 가운데, 2 아래). 셀에서 없으면 한글의 새 셀 기본값인
   * 가운데로 쓴다. 범위 밖 값 3은 이 필드 없이 {@link listUnknownBits}로 남는다.
   */
  verticalAlign?: VerticalAlign;
  /**
   * 리스트 속성에서 이 객체의 필드로 읽지 않은 비트(bit 7~31, 범위 밖 세로 정렬 3이면 bit 5~6).
   * 셀은 bit 16~20을 셀 필드로 읽으므로 여기에 두지 않는다. 한글은 셀에서 bit 24, 26을 흔히
   * 켜지만 HWPX에 대응 속성이 없고 뜻을 모른다. 다시 쓸 때 그대로 넣는다.
   */
  listUnknownBits?: number;
  paragraphs: Paragraph[];
}

export interface TableCell extends ParagraphList {
  /** 열 주소 (0부터 시작) */
  col: number;
  /** 행 주소 (0부터 시작) */
  row: number;
  /** 열의 병합 개수 */
  colSpan: number;
  /** 행의 병합 개수 */
  rowSpan: number;
  /** 셀의 폭 */
  width: HwpUnit;
  /** 셀의 높이 */
  height: HwpUnit;
  /** 셀 4방향 여백 (왼쪽-오른쪽-위-아래 순서) */
  margins?: CellMargins;
  /** {@link HwpDocument.borderFills}의 인덱스. */
  borderFillId?: number;
  /** 셀 안 여백 지정(bit 16, HWPX `hasMargin`). 한글은 셀 여백을 직접 정하면 켠다. */
  hasMargin?: boolean;
  /** 셀 보호(bit 17, HWPX `protect`). */
  protect?: boolean;
  /** 제목 셀(bit 18, HWPX `header`). 표의 제목 줄 반복에 쓰인다. */
  header?: boolean;
  /** 양식 모드에서 편집 가능(bit 19, HWPX `editable`). */
  editable?: boolean;
  /** bit 20, HWPX `dirty`. 한글 자동화의 셀 파라미터 `Dirty`이며 뜻은 확인하지 않았다. */
  dirty?: boolean;
  /**
   * 셀 LIST_HEADER에서 셀 속성(표 80) 26B 뒤에 남는 바이트. 명세에 없다. 한글 2024는 12B나 13B를
   * 쓰고, 첫 UINT32는 대개 셀 폭과 같고 나머지는 0이었다(뜻 미확인). 읽은 셀은 그대로 다시 붙인다.
   * 없으면(새 셀) 한글처럼 셀 폭 UINT32와 0 9바이트를 쓴다.
   */
  trailing?: Uint8Array;
  /** 셀 본문. 셀은 항상 문단을 최소 하나 담는다. */
  paragraphs: Paragraph[];
  /** 계산되는 셀일 때의 `=SUM(ABOVE)` 형태 수식. */
  formula?: string;
}

export interface TableRow {
  cells: TableCell[];
  /** 명시적 행 높이. 없으면 내용에서 유도한다. */
  height?: HwpUnit;
}

export interface TableControl {
  type: "table";
  placement: ObjectPlacement;
  rows: TableRow[];
  /** 균일한 안쪽 여백. 셀별로 재정의할 수 있다. */
  cellMargins: CellMargins;
  cellSpacing?: HwpUnit;
  borderFillId?: number;
  /** 쪽 경계에서 나눔(표 76 bit 0~1). 없으면 한글의 새 표처럼 {@link PageBreakInTable.Split}(나눔)으로 쓴다. */
  pageBreak?: PageBreakInTable;
  /** 앞의 N개 행을 쪽마다 제목으로 반복한다. */
  repeatHeaderRows?: number;
  /**
   * 표 속성 bit 3(HWPX `noAdjust`). KS X 6101 표 194는 "셀 너비/높이 값의 최소 단위(1 pt) 보정 여부"로
   * 설명한다. 이름대로면 켜졌을 때 보정하지 않는다. 한글이 다시 저장할 때 보존한다. 켜는 한글 조작과 실제
   * 동작은 확인하지 않았다(정정 88).
   */
  noAdjust?: boolean;
  /**
   * 표 속성(표 76)에서 bit 0~3 밖의 비트. 한글은 bit 25, 26을 보존하고(셀에 글자를 넣으면 bit 26이
   * 켜진다) bit 24는 다시 저장할 때 지운다. 뜻은 미확인이다(정정 88).
   */
  unknownBits?: number;
  /**
   * 셀 영역(표 74 Valid Zone Info, 표 78 영역 속성, HWPX `cellzone`). 셀 범위에 테두리/배경을
   * 지정한 기록이다. 개수(Valid Zone Info Size)는 배열 길이로 정한다. 없으면 0개로 쓴다.
   */
  cellZones?: CellZone[];
}

/** 표의 셀 영역(표 78). 주소는 0부터 세고 시작·끝 셀을 포함한다. */
export interface CellZone {
  startRow: number;
  startCol: number;
  endRow: number;
  endCol: number;
  /** {@link HwpDocument.borderFills}의 인덱스. */
  borderFillId?: number;
}

// ---------------------------------------------------------------------------
// 그리기 개체와 이미지
// ---------------------------------------------------------------------------

export interface Point {
  x: SHwpUnit;
  y: SHwpUnit;
}

/** 선 끝 모양(표 87 bit 6~9). 명세 기본값은 그림 Round, 그리기 개체 Flat이다. */
export enum LineEndCap {
  Round = 0,
  Flat = 1,
}

/** 화살표 모양(표 87 bit 10~15, 16~21). 명세는 끝 모양에만 값을 적었다. */
export enum ArrowStyle {
  None = 0,
  /** 화살 모양. */
  Arrow = 1,
  /** 오목한 화살 모양. */
  Spear = 2,
  /** 속이 빈 다이아몬드 모양. */
  EmptyDiamond = 3,
  /** 속이 빈 원 모양. */
  EmptyCircle = 4,
  /** 속이 빈 사각 모양. */
  EmptyBox = 5,
  /** 속이 채워진 다이아몬드 모양. */
  Diamond = 6,
  /** 속이 채워진 원 모양. */
  Circle = 7,
  /** 속이 채워진 사각 모양. */
  Box = 8,
}

/**
 * 화살표 크기(표 87 bit 22~25, 26~29). 이름은 명세의 "작은-작은" 등을 따랐다. 명세는 7과 8을
 * 모두 "큰-중간"으로 적었는데, 순서로 보아 8은 "큰-큰"이다(한글로 확인하지 않았다).
 */
export enum ArrowSize {
  SmallSmall = 0,
  SmallMedium = 1,
  SmallLarge = 2,
  MediumSmall = 3,
  MediumMedium = 4,
  MediumLarge = 5,
  LargeSmall = 6,
  LargeMedium = 7,
  LargeLarge = 8,
}

/**
 * Outline style(표 88). HWPX `hp:lineShape`의 `outlineStyle`이다. 한글 2024 대화상자에는 "선 굵기
 * 내부 적용" 체크박스뿐이라 0과 2만 만들 수 있다. 1은 한글이 보존하고 HWPX `OUTER`로 내보내지만,
 * 대화상자는 꺼짐으로 보이고 "설정"을 누르면 0으로 바꾼다(정정 90, `experiments/shape-outline-style`).
 */
export enum OutlineStyle {
  Normal = 0,
  /** 대화상자로 만들 수 없다. */
  Outer = 1,
  /** "선 굵기 내부 적용". */
  Inner = 2,
}

/**
 * 그리기 개체의 테두리 선 정보(표 86, 87). SHAPE_COMPONENT에서 Rendering 정보 바로 뒤의 13바이트다.
 * 명세는 선 굵기를 INT16, 전체 11바이트로 적었지만 한글 파일은 굵기가 4바이트, 전체 13바이트다
 * (정정 89).
 */
export interface ShapeLine {
  color: Rgb;
  /** 선 굵기. 한글 기본값 0.12mm는 33이다. */
  width: SHwpUnit;
  /**
   * 선 종류(bit 0~5). 한글 기본 실선이 1이라 테두리선 종류(정정 3)와 같은 번호로 보지만, 실선 밖의
   * 값은 확인하지 않았다.
   */
  style: LineStyle;
  endCap: LineEndCap;
  startArrow: ArrowStyle;
  endArrow: ArrowStyle;
  startArrowSize: ArrowSize;
  endArrowSize: ArrowSize;
  /** 화살표 속을 채운다(bit 30, 31). 한글 기본값은 둘 다 켜짐이다. */
  startArrowFill: boolean;
  endArrowFill: boolean;
  outlineStyle: OutlineStyle;
}

/**
 * 3×3 변환 행렬에서 항상 `0, 0, 1`인 마지막 줄을 뺀 원소 6개(표 85). 파일에 저장된 순서
 * 그대로다.
 */
export type ShapeMatrix = [number, number, number, number, number, number];

/**
 * 개체 요소 속성(표 82~85). 그리기 개체·그림의 SHAPE_COMPONENT 레코드 앞부분이다.
 * 개체의 크기, 반전, 회전, 그리고 그것을 합친 변환 행렬을 담는다.
 */
export interface ShapeComponent {
  /**
   * 개체 컨트롤 ID(표 82). `$rec`(사각형), `$pic`(그림) 등. 문단에 놓인 개체는 이 ID를
   * 두 번 쓴다(명세의 GenShapeObject, 정정 77).
   */
  shapeId: string;
  /** 개체가 속한 묶음 안에서의 X, Y 오프셋. */
  groupOffsetX: SHwpUnit;
  groupOffsetY: SHwpUnit;
  /** 몇 번 묶였는지. */
  groupLevel: number;
  /** 개체 요소의 local file version. 한글 2024는 1을 쓴다. */
  localVersion: number;
  /** 개체를 만들 때의 폭과 높이. */
  initialWidth: HwpUnit;
  initialHeight: HwpUnit;
  /** 개체의 현재 폭과 높이. */
  width: HwpUnit;
  height: HwpUnit;
  /** 속성 bit 0, 1. */
  flipHorizontal?: boolean;
  flipVertical?: boolean;
  /**
   * 속성에서 bit 0, 1을 뺀 비트. 쓸 때 OR로 합친다. 명세에 없지만 한글은 다음을 쓴다(정정 101, E52).
   * - bit 19: HWPX `rotationInfo rotateimage`. 한글이 만드는 개체는 모두 1. 꺼도 그림은 같았다.
   * - bit 24: 글상자가 있으면 켜진다. 그림에서는 "그림 반전"(HWPX `hp:pic reverse`)이다(E53).
   * - bit 25: 회전한 그림에서 켜진다.
   * - bit 26: 그림이면 켜진다. 한글은 저장할 때 개체 종류로 다시 정한다.
   * - bit 29: 그림이면 켜진다. HWPX에 대응 속성이 없고 뜻을 모른다.
   */
  unknownBits?: number;
  /**
   * 회전각, 도 단위 정수. 대화상자 회전각 30°가 30으로 저장되고 HWPX `rotationInfo angle`과 같다(정정 101).
   * 회전하면 rotation matrix가 (cos, −sin, tx, sin, cos, ty)가 되고 회전 중심도 바뀐다.
   */
  rotation: number;
  /**
   * 회전 중심. translation × rotation × scale로 옮긴 (처음 폭/2, 처음 높이/2)다(E52). 회전·크기 변경이
   * 없으면 (⌊폭/2⌋, ⌊높이/2⌋)다.
   */
  rotationCenter: Point;
  /**
   * Rendering 정보(표 84)의 translation matrix. 개체 좌표는 translation × rotation × scale로 옮겨지고,
   * 그 결과는 (0, 0)부터 개체 공통 속성 폭·높이까지를 채운다. 한글은 회전한 꼭짓점이 음수가 되지 않게
   * (1, 0, gx, 0, 1, gy)로 밀고, 같은 값을 group offset에 쓴다(E52).
   */
  translation: ShapeMatrix;
  /** scale matrix와 rotation matrix 쌍. 묶을 때마다 하나씩 는다. 개수는 배열 길이로 쓴다. */
  scaleRotations: { scale: ShapeMatrix; rotation: ShapeMatrix }[];
  /**
   * 테두리 선 정보(표 81, 86). 그리기 개체(선, 사각형, 타원, 호, 다각형, 곡선)에만 있고, 그림 등
   * 다른 개체에는 없다.
   */
  line?: ShapeLine;
  /**
   * 채우기 정보(표 81, 28). 그리기 개체에서 테두리 선 바로 뒤에 있다. DocInfo 테두리/배경과 같은
   * 배치다. 한글 대화상자는 색 또는 그러데이션과 그림을 함께 저장한다(정정 92). 다시 썼을 때 원본과
   * 같은 바이트가 되지 않는 채우기(짧은 블록 등)는 두지 않고 `trailing`에 원본 그대로 남긴다.
   */
  fill?: Fill;
  /**
   * 그림자. 명세에 없고, 그리기 개체에서 채우기 바로 뒤 22바이트에 인스턴스 ID와 함께 있다(정정 91,
   * `experiments/shape-shadow`). 그림자가 없어도 종류 0으로 들어 있다. `instanceId`와 함께 읽고 쓴다.
   */
  shadow?: ShapeShadow;
  /**
   * 개체의 인스턴스 ID(UINT32). HWPX `hp:rect` 등의 `instid`와 같은 값이다. 개체마다 다르고 한글이
   * 다시 저장해도 바뀌지 않는다. `shadow`와 함께 있어야 한다.
   */
  instanceId?: number;
  /** 인스턴스 ID 뒤의 1바이트. 뜻을 모른다. 저장소 파일은 모두 0이다. 없으면 0으로 쓴다. */
  afterInstanceId?: number;
  /**
   * 그 뒤의 바이트. 지금까지 본 그리기 개체는 그림자 뒤에서 레코드가 끝났고, 그림은 Rendering 정보
   * 뒤가 비어 있다. 채우기나 그림자를 모델로 읽지 못하면 그 바이트가 여기에 원본 그대로 남는다.
   */
  trailing?: Uint8Array;
}

/**
 * 그림자 종류. HWP 값과 HWPX `hp:shadow`의 `type`이다(정정 91). 한글 2024 대화상자의 아이콘 10개는
 * 1~8, 13, 14이고 9~12를 고르는 곳은 없다.
 */
export enum ShapeShadowKind {
  None = 0,
  /** `PARELLEL_LEFTTOP`(HWPX 철자 그대로). */
  ParallelLeftTop = 1,
  ParallelRightTop = 2,
  ParallelLeftBottom = 3,
  ParallelRightBottom = 4,
  /** `SHEAR_LEFTTOP`. */
  ShearLeftTop = 5,
  ShearRightTop = 6,
  ShearLeftBottom = 7,
  ShearRightBottom = 8,
  /** `SCALE_NARROW`. */
  ScaleNarrow = 13,
  /** `SCALE_ENLARGE`. */
  ScaleEnlarge = 14,
}

/** 그리기 개체의 그림자(정정 91). */
export interface ShapeShadow {
  kind: ShapeShadowKind;
  /** 한글 기본값은 `#B2B2B2`다. 그림자가 없어도 들어 있다. */
  color: Rgb;
  /** 가로·세로 이동. 1mm가 283이다. */
  offsetX: SHwpUnit;
  offsetY: SHwpUnit;
  /**
   * 투명도 0~255. 0은 불투명, 255는 완전히 투명하다. 대화상자의 30%가 77이다. HWPX `hp:shadow`의
   * `alpha`다. {@link ColorFill.transparency}와 같은 방향이다.
   */
  transparency: number;
}

/**
 * 글상자. SHAPE_COMPONENT의 첫 자식 LIST_HEADER(33B)와 그 형제 문단이다. 명세 표 89·90과 달리
 * 공통 헤더 8B 뒤에 여백, 최대 폭, 명세에 없는 0 13B 순서다(정정 91). 한글이 새로 만든 글상자는
 * 세로 정렬 가운데다.
 */
export interface ShapeTextBox extends ParagraphList {
  /** 왼쪽·오른쪽·위·아래 여백 HWPUNIT16. 한글 기본값 1mm = 283. */
  margins: CellMargins;
  /** 텍스트 최대 폭. 한글은 도형 폭을 쓴다. */
  maxWidth: HwpUnit;
  /** 최대 폭 뒤의 바이트. 한글 2024는 0 13바이트다. 없으면 그것을 쓴다. */
  textBoxTrailing?: Uint8Array;
}

/**
 * 문단에 놓인 그리기 개체 공통: CTRL_HEADER(`placement`)와 SHAPE_COMPONENT를 펼친 것. 개체 ID
 * (`$rec` 등)는 컨트롤의 `type`이 정하므로 두지 않는다.
 */
export interface ShapeBase extends Omit<ShapeComponent, "shapeId"> {
  placement: ObjectPlacement;
  textBox?: ShapeTextBox;
  /**
   * SHAPE_COMPONENT 아래에서 모델로 읽지 않은 레코드. `depth`는 CTRL_HEADER 기준이다. 글상자 뒤,
   * 도형별 레코드 앞에 쓴다.
   */
  childRecords?: RawChildRecord[];
}

/**
 * 실측 전에 명세만 보고 잡은 초기 설계. 아직 모델로 읽지 않는 개체 타입이 쓴다. 개체를 파싱할 때
 * {@link ShapeBase}로 옮긴다.
 */
interface LegacyShapeBase {
  placement: ObjectPlacement;
  outline?: ShapeLine;
  fill?: Fill;
  shadow?: ShapeShadow;
  /** 회전, 1/100도, 시계방향. */
  rotation?: number;
  flipHorizontal?: boolean;
  flipVertical?: boolean;
  textBox?: ShapeTextBox;
}

/**
 * 그림 테두리(표 107 앞 12바이트). {@link ShapeLine}과 같은 배치에서 Outline style이 없다. 한글이 새 그림에
 * 쓰는 값은 검정, 굵기 33, 선 종류 0(없음)이고 HWPX에는 `hp:lineShape`가 없다(`experiments/shape-picture`).
 */
export type PictureBorder = Omit<ShapeLine, "outlineStyle">;

/**
 * 그림 효과의 색(표 113). 한글 2024 대화상자가 만든 색은 모두 색상 타입 0(RGB, HWPX `type="RGB"`)이었고,
 * 그때는 타입 뒤에 RGB 4바이트와 색상 효과 수가 온다. 다른 타입은 모델로 읽지 않는다.
 */
export interface PictureEffectColor {
  /** 파일에는 0x00rrggbb로 저장된다(COLORREF와 바이트 순서가 반대). */
  rgb: Rgb;
  /**
   * 색상 효과(표 114) 목록. `kind`는 파일 값 그대로다. 한글은 HWPX `SAT_MOD`를 명세 표 115의 16이 아니라
   * 516(0x204)으로 저장했다(정정 104).
   */
  effects: { kind: number; value: number }[];
}

/**
 * 그림자 효과(표 109). 실수 필드는 float32다. 괄호는 HWPX `hp:shadow`의 이름이다.
 */
export interface PictureShadow {
  /** 그림자 스타일(`style`). 0이 `OUTSIDE`다. */
  style: number;
  /** 투명도 0~1(`alpha`). 대화상자 53%가 0.53이다. */
  transparency: number;
  /** 흐리게(`radius`), 1pt = 100. */
  blur: number;
  /** 방향(`direction`), 도. */
  direction: number;
  /** 거리(`distance`), 1pt = 100. */
  distance: number;
  /** 정렬(`alignStyle`). 4가 `CENTER`다. */
  align: number;
  /** 기울기 각도(`skew`), 도. 대화상자 "기울기"는 x다. */
  skewX: number;
  skewY: number;
  /** 확대 비율(`scale`). 대화상자 "크기"는 y다. */
  scaleX: number;
  scaleY: number;
  /** 도형과 함께 그림자 회전(`rotationStyle`). INT32. */
  rotateWithShape: number;
  color: PictureEffectColor;
}

/** 네온 효과(표 110, HWPX `hp:glow`). */
export interface PictureGlow {
  /** 투명도 0~1(`alpha`). */
  transparency: number;
  /** 크기(`radius`), 1pt = 100. */
  radius: number;
  color: PictureEffectColor;
}

/**
 * 반사 효과(표 112, HWPX `hp:reflection`). 명세는 53바이트라 적었지만 INT32·float 14개, 56바이트다
 * (정정 103). 첫 INT32 "반사 스타일"은 정렬(`alignStyle`)로, 6이 `BOTTOM_LEFT`다.
 */
export interface PictureReflection {
  align: number;
  /** 반경(`radius`). */
  radius: number;
  direction: number;
  /** 거리(`distance`), 1pt = 100. */
  distance: number;
  skewX: number;
  skewY: number;
  scaleX: number;
  scaleY: number;
  rotateWithShape: number;
  /** 시작·끝 투명도(`alpha start`, `end`)와 위치(`pos start`, `end`). 대화상자 "크기" 77%가 끝 위치 0.77이다. */
  startTransparency: number;
  startPosition: number;
  endTransparency: number;
  endPosition: number;
  /** 오프셋 방향(`fadeDirection`). */
  fadeDirection: number;
}

/**
 * 그림 효과(표 108). 효과 플래그 UINT32의 bit 0~3이 그림자, 네온, 옅은 테두리, 반사이고 블록도 이 순서로
 * 온다(E53). HWPX `hp:effects`의 자식과 같다.
 */
export interface PictureEffects {
  shadow?: PictureShadow;
  glow?: PictureGlow;
  /** 옅은 테두리 반경(표 111, HWPX `hp:softEdge radius`), 1pt = 100. */
  softEdge?: number;
  reflection?: PictureReflection;
}

/**
 * 그림(`$pic`). 도형별 레코드 SHAPE_COMPONENT_PICTURE(표 107, 116)를 펼친 것이다. 한글 2024는 91바이트
 * (효과 없음)를 쓰고, 오래된 파일에는 끝의 그림 투명도가 없는 90바이트도 있다. 근거는 E53,
 * `experiments/shape-picture`다. 괄호는 HWPX `hp:pic` 아래 요소다.
 *
 * 개체 요소 속성(`unknownBits`)의 bit 24는 그림에서 "그림 반전"(HWPX `hp:pic reverse`)이다.
 */
export interface PictureControl extends ShapeBase {
  type: "picture";
  /** 테두리(`hp:lineShape`). */
  border: PictureBorder;
  /** 테두리 투명도 0~255(`hp:lineShape alpha`). 대화상자 7%가 18이다. */
  borderTransparency: number;
  /**
   * 이미지 테두리 사각형(`hp:imgRect`) 꼭짓점 4개. 명세는 x 4개 다음 y 4개로 적었지만 (x, y) 쌍
   * 4개다(정정 102). 한글은 (0, 0), (폭, 0), (폭, 높이), (0, 높이)를 쓰고, 폭·높이는 그림을 넣을 때의
   * 크기다. 자르거나 크기를 바꿔도 그대로다.
   */
  points: [Point, Point, Point, Point];
  /**
   * 자른 뒤 사각형(`hp:imgClip`). 원본 이미지 좌표(`originalSize` 기준)의 왼쪽·위·오른쪽·아래 좌표다.
   * 자르지 않으면 (0, 0, 원본 폭, 원본 높이)다.
   */
  crop: { left: number; top: number; right: number; bottom: number };
  /** 그림 여백(`hp:inMargin`). HWPUNIT16 왼쪽·오른쪽·위·아래 순. 한글 기본값 0. */
  innerMargins: CellMargins;
  /** 명암(`contrast`) -100~100. 그림 정보(표 32)는 명세와 달리 명암, 밝기 순이다(정정 11). */
  contrast: number;
  /** 밝기(`bright`) -100~100. 워터마크 효과는 밝기 70, 명암 -50으로만 저장된다. */
  brightness: number;
  /** 그림 효과(`effect`). 회색조 1, 흑백 2. */
  effect: ImageEffect;
  /** {@link HwpDocument.binData}의 인덱스. 파일의 BinItem ID는 1부터라 1을 뺀 값이다. */
  binDataId: number;
  /** 그림 레코드의 인스턴스 ID(HWPX `hp:pic instid`). */
  pictureInstanceId: number;
  /**
   * 그림 효과(`hp:effects`). 다시 썼을 때 원본과 같은 바이트가 되는 효과만 모델로 읽는다. 읽지 못하면
   * 없고, 효과부터 끝까지가 `pictureTrailing`에 원본 그대로 남는다.
   */
  effects?: PictureEffects;
  /** 그림 최초 생성 시 기준 이미지 크기(표 116, `hp:imgDim`). 96dpi 픽셀 × 75다. */
  originalSize?: { width: HwpUnit; height: HwpUnit };
  /** 그림 투명도 0~255(표 116, `hp:img alpha`). 대화상자 5%가 13이다. 90바이트 레코드에는 없다. */
  transparency?: number;
  /** 그 뒤의 바이트. 그대로 붙인다. */
  pictureTrailing?: Uint8Array;
}

/**
 * 선(`$lin`). 도형별 레코드 SHAPE_COMPONENT_LINE(표 92)을 펼친 것이다. 명세는 18바이트지만 한글은
 * 20바이트를 쓴다(정정 95, `experiments/shape-line`).
 */
export interface LineControl extends ShapeBase {
  type: "line";
  /**
   * 시작점과 끝점(개체 좌표계). 한글은 마우스를 누른 곳을 시작점으로 쓴다. 처음 그릴 때 가로·세로선이면
   * (0, 0), (100, 100)이고 실제 길이는 SHAPE_COMPONENT의 현재 폭·높이와 scale matrix에 담긴다.
   */
  start: Point;
  end: Point;
  /**
   * 속성(UINT16) bit 0. HWPX `isReverseHV`. 가로선을 오른쪽에서 왼쪽으로, 세로선을 아래에서 위로
   * 그리면 켜진다. 처음 그릴 때 가로·세로선은 방향이 늘 오른쪽(위쪽)으로 잡히므로 이것으로 바로잡는다.
   */
  reverseHV?: boolean;
  /** 속성에서 bit 0 밖의 비트. */
  lineUnknownBits?: number;
  /** 속성 뒤의 바이트. 한글은 0 2바이트를 쓴다. 없으면 그것을 쓴다. */
  lineTrailing?: Uint8Array;
}

/**
 * 사각형(`$rec`). 도형별 레코드 SHAPE_COMPONENT_RECTANGLE(표 94, 33바이트)을 펼친 것이다. 명세는
 * 꼭짓점을 x 4개 다음 y 4개로 적었지만 실제는 (x, y) 쌍 4개다(정정 93, E42,
 * `experiments/shape-rectangle`).
 */
export interface RectangleControl extends ShapeBase {
  type: "rectangle";
  /** 모서리 곡률(%). 한글 대화상자는 직각 0, 둥근 모양 20, 반원 50이고 0~50만 받는다. 파일 값은 BYTE 그대로 보존. */
  cornerCurvature: number;
  /**
   * 꼭짓점 4개(개체 좌표계). 한글은 왼쪽 위부터 시계 방향으로 (0, 0), (폭, 0), (폭, 높이), (0, 높이)를
   * 쓴다. 폭·높이는 개체를 만들 때의 크기(`initialWidth`, `initialHeight`)이고, 크기를 바꿔도
   * 그대로다. 바뀐 크기는 현재 폭·높이와 scale matrix에 담긴다.
   */
  points: [Point, Point, Point, Point];
  /** 사각형 레코드 33바이트 뒤의 바이트. 지금까지 본 파일에는 없다. 그대로 붙인다. */
  rectangleTrailing?: Uint8Array;
}

/**
 * 호의 종류. 호 레코드(표 101)의 첫 BYTE이고 HWPX `hp:arc type`의 순서와 같다. 한글 개체 속성 › 선 ›
 * "호 테두리"의 세 버튼이 0~2를 만든다(정정 96, E46, `experiments/shape-ellipse-arc-polygon-curve`).
 */
export enum ArcKind {
  /** 호. HWPX `NORMAL`. */
  Arc = 0,
  /** 부채꼴. HWPX `PIE`. */
  Pie = 1,
  /** 활 모양. HWPX `CHORD`. */
  Chord = 2,
}

/**
 * 타원(`$ell`). 도형별 레코드 SHAPE_COMPONENT_ELLIPSE(표 96, 60바이트)를 펼친 것이다. 한글이 쓰는 배치가
 * 명세와 같다(E45, `experiments/shape-ellipse-arc-polygon-curve`). 점 이름은 HWPX `hp:ellipse`를 따른다.
 */
export interface EllipseControl extends ShapeBase {
  type: "ellipse";
  /**
   * 속성(표 97) bit 1. 호로 바뀌었는지. HWPX `hasArcPr`. 한글은 다각형 편집으로 타원의 편집점을 끌면
   * 켠다(E47).
   */
  hasArcProperty?: boolean;
  /**
   * 속성 bit 8~15. 호의 종류. HWPX `arcType`. 명세는 bit 2~9라고 적었지만 한글은 두 번째 바이트에
   * 호 레코드와 같은 {@link ArcKind} 값을 쓴다(정정 99). 없으면 0(`NORMAL`).
   */
  arcKind?: ArcKind;
  /**
   * 속성에서 bit 1, 8~15 밖의 비트. 한글은 다각형 편집으로 편집점을 끌면 bit 16을 켜고, 개체 속성에서
   * "설정"을 누르면 끈다. HWPX에는 대응하는 속성이 없고 꺼도 그림은 같았다(E48, E52). 명세의 bit 0(HWPX
   * `intervalDirty`)은 한글이 저장할 때 start2·end2를 다시 계산하고 끈다(E52).
   */
  ellipseUnknownBits?: number;
  /** 중심(개체 좌표계). 한글이 새로 그린 타원은 (폭/2, 높이/2)다. */
  center: Point;
  /** 제1축. 새로 그린 타원은 오른쪽 끝 (폭, 높이/2)다. */
  axis1: Point;
  /** 제2축. 새로 그린 타원은 위쪽 끝 (폭/2, 0)이다. */
  axis2: Point;
  /**
   * 호의 시작점(명세 start pos). 다각형 편집으로 편집점을 놓은 곳이다. 호는 화면에서 {@link end1}부터
   * 시계 방향으로 이 점까지 그려진다(E48). 호가 아니면 0이다.
   */
  start1: Point;
  /** 호의 끝점(명세 end pos). 편집점의 처음 자리인 위쪽 끝 (폭/2, 0)이었다. 호가 아니면 0이다. */
  end1: Point;
  /**
   * 명세 start pos 2, end pos 2. start1, end1을 중심에서 뻗은 반직선이 타원과 만나는 점으로 옮긴 값이다
   * (정수로 반올림). 한글은 그릴 때 쓰지 않고, 저장할 때 다시 계산한다(정정 100, E52).
   */
  start2: Point;
  end2: Point;
  /** 60바이트 뒤의 바이트. 지금까지 본 파일에는 없다. */
  ellipseTrailing?: Uint8Array;
}

/**
 * 호(`$arc`). 도형별 레코드 SHAPE_COMPONENT_ARC(표 101)를 펼친 것이다. 명세는 속성 UINT32에 28바이트지만
 * 한글은 호 종류 BYTE에 25바이트를 쓴다(정정 96).
 */
export interface ArcControl extends ShapeBase {
  type: "arc";
  /** 호 종류 BYTE(명세는 속성 UINT32). 한글은 0~2만 만든다. 파일의 다른 값은 그대로 보존한다. */
  arcKind: ArcKind;
  /** 타원의 중심. 한글이 새로 그린 호는 (0, 0)이다. */
  center: Point;
  /** 제1축. 새로 그린 호는 (0, 높이)다. */
  axis1: Point;
  /** 제2축. 새로 그린 호는 (폭, 0)이다. */
  axis2: Point;
  /** 25바이트 뒤의 바이트. 지금까지 본 파일에는 없다. */
  arcTrailing?: Uint8Array;
}

/**
 * 다각형(`$pol`). 도형별 레코드 SHAPE_COMPONENT_POLYGON(표 99)을 펼친 것이다. 명세와 달리 점 수가
 * 4바이트, 점이 (x, y) 쌍이고 끝에 4바이트가 더 있다(정정 97).
 */
export interface PolygonControl extends ShapeBase {
  type: "polygon";
  /**
   * 꼭짓점(개체 좌표계). 닫힌 다각형은 마지막 점이 첫 점과 같다. 닫힘을 나타내는 필드는 따로 없고, 한글의
   * "열린 다각형 닫기"는 첫 점을 끝에 더하고 "닫힌 다각형 열기"는 마지막 점을 옮긴다(E49).
   */
  points: Point[];
  /**
   * 점 뒤의 4바이트. 닫힘 여부가 아니다. 한글은 첫 점을 다시 눌러 닫으며 그린 다각형에만 `01 00 00 00`을
   * 쓰고, 그 뒤 열어도 그대로 둔다. 그 밖에는 0이었다. 바꿔도 그림은 같았고 한글은 그대로 저장한다(E52).
   * 뜻은 모른다. 없으면 0 4바이트.
   */
  polygonTrailing?: Uint8Array;
}

/**
 * 곡선(`$cur`). 도형별 레코드 SHAPE_COMPONENT_CURVE(표 103)를 펼친 것이다. 명세와 달리 점 수가
 * 4바이트, 점이 (x, y) 쌍이고 끝에 4바이트가 더 있다(정정 98).
 */
export interface CurveControl extends ShapeBase {
  type: "curve";
  /**
   * 점(개체 좌표계). 구간 i는 점 i와 점 i+1을 잇는다. HWPX `hp:seg`의 `x1, y1, x2, y2`. 닫힌 곡선은 마지막
   * 점이 첫 점과 같다(E49).
   */
  points: Point[];
  /** 구간마다 종류 BYTE 하나(점 수 − 1개): 0 직선, 1 곡선. HWPX `hp:seg type`. */
  segmentTypes: number[];
  /**
   * 구간 종류 뒤의 4바이트. 한글은 열린 곡선과 닫힌 곡선 모두 0을 썼다. 1로 바꿔도 그림은 같았다(E52).
   * 뜻은 모른다. 없으면 0 4바이트.
   */
  curveTrailing?: Uint8Array;
}

export interface ConnectLineControl extends LegacyShapeBase {
  type: "connectLine";
  start: Point;
  end: Point;
  connectKind: number;
}

export interface TextArtControl extends LegacyShapeBase {
  type: "textArt";
  text: string;
  fontName: string;
  fontStyle?: string;
  shapeKind?: number;
  lineSpacing?: number;
  charSpacing?: number;
  align?: number;
}

/**
 * OLE 개체 종류(표 119 bit 16~21, HWPX `objectType`). 한글 2024에서 차트는 0, "OLE 개체 넣기"의 새로 만들기·
 * 파일로부터 만들기는 1, "연결"을 켜면 2다. 3·4는 대화상자로 만들지 못했다(`experiments/shape-ole`).
 */
export enum OleObjectKind {
  Unknown = 0,
  Embedded = 1,
  Link = 2,
  Static = 3,
  Equation = 4,
}

/**
 * OLE 표시 방식(표 119 bit 0~7, MFC `COleClientItem::m_nDrawAspect`, HWPX `drawAspect`). 한글 2024 "OLE 개체
 * 속성" 보기 탭은 편집 가능한 정보로 표시(1)와 아이콘으로 표시(4)만 만든다.
 */
export enum OleDrawAspect {
  Content = 1,
  /** HWPX `THUMB_NAIL`. 대화상자로 만들 수 없다. */
  Thumbnail = 2,
  Icon = 4,
  /** 대화상자로 만들 수 없다. */
  DocPrint = 8,
}

/**
 * OLE 개체(`$ole`, HWPX `hp:ole`). 차트도 이 개체다. 도형별 레코드 SHAPE_COMPONENT_OLE(표 118)을 펼친 것이다.
 * 명세는 속성 UINT16으로 24바이트라 적었지만 한글은 속성 UINT32, 끝에 인스턴스 ID를 더해 30바이트를 쓴다
 * (정정 121, E65, `experiments/shape-ole`). SHAPE_COMPONENT에는 선·채우기·그림자가 없다.
 */
export interface OleControl extends ShapeBase {
  type: "ole";
  /** 표시 방식(bit 0~7). {@link OleDrawAspect}. */
  drawAspect: number;
  /** bit 8, "TRUE if moniker is assigned"(HWPX `hasMoniker`). 한글이 만든 개체는 연결이어도 꺼져 있다. */
  hasMoniker?: boolean;
  /**
   * bit 9~15 베이스라인(HWPX `eqBaseLine`, 값 그대로). 명세: 0은 기본(85%), 1~101이 0~100%. 한글 2024가 만든
   * OLE는 글자처럼 취급해도 0이었다.
   */
  baseline: number;
  /** 개체 종류(bit 16~21). {@link OleObjectKind}. */
  objectKind: number;
  /** 속성 bit 22~31. 명세에 없다. 한글은 보존한다. 쓸 때 OR로 합친다. */
  oleUnknownBits?: number;
  /**
   * 오브젝트 자체의 extent(HWPX `hc:extent`). 한셀 개체는 넣을 때의 크기, 아이콘 표시는 아이콘 크기,
   * 차트는 7200×7200이었다.
   */
  extent: { width: SHwpUnit; height: SHwpUnit };
  /** {@link HwpDocument.binData}의 인덱스. 파일의 BinData ID는 1부터라 1을 뺀 값이다. 항목은 STORAGE다. */
  binDataId: number;
  /**
   * 테두리(HWPX `hp:lineShape`). 그림 테두리와 같은 12바이트(색, 굵기, 표 87 속성)이고 Outline style은 없다.
   * 대화상자 선 탭의 투명도는 저장하지 않는다. 한글이 만든 개체는 검정, 굵기 0, 속성 0(선 없음)이다.
   */
  border: PictureBorder;
  /** 테두리 뒤 UINT32. 인스턴스 ID(HWPX `hp:ole instid`)다. 명세에 없다. 26바이트 레코드에는 없다. */
  oleInstanceId?: number;
  /** 인스턴스 ID 뒤의 바이트. 한글은 다시 저장할 때 버린다. 그대로 붙인다. */
  oleTrailing?: Uint8Array;
}

/** 동영상 타입(표 124). */
export enum VideoKind {
  /** 로컬 동영상. "문서에 포함"을 켜면 영상이 EMBEDDING, 끄면 LINK 항목이다. */
  Local = 0,
  /** 웹 동영상. 퍼가기 태그만 저장한다. */
  Web = 1,
}

/**
 * 동영상 개체(`$vid`, 4.3.9.8). 도형별 레코드 VIDEO_DATA(0x062, 명세 표 122의 `HWPTAG_VIDEO_TDATA`)를 펼친 것이다.
 * 레코드는 동영상 타입 INT32 뒤에 타입별 속성이 온다. 개체 공통 속성은 다른 개체처럼 CTRL_HEADER에 있다.
 * SHAPE_COMPONENT에는 선·채우기·그림자가 없다(E66, `experiments/shape-video`).
 */
export type VideoControl = LocalVideoControl | WebVideoControl;

interface VideoBase extends ShapeBase {
  type: "video";
  /**
   * 썸네일 그림. {@link HwpDocument.binData}의 인덱스(파일의 BinData ID에서 1을 뺀 값)다. 한글 2024는 로컬
   * 동영상에 BMP, YouTube 동영상에 JPG를 EMBEDDING으로 넣었다.
   */
  thumbnailBinDataId: number;
  /** 타입별 속성 뒤의 바이트. 한글이 만든 레코드에는 없다. 그대로 붙인다. */
  videoTrailing?: Uint8Array;
}

/** 로컬 동영상(표 125). */
export interface LocalVideoControl extends VideoBase {
  videoKind: VideoKind.Local;
  /** 영상 파일. {@link HwpDocument.binData}의 인덱스다. 문서에 포함하면 EMBEDDING, 아니면 LINK 항목이다. */
  videoBinDataId: number;
}

/** 웹 동영상(표 126). */
export interface WebVideoControl extends VideoBase {
  videoKind: VideoKind.Web;
  /**
   * "동영상 태그" 칸에 넣은 퍼가기 태그(예: YouTube `<iframe …>`). 파일에는 명세에 없는 글자 수 UINT16 뒤에
   * WCHAR로 저장된다(정정 124).
   */
  webTag: string;
}

/**
 * 묶음(`$con`, HWPX `hp:container`). 명세는 묶음 개체 속성을 HWPTAG_SHAPE_COMPONENT_CONTAINER 레코드로
 * 적었지만 한글은 그 레코드를 쓰지 않는다. 묶음은 SHAPE_COMPONENT `$con` 하나이고, 렌더링 정보 뒤에 자식 수,
 * 자식 컨트롤 ID, 인스턴스 ID가 온다. 선·채우기·그림자는 없다. 자식은 그 SHAPE_COMPONENT의 자식
 * 레코드다(정정 107, E56, `experiments/shape-container`).
 *
 * 문단에 놓인 묶음은 `placement`가 있고, 묶음 안의 묶음은 없다({@link GroupChild}). 개체 요소 속성은
 * 한글이 만든 묶음에서 `0x80000`이고 안쪽 묶음은 bit 16이 켜진다.
 */
export interface ContainerControl
  extends Omit<
    ShapeBase,
    | "line"
    | "fill"
    | "shadow"
    | "instanceId"
    | "afterInstanceId"
    | "trailing"
    | "textBox"
    | "childRecords"
  > {
  type: "container";
  /** 묶인 개체. 파일의 자식 ID 배열은 이 순서대로 각 자식의 개체 ID로 쓴다. */
  children: GroupChild[];
  /** 자식 ID 배열 뒤의 UINT32. 묶음의 인스턴스 ID(HWPX `hp:container instid`)다. 명세에 없다. */
  instanceId: number;
  /** 인스턴스 ID 뒤의 바이트. 한글이 만든 묶음에는 없다. 그대로 붙인다. */
  containerTrailing?: Uint8Array;
}

/** 유니언의 각 타입에서 `placement`를 뺀다. */
type WithoutPlacement<T> = T extends unknown ? Omit<T, "placement"> : never;

/**
 * 묶음 안에서 모델로 읽지 못한 개체. 그 SHAPE_COMPONENT와 하위 레코드를 원본 그대로 둔다. `depth`는
 * SHAPE_COMPONENT가 0이다.
 */
export interface UnknownGroupChild {
  type: "unknown";
  records: RawChildRecord[];
}

/**
 * 묶음 안의 개체. 문단에 놓인 개체와 같은 타입에서 `placement`(CTRL_HEADER)만 없다. 파일에서는 개체 컨트롤
 * ID를 한 번만 쓴다. `groupLevel`은 묶인 깊이(묶음 바로 안이 1)이고 행렬 쌍 수는 groupLevel + 1이다.
 * `groupOffsetX`·`groupOffsetY`는 묶음 안 위치(HWPX `hp:offset`)다. `childRecords`의 `depth`는 이 개체의
 * SHAPE_COMPONENT가 0인 기준이다(문단에 놓인 개체의 CTRL_HEADER 기준과 같은 값이 된다).
 */
export type GroupChild =
  | WithoutPlacement<
      | PictureControl
      | LineControl
      | RectangleControl
      | EllipseControl
      | ArcControl
      | PolygonControl
      | CurveControl
      | OleControl
      | VideoControl
      | ContainerControl
    >
  | UnknownGroupChild;

export type DrawingControl =
  | PictureControl
  | LineControl
  | RectangleControl
  | EllipseControl
  | ArcControl
  | PolygonControl
  | CurveControl
  | ConnectLineControl
  | TextArtControl
  | OleControl
  | VideoControl
  | ContainerControl;

// ---------------------------------------------------------------------------
// 수식
// ---------------------------------------------------------------------------

export interface EquationControl {
  type: "equation";
  placement: ObjectPlacement;
  /** HWP 수식 스크립트. 예: `x = {-b +- sqrt {b^2 -4ac}} over {2a}`. */
  script: string;
  /** 기준선 오프셋, 퍼센트. */
  baseLine?: number;
  charSize?: HwpUnit;
  color?: Rgb;
  fontName?: string;
  lineMode?: number;
  /** 같은 수식의 LaTeX 표현. 있을 때만. */
  latex?: string;
}

// ---------------------------------------------------------------------------
// 주석, 머리말, 꼬리말
// ---------------------------------------------------------------------------

/** 머리말/꼬리말 대화상자의 "위치"(표 141 bit 0~1, HWPX `applyPageType`). 한글로 확인했다(정오표 E61). */
export enum HeaderFooterApplyTo {
  /** 양쪽. */
  Both = 0,
  /** 짝수 쪽. */
  Even = 1,
  /** 홀수 쪽. */
  Odd = 2,
}

/**
 * 머리말/꼬리말(표 140, 141). 한글은 CTRL_HEADER에 속성과 id를 쓰고, 명세 표 140의 텍스트 영역 폭·높이와
 * 참조 바이트는 LIST_HEADER 8바이트 뒤(`listTrailing`)에 쓴다(정오표 정정 112, E61).
 */
export interface HeaderFooterControl extends ParagraphList {
  type: "header" | "footer";
  applyTo: HeaderFooterApplyTo;
  /**
   * 속성(표 141)에서 모델이 해석하지 않는 비트(bit 2 이상). 한글 2024는 0을 쓰지만, 저장소의 다른 파일에는
   * 쓰레기 값으로 보이는 비트가 있다.
   */
  unknownBits?: number;
  /**
   * 속성 뒤 UINT32. 명세에 없고 HWPX `hp:header`·`hp:footer`의 `id`다. 한글은 만든 순서대로 1부터 매기고
   * 구역을 넘어 문서 전체에서 이어진다(E61). 없으면 쓰지 않는다.
   */
  id?: number;
  /** CTRL_HEADER에서 {@link id} 뒤의 바이트. 한글이 쓴 레코드에는 없다. 그대로 붙인다. */
  trailing?: Uint8Array;
  /**
   * LIST_HEADER에서 문단 리스트 헤더 8바이트 뒤의 바이트(한글은 26B). 앞에서부터 텍스트 영역 폭(HWPUNIT,
   * 용지 폭 − 왼쪽·오른쪽 여백), 높이(HWPUNIT, 머리말 또는 꼬리말 여백), 텍스트·번호 참조 BYTE 2개이고
   * HWPX `textWidth`, `textHeight`, `hasTextRef`, `hasNumRef`와 같다(E61). 한글은 편집 용지를 바꾸면 폭·높이를
   * 다시 계산하므로 모델 필드로 두지 않고 그대로 붙인다. 없으면 8바이트만 쓴다.
   */
  listTrailing?: Uint8Array;
}

/**
 * 각주/미주(4.3.10.4). 명세는 CTRL_HEADER에 8바이트를 쓴다고 적지만 한글은 ctrlId 뒤에 16바이트를 쓴다.
 * 번호 표시 12바이트({@link numberCache})와 인스턴스 id다(정오표 정정 113, E62).
 */
export interface NoteControl extends ParagraphList {
  type: "footnote" | "endnote";
  /**
   * ctrlId 뒤 12바이트. 번호 UINT16, 사용자 기호·앞 장식 문자·뒤 장식 문자 WCHAR, flag UINT32이고 HWPX
   * `number`, `userChar`, `prefixChar`, `suffixChar`, `flag`와 같다. flag의 bit 0~7은 번호 모양, bit 8은
   * 쪽마다 새로 시작이다. 한글은 저장할 때 번호·기호·장식 문자와 flag bit 0~8을 주석 모양과 자동 번호로 다시
   * 계산하고, flag bit 16~31은 그대로 둔다(E62). 다시 계산되는 값이라 모델 필드로 두지 않고 그대로 붙인다.
   * 번호는 주석 문단의 자동 번호(`autoNumber`)에 있다. {@link instanceId}와 함께 읽고 쓴다.
   */
  numberCache?: Uint8Array;
  /**
   * {@link numberCache} 뒤 UINT32. 명세에 없고 HWPX `instId`다. 한글은 파일을 저장할 때 이 값을 그대로
   * 둔다(E62). 없으면 {@link numberCache}와 함께 쓰지 않는다.
   */
  instanceId?: number;
  /** CTRL_HEADER에서 {@link instanceId} 뒤의 바이트, 또는 16바이트가 안 되는 레코드의 ctrlId 뒤 전부. 그대로 붙인다. */
  trailing?: Uint8Array;
  /**
   * LIST_HEADER에서 문단 리스트 헤더 8바이트 뒤의 바이트(한글은 8B, 모두 0). HWPX `subList`의 `textWidth`,
   * `textHeight`(0)로 보인다. 해석하지 않고 그대로 붙인다.
   */
  listTrailing?: Uint8Array;
}

// ---------------------------------------------------------------------------
// 쪽 수준 컨트롤
// ---------------------------------------------------------------------------

export enum AutoNumberKind {
  Page = 0,
  Footnote = 1,
  Endnote = 2,
  Picture = 3,
  Table = 4,
  Equation = 5,
  /** 6: 전체 쪽 수. 명세 표 143에 없다. 한글은 HWPX `numType="TOTAL_PAGE"`로 읽는다(정오표 E63). */
  TotalPage = 6,
}

/**
 * 자동 번호(표 142, 143). ctrlId 뒤 12바이트를 한글로 확인했다(정오표 E63). 쪽 번호 넣기, 캡션의 그림·표
 * 번호, 각주·미주 문단의 번호가 이 컨트롤이다. HWPX `hp:autoNum`의 `num`, `numType`과
 * `hp:autoNumFormat`의 `type`, `userChar`, `prefixChar`, `suffixChar`, `supscript`다.
 */
export interface AutoNumberControl {
  type: "autoNumber";
  /** bit 0~3. */
  numberKind: AutoNumberKind;
  /** bit 4~11. 표 134의 번호 모양. */
  numberFormat: NumberFormat;
  /** 번호(UINT16). 한글은 다시 저장할 때 그대로 둔다. 없으면 1로 쓴다. */
  number?: number;
  /** 번호 모양이 사용자 지정 문자일 때의 문자(WCHAR 하나). */
  userChar?: string;
  /** 번호 앞·뒤 장식 문자(WCHAR 하나씩). 각주 번호는 주석 모양의 장식 문자를 옮긴 것이다. */
  prefix?: string;
  suffix?: string;
  /** bit 12. 번호를 위 첨자로 쓴다. 각주는 주석 모양 대화상자의 번호 속성 "작게"다. */
  supscript?: boolean;
  /** 속성에서 모델이 해석하지 않는 비트(bit 13 이상). 한글은 그대로 둔다. 쓸 때 OR로 합친다. */
  unknownBits?: number;
  /** CTRL_HEADER에서 12바이트 뒤의 바이트. 한글은 쓰지 않고 다시 저장하면 버린다. 그대로 붙인다. */
  trailing?: Uint8Array;
}

/**
 * 새 번호 지정(표 144). 한글 "새 번호로 시작" 대화상자와 쪽 번호 매기기의 시작 번호가 만든다(정오표 E63).
 * HWPX `hp:newNum`의 `numType`, `num`이다.
 */
export interface NewNumberControl {
  type: "newNumber";
  /** bit 0~3. 대화상자는 0~5를 만든다. */
  numberKind: AutoNumberKind;
  /** 번호(UINT16). 대화상자는 0~65535를 받는다. */
  startNumber: number;
  /** 속성에서 모델이 해석하지 않는 비트(bit 4 이상). 한글은 그대로 둔다. 쓸 때 OR로 합친다. */
  unknownBits?: number;
  /** CTRL_HEADER에서 번호 뒤의 바이트. 한글은 쓰지 않고 다시 저장하면 버린다. 그대로 붙인다. */
  trailing?: Uint8Array;
}

/** 쪽 번호 위치(표 148 bit 8~11). HWPX `hp:pageNum`의 `pos`다. */
export enum PageNumberPosition {
  None = 0,
  TopLeft = 1,
  TopCenter = 2,
  TopRight = 3,
  BottomLeft = 4,
  BottomCenter = 5,
  BottomRight = 6,
  OutsideTop = 7,
  OutsideBottom = 8,
  InsideTop = 9,
  InsideBottom = 10,
}

/**
 * 쪽 번호 위치(표 147, 148). 한글 "쪽 번호 매기기" 대화상자가 만든다(정오표 E63). HWPX `hp:pageNum`의
 * `pos`, `formatType`, `sideChar`다. 시작 번호는 이 컨트롤이 아니라 따로 넣는 새 번호 지정(`newNumber`)이다.
 */
export interface PageNumberPositionControl {
  type: "pageNumberPosition";
  /** bit 8~11. */
  position: PageNumberPosition;
  /** bit 0~7. 표 134의 번호 모양. */
  numberFormat: NumberFormat;
  /**
   * 사용자 기호, 앞·뒤 장식 문자(WCHAR 하나씩). 한글 대화상자는 만들지 않고 0을 쓴다. HWPX에는 없다.
   * 파일에 있으면 한글은 그대로 둔다.
   */
  userChar?: string;
  prefix?: string;
  suffix?: string;
  /**
   * 넷째 WCHAR. 명세는 항상 "-"라고 적었지만, 대화상자의 "줄표 넣기"를 끄면 0을 쓴다. HWPX `sideChar`다.
   * 없으면 0을 쓴다.
   */
  sideChar?: string;
  /** 속성에서 모델이 해석하지 않는 비트(bit 12 이상). 한글은 그대로 둔다. 쓸 때 OR로 합친다. */
  unknownBits?: number;
  /** CTRL_HEADER에서 12바이트 뒤의 바이트. 그대로 붙인다. */
  trailing?: Uint8Array;
}

/** 현재 쪽만 감추기(표 145). 비트 0~5를 한글로 확인했다(정오표 E24). */
export interface PageHidingControl {
  type: "pageHiding";
  hideHeader?: boolean;
  hideFooter?: boolean;
  hideMasterPage?: boolean;
  hideBorder?: boolean;
  hideFill?: boolean;
  hidePageNumber?: boolean;
  /** 속성에서 모델이 해석하지 않는 비트(bit 6 이상). 쓸 때 OR로 합친다. */
  unknownBits?: number;
  /** CTRL_HEADER에서 속성 뒤의 바이트. 그대로 붙인다. */
  trailing?: Uint8Array;
}

/** 홀/짝수 조정의 적용 쪽(표 146 bit 0~1). HWPX `hp:pageNumCtrl`의 `pageStartsOn`이다. */
export enum PageStartsOn {
  Both = 0,
  Even = 1,
  Odd = 2,
}

/**
 * 홀/짝수 조정(표 146). 한글 2024에는 이 컨트롤을 만드는 메뉴와 액션이 없다. 바이트를 고친 파일을 한글은
 * 그대로 읽고 다시 저장한다(정오표 E63).
 */
export interface PageOddEvenAdjustControl {
  type: "pageOddEvenAdjust";
  /** bit 0~1. */
  pageStartsOn: PageStartsOn;
  /** 속성에서 모델이 해석하지 않는 비트(bit 2 이상). 한글은 그대로 둔다. 쓸 때 OR로 합친다. */
  unknownBits?: number;
  /** CTRL_HEADER에서 속성 뒤의 바이트. 그대로 붙인다. */
  trailing?: Uint8Array;
}

/**
 * 찾아보기 표식(표 149). 한글 "색인 표시" 대화상자가 만든다. HWPX `hp:indexmark`의 `firstKey`,
 * `secondKey`다(정오표 정정 114, E63).
 */
export interface IndexMarkControl {
  type: "indexMark";
  keyword1: string;
  /** 두 번째 낱말. 없으면 빈 문자열로 쓴다. */
  keyword2?: string;
  /**
   * 두 번째 낱말 뒤의 바이트. 명세는 UINT16 dummy라고 적었지만 한글은 4바이트를 쓴다. 새로 넣을 때
   * `FF FF FF FF`, 파일을 열어 다시 저장할 때 0을 쓴다. 없으면 `FF FF FF FF`를 쓴다.
   */
  trailing?: Uint8Array;
}

/**
 * 책갈피(4.3.10.11). 이름은 CTRL_HEADER 아래 CTRL_DATA의 파라미터 셋(ID 0x021B)에 아이템 0x4000(문자열)으로
 * 있다(정오표 정정 115, E63). 블록 책갈피는 이 컨트롤이 아니라 필드(`%bmk`)다.
 */
export interface BookmarkControl {
  type: "bookmark";
  name: string;
  /** CTRL_HEADER에서 ctrlId 뒤의 바이트. 한글은 쓰지 않고 다시 저장하면 버린다. 그대로 붙인다. */
  trailing?: Uint8Array;
  /**
   * CTRL_DATA가 책갈피 이름 하나만 담은 파라미터 셋으로 읽히지 않을 때 그 페이로드 전체. 있으면
   * {@link name} 대신 그대로 쓴다. 한글이 만든 파일에는 없다.
   */
  ctrlData?: Uint8Array;
  /** CTRL_DATA에서 이름 아이템 뒤의 바이트. 한글은 다시 저장하면 버린다. 그대로 붙인다. */
  ctrlDataTrailing?: Uint8Array;
}

// ---------------------------------------------------------------------------
// 필드
// ---------------------------------------------------------------------------

/**
 * 필드 종류. 명세 표 128 「필드 컨트롤 ID」의 순서와 같다. 종류는 문단 텍스트의 필드 시작 문자(0x03) 뒤
 * ctrlId(HWPX `fieldid`)로 정한다. CTRL_HEADER의 ctrlId는 메모와 교정 부호에서 `%unk`라 종류를 가리지
 * 못한다(정오표 71, 정정 120).
 */
export enum FieldKind {
  /** `%unk`. */
  Unknown = 0,
  /** `%dte` 현재 날짜/시간(날짜 코드). */
  Date = 1,
  /** `%ddt` 문서 날짜/시간(필드 입력의 "작성한 날짜"). */
  DocDate = 2,
  /** `%pat` 파일 이름/경로. */
  Path = 3,
  /** `%bmk` 블록 책갈피. */
  Bookmark = 4,
  /** `%mmg` 메일 머지. */
  MailMerge = 5,
  /** `%xrf` 상호 참조. */
  CrossRef = 6,
  /** `%fmu` 표 계산식. */
  Formula = 7,
  /** `%clk` 누름틀. */
  ClickHere = 8,
  /** `%smr` 문서 요약. */
  Summary = 9,
  /** `%usr` 사용자 정보. */
  UserInfo = 10,
  /** `%hlk` 하이퍼링크. */
  HyperLink = 11,
  /** `%sig` 교정 부호: 넣음표, 띄움표, 부호 넣음표, 줄 바꿈표, 줄 비움표. */
  RevisionSign = 12,
  /** `%%*d` 교정 부호: 지움표. */
  RevisionDelete = 13,
  /** `%%*a` 교정 부호: 붙임표. */
  RevisionAttach = 14,
  /** `%%*C` 교정 부호: 뺌표. */
  RevisionClipping = 15,
  /** `%%*S` 교정 부호: 톱니표. */
  RevisionSawtooth = 16,
  /** `%%*T` 교정 부호: 생각표. */
  RevisionThinking = 17,
  /** `%%*P` 교정 부호: 칭찬표. */
  RevisionPraise = 18,
  /** `%%*L` 교정 부호: 줄표. */
  RevisionLine = 19,
  /** `%%*c` 교정 부호: 고침표. */
  RevisionSimpleChange = 20,
  /** `%%*h` 교정 부호 하이퍼링크. 한글 2024 교정 부호 대화상자의 20가지는 만들지 않는다. */
  RevisionHyperLink = 21,
  /** `%%*A` 교정 부호: 줄 붙임표. */
  RevisionLineAttach = 22,
  /** `%%*i` 교정 부호: 줄 이음표. 필드가 문단 경계를 넘는다. */
  RevisionLineLink = 23,
  /** `%%*t` 교정 부호: 줄 서로 바꿈표. 필드가 문단 경계를 넘는다. */
  RevisionLineTransfer = 24,
  /** `%%*r` 교정 부호: 오른 자리 옮김표. */
  RevisionRightMove = 25,
  /** `%%*l` 교정 부호: 왼 자리 옮김표. */
  RevisionLeftMove = 26,
  /** `%%*n` 교정 부호: 자리 바꿈표. */
  RevisionTransfer = 27,
  /** `%%*e` 교정 부호 단순 넣기. 한글 2024 교정 부호 대화상자의 20가지는 만들지 않는다. */
  RevisionSimpleInsert = 28,
  /** `%spl` 줄 서로 바꿈표가 둘째 문단 맨 앞에 함께 만드는 빈 필드. */
  RevisionSplit = 29,
  /** `%%mr` 교정 부호: 메모 고침표. 메모가 함께 생긴다. */
  RevisionChange = 30,
  /** `%%me` 메모. */
  Memo = 31,
  /** `%cpr` 개인 정보 보호. */
  PrivateInfoSecurity = 32,
  /** `%toc` 차례. */
  TableOfContents = 33,
}

/** 하이퍼링크 필드 업데이트 때 글자 속성 업데이트 종류(표 153 bit 11~14). 비트 플래그다. */
export const HyperlinkUpdateKind = {
  /** 열어보지 않은 링크. */
  NotVisited: 0x1,
  /** 열어본 링크. 한글에서 링크로 이동하면 이 값만 남는다. */
  Visited: 0x2,
  /** 링크 생성. 한글이 새로 넣은 하이퍼링크는 `NotVisited | Created`(5)다. */
  Created: 0x4,
} as const;

/**
 * 필드는 텍스트 구간에 걸쳐 있다. 바이너리 포맷에서는 `fieldBegin` /
 * `fieldEnd` 제어 문자 쌍이고, HWPX도 같은 방식으로 모델링한다. 이 모델은
 * 왕복이 정확하도록 쌍을 유지하지만, `createHyperlink`는 둘을 한꺼번에 내보내는
 * 편의 기능을 제공한다.
 *
 * 필드 시작 CTRL_HEADER(표 152)는 속성, 기타 속성, 명령, 고유 아이디 뒤에 명세에 없는 UINT32(`zOrder`)가
 * 더 있다(정정 120). 이보다 짧은 레코드는 `unknown` 컨트롤로 원본을 보존한다.
 */
export interface FieldBeginControl {
  type: "fieldBegin";
  fieldKind: FieldKind;
  /** 이것과 짝인 `fieldEnd`를 잇는 안정적인 id. */
  id: number;
  /**
   * 필드 이름. 누름틀의 "필드 이름"과 블록 책갈피의 이름이고, CTRL_DATA의 이름 파라미터 셋(정정 115와 같은
   * 형식)에 있다. HWPX `name`이다. 없으면 CTRL_DATA를 쓰지 않는다.
   */
  name?: string;
  /** 필드 명령 문자열(각 필드 종류의 고유 정보). 예: 하이퍼링크의 `URL;1;0;0;`, 문서 요약의 `$author`. */
  command?: string;
  /** 문서 안 고유 아이디(UINT32, HWPX `id`). 없으면 0을 쓰고, 한글은 다시 저장할 때 새 값을 매긴다. */
  instanceId?: number;
  /** 읽기 전용 상태에서도 수정할 수 있다(표 153 bit 0, HWPX `editable`). */
  editable?: boolean;
  /** 필드 내용이 수정됐다(표 153 bit 15, HWPX `dirty`). */
  dirty?: boolean;
  /**
   * 하이퍼링크 필드 업데이트 때 글자 속성 업데이트 종류(표 153 bit 11~14). {@link HyperlinkUpdateKind}의
   * 비트를 합친 0~15 값이다.
   */
  hyperlinkUpdate?: number;
  /**
   * CTRL_HEADER의 ctrlId가 종류의 기본값과 다를 때만 둔다. 기본값은 메모와 교정 부호에서 `%unk`, 나머지는
   * 종류의 ctrlId다(정오표 71, 정정 120).
   */
  ctrlId?: string;
  /** 속성(표 153)에서 모델이 해석하지 않는 비트. 한글은 그대로 둔다. 쓸 때 OR로 합친다. */
  unknownBits?: number;
  /**
   * 기타 속성 1바이트(HWPX `Prop` 파라미터). 없으면 한글이 그 종류에 쓰는 값을 쓴다: 누름틀 9, 블록 책갈피
   * 2, 하이퍼링크·상호 참조·메모·교정 부호 0, 나머지 8(정정 120).
   */
  extraProperties?: number;
  /**
   * 고유 아이디 뒤의 UINT32(HWPX `zorder`). 메모와 교정 부호는 메모 번호와 같은 1부터의 번호이고 나머지는
   * 0이다(HWPX에서는 −1). 없으면 0을 쓴다.
   */
  zOrder?: number;
  /** `zOrder` 뒤의 바이트. 한글은 다시 저장할 때 버린다. 그대로 붙인다. */
  trailing?: Uint8Array;
  /** CTRL_DATA가 이름 하나만 담은 파라미터 셋으로 읽히지 않을 때 그 페이로드 전체. 있으면 그대로 쓴다. */
  ctrlData?: Uint8Array;
  /** CTRL_DATA에서 이름 아이템 뒤의 바이트. 그대로 붙인다. */
  ctrlDataTrailing?: Uint8Array;
  /**
   * 문단 텍스트에서 필드 시작 문자 뒤의 코드 단위 6개. 종류의 ctrlId와 0 넷이라는 기본값과 다를 때만 둔다.
   */
  textData?: number[];
}

export interface FieldEndControl {
  type: "fieldEnd";
  id: number;
  /** 문단 텍스트에서 필드 끝 문자 뒤의 코드 단위 6개. 없으면 0으로 채운다. 뜻은 모른다. */
  textData?: number[];
}

// ---------------------------------------------------------------------------
// 그 밖의 텍스트 컨트롤
// ---------------------------------------------------------------------------

/** 덧말의 위치(표 151). HWPX `hp:dutmal`의 `posType`이다. */
export enum DutmalPosition {
  Top = 0,
  Bottom = 1,
  /** 명세의 "가운데". 한글 대화상자는 만들지 않고, HWPX에는 이 값을 나타낼 `posType`이 없다. */
  Center = 2,
}

/**
 * 덧말(표 151). 한글 "덧말 넣기" 대화상자가 만든다. 필드는 명세 순서와 같고 두 문자열의 길이만 가변이다
 * (정오표 E63). HWPX `hp:dutmal`의 `mainText`, `subText`, `posType`, `szRatio`, `option`, `styleIDRef`,
 * `align`이다.
 */
export interface DutmalControl {
  type: "dutmal";
  mainText: string;
  subText: string;
  /** UINT32. 대화상자는 위(0)와 아래(1)만 만든다. */
  position: DutmalPosition;
  /** 덧말 글자 크기 비율(UINT32, %). 대화상자는 0을 쓴다. 없으면 0을 쓴다. */
  fontSizeRatio?: number;
  /** option bit 2. 대화상자에서 덧말 스타일을 "(없음)" 말고 골랐다. */
  applyStyle?: boolean;
  /** 덧말 스타일 ID(UINT32, 0부터). {@link applyStyle}이 없으면 한글은 0을 쓴다. */
  styleId?: number;
  /** 정렬(UINT32). 문단 정렬과 같은 값이다. 대화상자는 가운데(3)를 쓴다. 없으면 3을 쓴다. */
  align?: Align;
  /** option에서 모델이 해석하지 않는 비트(bit 2 말고 전부). 한글은 그대로 둔다. 쓸 때 OR로 합친다. */
  unknownOptionBits?: number;
  /** CTRL_HEADER에서 정렬 뒤의 바이트. 한글은 다시 저장하면 버린다. 그대로 붙인다. */
  trailing?: Uint8Array;
}

/** 글자 겹치기의 겹치기 종류(표 150 테두리 타입). 한글 대화상자의 14가지이고 HWPX `circleType`이다. */
export enum ComposeCircleType {
  /** 모양 없이 글자만 겹친다. HWPX `CHAR`. */
  Char = 0,
  Circle = 1,
  ReversalCircle = 2,
  Rectangle = 3,
  ReversalRectangle = 4,
  Triangle = 5,
  ReversalTriangle = 6,
  Light = 7,
  Rhombus = 8,
  ReversalRhombus = 9,
  RoundedRectangle = 10,
  EmptyCirculateTriangle = 11,
  ThinCirculateTriangle = 12,
  ThickCirculateTriangle = 13,
}

/**
 * 글자 겹치기(표 150). 한글 "글자 겹치기" 대화상자가 만든다(정오표 E63). 레코드 배치는 명세와 같다.
 * HWPX `hp:compose`의 `circleType`, `charSz`, `composeType`, `charPrCnt`, `hp:charPr`다.
 */
export interface ComposeControl {
  type: "compose";
  /**
   * 레코드의 "겹칠 글자" 그대로. 한글은 대화상자에 넣은 글자를 그대로 쓰지 않고 바꿔 쓴다. 겹치기 종류의
   * 모양 글자를 앞에 두거나(모양 없음은 U+3000, 삼각형은 U+25B3), 모양과 글자를 합친 문자(①, 또는 U+F0289
   * 같은 PUA 문자)로 쓴다. HWPX `composeText`는 바꾸기 전 글자다.
   */
  chars: string;
  /** 테두리 타입(UINT8). 대화상자는 0~13을 만든다. */
  circleType: ComposeCircleType;
  /**
   * 내부 글자 크기(INT8). 대화상자의 글자 크기 조절 50~150%(10% 단위)가 −8~2다(100%는 −3). 한글은 2보다
   * 큰 값을 2로 읽는다.
   */
  charSize: number;
  /**
   * 테두리 내부 글자 펼침(UINT8). 대화상자의 "모양 안에 글자 겹치기"를 켜면 1(HWPX `OVERLAP`), 끄면
   * 0(`SPREAD`).
   */
  composeType: number;
  /**
   * 테두리 내부 글자의 글자 모양 ID(UINT32, 0부터). 한글은 항상 10칸을 쓰고 빈 칸은 −1(0xFFFFFFFF)이다.
   * 개수가 10이 아닌 레코드를 한글은 10칸으로 다시 쓴다.
   */
  charShapeIds: number[];
  /** CTRL_HEADER에서 글자 모양 ID 배열 뒤의 바이트. 그대로 붙인다. */
  trailing?: Uint8Array;
}

/**
 * 숨은 설명(4.3.10.14). CTRL_HEADER는 ctrlId만, LIST_HEADER는 16바이트(헤더 8바이트 + 0 8바이트)다(정오표 E63).
 */
export interface HiddenCommentControl extends ParagraphList {
  type: "hiddenComment";
  /** CTRL_HEADER에서 ctrlId 뒤의 바이트. 한글은 다시 저장하면 버린다. 그대로 붙인다. */
  trailing?: Uint8Array;
  /**
   * 문단 텍스트에서 이 컨트롤을 가리키는 제어 문자. 명세 표 6은 15(0x0F)지만 한글은 23(0x17)을 쓰고,
   * 읽은 값은 그대로 둔다(정정 116). 없으면 23으로 쓴다.
   */
  charCode?: number;
  /** LIST_HEADER에서 문단 리스트 헤더 8바이트 뒤의 바이트. 해석하지 않고 그대로 붙인다. */
  listTrailing?: Uint8Array;
}

export interface MemoControl {
  type: "memo";
  memoShapeId: number;
  paragraphs: Paragraph[];
  author?: string;
  created?: string;
}

/** 양식 컨트롤 (버튼, 편집 상자, 콤보 상자 등). */
export interface FormObjectControl {
  type: "formObject";
  formKind: number;
  name: string;
  properties: Record<string, string | number | boolean>;
  placement: ObjectPlacement;
}

/** 모델이 해석하지 않는 컨트롤 하위 레코드. */
export interface RawChildRecord {
  tagId: number;
  /** 컨트롤 CTRL_HEADER 기준 깊이. 직계 자식이 0이다. */
  depth: number;
  payload: Uint8Array;
}

/** 프레임은 파싱했지만 본문은 못 한 것. 왕복을 위해 보관한다. */
export interface UnknownControl {
  type: "unknown";
  ctrlId: string;
  /**
   * 라이터가 그대로 다시 내보낼 수 있도록 남긴 원시 레코드 페이로드. `placement`를 읽은
   * 그리기 개체(`gso `)는 CTRL_HEADER를 `placement`로 쓰므로 이 값을 두지 않는다.
   */
  raw?: Uint8Array;
  /**
   * CTRL_HEADER 아래의 레코드(그리기 개체의 SHAPE_COMPONENT, 글상자 문단, 수식 등)를 문서
   * 순서대로 보존한 것. `depth`는 CTRL_HEADER의 직계 자식이 0이다. `placement.caption`으로
   * 읽은 캡션 레코드와 `shapeComponent`로 읽은 SHAPE_COMPONENT 레코드는 여기에 넣지 않는다.
   * SHAPE_COMPONENT의 자식(글상자, 도형별 레코드)은 여기에 남는다.
   */
  childRecords?: RawChildRecord[];
  /** 텍스트에서 이 컨트롤을 가리키는 제어 문자. 없으면 11(그리기 개체)로 쓴다. */
  charCode?: number;
  /**
   * 문단 텍스트에서 제어 문자 뒤의 코드 단위 6개. ctrlId와 0 넷이라는 기본값과 다를 때만 둔다. 예: 필드
   * 시작 레코드가 짧아 이 컨트롤로 둔 메모 필드는 텍스트 쪽 ctrlId가 `%%me`다.
   */
  textData?: number[];
  placement?: ObjectPlacement;
  /**
   * 그리기 개체(`gso `)의 SHAPE_COMPONENT. 있으면 캡션 다음, `childRecords` 앞에 CTRL_HEADER의
   * 직계 자식으로 쓴다. 레코드가 짧거나 ID가 두 번 오지 않는 등 해석할 수 없으면 두지 않고
   * 레코드를 `childRecords`에 그대로 남긴다.
   */
  shapeComponent?: ShapeComponent;
}

// ---------------------------------------------------------------------------
// 인라인 항목
// ---------------------------------------------------------------------------

export interface TextItem {
  type: "text";
  value: string;
}

export interface TabItem {
  type: "tab";
  width?: HwpUnit;
  leader?: LineStyle;
  /**
   * 문단 텍스트에서 탭 문자 뒤의 코드 단위 6개. 앞 2개는 폭이고 쓸 때 {@link width}로 덮는다.
   * 한글은 셋째 코드 단위에 `0x0100`을 쓰지만 뜻은 모른다. 없으면 폭 뒤를 0으로 채운다.
   */
  textData?: number[];
}

/** 부드러운 줄바꿈(Shift+Enter) — 새 문단을 시작하지 않는다. */
export interface LineBreakItem {
  type: "lineBreak";
}

/** 문단 안의 명시적 단 나눔. */
export interface ColumnBreakItem {
  type: "columnBreak";
}

/** 문단 안의 강제 쪽 나눔. */
export interface PageBreakItem {
  type: "pageBreak";
}

/** 묶음 빈칸, 고정폭 빈칸, 하이픈 컨트롤. */
export interface SpecialCharItem {
  type: "specialChar";
  char: "nbsp" | "fixedWidthSpace" | "hyphen" | "titleMark";
  /**
   * `titleMark`(0x08, 제목 차례 표시)의 문자 뒤 코드 단위 6개. 한글 2024는 바이트로 `titM`과 0을 쓴다(E64).
   * 이 기본값과 다를 때만 둔다.
   */
  textData?: number[];
}

export type Control =
  | TableControl
  | DrawingControl
  | EquationControl
  | HeaderFooterControl
  | NoteControl
  | AutoNumberControl
  | NewNumberControl
  | PageNumberPositionControl
  | PageHidingControl
  | PageOddEvenAdjustControl
  | IndexMarkControl
  | BookmarkControl
  | FieldBeginControl
  | FieldEndControl
  | DutmalControl
  | ComposeControl
  | HiddenCommentControl
  | MemoControl
  | FormObjectControl
  | UnknownControl;

export type InlineItem =
  | TextItem
  | TabItem
  | LineBreakItem
  | ColumnBreakItem
  | PageBreakItem
  | SpecialCharItem
  | Control;

/** 글자 모양 하나를 공유하는 최대 길이의 텍스트 구간. */
export interface Run {
  /** {@link HwpDocument.charShapes}의 인덱스. */
  charShapeId: number;
  items: InlineItem[];
}

export interface Paragraph {
  /** {@link HwpDocument.paraShapes}의 인덱스. */
  paraShapeId: number;
  /** {@link HwpDocument.styles}의 인덱스. */
  styleId: number;
  runs: Run[];
  /** 이 문단을 새 쪽에서 시작한다. */
  pageBreak?: boolean;
  /** 이 문단을 다음 단에서 시작한다. */
  columnBreak?: boolean;
  /**
   * 문단 머리 단 나누기 종류에서 모델이 해석하지 않는 비트. 쓸 때 OR로 합친다.
   * 0x01(구역 나누기)은 구역 첫 문단에, 0x02(다단 나누기)는 `cold`를 가진 문단에 붙는다.
   */
  divideSortUnknownBits?: number;
  /** 앞 문단의 목록 번호를 이어간다. */
  merged?: boolean;
  /** 개요 번호 매기기를 위한 명시적 목록 수준 재정의. */
  listLevel?: number;
  /** 왕복에서 보존되는 안정적인 id. */
  id?: number;
  /** 변경 추적 병합 문단 여부(UINT16, 5.0.3.2+). 뜻을 다 알지 못해 값 그대로 둔다. 0이면 생략. */
  trackChangeMerged?: number;
  /**
   * 한글이 마지막으로 조판한 줄 배치 캐시. 읽은 그대로 다시 쓴다.
   * 없으면(새로 만든 문단) 코덱이 필요한 경우에만 만들어 쓴다. 텍스트를 고쳐도 갱신하지 않는다.
   */
  lineSegments?: LineSegment[];
  /** 텍스트 구간 표시(형광펜, 교정 부호 등). 구간끼리 겹칠 수 있다. */
  rangeTags?: RangeTag[];
  /**
   * 문단 끝 글자(0x0D)의 글자 모양. 마지막 run과 다를 때만 둔다. 한글은 문단 끝에 글자 모양을
   * 따로 붙이기도 한다. 빈 문단은 이 필드 대신 유일한 run의 `charShapeId`가 문단 끝 글자 모양이다.
   */
  paraEndCharShapeId?: number;
  /**
   * 구역 첫 문단에서 구역 정의·단 정의 컨트롤 자리의 글자 모양. 첫 run과 다를 때만 둔다.
   * 쓸 때 이 자리는 코덱이 만들므로 run이 아닌 이 필드로 보존한다.
   */
  sectionControlCharShapeId?: number;
}

/** 줄 배치 캐시 한 칸(줄 하나, 또는 줄 안의 세그먼트 하나). 길이는 HWPUNIT. */
export interface LineSegment {
  /** 이 줄이 시작하는 글자 위치. */
  textStart: number;
  /** 줄의 세로 위치. */
  y: number;
  height: number;
  textHeight: number;
  /** 줄의 세로 위치에서 베이스라인까지 거리. */
  baselineGap: number;
  lineSpacing: number;
  /** 단 안에서의 시작 위치. */
  x: number;
  width: number;
  /** 쪽/단 첫 줄, 빈 세그먼트 등 조판 표시 비트. */
  flags: LineSegmentFlag;
}

export interface LineSegmentFlag {
  /** 페이지의 첫 줄인지 여부 */
  firstLineInPage?: boolean;
  /** 컬럼의 첫 줄인지 여부 */
  firstLineInColumn?: boolean;
  /** 텍스트가 배열되지 않은 빈 세그먼트인지 여부 */
  emptySegment?: boolean;
  /** 줄의 첫 세그먼트인지 여부 */
  firstSegmentInLine?: boolean;
  /** 줄의 마지막 세그먼트인지 */
  lastSegmentInLine?: boolean;
  /** 줄의 마지막에 auto-hyphenation이 수행되었는지 여부 */
  autoHyphenation?: boolean;
  /** indentation 여부 */
  indentation?: boolean;
  /** 문단 머리 모양 적용 */
  headingApplied?: boolean;
  /** 구현상의 편의를 위한 property */
  unknownBits?: number;
}

/**
 * 영역 태그의 종류(태그 상위 8비트). 한글로 확인한 값만 둔다(정오표 72, E29).
 * 파일의 다른 값도 그대로 읽고 쓴다.
 */
export enum RangeTagKind {
  /** 형광펜. 데이터는 형광펜 색 COLORREF(`0x00BBGGRR`)의 아래 3바이트다. */
  Highlight = 2,
}

/**
 * 문단의 영역 태그(표 63). 한글은 형광펜을 종류 2로 저장한다(정오표 72, E29). 명세가 함께 적은
 * 교정 부호는 한글 2024에서 20가지 모두 필드로 저장됐고, 변경 내용 추적의 글자 넣기도 영역 태그를 쓰지 않았다.
 */
export interface RangeTag {
  /** 구간 시작 글자 위치. PARA_TEXT 코드 단위이고 컨트롤 문자의 8칸도 센다. */
  start: number;
  /** 구간 끝 글자 위치. 이 위치의 글자는 구간에 들지 않는다. */
  end: number;
  /** 종류(0~255). {@link RangeTagKind} 밖의 값은 뜻을 모른다. */
  kind: RangeTagKind;
  /** 종류별 데이터(24비트). 형광펜은 색 COLORREF(`0x00BBGGRR`)의 아래 3바이트다. */
  data: number;
}
