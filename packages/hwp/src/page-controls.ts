/**
 * 문단 리스트가 없는 글자 컨트롤의 CTRL_HEADER(명세 4.3.10.5~4.3.10.13): 자동 번호, 새 번호 지정, 감추기,
 * 홀/짝수 조정, 쪽 번호 위치, 찾아보기 표식, 책갈피, 글자 겹침, 덧말. 한글 2024로 확인한 배치는 정오표
 * 정정 114~116, E63에 있다.
 *
 * 레코드가 모델이 읽는 필드보다 짧거나 문자열 길이가 레코드를 넘으면 `undefined`를 돌려준다. 그러면
 * 호출하는 쪽이 원본 레코드를 그대로 보존하는 `unknown` 컨트롤로 둔다. 필드 뒤의 남는 바이트는
 * `trailing`으로 보존한다. 한글은 남는 바이트를 다시 저장할 때 버리지만 쓰지는 않는다.
 */
import {
  type AutoNumberControl,
  type BookmarkControl,
  type ComposeControl,
  type Control,
  type DutmalControl,
  type IndexMarkControl,
  type NewNumberControl,
  type PageHidingControl,
  type PageNumberPositionControl,
  type PageOddEvenAdjustControl,
} from "@js-hwp/core";
import { ByteReader, ByteWriter, bit, bits, setBit, setBits } from "./bytes.js";
import { type RecordNode, type RecordWriter, childWithTag } from "./record.js";
import { CtrlId, SectionTag } from "./tags.js";

export type PageControl =
  | AutoNumberControl
  | NewNumberControl
  | PageHidingControl
  | PageOddEvenAdjustControl
  | PageNumberPositionControl
  | IndexMarkControl
  | BookmarkControl
  | ComposeControl
  | DutmalControl;

/** 표 143 bit 0~12. */
const AUTO_NUMBER_KNOWN = 0x1fff;
/** 표 144 bit 0~3. */
const NEW_NUMBER_KNOWN = 0xf;
/** 표 145 bit 0~5(정오표 E24). */
const PAGE_HIDING_KNOWN = 0x3f;
/** 표 146 bit 0~1. */
const PAGE_ODD_EVEN_KNOWN = 0x3;
/** 표 148 bit 0~11. */
const PAGE_NUMBER_POSITION_KNOWN = 0xfff;
/** 표 151 option bit 2: 덧말 스타일 적용(E63). */
const DUTMAL_APPLY_STYLE = 1 << 2;
/** 한글이 새 찾아보기 표식의 두 번째 낱말 뒤에 쓰는 4바이트(E63). */
const INDEX_MARK_NEW_TRAILING = Uint8Array.of(0xff, 0xff, 0xff, 0xff);
/** 책갈피 CTRL_DATA의 파라미터 셋 ID와 이름 아이템 ID(정정 115). */
const BOOKMARK_SET_ID = 0x021b;
const BOOKMARK_NAME_ITEM = 0x4000;
/** 파라미터 아이템 종류 PIT_BSTR(표 52). */
const PIT_BSTR = 1;
/** 한글 대화상자가 덧말에 쓰는 정렬: 가운데. */
const DUTMAL_DEFAULT_ALIGN = 3;

/** WCHAR 하나. 0은 "없음"이다. */
const char = (code: number): string | undefined =>
  code === 0 ? undefined : String.fromCharCode(code);
const charCode = (value: string | undefined, name: string): number => {
  if (value === undefined || value === "") return 0;
  if (value.length !== 1)
    throw new RangeError(`${name}는 UTF-16 코드 단위 하나여야 한다: ${JSON.stringify(value)}`);
  return value.charCodeAt(0);
};

/** 남는 바이트가 있으면 `trailing`에 둔다. */
function withTrailing<T extends { trailing?: Uint8Array }>(control: T, reader: ByteReader): T {
  if (reader.hasMore()) control.trailing = reader.rest();
  return control;
}

function checkRange(value: number, min: number, max: number, name: string): number {
  if (!Number.isInteger(value) || value < min || value > max)
    throw new RangeError(`${name} ${value}는 ${min}~${max} 정수여야 한다.`);
  return value;
}

/** 길이 접두 문자열. 레코드를 넘으면 `undefined`. */
function readString(reader: ByteReader): string | undefined {
  if (!reader.hasMore(2)) return undefined;
  const length = reader.uint16();
  return reader.hasMore(length * 2) ? reader.wchars(length) : undefined;
}

/**
 * ctrlId를 읽은 뒤의 리더로 컨트롤을 읽는다. 이 모듈이 다루지 않는 ctrlId이거나 레코드를 해석할 수 없으면
 * `undefined`다.
 */
export function readPageControl(
  ctrlId: string,
  reader: ByteReader,
  node: RecordNode,
): Control | undefined {
  switch (ctrlId) {
    case CtrlId.AutoNumber:
      return readAutoNumber(reader);
    case CtrlId.NewNumber:
      return readNewNumber(reader);
    case CtrlId.PageHiding:
      return readPageHiding(reader);
    case CtrlId.PageOddEven:
      return readPageOddEven(reader);
    case CtrlId.PageNumberPosition:
      return readPageNumberPosition(reader);
    case CtrlId.IndexMark:
      return readIndexMark(reader);
    case CtrlId.Bookmark:
      return readBookmark(reader, node);
    case CtrlId.Compose:
      return readCompose(reader);
    case CtrlId.Dutmal:
      return readDutmal(reader);
    default:
      return undefined;
  }
}

/** 표 142. 12바이트(정오표 E63). */
function readAutoNumber(reader: ByteReader): AutoNumberControl | undefined {
  if (!reader.hasMore(12)) return undefined;
  const props = reader.uint32();
  const control: AutoNumberControl = {
    type: "autoNumber",
    numberKind: bits(props, 0, 3),
    numberFormat: bits(props, 4, 11),
    number: reader.uint16(),
  };
  const userChar = char(reader.uint16());
  const prefix = char(reader.uint16());
  const suffix = char(reader.uint16());
  if (userChar !== undefined) control.userChar = userChar;
  if (prefix !== undefined) control.prefix = prefix;
  if (suffix !== undefined) control.suffix = suffix;
  if (bit(props, 12)) control.supscript = true;
  const unknownBits = (props & ~AUTO_NUMBER_KNOWN) >>> 0;
  if (unknownBits) control.unknownBits = unknownBits;
  return withTrailing(control, reader);
}

/** 표 144. 6바이트. */
function readNewNumber(reader: ByteReader): NewNumberControl | undefined {
  if (!reader.hasMore(6)) return undefined;
  const props = reader.uint32();
  const control: NewNumberControl = {
    type: "newNumber",
    numberKind: bits(props, 0, 3),
    startNumber: reader.uint16(),
  };
  const unknownBits = (props & ~NEW_NUMBER_KNOWN) >>> 0;
  if (unknownBits) control.unknownBits = unknownBits;
  return withTrailing(control, reader);
}

/** 표 145. 속성은 명세의 2바이트가 아니라 4바이트다(정오표 62). */
function readPageHiding(reader: ByteReader): PageHidingControl | undefined {
  if (!reader.hasMore(4)) return undefined;
  const props = reader.uint32();
  const control: PageHidingControl = { type: "pageHiding" };
  if (bit(props, 0)) control.hideHeader = true;
  if (bit(props, 1)) control.hideFooter = true;
  if (bit(props, 2)) control.hideMasterPage = true;
  if (bit(props, 3)) control.hideBorder = true;
  if (bit(props, 4)) control.hideFill = true;
  if (bit(props, 5)) control.hidePageNumber = true;
  const unknownBits = (props & ~PAGE_HIDING_KNOWN) >>> 0;
  if (unknownBits) control.unknownBits = unknownBits;
  return withTrailing(control, reader);
}

/** 표 146. 4바이트. */
function readPageOddEven(reader: ByteReader): PageOddEvenAdjustControl | undefined {
  if (!reader.hasMore(4)) return undefined;
  const props = reader.uint32();
  const control: PageOddEvenAdjustControl = {
    type: "pageOddEvenAdjust",
    pageStartsOn: bits(props, 0, 1),
  };
  const unknownBits = (props & ~PAGE_ODD_EVEN_KNOWN) >>> 0;
  if (unknownBits) control.unknownBits = unknownBits;
  return withTrailing(control, reader);
}

/** 표 147, 148. 12바이트. */
function readPageNumberPosition(reader: ByteReader): PageNumberPositionControl | undefined {
  if (!reader.hasMore(12)) return undefined;
  const props = reader.uint32();
  const control: PageNumberPositionControl = {
    type: "pageNumberPosition",
    numberFormat: bits(props, 0, 7),
    position: bits(props, 8, 11),
  };
  const userChar = char(reader.uint16());
  const prefix = char(reader.uint16());
  const suffix = char(reader.uint16());
  const sideChar = char(reader.uint16());
  if (userChar !== undefined) control.userChar = userChar;
  if (prefix !== undefined) control.prefix = prefix;
  if (suffix !== undefined) control.suffix = suffix;
  if (sideChar !== undefined) control.sideChar = sideChar;
  const unknownBits = (props & ~PAGE_NUMBER_POSITION_KNOWN) >>> 0;
  if (unknownBits) control.unknownBits = unknownBits;
  return withTrailing(control, reader);
}

/** 표 149. 두 낱말 뒤의 바이트(한글은 4바이트)는 `trailing`이다(정정 114). */
function readIndexMark(reader: ByteReader): IndexMarkControl | undefined {
  const keyword1 = readString(reader);
  const keyword2 = readString(reader);
  if (keyword1 === undefined || keyword2 === undefined) return undefined;
  const control: IndexMarkControl = { type: "indexMark", keyword1 };
  if (keyword2 !== "") control.keyword2 = keyword2;
  // 남는 바이트가 없던 레코드도 그대로 다시 쓰도록 빈 배열을 둔다.
  control.trailing = reader.rest();
  return control;
}

/**
 * 4.3.10.11. 이름은 CTRL_DATA의 파라미터 셋에 있다. 셋 헤더는 ID WORD, 아이템 개수 INT16 다음에 2바이트(0)가
 * 더 오고, 아이템은 ID WORD, 종류 WORD, 데이터다(정정 115).
 */
function readBookmark(reader: ByteReader, node: RecordNode): BookmarkControl | undefined {
  const control: BookmarkControl = { type: "bookmark", name: "" };
  withTrailing(control, reader);
  const data = childWithTag(node, SectionTag.CtrlData);
  // CTRL_DATA가 없는 책갈피는 쓸 때 CTRL_DATA를 만들어 버리므로 원본대로 보존한다.
  if (!data) return undefined;
  const parsed = readNameParameterSet(data.payload);
  if (!parsed) {
    control.ctrlData = data.payload;
    return control;
  }
  control.name = parsed.name;
  if (parsed.trailing) control.ctrlDataTrailing = parsed.trailing;
  return control;
}

/**
 * 이름 하나만 담은 CTRL_DATA 파라미터 셋(정정 115): 셋 ID `0x021B`, 아이템 1개, 0 2바이트, 아이템 ID `0x4000`,
 * PIT_BSTR, 문자열. 책갈피와 필드(누름틀, 블록 책갈피)의 이름이다. 이 형식으로 읽히지 않으면 `undefined`다.
 */
export function readNameParameterSet(
  payload: Uint8Array,
): { name: string; trailing?: Uint8Array } | undefined {
  const r = new ByteReader(payload);
  const name =
    r.hasMore(12) &&
    r.uint16() === BOOKMARK_SET_ID &&
    r.uint16() === 1 &&
    r.uint16() === 0 &&
    r.uint16() === BOOKMARK_NAME_ITEM &&
    r.uint16() === PIT_BSTR
      ? readString(r)
      : undefined;
  if (name === undefined) return undefined;
  return r.hasMore() ? { name, trailing: r.rest() } : { name };
}

/** {@link readNameParameterSet}의 형식으로 이름을 쓴다. `trailing`은 문자열 뒤에 그대로 붙인다. */
export function writeNameParameterSet(name: string, trailing?: Uint8Array): Uint8Array {
  return new ByteWriter()
    .uint16(BOOKMARK_SET_ID)
    .uint16(1)
    .uint16(0)
    .uint16(BOOKMARK_NAME_ITEM)
    .uint16(PIT_BSTR)
    .string(name)
    .bytes(trailing ?? new Uint8Array())
    .finish();
}

/** 표 150. */
function readCompose(reader: ByteReader): ComposeControl | undefined {
  const chars = readString(reader);
  if (chars === undefined || !reader.hasMore(4)) return undefined;
  const circleType = reader.uint8();
  const charSize = reader.int8();
  const composeType = reader.uint8();
  const count = reader.uint8();
  if (!reader.hasMore(count * 4)) return undefined;
  const charShapeIds = Array.from({ length: count }, () => reader.int32());
  const control: ComposeControl = {
    type: "compose",
    chars,
    circleType,
    charSize,
    composeType,
    charShapeIds,
  };
  return withTrailing(control, reader);
}

/** 표 151. 두 문자열 뒤에 UINT32 다섯 개. */
function readDutmal(reader: ByteReader): DutmalControl | undefined {
  const mainText = readString(reader);
  const subText = readString(reader);
  if (mainText === undefined || subText === undefined || !reader.hasMore(20)) return undefined;
  const control: DutmalControl = {
    type: "dutmal",
    mainText,
    subText,
    position: reader.uint32(),
    fontSizeRatio: reader.uint32(),
  };
  const option = reader.uint32();
  control.styleId = reader.uint32();
  control.align = reader.uint32();
  if (option & DUTMAL_APPLY_STYLE) control.applyStyle = true;
  const unknownOptionBits = (option & ~DUTMAL_APPLY_STYLE) >>> 0;
  if (unknownOptionBits) control.unknownOptionBits = unknownOptionBits;
  return withTrailing(control, reader);
}

/** 이 모듈의 컨트롤인지. */
export function isPageControl(control: Control): control is PageControl {
  switch (control.type) {
    case "autoNumber":
    case "newNumber":
    case "pageHiding":
    case "pageOddEvenAdjust":
    case "pageNumberPosition":
    case "indexMark":
    case "bookmark":
    case "compose":
    case "dutmal":
      return true;
    default:
      return false;
  }
}

export function pageControlCtrlId(control: PageControl): string {
  switch (control.type) {
    case "autoNumber":
      return CtrlId.AutoNumber;
    case "newNumber":
      return CtrlId.NewNumber;
    case "pageHiding":
      return CtrlId.PageHiding;
    case "pageOddEvenAdjust":
      return CtrlId.PageOddEven;
    case "pageNumberPosition":
      return CtrlId.PageNumberPosition;
    case "indexMark":
      return CtrlId.IndexMark;
    case "bookmark":
      return CtrlId.Bookmark;
    case "compose":
      return CtrlId.Compose;
    case "dutmal":
      return CtrlId.Dutmal;
  }
}

/** CTRL_HEADER(ctrlId 뒤)를 쓴다. 책갈피는 CTRL_DATA도 쓴다. */
export function writePageControl(
  writer: RecordWriter,
  header: ByteWriter,
  control: PageControl,
): void {
  switch (control.type) {
    case "autoNumber": {
      let props = (control.unknownBits ?? 0) & ~AUTO_NUMBER_KNOWN;
      props = setBits(props, 0, 3, checkRange(control.numberKind, 0, 0xf, "자동 번호 종류"));
      props = setBits(props, 4, 11, checkRange(control.numberFormat, 0, 0xff, "번호 모양"));
      props = setBit(props, 12, control.supscript);
      header
        .uint32(props)
        .uint16(control.number ?? 1)
        .uint16(charCode(control.userChar, "사용자 기호"))
        .uint16(charCode(control.prefix, "앞 장식 문자"))
        .uint16(charCode(control.suffix, "뒤 장식 문자"));
      break;
    }
    case "newNumber": {
      let props = (control.unknownBits ?? 0) & ~NEW_NUMBER_KNOWN;
      props = setBits(props, 0, 3, checkRange(control.numberKind, 0, 0xf, "번호 종류"));
      header.uint32(props).uint16(control.startNumber);
      break;
    }
    case "pageHiding": {
      let props = (control.unknownBits ?? 0) & ~PAGE_HIDING_KNOWN;
      props = setBit(props, 0, control.hideHeader);
      props = setBit(props, 1, control.hideFooter);
      props = setBit(props, 2, control.hideMasterPage);
      props = setBit(props, 3, control.hideBorder);
      props = setBit(props, 4, control.hideFill);
      props = setBit(props, 5, control.hidePageNumber);
      header.uint32(props);
      break;
    }
    case "pageOddEvenAdjust": {
      const props = setBits(
        (control.unknownBits ?? 0) & ~PAGE_ODD_EVEN_KNOWN,
        0,
        1,
        checkRange(control.pageStartsOn, 0, 3, "홀/짝수 구분"),
      );
      header.uint32(props);
      break;
    }
    case "pageNumberPosition": {
      let props = (control.unknownBits ?? 0) & ~PAGE_NUMBER_POSITION_KNOWN;
      props = setBits(props, 0, 7, checkRange(control.numberFormat, 0, 0xff, "번호 모양"));
      props = setBits(props, 8, 11, checkRange(control.position, 0, 0xf, "번호 위치"));
      header
        .uint32(props)
        .uint16(charCode(control.userChar, "사용자 기호"))
        .uint16(charCode(control.prefix, "앞 장식 문자"))
        .uint16(charCode(control.suffix, "뒤 장식 문자"))
        .uint16(charCode(control.sideChar, "줄표"));
      break;
    }
    case "indexMark":
      header.string(control.keyword1).string(control.keyword2 ?? "");
      header.bytes(control.trailing ?? INDEX_MARK_NEW_TRAILING);
      writer.write(SectionTag.CtrlHeader, header);
      return;
    case "bookmark": {
      if (control.trailing) header.bytes(control.trailing);
      const data =
        control.ctrlData ?? writeNameParameterSet(control.name, control.ctrlDataTrailing);
      writer.nested(SectionTag.CtrlHeader, header, () => {
        writer.write(SectionTag.CtrlData, data);
      });
      return;
    }
    case "compose": {
      const ids = control.charShapeIds;
      header
        .string(control.chars)
        .uint8(control.circleType)
        .int8(control.charSize)
        .uint8(control.composeType)
        .uint8(ids.length);
      for (const id of ids) header.int32(id);
      break;
    }
    case "dutmal": {
      const option =
        ((control.unknownOptionBits ?? 0) & ~DUTMAL_APPLY_STYLE) |
        (control.applyStyle ? DUTMAL_APPLY_STYLE : 0);
      header
        .string(control.mainText)
        .string(control.subText)
        .uint32(control.position)
        .uint32(control.fontSizeRatio ?? 0)
        .uint32(option >>> 0)
        .uint32(control.styleId ?? 0)
        .uint32(control.align ?? DUTMAL_DEFAULT_ALIGN);
      break;
    }
  }
  if (control.trailing) header.bytes(control.trailing);
  writer.write(SectionTag.CtrlHeader, header);
}

