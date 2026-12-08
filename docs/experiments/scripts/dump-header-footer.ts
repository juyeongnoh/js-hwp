// 구역마다 머리말/꼬리말(`head`, `foot`) CTRL_HEADER와 그 LIST_HEADER를 필드별로 출력한다. 오프셋은
// 레코드 페이로드 기준이다. 어느 문단에 있는지와 문단 텍스트도 보인다.
// 사용: npx tsx docs/experiments/scripts/dump-header-footer.ts <파일…>
import { readFileSync } from 'node:fs'
import CFB from 'cfb'
import { buildRecordTree, parseRecords, type RecordNode } from '../../../packages/hwp/src/record.ts'
import { maybeInflate } from '../../../packages/hwp/src/compress.ts'
import { SectionTag } from '../../../packages/hwp/src/tags.ts'

const hex = (b: Uint8Array) => Buffer.from(b).toString('hex').replace(/(..)(?!$)/g, '$1 ')
const text = (n: RecordNode): string => {
  const t = n.children.find((c) => c.tagId === SectionTag.ParaText)
  if (!t) return ''
  const v = new DataView(t.payload.buffer, t.payload.byteOffset, t.payload.byteLength)
  let s = ''
  for (let i = 0; i * 2 < t.payload.length; i++) {
    const c = v.getUint16(i * 2, true)
    if (c >= 32) s += String.fromCharCode(c)
  }
  return s
}

for (const path of process.argv.slice(2)) {
  const container = CFB.read(readFileSync(path), { type: 'buffer' })
  const compressed = ((CFB.find(container, 'FileHeader')!.content as Uint8Array)[36]! & 1) === 1
  console.log(path)
  for (let s = 0; ; s++) {
    const entry = CFB.find(container, `/BodyText/Section${s}`)
    if (!entry) break
    const roots = buildRecordTree(parseRecords(maybeInflate(new Uint8Array(entry.content as Uint8Array), compressed)))
    roots.forEach((para, index) => {
      for (const n of para.children) {
        const p = n.payload
        const id = n.tagId === SectionTag.CtrlHeader ? String.fromCharCode(p[3]!, p[2]!, p[1]!, p[0]!) : ''
        if (id !== 'head' && id !== 'foot') continue
        const v = new DataView(p.buffer, p.byteOffset, p.byteLength)
        console.log(`  S${s} 문단 ${index} ${id} ${p.length}B 속성 0x${v.getUint32(4, true).toString(16).padStart(8, '0')} 끝 ${hex(p.subarray(8))}`)
        const list = n.children.find((c) => c.tagId === SectionTag.ListHeader)
        if (list) {
          const l = new DataView(list.payload.buffer, list.payload.byteOffset, list.payload.byteLength)
          const u32 = (o: number) => (list.payload.length >= o + 4 ? l.getUint32(o, true) : NaN)
          console.log(
            `    LIST_HEADER ${list.payload.length}B 문단 ${u32(0)} 속성 0x${u32(4).toString(16)} [8] ${u32(8)} [12] ${u32(12)} ` +
              `[16..] ${hex(list.payload.subarray(16))}`,
          )
        }
        const paras = n.children.filter((c) => c.tagId === SectionTag.ParaHeader).map(text)
        console.log(`    문단: ${JSON.stringify(paras)}`)
      }
    })
  }
}
