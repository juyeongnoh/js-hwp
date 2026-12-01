// 구역마다 각주/미주(`fn  `, `en  `) CTRL_HEADER와 그 LIST_HEADER, 주석 문단의 자동 번호(`atno`)를 필드별로
// 출력한다. 오프셋은 레코드 페이로드 기준이다.
// 사용: npx tsx docs/experiments/scripts/dump-notes.ts <파일…>
import { readFileSync } from 'node:fs'
import CFB from 'cfb'
import { buildRecordTree, parseRecords, type RecordNode } from '../../../packages/hwp/src/record.ts'
import { maybeInflate } from '../../../packages/hwp/src/compress.ts'
import { SectionTag } from '../../../packages/hwp/src/tags.ts'

const hex = (b: Uint8Array) => Buffer.from(b).toString('hex').replace(/(..)(?!$)/g, '$1 ')
const ctrlId = (p: Uint8Array) => String.fromCharCode(p[3]!, p[2]!, p[1]!, p[0]!)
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
    const visit = (para: RecordNode, where: string) => {
      for (const n of para.children) {
        if (n.tagId !== SectionTag.CtrlHeader) continue
        const p = n.payload
        const id = ctrlId(p)
        if (id === 'fn  ' || id === 'en  ') {
          const v = new DataView(p.buffer, p.byteOffset, p.byteLength)
          const u32 = (o: number) => (p.length >= o + 4 ? v.getUint32(o, true) : NaN)
          console.log(`  S${s} ${where} ${id.trim()} ${p.length}B [4] ${u32(4)} [8] ${u32(8)} 끝 ${hex(p.subarray(4))}`)
          const list = n.children.find((c) => c.tagId === SectionTag.ListHeader)
          if (list) console.log(`    LIST_HEADER ${list.payload.length}B ${hex(list.payload)}`)
          for (const q of n.children.filter((c) => c.tagId === SectionTag.ParaHeader)) {
            const atno = q.children.filter((c) => c.tagId === SectionTag.CtrlHeader && ctrlId(c.payload) === 'atno')
            console.log(`    문단 ${JSON.stringify(text(q))}${atno.map((a) => ` atno ${hex(a.payload.subarray(4))}`).join('')}`)
          }
        }
        for (const q of n.children.filter((c) => c.tagId === SectionTag.ParaHeader)) visit(q, `${where}>${id.trim()}`)
      }
    }
    roots.forEach((para, index) => visit(para, `문단 ${index}`))
  }
}
