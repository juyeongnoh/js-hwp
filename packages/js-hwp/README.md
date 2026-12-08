# js-hwp

"본 제품은 한글과컴퓨터의
한글 문서 파일(.hwp) 공개 문서를 참고하여 개발하였습니다."

```bash
npm install js-hwp
```

## 문서 만들기

```ts
import { writeFile } from "node:fs/promises";
import { createDocument, createParagraph, createTable, save } from "js-hwp";

const doc = createDocument();
const table = createTable(
  doc,
  [
    ["항목", "금액"],
    ["매출", "1,200"],
    ["영업이익", "180"],
  ],
  { header: true },
);
doc.sections[0].paragraphs.push(
  createParagraph(doc, "개요", { textStyle: { bold: true, size: 16 } }),
  createParagraph(doc, [
    "매출은 ",
    { text: "전년 대비 12% 증가", style: { bold: true } },
    "했습니다.",
  ]),
  createParagraph(doc, [table]),
);

await writeFile("report.hwp", save(doc, "hwp"));
```

## 문서 읽고 고치기

```ts
import { readFile, writeFile } from "node:fs/promises";
import {
  open,
  save,
  replaceText,
  documentText,
  tables,
  tableToArray,
} from "js-hwp";

const doc = open(new Uint8Array(await readFile("template.hwp")));

replaceText(doc, "{{날짜}}", "2026년 8월 4일");
replaceText(doc, /고객명/g, "한국전자");

console.log(documentText(doc));
console.log(tableToArray(tables(doc)[0]));

await writeFile("filled.hwp", save(doc, "hwp"));
```

## 캐럿 위치에서 편집하기

```ts
import {
  open,
  position,
  insertText,
  formatText,
  splitParagraph,
  History,
} from "js-hwp";

const history = new History();
history.record(doc);

insertText(doc, position(0, 0, 0), "머리말: ");
formatText(
  doc,
  { start: position(0, 0, 0), end: position(0, 0, 4) },
  { bold: true, color: "#c00000", size: 14 },
);
splitParagraph(doc, position(0, 0, 4));

const previous = history.undo(doc);
```
