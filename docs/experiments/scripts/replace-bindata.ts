// BinData 스트림 하나의 내용을 다른 파일로 바꿔 새 파일로 저장한다. 압축하지 않는 항목(BIN_DATA 속성 bit 4~5 = 2,
// 예: 한글이 넣은 YouTube 썸네일)만 다룬다. 원본 스트림이 압축돼 있으면(JPEG·PNG·BMP 머리가 아니면) 멈춘다.
// 다시 읽어 바꾼 스트림 말고는 모든 스트림이 기반과 같은지 확인한다. 미리보기(PrvImage)는 고치지 않으므로 한글로
// 다시 저장해 새로 그리게 한다.
//
// 사용: npx tsx docs/experiments/scripts/replace-bindata.ts <기반> <출력> <스트림 이름(BIN0001.jpg)> <새 내용 파일>
import { readFileSync, writeFileSync } from 'node:fs'
import CFB from 'cfb'

const [input, output, name, replacement] = process.argv.slice(2) as [string, string, string, string]
const path = `/BinData/${name}`
const MAGICS = ['ffd8ff', '89504e47', '424d']
const head = (b: Uint8Array) => Buffer.from(b.subarray(0, 4)).toString('hex')

const base = CFB.read(readFileSync(input), { type: 'buffer' })
const entry = CFB.find(base, path)
if (!entry) throw new Error(`${path} 없음`)
const before = new Uint8Array(entry.content as Uint8Array)
if (!MAGICS.some((m) => head(before).startsWith(m))) throw new Error(`${path}는 압축된 스트림으로 보인다(${head(before)})`)
const data = new Uint8Array(readFileSync(replacement))
entry.content = data as any
entry.size = data.length
writeFileSync(output, CFB.write(base, { type: 'buffer' }) as Uint8Array)
console.log(`${path} ${before.length}B → ${data.length}B`)

const expected = CFB.read(readFileSync(input), { type: 'buffer' })
const written = CFB.read(readFileSync(output), { type: 'buffer' })
const same = (a: Uint8Array, b: Uint8Array) => Buffer.compare(Buffer.from(a), Buffer.from(b)) === 0
const replacedOk = same(new Uint8Array(CFB.find(written, path)!.content as Uint8Array), data)
const streamsOk = expected.FullPaths.every((p, i) => {
  const e = expected.FileIndex[i]!
  if (e.type !== 2 || p.endsWith(path)) return true
  const other = CFB.find(written, p)
  return other !== null && same(e.content as Uint8Array, other.content as Uint8Array)
})
console.log(`check: 바꾼 스트림 ${replacedOk ? '일치' : '불일치'}, 다른 스트림 ${streamsOk ? '일치' : '불일치'}`)
if (!replacedOk || !streamsOk) process.exit(1)
