// 첫 단 정의(`cold`) CTRL_HEADER 페이로드의 UINT16 하나를 바꿔 새 파일로 저장한다. 오프셋은 페이로드
// 기준(ctrlId 포함)이다. 코덱을 거치지 않고 원시 레코드만 고친다. 다시 읽어 그 레코드 말고는 Section0
// 레코드와 다른 스트림이 기반과 같은지 확인한다.
// 사용: npx tsx docs/experiments/scripts/patch-column-def.ts <기반> <출력> <오프셋> <값>
import { readFileSync, writeFileSync } from 'node:fs'
import { isDeepStrictEqual } from 'node:util'
import CFB from 'cfb'
import { parseRecords, serializeRecords, type HwpRecord } from '../../../packages/hwp/src/record.ts'
import { maybeInflate, maybeDeflate } from '../../../packages/hwp/src/compress.ts'
import { SectionTag } from '../../../packages/hwp/src/tags.ts'

const [input, output, offset, value] = process.argv.slice(2).map((v, i) => (i < 2 ? v : Number(v))) as [string, string, number, number]
const STREAM = '/BodyText/Section0'

function open(path: string) {
  const container = CFB.read(readFileSync(path), { type: 'buffer' })
  const compressed = ((CFB.find(container, 'FileHeader')!.content as Uint8Array)[36]! & 1) === 1
  const entry = CFB.find(container, STREAM)!
  const records = parseRecords(maybeInflate(new Uint8Array(entry.content as Uint8Array), compressed))
  const target = records.find(
    (r) => r.tagId === SectionTag.CtrlHeader && String.fromCharCode(...r.payload.subarray(0, 4)).split('').reverse().join('') === 'cold',
  )!
  return { container, compressed, entry, records, target }
}

const word = (record: HwpRecord) => new DataView(record.payload.buffer, record.payload.byteOffset).getUint16(offset, true)

function patch(record: HwpRecord) {
  const payload = record.payload.slice()
  new DataView(payload.buffer).setUint16(offset, value, true)
  record.payload = payload
}

const base = open(input)
const before = word(base.target)
patch(base.target)
console.log(`cold 오프셋 ${offset}: 0x${before.toString(16).padStart(4, '0')} → 0x${word(base.target).toString(16).padStart(4, '0')}`)

base.entry.content = maybeDeflate(serializeRecords(base.records), base.compressed) as any
base.entry.size = (base.entry.content as Uint8Array).length
writeFileSync(output, CFB.write(base.container, { type: 'buffer' }) as Uint8Array)

const expected = open(input)
patch(expected.target)
const written = open(output)
const recordsOk = isDeepStrictEqual(
  written.records.map((r) => [r.tagId, r.level, [...r.payload]]),
  expected.records.map((r) => [r.tagId, r.level, [...r.payload]]),
)
const streamsOk = expected.container.FullPaths.every((path, i) => {
  const entry = expected.container.FileIndex[i]!
  if (entry.type !== 2 || path.endsWith('/Section0')) return true
  const other = CFB.find(written.container, path)
  return other !== null && Buffer.compare(Buffer.from(entry.content as Uint8Array), Buffer.from(other.content as Uint8Array)) === 0
})
console.log(`check: Section0 레코드 ${recordsOk ? '일치' : '불일치'}, 다른 스트림 ${streamsOk ? '일치' : '불일치'}`)
