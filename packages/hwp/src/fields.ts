/**
 * 필드 시작(명세 4.3.10.15, 표 152·153)의 CTRL_HEADER와 문단 텍스트 쪽 ctrlId. 한글 2024로 확인한 배치는
 * 정오표 정정 71, 120과 E64에 있다.
 *
 * - CTRL_HEADER: ctrlId, 속성 UINT32, 기타 속성 BYTE, 명령(WORD 길이 + WCHAR), 고유 아이디 UINT32, 그리고
 *   명세에 없는 UINT32(HWPX `zorder`). 한글은 언제나 이 길이로 저장한다. 이보다 짧은 레코드는 `undefined`를
 *   돌려주고, 호출하는 쪽이 `unknown` 컨트롤로 원본을 보존한다. 뒤에 남는 바이트는 `trailing`이다.
 * - 필드 종류는 문단 텍스트의 필드 시작 문자 뒤 ctrlId(HWPX `fieldid`)로 정한다. 메모와 교정 부호는
 *   CTRL_HEADER가 `%unk`다.
 * - CTRL_DATA는 이름 하나만 담은 파라미터 셋이다(누름틀의 필드 이름, 블록 책갈피의 이름).
 */
import { type FieldBeginControl, FieldKind } from "@js-hwp/core";
import { ByteReader, ByteWriter, bit, bits, setBit, setBits } from "./bytes.js";
import { readNameParameterSet, writeNameParameterSet } from "./page-controls.js";
import { type RecordNode, type RecordWriter, childWithTag } from "./record.js";
import { CtrlId, SectionTag, readCtrlId, writeCtrlId } from "./tags.js";

/** 필드 종류별 ctrlId. {@link FieldKind} 값이 인덱스다(표 128 순서). */
const FIELD_CTRL_IDS: readonly string[] = [
  CtrlId.FieldUnknown,
  CtrlId.FieldDate,
  CtrlId.FieldDocDate,
  CtrlId.FieldPath,
  CtrlId.FieldBookmark,
  CtrlId.FieldMailMerge,
  CtrlId.FieldCrossRef,
  CtrlId.FieldFormula,
  CtrlId.FieldClickHere,
  CtrlId.FieldSummary,
  CtrlId.FieldUserInfo,
  CtrlId.FieldHyperlink,
  CtrlId.FieldRevisionSign,
  CtrlId.FieldRevisionDelete,
  CtrlId.FieldRevisionAttach,
  CtrlId.FieldRevisionClipping,
  CtrlId.FieldRevisionSawtooth,
  CtrlId.FieldRevisionThinking,
  CtrlId.FieldRevisionPraise,
  CtrlId.FieldRevisionLine,
  CtrlId.FieldRevisionSimpleChange,
  CtrlId.FieldRevisionHyperlink,
  CtrlId.FieldRevisionLineAttach,
  CtrlId.FieldRevisionLineLink,
  CtrlId.FieldRevisionLineTransfer,
  CtrlId.FieldRevisionRightMove,
  CtrlId.FieldRevisionLeftMove,
  CtrlId.FieldRevisionTransfer,
  CtrlId.FieldRevisionSimpleInsert,
  CtrlId.FieldRevisionSplit,
  CtrlId.FieldRevisionChange,
  CtrlId.FieldMemo,
  CtrlId.FieldPrivateInfo,
  CtrlId.FieldTableOfContents,
];

const KIND_BY_CTRL_ID = new Map<string, FieldKind>(
  FIELD_CTRL_IDS.map((id, kind) => [id, kind as FieldKind]),
);

/** 표 153에서 모델이 이름으로 다루는 비트: 0(수정 가능), 11~14(하이퍼링크 업데이트 종류), 15(수정됨). */
const FIELD_KNOWN = 0xf801;

/** ctrlId가 필드 컨트롤 ID(표 128)이면 그 종류. */
export function fieldKindOf(ctrlId: string): FieldKind | undefined {
  return KIND_BY_CTRL_ID.get(ctrlId);
}

/** 필드 종류의 ctrlId(문단 텍스트 쪽). */
export function fieldKindCtrlId(kind: FieldKind): string {
  const id = FIELD_CTRL_IDS[kind];
  if (id === undefined) throw new RangeError(`필드 종류 ${kind}는 표 128에 없다.`);
  return id;
}

/**
 * 메모와 교정 부호(`%sig`, `%%*…`, `%spl`, `%%mr`): 한글은 CTRL_HEADER에 `%unk`를 쓴다(정오표 71, 정정 120).
 * `%%*h`, `%%*e`는 한글 2024 UI로 만들지 못해 확인하지 않았고, 다른 교정 부호와 같다고 본다.
 */
function storesUnknownHeader(kind: FieldKind): boolean {
  return kind === FieldKind.Memo || (kind >= FieldKind.RevisionSign && kind <= FieldKind.RevisionChange);
}

/** CTRL_HEADER에 쓰는 ctrlId의 기본값. */
function defaultHeaderCtrlId(kind: FieldKind): string {
  return storesUnknownHeader(kind) ? CtrlId.FieldUnknown : fieldKindCtrlId(kind);
}

/**
 * 한글이 새 필드에 쓰는 기타 속성(HWPX `Prop`, 정정 120). 확인한 종류: 누름틀 9, 블록 책갈피 2, 하이퍼링크·
 * 상호 참조·메모·교정 부호 0, 날짜·문서 날짜·파일 경로·메일 머지·계산식·문서 요약·사용자 정보 8. `%unk`,
 * 개인 정보, 차례는 확인하지 않았고 0을 쓴다.
 */
function defaultExtraProperties(kind: FieldKind): number {
  switch (kind) {
    case FieldKind.ClickHere:
      return 9;
    case FieldKind.Bookmark:
      return 2;
    case FieldKind.Date:
    case FieldKind.DocDate:
    case FieldKind.Path:
    case FieldKind.MailMerge:
    case FieldKind.Formula:
    case FieldKind.Summary:
    case FieldKind.UserInfo:
      return 8;
    default:
      return 0;
  }
}

/**
 * ctrlId 뒤의 CTRL_HEADER와 CTRL_DATA를 읽는다. 종류는 CTRL_HEADER의 ctrlId로 임시로 정하고, 문단 텍스트를
 * 읽은 뒤 {@link applyFieldText}로 확정한다. 레코드가 `zOrder`까지 닿지 않거나 명령 길이가 레코드를 넘으면
 * `undefined`다.
 */
export function readFieldBegin(
  ctrlId: string,
  reader: ByteReader,
  node: RecordNode,
  id: number,
): FieldBeginControl | undefined {
  if (!reader.hasMore(7)) return undefined;
  const properties = reader.uint32();
  const extraProperties = reader.uint8();
  const length = reader.uint16();
  if (!reader.hasMore(length * 2 + 8)) return undefined;
  const command = reader.wchars(length);
  const instanceId = reader.uint32();
  const zOrder = reader.uint32();

  const control: FieldBeginControl = {
    type: "fieldBegin",
    fieldKind: fieldKindOf(ctrlId) ?? FieldKind.Unknown,
    id,
    ctrlId,
    extraProperties,
  };
  if (command) control.command = command;
  if (instanceId) control.instanceId = instanceId;
  if (bit(properties, 0)) control.editable = true;
  if (bit(properties, 15)) control.dirty = true;
  const hyperlinkUpdate = bits(properties, 11, 14);
  if (hyperlinkUpdate) control.hyperlinkUpdate = hyperlinkUpdate;
  const unknownBits = (properties & ~FIELD_KNOWN) >>> 0;
  if (unknownBits) control.unknownBits = unknownBits;
  if (zOrder) control.zOrder = zOrder;
  if (reader.hasMore()) control.trailing = reader.rest();

  const data = childWithTag(node, SectionTag.CtrlData);
  if (data) {
    const parsed = readNameParameterSet(data.payload);
    if (parsed) {
      control.name = parsed.name;
      if (parsed.trailing) control.ctrlDataTrailing = parsed.trailing;
    } else {
      control.ctrlData = data.payload;
    }
  }
  return control;
}

/**
 * 문단 텍스트의 필드 시작 문자 뒤 코드 단위 6개로 종류를 확정하고, 기본값과 같은 값은 지운다. 텍스트 쪽
 * ctrlId가 표 128에 없으면 CTRL_HEADER의 ctrlId로 정한 종류를 둔다.
 */
export function applyFieldText(control: FieldBeginControl, units: number[]): void {
  const textKind = fieldKindOf(ctrlIdOfUnits(units));
  if (textKind !== undefined) control.fieldKind = textKind;
  const kind = control.fieldKind;
  if (control.ctrlId === defaultHeaderCtrlId(kind)) delete control.ctrlId;
  if (control.extraProperties === defaultExtraProperties(kind)) delete control.extraProperties;
  if (sameUnits(units, defaultTextData(fieldKindCtrlId(kind)))) delete control.textData;
  else control.textData = units;
}

/** 문단 텍스트에서 필드 시작 문자 뒤에 쓰는 코드 단위 6개. */
export function fieldTextData(control: FieldBeginControl): number[] {
  return control.textData ?? defaultTextData(fieldKindCtrlId(control.fieldKind));
}

/** 제어 문자 뒤 코드 단위의 기본값: ctrlId(UINT32)와 0 넷. */
export function defaultTextData(ctrlId: string): number[] {
  const value = writeCtrlId(ctrlId);
  return [value & 0xffff, value >>> 16, 0, 0, 0, 0];
}

export function sameUnits(a: number[], b: number[]): boolean {
  return a.length === b.length && a.every((v, i) => v === b[i]);
}

/** 필드 시작 CTRL_HEADER(와 이름이 있으면 CTRL_DATA)를 쓴다. 모델에서 고친 값은 범위를 검사한다. */
export function writeFieldBegin(writer: RecordWriter, control: FieldBeginControl): void {
  const kind = control.fieldKind;
  const hyperlinkUpdate = control.hyperlinkUpdate ?? 0;
  if (!Number.isInteger(hyperlinkUpdate) || hyperlinkUpdate < 0 || hyperlinkUpdate > 0xf)
    throw new RangeError(`하이퍼링크 업데이트 종류 ${hyperlinkUpdate}는 0~15 정수여야 한다.`);
  let props = ((control.unknownBits ?? 0) & ~FIELD_KNOWN) >>> 0;
  props = setBit(props, 0, control.editable);
  props = setBits(props, 11, 14, hyperlinkUpdate);
  props = setBit(props, 15, control.dirty);
  const header = new ByteWriter()
    .uint32(writeCtrlId(control.ctrlId ?? defaultHeaderCtrlId(kind)))
    .uint32(props)
    .uint8(control.extraProperties ?? defaultExtraProperties(kind))
    .string(control.command ?? "")
    .uint32(control.instanceId ?? 0)
    .uint32(control.zOrder ?? 0);
  if (control.trailing) header.bytes(control.trailing);
  const data =
    control.ctrlData ??
    (control.name === undefined ? undefined : writeNameParameterSet(control.name, control.ctrlDataTrailing));
  writer.nested(SectionTag.CtrlHeader, header, () => {
    if (data) writer.write(SectionTag.CtrlData, data);
  });
}

function ctrlIdOfUnits(units: number[]): string {
  return readCtrlId(((units[0] ?? 0) | ((units[1] ?? 0) << 16)) >>> 0);
}
