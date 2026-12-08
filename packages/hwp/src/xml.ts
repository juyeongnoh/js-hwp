/**
 * 원본 글자를 그대로 되돌리는 작은 XML 트리. 차트(OOXMLChartContents)처럼 일부만 고쳐 다시 쓰는 XML에 쓴다.
 * 고치지 않은 요소는 읽은 글자 그대로(`serializeXml(parseXml(s)) === s`) 쓴다. 속성 값을 바꾸거나 자식을
 * 바꾼 요소만 새로 만든다. DTD 내부 부분집합은 다루지 않는다.
 */

export interface XmlElement {
  kind: "element";
  /** 접두사를 포함한 이름. 예: `c:ser`. */
  name: string;
  /** 여는 태그 원문(`<c:ser ...>` 또는 `<c:ser .../>`). 속성을 바꾸면 고친다. */
  open: string;
  /** 닫는 태그 원문. 빈 요소 태그(`<a/>`)면 없다. */
  close?: string;
  children: XmlNode[];
}

/** 글자, 주석, 처리 명령, CDATA, DOCTYPE. 원문 그대로다. */
export interface XmlRaw {
  kind: "raw";
  text: string;
}

export type XmlNode = XmlElement | XmlRaw;

const NAME = /^[^\s/>=]+/;

export function parseXml(source: string): XmlNode[] {
  const root: XmlNode[] = [];
  const stack: XmlElement[] = [];
  const push = (node: XmlNode) =>
    (stack.length ? stack[stack.length - 1]!.children : root).push(node);
  let i = 0;
  while (i < source.length) {
    const lt = source.indexOf("<", i);
    if (lt < 0) {
      push({ kind: "raw", text: source.slice(i) });
      break;
    }
    if (lt > i) push({ kind: "raw", text: source.slice(i, lt) });
    const rest = source.startsWith.bind(source);
    let end: number;
    if (rest("<!--", lt)) end = source.indexOf("-->", lt) + 3;
    else if (rest("<![CDATA[", lt)) end = source.indexOf("]]>", lt) + 3;
    else if (rest("<?", lt)) end = source.indexOf("?>", lt) + 2;
    else if (rest("<!", lt)) end = source.indexOf(">", lt) + 1;
    else end = tagEnd(source, lt);
    if (end <= lt) throw new SyntaxError(`XML이 ${lt}에서 끝나지 않았다.`);
    const tag = source.slice(lt, end);
    i = end;
    if (tag[1] === "!" || tag[1] === "?") {
      push({ kind: "raw", text: tag });
    } else if (tag[1] === "/") {
      const name = tag.slice(2, -1).trim();
      const top = stack.pop();
      if (!top || top.name !== name)
        throw new SyntaxError(`닫는 태그 </${name}>가 짝이 맞지 않는다.`);
      top.close = tag;
    } else {
      const name = NAME.exec(tag.slice(1))?.[0];
      if (!name) throw new SyntaxError(`요소 이름이 없다: ${tag}`);
      const element: XmlElement = { kind: "element", name, open: tag, children: [] };
      push(element);
      if (!tag.endsWith("/>")) stack.push(element);
    }
  }
  if (stack.length) throw new SyntaxError(`<${stack[stack.length - 1]!.name}>가 닫히지 않았다.`);
  return root;
}

/** 따옴표 안의 `>`를 건너뛰고 태그 끝 다음 위치를 돌려준다. */
function tagEnd(source: string, start: number): number {
  let quote = "";
  for (let i = start + 1; i < source.length; i++) {
    const c = source[i]!;
    if (quote) {
      if (c === quote) quote = "";
    } else if (c === '"' || c === "'") quote = c;
    else if (c === ">") return i + 1;
  }
  return -1;
}

export function serializeXml(nodes: XmlNode[]): string {
  let out = "";
  for (const node of nodes) {
    if (node.kind === "raw") out += node.text;
    else out += node.open + serializeXml(node.children) + (node.close ?? "");
  }
  return out;
}

export const elements = (node: XmlElement | XmlNode[]): XmlElement[] =>
  (Array.isArray(node) ? node : node.children).filter(
    (c): c is XmlElement => c.kind === "element",
  );

export const child = (node: XmlElement, name: string): XmlElement | undefined =>
  elements(node).find((c) => c.name === name);

/** 경로를 따라 내려간 첫 요소. */
export function path(node: XmlElement, ...names: string[]): XmlElement | undefined {
  let current: XmlElement | undefined = node;
  for (const name of names) current = current && child(current, name);
  return current;
}

export function* descendants(nodes: XmlNode[]): Generator<XmlElement> {
  for (const node of nodes) {
    if (node.kind !== "element") continue;
    yield node;
    yield* descendants(node.children);
  }
}

const ATTR = (name: string) =>
  new RegExp(`(\\s${name.replace(/[.:]/g, "\\$&")}\\s*=\\s*)(["'])(.*?)\\2`, "s");

export function getAttr(node: XmlElement, name: string): string | undefined {
  const m = ATTR(name).exec(node.open);
  return m ? unescapeXml(m[3]!) : undefined;
}

/** 속성 값을 바꾼다. 원래 따옴표를 따른다. 없는 속성이면 이름 뒤에 붙이지 않고 오류를 낸다. */
export function setAttr(node: XmlElement, name: string, value: string): void {
  const re = ATTR(name);
  const m = re.exec(node.open);
  if (!m) throw new Error(`<${node.name}>에 ${name} 속성이 없다.`);
  if (unescapeXml(m[3]!) === value) return;
  node.open = node.open.replace(re, `$1$2${escapeXml(value)}$2`);
}

/** 요소의 글자 내용(자식 글자를 이어 붙여 엔티티를 푼 것). */
export function textOf(node: XmlElement): string {
  let out = "";
  for (const c of node.children) {
    if (c.kind === "element") out += textOf(c);
    else if (c.text.startsWith("<![CDATA[")) out += c.text.slice(9, -3);
    else if (!c.text.startsWith("<")) out += unescapeXml(c.text);
  }
  return out;
}

/** 요소의 내용을 글자 하나로 바꾼다. 같은 글자면 원문을 그대로 둔다. */
export function setText(node: XmlElement, text: string): void {
  if (node.close && textOf(node) === text && elements(node).length === 0) return;
  node.children = text ? [{ kind: "raw", text: escapeXml(text) }] : [];
  if (!node.close) {
    node.open = node.open.replace(/\s*\/>$/, ">");
    node.close = `</${node.name}>`;
  }
}

/** 새 요소. `<name attrs>text</name>` 또는 `<name attrs/>`. */
export function element(
  name: string,
  attrs: Record<string, string> = {},
  children: XmlNode[] = [],
): XmlElement {
  const a = Object.entries(attrs)
    .map(([k, v]) => ` ${k}="${escapeXml(v)}"`)
    .join("");
  return children.length
    ? { kind: "element", name, open: `<${name}${a}>`, close: `</${name}>`, children }
    : { kind: "element", name, open: `<${name}${a}/>`, children: [] };
}

export const textNode = (text: string): XmlRaw => ({ kind: "raw", text: escapeXml(text) });

export function cloneXml<T extends XmlNode>(node: T): T {
  return node.kind === "element"
    ? ({ ...node, children: node.children.map(cloneXml) } as T)
    : ({ ...node } as T);
}

export const escapeXml = (s: string): string =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export function unescapeXml(s: string): string {
  return s.replace(/&(#x[0-9a-fA-F]+|#\d+|amp|lt|gt|quot|apos);/g, (_, e: string) => {
    if (e[0] === "#")
      return String.fromCodePoint(e[1] === "x" ? parseInt(e.slice(2), 16) : Number(e.slice(1)));
    return { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" }[e]!;
  });
}
