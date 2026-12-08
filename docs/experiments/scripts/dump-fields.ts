// 구역마다 필드 시작(0x03)·끝(0x04) 문자와 짝인 CTRL_HEADER(표 154)를 풀어 출력한다. 확장 제어 문자만
// CTRL_HEADER와 순서대로 짝짓는다. 필드 CTRL_HEADER는 ctrlId가 `%`로 시작하는 것이다.
// 사용: npx tsx docs/experiments/scripts/dump-fields.ts <파일…>
import { readFileSync } from 'node:fs'
import CFB from 'cfb'
import { buildRecordTree, parseRecords, type RecordNode } from '../../../packages/hwp/src/record.ts'
import { maybeInflate } from '../../../packages/hwp/src/compress.ts'
import { SectionTag } from '../../../packages/hwp/src/tags.ts'

const hex = (b: Uint8Array) => Buffer.from(b).toString('hex').replace(/(..)(?!$)/g, '$1 ')
const id4 = (n: number) => String.fromCharCode((n >>> 24) & 0xff, (n >>> 16) & 0xff, (n >>> 8) & 0xff, n & 0xff)
const tagName = (t: number) => Object.entries(SectionTag).find(([, v]) => v === t)?.[0] ?? String(t)
/** 확장 제어 문자(뒤에 CTRL_HEADER가 있는 것). */
const EXTENDED = new Set([1, 2, 3, 11, 12, 14, 15, 16, 17, 18, 21, 22, 23])
const CHAR = new Set([0x0a, 0x0d, 0x18, 0x19, 0x1e, 0x1f])

function header(p: Uint8Array): string {
  const v = new DataView(p.buffer, p.byteOffset, p.byteLength)
  if (p.length < 11) return `짧음 ${hex(p.subarray(4))}`
  const props = v.getUint32(4, true)
  const extra = p[8]!
  const len = v.getUint16(9, true)
  let cmd = ''
  for (let i = 0; i < len && 11 + i * 2 + 1 < p.length; i++) cmd += String.fromCharCode(v.getUint16(11 + i * 2, true))
  const end = 11 + len * 2
  const inst = end + 4 <= p.length ? v.getUint32(end, true) : undefined
  const rest = p.subarray(Math.min(end + 4, p.length))
  return `속성 0x${props.toString(16).padStart(8, '0')} 기타 0x${extra.toString(16).padStart(2, '0')} 명령 ${JSON.stringify(cmd)} id 0x${inst?.toString(16)} 뒤 [${hex(rest)}]`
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
      const ctrls = para.children.filter((c) => c.tagId === SectionTag.CtrlHeader)
      const t = para.children.find((c) => c.tagId === SectionTag.ParaText)
      let k = 0
      if (t) {
        const v = new DataView(t.payload.buffer, t.payload.byteOffset, t.payload.byteLength)
        for (let i = 0; i * 2 < t.payload.length; i++) {
          const c = v.getUint16(i * 2, true)
          if (c >= 32 || CHAR.has(c)) continue
          const after = Array.from({ length: 6 }, (_, j) => v.getUint16((i + 1 + j) * 2, true))
          const textId = id4(after[0]! | (after[1]! << 16))
          const ctrl = EXTENDED.has(c) ? ctrls[k++] : undefined
          if (c === 3 && ctrl) {
            console.log(`  S${s} ${where} @${i} 시작 텍스트 ${JSON.stringify(textId)} [${after.slice(2).map((x) => x.toString(16)).join(' ')}]`)
            console.log(`    ${JSON.stringify(id4(new DataView(ctrl.payload.buffer, ctrl.payload.byteOffset).getUint32(0, true)))} ${ctrl.payload.length}B ${header(ctrl.payload)}`)
            for (const ch of ctrl.children) console.log(`    ${tagName(ch.tagId)} ${ch.payload.length}B ${hex(ch.payload)}`)
          } else if (c === 4) {
            console.log(`  S${s} ${where} @${i} 끝 ${after.map((x) => x.toString(16).padStart(4, '0')).join(' ')}`)
          }
          i += 7
        }
      }
      for (const n of ctrls) for (const q of n.children.filter((c) => c.tagId === SectionTag.ParaHeader)) visit(q, `${where}>${id4(new DataView(n.payload.buffer, n.payload.byteOffset).getUint32(0, true)).trim()}`)
      for (const n of ctrls)
        for (const lh of n.children)
          for (const q of lh.children.filter((c) => c.tagId === SectionTag.ParaHeader)) visit(q, `${where}>${id4(new DataView(n.payload.buffer, n.payload.byteOffset).getUint32(0, true)).trim()}`)
    }
    roots.forEach((para, index) => visit(para, `문단 ${index}`))
  }
}
