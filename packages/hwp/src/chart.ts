/**
 * 차트 개체(4.3.9.6). 차트는 OLE 개체(`$ole`, 개체 종류 0)이고, STORAGE BinData 스트림이 UINT32 길이 다음
 * Compound File이다(정정 122). 그 안에 `Contents`(옛 한글 차트, VtChart), `OOXMLChartContents`(DrawingML
 * `c:chartSpace`), `OlePres000`(미리보기)이 있다.
 *
 * 한글 2024는 `OOXMLChartContents`로 차트를 그리고, 다시 저장할 때 `Contents`와 `OlePres000`을 그것에서
 * 다시 만든다. `Contents`만 고친 값은 그려지지도 남지도 않는다. `Contents`나 `OOXMLChartContents`가 없으면
 * 파일을 열지 못한다(E67, `experiments/shape-chart`). 그래서 차트 데이터를 고칠 때는 `OOXMLChartContents`만
 * 고친다. `Contents`와 미리보기는 옛 값으로 남으며, 한글 2018 이전 버전은 `Contents`를 그릴 것이다(미확인).
 *
 * 차트 데이터는 모델에 따로 두지 않고 BinData 바이트에서 읽고, 고칠 때 그 바이트를 바꾼다. XML은 고친 요소만
 * 새로 쓰고 나머지는 원문 그대로 둔다.
 */

import {
  BinDataType,
  type BinDataItem,
  type ChartData,
  type ChartInfo,
  type ChartSeries,
  type HwpDocument,
  type OleControl,
} from "@js-hwp/core";
import { read as readCfb, write as writeCfb } from "cfb";
import { HwpFormatError } from "./bytes.js";
import {
  type XmlElement,
  type XmlNode,
  child,
  cloneXml,
  descendants,
  element,
  elements,
  getAttr,
  parseXml,
  path,
  serializeXml,
  setAttr,
  setText,
  textNode,
  textOf,
} from "./xml.js";

export const CHART_OOXML_STREAM = "OOXMLChartContents";
export const CHART_CONTENTS_STREAM = "Contents";

type Cfb = ReturnType<typeof readCfb>;

/** STORAGE BinData 스트림(UINT32 길이 + Compound File)을 연다. 길이 뒤 바이트는 `tail`로 돌려준다. */
export function readOleStorage(data: Uint8Array): { cfb: Cfb; tail: Uint8Array } {
  if (data.length < 4) throw new HwpFormatError("OLE 저장소가 4바이트보다 짧다.");
  const size = new DataView(data.buffer, data.byteOffset, data.byteLength).getUint32(0, true);
  if (4 + size > data.length)
    throw new HwpFormatError(`OLE 저장소 길이 ${size}가 스트림(${data.length - 4})보다 길다.`);
  const cfb = readCfb(data.subarray(4, 4 + size), { type: "buffer" });
  return { cfb, tail: data.subarray(4 + size) };
}

/** Compound File을 쓰고 길이 UINT32를 앞에 붙인다. */
export function writeOleStorage(cfb: Cfb, tail: Uint8Array = new Uint8Array(0)): Uint8Array {
  const bytes = new Uint8Array(writeCfb(cfb, { type: "buffer" }) as Uint8Array);
  const out = new Uint8Array(4 + bytes.length + tail.length);
  new DataView(out.buffer).setUint32(0, bytes.length, true);
  out.set(bytes, 4);
  out.set(tail, 4 + bytes.length);
  return out;
}

/** 저장소 맨 위의 스트림. */
function topStream(cfb: Cfb, name: string) {
  const root = cfb.FullPaths[0] ?? "";
  const index = cfb.FullPaths.findIndex(
    (p, i) => cfb.FileIndex[i]!.type === 2 && p.toUpperCase() === `${root}${name}`.toUpperCase(),
  );
  return index < 0 ? undefined : cfb.FileIndex[index];
}

const utf8 = new TextDecoder("utf-8");

/** BinData 항목이 차트 저장소면 `OOXMLChartContents`의 XML을, 아니면 `undefined`를 돌려준다. */
function chartXml(item: BinDataItem | undefined): { cfb: Cfb; tail: Uint8Array; xml: string } | undefined {
  if (!item?.data || item.type !== BinDataType.Storage) return undefined;
  let storage;
  try {
    storage = readOleStorage(item.data);
  } catch {
    return undefined;
  }
  const entry = topStream(storage.cfb, CHART_OOXML_STREAM);
  if (!entry?.content) return undefined;
  // SheetJS는 Buffer가 아닌 입력에서 스트림 내용을 숫자 배열로 준다.
  const content = entry.content as ArrayLike<number>;
  const bytes = content instanceof Uint8Array ? content : Uint8Array.from(content);
  return { ...storage, xml: utf8.decode(bytes) };
}

const chartItem = (doc: HwpDocument, ole: OleControl): BinDataItem | undefined =>
  doc.binData[ole.binDataId];

/** OLE 개체가 차트인지(BinData 저장소에 `OOXMLChartContents`가 있는지). */
export const isChart = (doc: HwpDocument, ole: OleControl): boolean =>
  chartXml(chartItem(doc, ole)) !== undefined;

/** 차트의 데이터와 종류, 제목을 읽는다. 차트가 아니면 `undefined`. */
export function readChart(doc: HwpDocument, ole: OleControl): ChartInfo | undefined {
  const found = chartXml(chartItem(doc, ole));
  return found && readChartXml(found.xml);
}

/** `c:chartSpace` XML에서 차트 데이터를 읽는다. */
export function readChartXml(xml: string): ChartInfo {
  const space = chartSpace(parseXml(xml));
  const plot = path(space, "c:chart", "c:plotArea");
  const groups = plot ? chartGroups(plot) : [];
  const series = groups.flatMap((g) => seriesOf(g)).sort((a, b) => order(a) - order(b));
  const first = series[0];
  const categories = first ? cacheValues(categoryRef(first)).map((v) => v ?? "") : [];
  const info: ChartInfo = {
    kinds: groups.map((g) => g.name.replace(/^c:/, "")),
    categories,
    series: series.map((s) => readSeries(s, categories.length)),
  };
  const title = path(space, "c:chart", "c:title", "c:tx", "c:rich");
  if (title) info.title = paragraphsText(title);
  return info;
}

/**
 * 차트 데이터를 바꾼다. 한글 데이터 편집 창으로 만들 수 있는 값만 받는다: 항목 1개 이상, 계열 1개 이상, 계열마다
 * 항목 수만큼의 유한한 수 또는 빈 칸. `OOXMLChartContents`의 계열(`c:ser`)의 이름·항목·값 캐시와 참조
 * 범위(`c:f`)만 고친다. 계열이 늘면 마지막 계열을 복사해 번호를 매기고, 줄면 뒤 계열부터 지운다.
 */
export function setChartData(doc: HwpDocument, ole: OleControl, data: ChartData): void {
  const item = chartItem(doc, ole);
  const found = chartXml(item);
  if (!item || !found) throw new Error("차트 OLE 개체가 아니다.");
  validateChartData(data);
  const xml = setChartDataXml(found.xml, data);
  if (xml === found.xml) return;
  const entry = topStream(found.cfb, CHART_OOXML_STREAM)!;
  const bytes = new TextEncoder().encode(xml);
  entry.content = bytes as never;
  entry.size = bytes.length;
  item.data = writeOleStorage(found.cfb, found.tail);
}

export function validateChartData(data: ChartData): void {
  if (data.categories.length === 0) throw new RangeError("항목이 하나 이상 있어야 한다.");
  if (data.series.length === 0) throw new RangeError("계열이 하나 이상 있어야 한다.");
  for (const [i, s] of data.series.entries()) {
    if (s.values.length !== data.categories.length)
      throw new RangeError(
        `계열 ${i}의 값 ${s.values.length}개가 항목 수 ${data.categories.length}와 다르다.`,
      );
    for (const v of s.values)
      if (v !== null && !Number.isFinite(v)) throw new RangeError(`계열 ${i}에 유한하지 않은 값 ${v}가 있다.`);
  }
}

/** `c:chartSpace` XML의 차트 데이터를 바꾼 XML. 바뀐 것이 없으면 원문 그대로다. */
export function setChartDataXml(xml: string, data: ChartData): string {
  validateChartData(data);
  const nodes = parseXml(xml);
  const plot = path(chartSpace(nodes), "c:chart", "c:plotArea");
  const groups = plot ? chartGroups(plot) : [];
  if (groups.length === 0) throw new Error("차트 종류 요소가 없다.");
  let series = groups.flatMap((g) => seriesOf(g).map((s) => ({ group: g, ser: s })));
  series.sort((a, b) => order(a.ser) - order(b.ser));
  if (series.length === 0) throw new Error("복사할 계열이 없다.");
  for (const { ser } of series)
    if (!child(ser, "c:val"))
      throw new Error("항목·값(c:cat, c:val)이 아닌 계열(분산형·거품형)은 아직 고치지 못한다.");

  const sheet = sheetLayout(series[0]!.ser);

  // 계열 수 맞추기: 뒤에서 지우거나 마지막 계열을 복사해 붙인다.
  while (series.length > data.series.length) {
    const { group, ser } = series.pop()!;
    removeChild(group, ser);
  }
  let nextIdx = Math.max(...series.map(({ ser }) => intVal(child(ser, "c:idx")))) + 1;
  let nextOrder = Math.max(...series.map(({ ser }) => order(ser))) + 1;
  while (series.length < data.series.length) {
    const last = series[series.length - 1]!;
    const copy = cloneXml(last.ser);
    // 데이터 요소별 서식은 원래 계열의 점에 붙은 것이라 옮기지 않는다.
    copy.children = copy.children.filter((c) => c.kind !== "element" || c.name !== "c:dPt");
    setIntVal(child(copy, "c:idx"), nextIdx++);
    setIntVal(child(copy, "c:order"), nextOrder++);
    insertAfter(last.group, last.ser, copy);
    series.push({ group: last.group, ser: copy });
  }

  const n = data.categories.length;
  series.forEach(({ ser }, i) => {
    const s = data.series[i]!;
    writeSeriesName(ser, s.name, sheet.nameRef(i));
    writeCategories(ser, data.categories, sheet.categoryRef(n));
    writeValues(ser, s.values, sheet.valueRef(i, n));
  });
  return serializeXml(nodes);
}

// ---------------------------------------------------------------- 읽기 도우미

function chartSpace(nodes: XmlNode[]): XmlElement {
  const space = elements(nodes).find((e) => e.name === "c:chartSpace");
  if (!space) throw new HwpFormatError("c:chartSpace가 없다.");
  return space;
}

/** `c:plotArea` 안에서 계열을 담는 차트 종류 요소(`c:barChart` 등). */
const chartGroups = (plot: XmlElement): XmlElement[] =>
  elements(plot).filter((e) => /^c:\w+Chart$/.test(e.name));

const seriesOf = (group: XmlElement): XmlElement[] => elements(group).filter((e) => e.name === "c:ser");

function intVal(node: XmlElement | undefined): number {
  const v = node && getAttr(node, "val");
  return v === undefined ? 0 : Number(v);
}
const order = (ser: XmlElement): number => intVal(child(ser, "c:order"));

function setIntVal(node: XmlElement | undefined, value: number): void {
  if (node) setAttr(node, "val", String(value));
}

/** 분산형·거품형은 `c:xVal`을 항목으로 쓴다. */
const categoryRef = (ser: XmlElement): XmlElement | undefined => child(ser, "c:cat") ?? child(ser, "c:xVal");
const valueRef = (ser: XmlElement): XmlElement | undefined => child(ser, "c:val") ?? child(ser, "c:yVal");

/** `c:strRef`·`c:numRef`·`c:strLit`·`c:numLit`의 캐시를 idx 순서로 펼친다. 빈 칸은 `undefined`. */
function cacheValues(holder: XmlElement | undefined): (string | undefined)[] {
  if (!holder) return [];
  const source = elements(holder)[0];
  if (!source) return [];
  const cache =
    source.name === "c:strLit" || source.name === "c:numLit"
      ? source
      : child(source, "c:strCache") ?? child(source, "c:numCache") ?? path(source, "c:multiLvlStrCache");
  if (!cache) return [];
  const count = intVal(child(cache, "c:ptCount"));
  const out: (string | undefined)[] = Array.from({ length: count }, () => undefined);
  const points =
    cache.name === "c:multiLvlStrCache"
      ? elements(child(cache, "c:lvl") ?? cache).filter((e) => e.name === "c:pt")
      : elements(cache).filter((e) => e.name === "c:pt");
  for (const pt of points) {
    const idx = Number(getAttr(pt, "idx") ?? 0);
    const v = child(pt, "c:v");
    out[idx] = v ? textOf(v) : "";
  }
  return out;
}

function readSeries(ser: XmlElement, count: number): ChartSeries {
  const tx = child(ser, "c:tx");
  const name = tx ? (child(tx, "c:v") ? textOf(child(tx, "c:v")!) : cacheValues(tx)[0] ?? "") : "";
  const raw = cacheValues(valueRef(ser));
  const values = Array.from({ length: Math.max(count, raw.length) }, (_, i) => {
    const v = raw[i];
    return v === undefined || v === "" ? null : Number(v);
  });
  return { name, values };
}

function paragraphsText(rich: XmlElement): string {
  return elements(rich)
    .filter((e) => e.name === "a:p")
    .map((p) => [...descendants(p.children)].filter((e) => e.name === "a:t").map(textOf).join(""))
    .join("\n");
}

// ---------------------------------------------------------------- 쓰기 도우미

function removeChild(parent: XmlElement, node: XmlElement): void {
  parent.children = parent.children.filter((c) => c !== node);
}

function insertAfter(parent: XmlElement, after: XmlElement, node: XmlElement): void {
  const at = parent.children.indexOf(after);
  parent.children.splice(at + 1, 0, node);
}

/** `name`이 없으면 `before` 중 처음 나오는 요소 앞(없으면 끝)에 새로 넣는다. 명세의 자식 순서를 지키기 위함. */
function ensureChild(parent: XmlElement, name: string, before: string[]): XmlElement {
  const existing = child(parent, name);
  if (existing) return existing;
  const created = element(name);
  const at = parent.children.findIndex((c) => c.kind === "element" && before.includes(c.name));
  if (at < 0) {
    if (!parent.close) {
      parent.open = parent.open.replace(/\s*\/>$/, ">");
      parent.close = `</${parent.name}>`;
    }
    parent.children.push(created);
  } else parent.children.splice(at, 0, created);
  return created;
}

/** CT_SeriesText·CT_AxDataSource·CT_NumDataSource 안 참조를 고친다. 참조 글자 `c:f`는 있을 때만 바꾼다. */
function setRef(ref: XmlElement, formula: string | undefined): void {
  const f = child(ref, "c:f");
  if (f && formula !== undefined) setText(f, formula);
}

/** 캐시의 `c:ptCount`와 `c:pt`를 바꾼다. 같은 값이면 원문을 그대로 둔다. */
function writeCache(cache: XmlElement, values: (string | undefined)[]): void {
  const old = elements(cache).filter((e) => e.name === "c:pt");
  const current = cacheValuesOf(cache);
  if (current.length === values.length && current.every((v, i) => v === values[i])) return;
  const ptCount = child(cache, "c:ptCount");
  if (ptCount) setIntVal(ptCount, values.length);
  // 기존 c:pt를 지우고 같은 자리에 새로 넣는다(c:formatCode·c:ptCount 뒤, c:extLst 앞).
  const first = old[0];
  let at = first ? cache.children.indexOf(first) : -1;
  cache.children = cache.children.filter((c) => !old.includes(c as XmlElement));
  if (at < 0) {
    const ext = child(cache, "c:extLst");
    at = ext ? cache.children.indexOf(ext) : cache.children.length;
  }
  const points = values.flatMap((v, idx) =>
    v === undefined ? [] : [element("c:pt", { idx: String(idx) }, [element("c:v", {}, [textNode(v)])])],
  );
  cache.children.splice(at, 0, ...points);
}

function cacheValuesOf(cache: XmlElement): (string | undefined)[] {
  const count = intVal(child(cache, "c:ptCount"));
  const out: (string | undefined)[] = Array.from({ length: count }, () => undefined);
  for (const pt of elements(cache).filter((e) => e.name === "c:pt")) {
    const v = child(pt, "c:v");
    out[Number(getAttr(pt, "idx") ?? 0)] = v ? textOf(v) : "";
  }
  return out;
}

function writeSeriesName(ser: XmlElement, name: string, formula: string): void {
  const tx = ensureChild(ser, "c:tx", SER_AFTER_TX);
  const v = child(tx, "c:v");
  if (v) return setText(v, name);
  const ref = child(tx, "c:strRef") ?? ensureStrRef(tx, formula);
  setRef(ref, formula);
  writeCache(ensureChild(ref, "c:strCache", ["c:extLst"]), [name]);
}

function ensureStrRef(parent: XmlElement, formula: string): XmlElement {
  const ref = element("c:strRef", {}, [element("c:f", {}, [textNode(formula)])]);
  parent.children = [ref];
  if (!parent.close) {
    parent.open = parent.open.replace(/\s*\/>$/, ">");
    parent.close = `</${parent.name}>`;
  }
  return ref;
}

function writeCategories(ser: XmlElement, categories: string[], formula: string): void {
  const cat = ensureChild(ser, "c:cat", SER_AFTER_CAT);
  let ref = child(cat, "c:strRef");
  const numRef = child(cat, "c:numRef");
  // 숫자 항목은 모두 수일 때만 numRef로 둔다. 아니면 한글 기본처럼 strRef로 바꾼다.
  if (numRef && categories.every((c) => c.trim() !== "" && Number.isFinite(Number(c)))) {
    setRef(numRef, formula);
    writeCache(ensureChild(numRef, "c:numCache", ["c:extLst"]), categories);
    return;
  }
  if (!ref) ref = ensureStrRef(cat, formula);
  setRef(ref, formula);
  writeCache(ensureChild(ref, "c:strCache", ["c:extLst"]), categories);
}

function writeValues(ser: XmlElement, values: (number | null)[], formula: string): void {
  const val = ensureChild(ser, "c:val", SER_AFTER_VAL);
  let ref = child(val, "c:numRef");
  if (!ref) {
    ref = element("c:numRef", {}, [
      element("c:f", {}, [textNode(formula)]),
      element("c:numCache", {}, [element("c:formatCode", {}, [textNode("General")])]),
    ]);
    val.children = [ref];
    if (!val.close) {
      val.open = val.open.replace(/\s*\/>$/, ">");
      val.close = `</${val.name}>`;
    }
  }
  setRef(ref, formula);
  const cache = ensureChild(ref, "c:numCache", ["c:extLst"]);
  if (!child(cache, "c:ptCount")) {
    const fc = child(cache, "c:formatCode");
    const ptCount = element("c:ptCount", { val: "0" });
    cache.children.splice(fc ? cache.children.indexOf(fc) + 1 : 0, 0, ptCount);
  }
  writeCache(cache, values.map((v) => (v === null ? undefined : formatNumber(v))));
}

/** 한글은 `4.3`, `2`처럼 쓴다. */
const formatNumber = (v: number): string => (Object.is(v, -0) ? "0" : String(v));

// CT_*Ser의 자식 순서에서 각 요소 뒤에 올 수 있는 것들.
const SER_AFTER_VAL = ["c:smooth", "c:shape", "c:bubbleSize", "c:bubble3D", "c:extLst"];
const SER_AFTER_CAT = ["c:val", ...SER_AFTER_VAL];
const SER_AFTER_TX = [
  "c:spPr", "c:invertIfNegative", "c:pictureOptions", "c:explosion", "c:marker", "c:dPt", "c:dLbls",
  "c:trendline", "c:errBars", "c:cat", ...SER_AFTER_CAT,
];

// ---------------------------------------------------------------- 참조 범위

/**
 * 한글 데이터 편집 창은 시트 하나(`Sheet1`)에 A열 항목, 1행 계열 이름을 두고 계열을 열로 둔다
 * (`Sheet1!$B$1`, `Sheet1!$A$2:$A$5`, `Sheet1!$B$2:$B$5`). 첫 계열의 값 참조가 한 행이면 계열이 행이다.
 */
function sheetLayout(firstSer: XmlElement) {
  const f = path(firstSer, "c:val", "c:numRef", "c:f");
  const formula = f ? textOf(f) : "";
  const m = /^(.*)!\$([A-Z]+)\$(\d+):\$([A-Z]+)\$(\d+)$/.exec(formula);
  const sheet = m?.[1] ?? "Sheet1";
  const byRow = m ? m[2] !== m[4] && m[3] === m[5] : false;
  const cell = (col: number, row: number) => `$${columnName(col)}$${row}`;
  return byRow
    ? {
        nameRef: (i: number) => `${sheet}!${cell(0, i + 2)}`,
        categoryRef: (n: number) => `${sheet}!${cell(1, 1)}:${cell(n, 1)}`,
        valueRef: (i: number, n: number) => `${sheet}!${cell(1, i + 2)}:${cell(n, i + 2)}`,
      }
    : {
        nameRef: (i: number) => `${sheet}!${cell(i + 1, 1)}`,
        categoryRef: (n: number) => `${sheet}!${cell(0, 2)}:${cell(0, n + 1)}`,
        valueRef: (i: number, n: number) => `${sheet}!${cell(i + 1, 2)}:${cell(i + 1, n + 1)}`,
      };
}

/** 0 → A, 25 → Z, 26 → AA. */
function columnName(index: number): string {
  let s = "";
  for (let n = index + 1; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s;
  return s;
}
