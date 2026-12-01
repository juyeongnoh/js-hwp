// 저장소 HWP 파일에서 SHAPE_COMPONENT `$ole`(OLE 개체)를 찾아 그 CTRL_HEADER 아래 레코드 트리를 출력한다.
// 사용: npx tsx docs/experiments/scripts/scan-ole.ts [최대 출력 수] [폴더…]
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import CFB from 'cfb'
import { buildRecordTree, parseRecords, type RecordNode } from '../../../packages/hwp/src/record.ts'
import { maybeInflate } from '../../../packages/hwp/src/compress.ts'
import { SectionTag } from '../../../packages/hwp/src/tags.ts'

const [limitArg, ...dirs] = process.argv.slice(2)
const limit = Number(limitArg ?? '3')
const roots = dirs.length ? dirs : ['docs/experiments', 'fixtures', 'scratch']
const files = roots.flatMap((d) =>
  statSync(d).isFile() ? [d] : readdirSync(d, { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.hwp')).map((f) => join(d, f)),
)
const id = (p: Uint8Array) => (p.length < 4 ? '' : String.fromCharCode(p[3]!, p[2]!, p[1]!, p[0]!))
const tagName = (tag: number): string => (SectionTag as unknown as Record<number, string>)[tag] ?? String(tag)
let shown = 0
const stats = { files: 0, oles: 0 }
function print(node: RecordNode, depth: number): void {
  const p = node.payload
  const extra = node.tagId === SectionTag.ShapeComponent || node.tagId === SectionTag.CtrlHeader ? ` [${id(p)}]` : ''
  const hex = node.tagId === SectionTag.ShapeComponentOle ? Buffer.from(p).toString('hex') : Buffer.from(p.subarray(0, 48)).toString('hex')
  console.log(`${'  '.repeat(depth)}${tagName(node.tagId)} ${p.length}B${extra} ${hex}`)
  node.children.forEach((c) => print(c, depth + 1))
}
function hasOle(node: RecordNode): boolean {
  return node.tagId === SectionTag.ShapeComponentOle || node.children.some(hasOle)
}
for (const file of files) {
  let c
  try { c = CFB.read(readFileSync(file), { type: 'buffer' }) } catch { continue }
  const fh = CFB.find(c, 'FileHeader')?.content as Uint8Array | undefined
  if (!fh) continue
  const compressed = (fh[36]! & 1) === 1
  let found = 0
  const walk = (n: RecordNode) => {
    if (n.tagId === SectionTag.CtrlHeader && id(n.payload) === 'gso ' && hasOle(n)) {
      found++
      if (shown < limit) { console.log(`== ${file}`); print(n, 0); shown++ }
      return
    }
    n.children.forEach(walk)
  }
  for (const e of c.FileIndex) {
    if (!/^Section\d+$/.test(e.name) || !e.content) continue
    try { buildRecordTree(parseRecords(maybeInflate(new Uint8Array(e.content as Uint8Array), compressed))).forEach(walk) } catch { continue }
  }
  if (found) { stats.files++; stats.oles += found; console.error(`${found}\t${file}`) }
}
console.error(stats)
