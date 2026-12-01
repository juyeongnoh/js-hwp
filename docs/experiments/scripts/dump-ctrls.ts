// 구역마다 지정한 ctrlId의 CTRL_HEADER 페이로드와 그 아래 레코드를 16진수로 출력한다. 오프셋은 ctrlId를 포함한
// 페이로드 기준이다. 문단 텍스트에서 그 컨트롤을 가리키는 제어 문자 뒤의 코드 단위도 출력한다.
// 사용: npx tsx docs/experiments/scripts/dump-ctrls.ts <ctrlId,…> <파일…>   예: atno,nwno,pgnp
import { readFileSync } from 'node:fs'
import CFB from 'cfb'
import { buildRecordTree, parseRecords, type RecordNode } from '../../../packages/hwp/src/record.ts'
import { maybeInflate } from '../../../packages/hwp/src/compress.ts'
import { SectionTag } from '../../../packages/hwp/src/tags.ts'

const [ids, ...paths] = process.argv.slice(2) as [string, ...string[]]
const wanted = new Set(ids.split(',').map((s) => s.padEnd(4, ' ')))
const hex = (b: Uint8Array) => Buffer.from(b).toString('hex').replace(/(..)(?!$)/g, '$1 ')
const ctrlId = (p: Uint8Array) => String.fromCharCode(p[3]!, p[2]!, p[1]!, p[0]!)
const tagName = (t: number) => Object.entries(SectionTag).find(([, v]) => v === t)?.[0] ?? String(t)

/** 문단 텍스트의 확장·인라인 제어 문자: [코드, 뒤 코드 단위 6개, 문자 위치]. */
function controlChars(para: RecordNode): [number, number[], number][] {
  const t = para.children.find((c) => c.tagId === SectionTag.ParaText)
  if (!t) return []
  const v = new DataView(t.payload.buffer, t.payload.byteOffset, t.payload.byteLength)
  const out: [number, number[], number][] = []
  for (let i = 0; i * 2 < t.payload.length; i++) {
    const c = v.getUint16(i * 2, true)
    if (c < 32 && ![0x0a, 0x0d, 0x18, 0x19, 0x1e, 0x1f].includes(c)) {
      out.push([c, Array.from({ length: 6 }, (_, k) => v.getUint16((i + 1 + k) * 2, true)), i])
      i += 7
    }
  }
  return out
}
const text = (para: RecordNode): string => {
  const t = para.children.find((c) => c.tagId === SectionTag.ParaText)
  if (!t) return ''
  const v = new DataView(t.payload.buffer, t.payload.byteOffset, t.payload.byteLength)
  let s = ''
  for (let i = 0; i * 2 < t.payload.length; i++) {
    const c = v.getUint16(i * 2, true)
    if (c >= 32) s += String.fromCharCode(c)
    else if (![0x0a, 0x0d, 0x18, 0x19, 0x1e, 0x1f].includes(c)) i += 7
  }
  return s
}

for (const path of paths) {
  const container = CFB.read(readFileSync(path), { type: 'buffer' })
  const compressed = ((CFB.find(container, 'FileHeader')!.content as Uint8Array)[36]! & 1) === 1
  console.log(path)
  for (let s = 0; ; s++) {
    const entry = CFB.find(container, `/BodyText/Section${s}`)
    if (!entry) break
    const roots = buildRecordTree(parseRecords(maybeInflate(new Uint8Array(entry.content as Uint8Array), compressed)))
    const visit = (para: RecordNode, where: string) => {
      const ctrls = para.children.filter((c) => c.tagId === SectionTag.CtrlHeader)
      const chars = controlChars(para)
      let printedText = false
      ctrls.forEach((n, k) => {
        const id = ctrlId(n.payload)
        if (wanted.has(id)) {
          if (!printedText) console.log(`  S${s} ${where} 텍스트 ${JSON.stringify(text(para))}`), (printedText = true)
          const ch = chars[k]
          console.log(`    ${id} ${n.payload.length}B ${hex(n.payload.subarray(4))}`)
          if (ch) console.log(`      문자 0x${ch[0].toString(16)} @${ch[2]} 뒤 ${ch[1].map((x) => x.toString(16).padStart(4, '0')).join(' ')}`)
          const dump = (c: RecordNode, d: number) => {
            console.log(`      ${'  '.repeat(d)}${tagName(c.tagId)} ${c.payload.length}B ${hex(c.payload)}`)
            if (c.tagId !== SectionTag.ParaHeader) c.children.forEach((g) => dump(g, d + 1))
            else console.log(`      ${'  '.repeat(d + 1)}텍스트 ${JSON.stringify(text(c))}`)
          }
          n.children.forEach((c) => dump(c, 0))
        }
        for (const q of n.children.filter((c) => c.tagId === SectionTag.ParaHeader)) visit(q, `${where}>${id.trim()}`)
      })
    }
    roots.forEach((para, index) => visit(para, `문단 ${index}`))
  }
}
