// 구역마다 단 정의(`cold`) CTRL_HEADER 페이로드를 명세 표 138 순서로 풀어 출력한다. 단 너비 배열의 배치를
// 가정하지 않도록 ctrlId 뒤 전체를 2바이트 단위 16진수로도 보인다.
// 사용: npx tsx docs/experiments/scripts/dump-column-defs.ts <파일…>
import { readFileSync } from 'node:fs'
import CFB from 'cfb'
import { buildRecordTree, parseRecords, type RecordNode } from '../../../packages/hwp/src/record.ts'
import { maybeInflate } from '../../../packages/hwp/src/compress.ts'
import { SectionTag } from '../../../packages/hwp/src/tags.ts'

for (const path of process.argv.slice(2)) {
  const container = CFB.read(readFileSync(path), { type: 'buffer' })
  const compressed = ((CFB.find(container, 'FileHeader')!.content as Uint8Array)[36]! & 1) === 1
  console.log(path)
  for (let s = 0; ; s++) {
    const entry = CFB.find(container, `/BodyText/Section${s}`)
    if (!entry) break
    let index = 0
    const visit = (n: RecordNode, paragraph: number): void => {
      const p = n.payload
      if (n.tagId === SectionTag.CtrlHeader && String.fromCharCode(p[3]!, p[2]!, p[1]!, p[0]!) === 'cold') {
        const v = new DataView(p.buffer, p.byteOffset, p.byteLength)
        const props = v.getUint16(4, true)
        const words = Array.from({ length: (p.length - 4) >> 1 }, (_, i) => v.getUint16(4 + i * 2, true).toString(16).padStart(4, '0'))
        console.log(
          `  S${s} 문단 ${paragraph} ${p.length}B 속성 0x${props.toString(16)} ` +
            `(종류 ${props & 3}, 단 ${(props >> 2) & 0xff}, 방향 ${(props >> 10) & 3}, 동일 ${(props >> 12) & 1}, bit13~15 ${props >> 13})`,
        )
        console.log(`    words ${words.join(' ')}`)
      }
      n.children.forEach((c) => visit(c, paragraph))
    }
    for (const root of buildRecordTree(parseRecords(maybeInflate(new Uint8Array(entry.content as Uint8Array), compressed)))) {
      if (root.tagId === SectionTag.ParaHeader) visit(root, index++)
    }
  }
}
