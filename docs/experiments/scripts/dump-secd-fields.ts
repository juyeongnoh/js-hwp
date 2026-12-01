// 구역마다 구역 정의(`secd`)와 하위 레코드(PAGE_DEF, FOOTNOTE_SHAPE, PAGE_BORDER_FILL, 바탕쪽 LIST_HEADER)를
// 필드별로 출력한다. 오프셋은 레코드 페이로드 기준이다. 두 파일을 주면 둘째 파일에서 달라진 줄만 `*`로 표시한다.
// 사용: npx tsx docs/experiments/scripts/dump-secd-fields.ts <파일> [비교할 파일]
import { readFileSync } from 'node:fs'
import CFB from 'cfb'
import { buildRecordTree, parseRecords, type RecordNode } from '../../../packages/hwp/src/record.ts'
import { maybeInflate } from '../../../packages/hwp/src/compress.ts'
import { SectionTag } from '../../../packages/hwp/src/tags.ts'

const hex = (bytes: Uint8Array) => Buffer.from(bytes).toString('hex').replace(/(..)(?!$)/g, '$1 ')
const h32 = (v: number) => `0x${(v >>> 0).toString(16).padStart(8, '0')}`

function fields(path: string): string[] {
  const container = CFB.read(readFileSync(path), { type: 'buffer' })
  const header = CFB.find(container, 'FileHeader')!.content as Uint8Array
  const compressed = (header[36]! & 1) === 1
  const lines: string[] = []
  for (let s = 0; ; s++) {
    const entry = CFB.find(container, `/BodyText/Section${s}`)
    if (!entry) break
    const roots = buildRecordTree(parseRecords(maybeInflate(new Uint8Array(entry.content as Uint8Array), compressed)))
    const visit = (n: RecordNode): void => {
      const p = n.payload
      if (n.tagId === SectionTag.CtrlHeader && String.fromCharCode(p[3]!, p[2]!, p[1]!, p[0]!) === 'secd') dump(s, n)
      else n.children.forEach(visit)
    }
    roots.forEach(visit)
  }
  return lines

  function dump(s: number, n: RecordNode): void {
    const v = new DataView(n.payload.buffer, n.payload.byteOffset, n.payload.byteLength)
    const L = (k: string, val: string | number) => lines.push(`S${s} ${k} = ${val}`)
    L('secd.len', n.payload.length)
    L('secd.props', h32(v.getUint32(4, true)))
    L('secd.columnSpacing', v.getInt16(8, true))
    L('secd.lineGrid', v.getInt16(10, true))
    L('secd.charGrid', v.getInt16(12, true))
    L('secd.defaultTab', v.getUint32(14, true))
    L('secd.numberingRef', v.getUint16(18, true))
    L('secd.page', v.getUint16(20, true))
    L('secd.picture', v.getUint16(22, true))
    L('secd.table', v.getUint16(24, true))
    L('secd.equation', v.getUint16(26, true))
    L('secd.language', v.getUint16(28, true))
    L('secd.trailing', hex(n.payload.subarray(30)))
    let note = 0, pbf = 0, list = 0
    for (const c of n.children) {
      const cv = new DataView(c.payload.buffer, c.payload.byteOffset, c.payload.byteLength)
      if (c.tagId === SectionTag.PageDef) {
        const names = ['width', 'height', 'left', 'right', 'top', 'bottom', 'header', 'footer', 'gutter']
        names.forEach((k, i) => L(`pageDef.${k}`, cv.getUint32(i * 4, true)))
        L('pageDef.props', h32(cv.getUint32(36, true)))
        if (c.payload.length > 40) L('pageDef.trailing', hex(c.payload.subarray(40)))
      } else if (c.tagId === SectionTag.FootnoteShape) {
        const k = note++ === 0 ? 'foot' : 'end'
        L(`${k}.len`, c.payload.length)
        L(`${k}.props`, h32(cv.getUint32(0, true)))
        L(`${k}.userChar/prefix/suffix`, [4, 6, 8].map((o) => cv.getUint16(o, true).toString(16)).join(' '))
        L(`${k}.startNumber`, cv.getUint16(10, true))
        L(`${k}.sepLength`, cv.getUint32(12, true))
        L(`${k}.above/below/between`, [16, 18, 20].map((o) => cv.getInt16(o, true)).join(' '))
        L(`${k}.sepStyle/width`, `${c.payload[22]} ${c.payload[23]}`)
        L(`${k}.sepColor`, h32(cv.getUint32(24, true)))
        if (c.payload.length > 28) L(`${k}.trailing`, hex(c.payload.subarray(28)))
      } else if (c.tagId === SectionTag.PageBorderFill) {
        L(`pbf${pbf++}`, hex(c.payload))
      } else if (c.tagId === SectionTag.ListHeader) {
        L(`master${list++}.listHeader`, hex(c.payload))
      } else {
        L(`child.${c.tagId}`, `${c.payload.length}B`)
      }
    }
  }
}

const [a, b] = process.argv.slice(2) as [string, string?]
const first = fields(a)
if (!b) first.forEach((l) => console.log(l))
else {
  const base = new Set(first)
  fields(b).forEach((l) => console.log(`${base.has(l) ? ' ' : '*'} ${l}`))
}
