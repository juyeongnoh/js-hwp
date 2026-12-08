/**
 * 구역 — 쪽 기하와 그 안을 흐르는 문단 스트림.
 */

import type { Rgb } from './color.js'
import type { NumberFormat } from './docinfo.js'
import type { LineStyle } from './docinfo.js'
import type { Paragraph, ParagraphList } from './controls.js'
import type { HalfHwpUnit, HwpUnit } from './units.js'

export interface PageMargins {
  left: HwpUnit
  right: HwpUnit
  top: HwpUnit
  bottom: HwpUnit
  /** 용지 위쪽에서 머리말까지의 거리. */
  header: HwpUnit
  /** 용지 아래쪽에서 꼬리말까지의 거리. */
  footer: HwpUnit
  /** 제본 여백. */
  gutter: HwpUnit
}

/** 편집 용지 대화상자의 "제본"(표 132 bit 1~2). 세 값을 한글로 확인했다(정오표 E57). */
export enum GutterKind {
  /** 한쪽. */
  LeftOnly = 0,
  /** 맞쪽. 대화상자의 안쪽 여백은 {@link PageMargins.left}, 바깥쪽은 `right`에 저장한다. */
  LeftRight = 1,
  /** 위로. */
  TopBottom = 2,
}

export interface PageDef {
  /** 용지 폭. 가로 방향이어도 세로 방향일 때의 값 그대로다. */
  width: HwpUnit
  /** 용지 길이. 가로 방향이어도 세로 방향일 때의 값 그대로다. */
  height: HwpUnit
  margins: PageMargins
  /** 용지 방향 가로(bit 0). 한글은 폭과 길이를 바꿔 쓰지 않는다(정오표 E57). */
  landscape: boolean
  gutterKind: GutterKind
  /** 속성(표 132)에서 모델이 해석하지 않는 비트(bit 3 이상). 쓸 때 OR로 합친다. */
  unknownBits?: number
}

export enum ColumnKind {
  Normal = 0,
  Distribute = 1,
  Parallel = 2,
}

export enum ColumnDirection {
  /** 왼쪽부터. */
  Left = 0,
  /** 오른쪽부터. */
  Right = 1,
  /** 맞쪽. */
  Both = 2,
}

/**
 * 단 정의(표 138, 139). 한글 2024 단 설정 대화상자로 확인했다(정오표 정정 111, E60).
 */
export interface ColumnDef {
  /** 단 개수(속성 bit 2~9). 대화상자는 A4 본문 폭 150mm에서 1~14만 받는다. */
  count: number
  kind: ColumnKind
  /** 단 방향(bit 10~11): 왼쪽부터, 오른쪽부터, 맞쪽. */
  direction?: ColumnDirection
  /**
   * 단 사이 간격(HWPUNIT, HWPX `sameGap`). 너비가 다를 때도 마지막으로 정한 같은 간격이 남는다.
   */
  gap?: HwpUnit
  /** 단 너비 동일하게(bit 12). 끄면 {@link columns}가 있다. */
  sameWidth?: boolean
  /**
   * 너비가 다를 때 단마다의 너비와 그 뒤 간격(HWPX `hp:colSz`). **HWPUNIT가 아니라 단 영역 폭을 32768로 본
   * 비율**이다. 한글은 너비와 간격의 합이 32768이 되게 쓴다. 마지막 단의 간격은 파일에 없어 비워 둔다
   * (HWPX는 0으로 쓴다).
   */
  columns?: { width: number; gap?: number }[]
  /** 단 구분선. 없으면 종류·굵기·색 모두 0으로 쓴다. */
  separator?: { style: LineStyle; width: number; color: Rgb }
  /**
   * 모델이 해석하지 않는 속성 비트: 첫 UINT16의 bit 13~15와 둘째 UINT16(bit 16~31). 한글이 켜는 것은
   * 보지 못했다. 쓸 때 OR로 합친다.
   */
  unknownBits?: number
  /** 색 뒤의 바이트. 한글이 쓴 레코드에는 없다. 그대로 붙인다. */
  trailing?: Uint8Array
}

/**
 * 표 134 bit 8~9. 각주는 대화상자의 "단 각주 위치", 미주는 "미주 위치"다. 미주는 0, 1만 고를 수
 * 있다(정오표 E58).
 */
export enum NotePlacement {
  /** 각주: 각 단 아래. 미주: 문서의 끝. */
  EachColumn = 0,
  /** 각주: 전단. 미주: 구역의 끝. */
  MergedColumn = 1,
  /** 각주: 오른쪽 단 아래. */
  RightMostColumn = 2,
}

/** 표 134 bit 10~11. 대화상자의 "번호 매기기"(정오표 E58). */
export enum NoteNumbering {
  /** 앞 구역에 이어서. */
  Continuous = 0,
  /** 현재 구역부터 새로 시작. 시작 번호는 {@link NoteShape.startNumber}다. */
  RestartEachSection = 1,
  /** 쪽마다 새로 시작. 각주만 고를 수 있다. */
  RestartEachPage = 2,
}

/**
 * 구분선 길이의 목록 값(정오표 E58). 대화상자의 "사용자"는 양수 HWPUNIT이고 0.0~150.0mm만 받는다.
 * "구분선 넣기"를 끄면 길이 0, 구분선 종류 0으로 저장한다.
 */
export enum NoteSeparatorLength {
  /** 5 cm. 한글 새 문서의 각주 값이다. */
  FiveCm = -1,
  TwoCm = -2,
  /** 단 너비의 1/3. */
  OneThirdColumn = -3,
  /** 단 너비. */
  Column = -4,
}

/**
 * 각주/미주 모양(표 133). 속성 비트와 필드를 한글 2024 주석 모양 대화상자로 확인했다(정오표 E58).
 */
export interface NoteShape {
  /**
   * 번호 모양(bit 0~7). 0~16은 문단 번호 형식과 같다. 대화상자의 "*,†,‡,§"는 0x80이다.
   * "*,**,***", "#,##,###", "+,++,+++", "기호"는 모두 0x81이고 {@link userChar}에 `*`, `#`, `+`,
   * 고른 기호를 둔다. 이 모양을 고르면 대화상자는 앞·뒤 장식 문자를 비운다.
   */
  numberFormat: NumberFormat
  /** 번호 모양이 사용자 지정 문자 반복(0x81)일 때의 문자. */
  userChar?: string
  /** 앞 장식 문자. */
  prefix?: string
  /** 뒤 장식 문자. 한글 새 문서는 `)`다. */
  suffix?: string
  /** 현재 구역부터 새로 시작할 때의 번호. 다른 번호 매기기여도 한글은 앞서 넣은 값을 남긴다. */
  startNumber: number
  numbering: NoteNumbering
  placement: NotePlacement
  /** 대화상자의 "작게"(bit 12). 명세는 위 첨자라고 적었다. */
  superscript?: boolean
  /** 각주 세로 위치 "본문 아래"(bit 13). 아니면 꼬리말 바로 위다. 미주 대화상자에는 없다. */
  beneathText?: boolean
  /** 속성에서 모델이 해석하지 않는 비트(bit 14 이상). 쓸 때 OR로 합친다. */
  unknownBits?: number
  /**
   * 구분선 길이(4바이트, 정오표 59). 음수는 {@link NoteSeparatorLength}의 목록 값, 양수는 HWPUNIT이다.
   * 한글 새 문서의 미주는 14692344인데, 대화상자는 이를 사용자 150mm로 보여 주고 설정하면 42520으로
   * 다시 쓴다.
   */
  separatorLength: number
  separatorStyle: LineStyle
  separatorWidth: number
  separatorColor: Rgb
  aboveSpacing: HwpUnit
  belowSpacing: HwpUnit
  betweenSpacing: HwpUnit
}

/**
 * 쪽 테두리/배경(표 135). 한글은 구역마다 양쪽, 짝수 쪽, 홀수 쪽 순서로 세 개를 저장한다.
 * 속성 비트 0~4는 한글로 확인했다(정오표 66, 67).
 */
export interface PageBorderFill {
  /** 위치를 쪽 기준으로 잰다. 아니면 종이 기준이다. 명세 표 136과 반대다(정오표 66). */
  relativeToPage?: boolean
  /** 머리말 / 꼬리말을 테두리 안에 포함한다. 쪽 기준일 때만 고를 수 있다. */
  includeHeader?: boolean
  includeFooter?: boolean
  /** 채울 영역: 0 = 종이, 1 = 쪽, 2 = 테두리. */
  fillArea: number
  /**
   * 속성에서 모델이 해석하지 않는 비트(bit 5 이상). 쓸 때 OR로 합친다.
   * 한글이 초기화하지 않은 값을 쓰는 파일이 있어 버리면 안 된다(정오표 61).
   */
  unknownBits?: number
  offsetLeft: HwpUnit
  offsetRight: HwpUnit
  offsetTop: HwpUnit
  offsetBottom: HwpUnit
  /** {@link HwpDocument.borderFills}의 인덱스. 없으면 테두리/배경 없음. */
  borderFillId?: number
}

/** 구역의 시작 쪽 번호 종류(표 130 bit 20~21, 정오표 58). */
export enum PageNumberStart {
  /** 앞 구역에 이어서. */
  Continue = 0,
  /** 짝수 쪽에서 시작. */
  Even = 1,
  /** 홀수 쪽에서 시작. */
  Odd = 2,
  /** {@link SectionProperties.startNumbers}의 `page`로 시작. */
  User = 3,
}

/**
 * 글자 방향. 구역(정오표 64, E27)과 문단 리스트 속성 bit 0~2(표 65)가 같은 값을 쓴다.
 * HWPX `textDirection`의 순서와 같다.
 */
export enum TextDirection {
  Horizontal = 0,
  /** 세로쓰기, 영문 눕힘. */
  Vertical = 1,
  /** 세로쓰기, 영문 세움. */
  VerticalAll = 2,
}

/** 구역 정의(표 129). 이름 붙인 비트는 한글로 확인한 것뿐이다(정오표 E23, E25). */
export interface SectionProperties {
  /** 첫 쪽에서 머리말, 꼬리말, 바탕쪽, 테두리, 배경을 감춘다(bit 0~4). */
  hideFirstHeader?: boolean
  hideFirstFooter?: boolean
  hideFirstMasterPage?: boolean
  /**
   * 쪽 테두리/배경 대화상자의 "적용 쪽"과 비트를 나눠 쓴다(정오표 63). 모두는 둘 다 끔,
   * 첫 쪽 제외는 `hideFirstPage*`, 첫 쪽만은 `showFirstPage*Only`다.
   */
  hideFirstPageBorder?: boolean
  hideFirstPageFill?: boolean
  /**
   * 첫 쪽에서 쪽 번호를 감춘다(bit 5, 정오표 69). 한글 2024 구역 설정 대화상자에는 항목이 없지만
   * 한글은 이 비트를 읽고 저장할 때도 남긴다(E26).
   */
  hideFirstPageNumber?: boolean
  /** 첫 쪽에만 테두리, 배경을 표시한다(bit 8, 9). */
  showFirstPageBorderOnly?: boolean
  showFirstPageFillOnly?: boolean
  /** 빈 줄 감추기(bit 19). */
  hideEmptyLines?: boolean
  pageNumberStart?: PageNumberStart
  /**
   * 원고지 정서법 적용(bit 22). 편집 용지 대화상자의 줄 격자 탭에 있고 격자 없이도 켤 수 있다.
   * 이 구역에서 한글은 편집 용지, 구역 설정, 단, 머리말·꼬리말 등의 메뉴를 막는다(정오표 E57).
   */
  manuscriptRule?: boolean
  /**
   * 속성에서 모델이 해석하지 않는 비트. 쓸 때 OR로 합친다. 명세가 텍스트 방향이라고 적은
   * bit 16~18은 쓰이지 않는다. 글자 방향은 {@link trailing}에 있다(정오표 64, E27). 바탕쪽 비트
   * 29~31은 바탕쪽 수와 맞지 않을 때만 여기 남는다({@link MasterPage.kind}).
   */
  unknownBits?: number
  /** 단 사이 간격. */
  columnSpacing?: HwpUnit
  /** 세로 줄맞춤 간격. 편집 용지 줄 격자 탭의 "줄 간격"이다. 격자를 끄면 0(정오표 E57). */
  lineGrid?: HwpUnit
  /** 가로 줄맞춤 간격. 줄 격자 탭의 "글자 간격"이다. 글자 격자를 끄면 0(정오표 E57). */
  charGrid?: HwpUnit
  /** 문단에 명시적 탭 정의가 없을 때 쓰는 탭 간격. 한글은 HWPUNIT의 2배로 저장한다(정오표 54). */
  defaultTabStop?: HalfHwpUnit
  /**
   * 이 구역의 명시적 시작 번호. 없으면 앞 구역에 이어서. 구역 설정 대화상자의 "사용자"는 1~65535만
   * 받는다(정오표 E57).
   */
  startNumbers?: {
    /** {@link pageNumberStart}가 `User`일 때의 쪽 번호. */
    page?: number
    picture?: number
    table?: number
    equation?: number
  }
  /**
   * {@link HwpDocument.numberings}의 인덱스. 없으면 번호 문단 모양 없음. 파일 값은 1부터 센다
   * (정오표 56, E57).
   */
  outlineNumberingId?: number
  /** 대표 언어(5.0.1.5 이상). 0이면 응용 프로그램의 언어. */
  language?: number
  /**
   * 문서 정보 메모 모양(MEMO_SHAPE)의 0부터 센 인덱스. 없으면 메모 모양 없음(정오표 70, E28).
   * 한글은 범위 밖의 값도 없음으로 다룬다.
   */
  memoShapeId?: number
  /**
   * 글자 방향. 없으면 가로쓰기. 필드는 3비트라 한글이 쓰지 않는 3~7도 들어올 수 있다.
   * 한글은 그 값을 영문 세움처럼 그린다(E27).
   */
  textDirection?: TextDirection
  /** 머리말/꼬리말에도 세로쓰기를 적용한다. 한글은 가로쓰기일 때도 이 비트를 지우지 않는다(E27). */
  verticalHeaderFooter?: boolean
  /**
   * 알려진 필드 뒤의 바이트(5.0.2.5는 8B, 5.0.4.0 이상은 17B). 쓸 때 끝에 그대로 붙인다.
   * `trailing[4..5]`(메모 모양 ID)와 `trailing[6]` bit 1~4(글자 방향, 머리말/꼬리말 세로쓰기)는
   * 위 필드로 읽고, 쓸 때 위 필드 값으로 덮어쓴다(정오표 64, 70). `trailing[0..1]`은
   * {@link Section.extraMasterPages}의 수이고 쓸 때 그 수로 덮어쓴다(정오표 E59).
   */
  trailing?: Uint8Array
}

/**
 * 바탕쪽 종류. HWPX `masterPage type`과 같다(정오표 E59).
 * - `both`, `even`, `odd`: `secd` 아래 바탕쪽. 구역 정의 속성 bit 29, 30, 31로 저장한다.
 * - `lastPage`, `page`: {@link Section.extraMasterPages}. LIST_HEADER 오프셋 18의 UINT16에 저장한다.
 */
export type MasterPageKind = 'both' | 'even' | 'odd' | 'lastPage' | 'page'

/**
 * 바탕쪽. 양쪽·짝수 쪽·홀수 쪽 바탕쪽은 `secd` 아래에 쪽 테두리/배경 다음으로 LIST_HEADER와 형제
 * 문단으로 오고, 이 순서로 저장한다(정오표 68, E59).
 */
export interface MasterPage extends ParagraphList {
  /**
   * 종류. `secd` 아래 바탕쪽은 구역 정의 속성 bit 29~31을 차례로 짝지어 읽는다. 비트 수와 바탕쪽 수가
   * 다르면 정하지 않고 비트를 {@link SectionProperties.unknownBits}에 둔다.
   */
  kind?: MasterPageKind
  /** `kind`가 `page`일 때 적용할 쪽 번호. 파일에는 번호 + 3으로 저장한다. */
  pageNumber?: number
  /** 기존 바탕쪽과 겹치게 하기(LIST_HEADER 오프셋 22 bit 0, HWPX `pageDuplicate`). */
  overlap?: boolean
  /** 인쇄할 때 바탕쪽 맨 위로 보내기(오프셋 22 bit 1, HWPX `pageFront`). */
  printOnTop?: boolean
  /**
   * LIST_HEADER에서 문단 리스트 헤더 8바이트 뒤의 바이트. 오프셋 8, 12는 텍스트 영역 폭·높이(표 137,
   * HWPX `textWidth`, `textHeight`)이고 해석하지 않고 그대로 붙인다. 오프셋 18(종류·쪽 번호)과
   * 22(위 두 비트)는 위 필드로 읽고, 쓸 때 위 필드 값으로 덮어쓴다(정오표 E59).
   */
  listTrailing?: Uint8Array
}

/**
 * 메모 내용. 한글은 문서의 모든 메모를 마지막 구역의 마지막 문단 아래에 MEMO_LIST, LIST_HEADER,
 * 문단 순서로 모아 둔다(정오표 71). 본문의 메모 자리는 필드 컨트롤이다.
 */
export interface Memo extends ParagraphList {
  /** MEMO_LIST 페이로드의 UINT32. 한글은 1부터 차례로 쓴다. */
  id: number
  /** LIST_HEADER에서 문단 리스트 헤더 8바이트 뒤의 바이트. 명세에 없고, 해석하지 않고 그대로 붙인다. */
  listTrailing?: Uint8Array
}

export interface Section {
  pageDef: PageDef
  columnDef?: ColumnDef
  footnoteShape?: NoteShape
  endnoteShape?: NoteShape
  pageBorderFills?: PageBorderFill[]
  masterPages?: MasterPage[]
  /**
   * 구역 마지막 쪽·임의의 쪽 바탕쪽. `secd`가 아니라 구역 첫 문단 아래, 컨트롤 뒤에 LIST_HEADER와
   * 형제 문단으로 온다. 한글은 마지막 쪽, 쪽 번호 순으로 저장한다(정오표 E59).
   */
  extraMasterPages?: MasterPage[]
  properties?: SectionProperties
  paragraphs: Paragraph[]
  /** 이 구역의 마지막 문단 아래에 저장된 메모. 쓸 때도 그 문단 아래에 쓴다. */
  memos?: Memo[]
}
