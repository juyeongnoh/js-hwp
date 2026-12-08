/**
 * 새 문단과 개체를 만드는 함수.
 *
 * 만들기만 하고 문서에 넣지는 않는다. 만든 문단은 문단 목록에, 만든 개체는 문단 내용에 넣는다.
 * 서식은 {@link Resources}로, 그림 데이터는 `doc.binData`로 `doc`에 등록한다.
 *
 * ```ts
 * const doc = createDocument()
 * doc.sections[0].paragraphs.push(
 *   createParagraph(doc, ['매출은 ', { text: '12% 증가', style: { bold: true } }, '했습니다.']),
 *   createParagraph(doc, [createTable(doc, [['항목', '금액'], ['매출', '1,200']], { header: true })]),
 * )
 * ```
 *
 * 개체의 기본값은 한글이 새 개체에 쓰는 값을 따른다.
 */

import { rgb } from "./model/color.js";
import {
  type Caption,
  CaptionSide,
  type CellMargins,
  DEFAULT_PLACEMENT,
  type EquationControl,
  FieldKind,
  type HeaderFooterControl,
  HyperlinkUpdateKind,
  type InlineItem,
  ListLineWrap,
  type Paragraph,
  type PictureControl,
  RelativeTo,
  type Run,
  type ShapeMatrix,
  type TableCell,
  type TableControl,
  type TableRow,
} from "./model/controls.js";
import { BinDataType, ImageEffect, VerticalAlign } from "./model/docinfo.js";
import type { HwpDocument } from "./model/document.js";
import { type HwpUnit, mm, parseLength, pt, px } from "./model/units.js";
import { defaultPageDef } from "./defaults.js";
import { imageSize, sniffImageFormat } from "./image.js";
import { walkControls } from "./ops.js";
import { Resources } from "./resources.js";
import {
  applyParagraphStyle,
  applyTextStyle,
  type ParagraphStyle,
  type TextStyle,
} from "./style.js";

const length = (
  value: number | string | undefined,
  fallback: HwpUnit,
): HwpUnit => (value === undefined ? fallback : parseLength(value));

// ---------------------------------------------------------------------------
// 문단
// ---------------------------------------------------------------------------

/** 문단 기본 서식 위에 `style`을 입힌 글자나 항목들. */
export interface StyledInline {
  text: string | InlineItem[];
  style: TextStyle;
}

/** 문단 내용. 글자, 서식 있는 글자, 개체나 컨트롤을 순서대로 담는다. */
export type ParagraphContent = string | (string | StyledInline | InlineItem)[];

export interface ParagraphOptions {
  /** 이름 있는 문단 스타일. 예: `'개요 1'`, `'Normal'`. 아래 서식은 이 스타일 위에 입힌다. */
  styleName?: string;
  /** 문단 전체의 글자 서식. */
  textStyle?: TextStyle;
  paragraphStyle?: ParagraphStyle;
  /** 새 쪽에서 시작한다. */
  pageBreak?: boolean;
  /** 새 단에서 시작한다. */
  columnBreak?: boolean;
}

/** 문단을 만든다. */
export function createParagraph(
  doc: HwpDocument,
  content: ParagraphContent = "",
  options: ParagraphOptions = {},
): Paragraph {
  const resources = new Resources(doc);
  let styleId = 0;
  let charShapeId = 0;
  let paraShapeId = 0;
  if (options.styleName !== undefined) {
    const id = resources.styleByName(options.styleName);
    if (id === undefined)
      throw new RangeError(`스타일이 없다: ${options.styleName}`);
    styleId = id;
    ({ charShapeId, paraShapeId } = doc.styles[id]!);
  }

  const withStyle = (style: TextStyle): number =>
    resources.charShape(
      applyTextStyle(resources.getCharShape(charShapeId), style, resources),
    );
  if (options.textStyle) charShapeId = withStyle(options.textStyle);
  if (options.paragraphStyle)
    paraShapeId = resources.paraShape(
      applyParagraphStyle(
        resources.getParaShape(paraShapeId),
        options.paragraphStyle,
      ),
    );

  const runs: Run[] = [];
  for (const part of typeof content === "string" ? [content] : content) {
    if (typeof part === "string") appendText(runs, charShapeId, part);
    else if ("type" in part) appendItem(runs, charShapeId, part);
    else {
      const id = withStyle(part.style);
      if (typeof part.text === "string") appendText(runs, id, part.text);
      else for (const item of part.text) appendItem(runs, id, item);
    }
  }
  if (runs.length === 0) runs.push({ charShapeId, items: [] });

  return {
    paraShapeId,
    styleId,
    runs,
    ...(options.pageBreak ? { pageBreak: true } : {}),
    ...(options.columnBreak ? { columnBreak: true } : {}),
  };
}

function appendText(runs: Run[], charShapeId: number, value: string): void {
  if (value === "") return;
  const last = runs[runs.length - 1];
  const lastItem = last?.items[last.items.length - 1];
  if (last?.charShapeId === charShapeId && lastItem?.type === "text")
    lastItem.value += value;
  else appendItem(runs, charShapeId, { type: "text", value });
}

function appendItem(runs: Run[], charShapeId: number, item: InlineItem): void {
  const last = runs[runs.length - 1];
  if (last?.charShapeId === charShapeId) last.items.push(item);
  else runs.push({ charShapeId, items: [item] });
}

// ---------------------------------------------------------------------------
// 글자 사이에 넣는 컨트롤
// ---------------------------------------------------------------------------

let fieldCounter = 0;

/** `label`을 감싸는 하이퍼링크. {@link createParagraph}의 내용에 넣는다. */
export function createHyperlink(
  label: string,
  url: string,
  style: TextStyle = {},
): StyledInline {
  const id = ++fieldCounter;
  return {
    text: [
      {
        type: "fieldBegin",
        fieldKind: FieldKind.HyperLink,
        id,
        // 한글은 하이퍼링크를 `command;target;...`으로 저장한다. 뒤의 필드는
        // 창을 고르는 것이고 기본값으로 둔다.
        command: `${url};;0;;`,
        // 한글이 새로 넣은 하이퍼링크와 같은 속성: 수정됨, 열어보지 않은 링크 + 링크 생성(정정 120).
        dirty: true,
        hyperlinkUpdate:
          HyperlinkUpdateKind.NotVisited | HyperlinkUpdateKind.Created,
      },
      { type: "text", value: label },
      { type: "fieldEnd", id },
    ],
    style: { color: "#0000ff", underline: true, ...style },
  };
}

/** HWP 수식 스크립트로 된 글자처럼 취급하는 수식. `size`는 pt다. */
export function createEquation(
  script: string,
  options: { size?: number; latex?: string } = {},
): EquationControl {
  return {
    type: "equation",
    placement: { ...DEFAULT_PLACEMENT, treatAsChar: true },
    script,
    charSize: options.size !== undefined ? pt(options.size) : undefined,
    latex: options.latex,
  };
}

/**
 * 머리말이나 꼬리말. 구역 첫 문단에 넣는다. id는 한글처럼 문서 전체에서 1부터 이어지므로(정오표 E61)
 * 여럿을 만들 때는 앞의 것을 문서에 넣은 뒤 다음 것을 만든다.
 */
export function createHeaderFooter(
  doc: HwpDocument,
  type: "header" | "footer",
  content: ParagraphContent,
): HeaderFooterControl {
  let lastId = 0;
  for (const c of walkControls(doc))
    if ((c.type === "header" || c.type === "footer") && c.id !== undefined)
      lastId = Math.max(lastId, c.id);
  return {
    type,
    applyTo: 0,
    id: lastId + 1,
    paragraphs: [createParagraph(doc, content)],
  };
}

// ---------------------------------------------------------------------------
// 캡션
// ---------------------------------------------------------------------------

/**
 * 캡션 위치. 한글 개체 속성 › 여백/캡션의 3×3 격자(가운데 제외)와 같은 8방향이다. 왼쪽·오른쪽
 * 캡션의 위·가운데·아래는 캡션 안 세로 정렬이다(E55).
 */
export type CaptionPosition =
  | "top"
  | "bottom"
  | "left-top"
  | "left-center"
  | "left-bottom"
  | "right-top"
  | "right-center"
  | "right-bottom";

export interface CaptionOptions {
  text: string;
  /** 기본값 `"bottom"`. */
  position?: CaptionPosition;
  /** 한 줄로 입력: 자간을 줄여 한 줄에 맞춘다. */
  singleLine?: boolean;
  /** 여백 부분까지 너비 확대. 한글처럼 `"top"`, `"bottom"`에서만 쓸 수 있다. */
  fullWidth?: boolean;
}

const CAPTION_POSITIONS: Record<
  CaptionPosition,
  [CaptionSide, VerticalAlign | undefined]
> = {
  top: [CaptionSide.Top, undefined],
  bottom: [CaptionSide.Bottom, undefined],
  "left-top": [CaptionSide.Left, undefined],
  "left-center": [CaptionSide.Left, VerticalAlign.Center],
  "left-bottom": [CaptionSide.Left, VerticalAlign.Bottom],
  "right-top": [CaptionSide.Right, undefined],
  "right-center": [CaptionSide.Right, VerticalAlign.Center],
  "right-bottom": [CaptionSide.Right, VerticalAlign.Bottom],
};

/** 한글이 새 캡션에 쓰는 값(크기 30mm, 개체와의 간격 3mm)으로 캡션을 만든다. */
export function createCaption(
  doc: HwpDocument,
  options: string | CaptionOptions,
): Caption {
  const {
    text,
    position = "bottom",
    singleLine,
    fullWidth,
  } = typeof options === "string" ? { text: options } : options;
  const entry = CAPTION_POSITIONS[position];
  if (!entry) throw new RangeError(`알 수 없는 캡션 위치: ${position}`);
  const [side, verticalAlign] = entry;
  if (fullWidth && side !== CaptionSide.Top && side !== CaptionSide.Bottom)
    throw new RangeError(
      "여백 부분까지 너비 확대는 위·아래 캡션에서만 쓸 수 있다",
    );
  return {
    side,
    ...(verticalAlign !== undefined ? { verticalAlign } : {}),
    ...(singleLine ? { lineWrap: ListLineWrap.Squeeze } : {}),
    ...(fullWidth ? { fullSize: true } : {}),
    width: mm(30),
    gap: mm(3),
    paragraphs: [createParagraph(doc, text)],
  };
}

// ---------------------------------------------------------------------------
// 표
// ---------------------------------------------------------------------------

export interface TableOptions {
  /** 첫 행을 반복되는 제목 행으로 취급하고 글자를 진하게 한다. */
  header?: boolean;
  /** 열 너비. 기본값은 표 너비를 균등 분할한 것. */
  columnWidths?: (number | string)[];
  /** 표 전체 너비. 기본값은 문서 마지막 구역의 본문 폭. */
  width?: number | string;
  rowHeight?: number | string;
  /** 표와 모든 셀에 적용할 {@link HwpDocument.borderFills}의 인덱스. */
  borderFillId?: number;
  cellMargins?: Partial<CellMargins>;
  /** 글자처럼 취급한다. 기본값 `true`. */
  inline?: boolean;
  /** 캡션 텍스트 또는 위치 등을 포함한 캡션 옵션. 기본 위치는 아래. */
  caption?: string | CaptionOptions;
}

/** 표를 만든다. 셀 내용의 2차원 배열이나, 빈 표의 행·열 수를 받는다. */
export function createTable(
  doc: HwpDocument,
  content: ParagraphContent[][] | { rows: number; cols: number },
  options: TableOptions = {},
): TableControl {
  const contents = Array.isArray(content) ? content : [];
  const { rows: rowCount, cols: colCount } = Array.isArray(content)
    ? {
        rows: content.length,
        cols: Math.max(...content.map((r) => r.length), 0),
      }
    : content;
  if (rowCount === 0 || colCount === 0)
    throw new RangeError("표에는 셀이 하나 이상 있어야 한다");

  const totalWidth = length(options.width, textWidth(doc));
  const columnWidths =
    options.columnWidths?.map((w) => parseLength(w)) ??
    Array.from({ length: colCount }, () => Math.floor(totalWidth / colCount));
  const borderFillId = options.borderFillId ?? 1;
  const rowHeight = length(options.rowHeight, pt(20));

  const rows = Array.from({ length: rowCount }, (_, row): TableRow => {
    const header = options.header === true && row === 0;
    const cells = Array.from(
      { length: colCount },
      (_, col): TableCell => ({
        col,
        row,
        colSpan: 1,
        rowSpan: 1,
        width: columnWidths[col] ?? 0,
        height: rowHeight,
        borderFillId,
        ...(header ? { header: true } : {}),
        paragraphs: [
          createParagraph(
            doc,
            contents[row]?.[col],
            header ? { textStyle: { bold: true } } : {},
          ),
        ],
      }),
    );
    return { cells, height: rowHeight };
  });

  return {
    type: "table",
    placement: {
      ...DEFAULT_PLACEMENT,
      treatAsChar: options.inline !== false,
      width: columnWidths.reduce((a, b) => a + b, 0),
      height: rowHeight * rowCount,
      horzRelTo: RelativeTo.Column,
      vertRelTo: RelativeTo.Paragraph,
      ...(options.caption
        ? { caption: createCaption(doc, options.caption) }
        : {}),
    },
    rows,
    cellMargins: {
      left: mm(1.8),
      right: mm(1.8),
      top: mm(0.5),
      bottom: mm(0.5),
      ...options.cellMargins,
    },
    borderFillId,
    repeatHeaderRows: options.header ? 1 : 0,
  };
}

/** 마지막 구역의 본문 폭. */
function textWidth(doc: HwpDocument): HwpUnit {
  const { width, margins } =
    doc.sections[doc.sections.length - 1]?.pageDef ?? defaultPageDef();
  return width - margins.left - margins.right - margins.gutter;
}

// ---------------------------------------------------------------------------
// 그림
// ---------------------------------------------------------------------------

export interface PictureOptions {
  width?: number | string;
  /** 기본값은 너비에 맞춰 원본 비율을 유지한 높이. */
  height?: number | string;
  /** 파일 확장자. 없으면 바이트에서 추론한다. */
  format?: string;
  /** 글자처럼 취급한다. 기본값 `true`. */
  inline?: boolean;
  /**
   * 아래 캡션 텍스트. 그림 캡션의 다른 위치는 한글 대화상자로 확인하지 않아 받지 않는다
   * (표·사각형은 8방향, E55).
   */
  caption?: string;
  alt?: string;
}

/** 이미지 파일 바이트를 `doc.binData`에 등록하고 그것을 보여주는 그림을 만든다. */
export function createPicture(
  doc: HwpDocument,
  data: Uint8Array,
  options: PictureOptions = {},
): PictureControl {
  const binDataId = doc.binData.length;
  doc.binData.push({
    type: BinDataType.Embedding,
    extension: options.format ?? sniffImageFormat(data) ?? "png",
    data,
    id: `image${binDataId + 1}`,
  });

  // 한글은 원본 크기(96dpi 픽셀 × 75)로 넣고 크기를 바꾸면 현재 크기와 scale matrix만 고친다
  // (experiments/shape-picture). 원본 크기를 모르면 넣는 크기를 원본으로 본다.
  const pixels = imageSize(data);
  const original =
    pixels && pixels.width > 0 && pixels.height > 0
      ? { width: px(pixels.width), height: px(pixels.height) }
      : undefined;
  const width = length(options.width, original?.width ?? mm(50));
  const height = length(
    options.height,
    original && pixels
      ? Math.round((width * pixels.height) / pixels.width)
      : mm(35),
  );
  const dim = original ?? { width, height };
  const identity: ShapeMatrix = [1, 0, 0, 0, 1, 0];

  return {
    type: "picture",
    placement: {
      ...DEFAULT_PLACEMENT,
      treatAsChar: options.inline !== false,
      width,
      height,
      description: options.alt,
      ...(options.caption
        ? { caption: createCaption(doc, options.caption) }
        : {}),
    },
    // 개체 요소 속성: 한글이 새 그림에 쓰는 값(bit 19, 26, 29. 정정 101).
    groupOffsetX: 0,
    groupOffsetY: 0,
    groupLevel: 0,
    localVersion: 1,
    initialWidth: dim.width,
    initialHeight: dim.height,
    width,
    height,
    unknownBits: ((1 << 19) | (1 << 26) | (1 << 29)) >>> 0,
    rotation: 0,
    rotationCenter: { x: Math.floor(width / 2), y: Math.floor(height / 2) },
    translation: identity,
    scaleRotations: [
      {
        scale: [width / dim.width, 0, 0, 0, height / dim.height, 0],
        rotation: identity,
      },
    ],
    // 그림 개체 속성: 한글 2024가 새 그림에 쓰는 값(default.hwp).
    border: {
      color: rgb(0, 0, 0),
      width: 33,
      style: 0,
      endCap: 1,
      startArrow: 0,
      endArrow: 0,
      startArrowSize: 4,
      endArrowSize: 4,
      startArrowFill: true,
      endArrowFill: true,
    },
    borderTransparency: 0,
    points: [
      { x: 0, y: 0 },
      { x: dim.width, y: 0 },
      { x: dim.width, y: dim.height },
      { x: 0, y: dim.height },
    ],
    crop: { left: 0, top: 0, right: dim.width, bottom: dim.height },
    innerMargins: { left: 0, right: 0, top: 0, bottom: 0 },
    contrast: 0,
    brightness: 0,
    effect: ImageEffect.RealPicture,
    binDataId,
    pictureInstanceId: 0,
    effects: {},
    originalSize: dim,
    transparency: 0,
  };
}
