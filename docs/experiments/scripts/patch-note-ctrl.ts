// 첫 구역에서 처음 나오는 각주(`fn  `) 또는 미주(`en  `) CTRL_HEADER 페이로드를 고쳐 새 파일로 저장한다.
// 코덱을 거치지 않고 원시 레코드만 고친다. 다시 읽어 그 레코드 말고는 Section0 레코드와 다른 스트림이
// 기반과 같은지 확인한다.
// 사용: npx tsx docs/experiments/scripts/patch-note-ctrl.ts <기반> <출력> <fn|en> <오프셋>:<바이트 수>:<값>…
import { readFileSync, writeFileSync } from 'node:fs'
import { isDeepStrictEqual } from 'node:util'
import CFB from 'cfb'
import { parseRecords, serializeRecords, type HwpRecord } from '../../../packages/hwp/src/record.ts'
import { maybeInflate, maybeDeflate } from '../../../packages/hwp/src/compress.ts'
import { SectionTag } from '../../../packages/hwp/src/tags.ts'

const [input, output, which, ...specs] = process.argv.slice(2) as [string, string, string, ...string[]]
const edits = specs.map((s) => s.split(':').map(Number) as [number, number, number])
const STREAM = '/BodyText/Section0'
const ctrlId = `${which.padEnd(4, ' ')}`

function open(path: string) {
  const container = CFB.read(readFileSync(path), { type: 'buffer' })
  const compressed = ((CFB.find(container, 'FileHeader')!.content as Uint8Array)[36]! & 1) === 1
  const entry = CFB.find(container, STREAM)!
  const records = parseRecords(maybeInflate(new Uint8Array(entry.content as Uint8Array), compressed))
  const target = records.find(
    (r) => r.tagId === SectionTag.CtrlHeader && String.fromCharCode(r.payload[3]!, r.payload[2]!, r.payload[1]!, r.payload[0]!) === ctrlId,
  )!
  return { container, compressed, entry, records, target }
}

function patch(record: HwpRecord) {
  const payload = record.payload.slice()
  const view = new DataView(payload.buffer)
  for (const [offset, size, value] of edits) {
    if (size === 1) view.setUint8(offset, value)
    else if (size === 2) view.setUint16(offset, value, true)
    else view.setUint32(offset, value >>> 0, true)
  }
  record.payload = payload
}

const base = open(input)
const before = Buffer.from(base.target.payload).toString('hex')
patch(base.target)
console.log(`${which} ${before} → ${Buffer.from(base.target.payload).toString('hex')}`)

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
if (!recordsOk || !streamsOk) process.exit(1)
