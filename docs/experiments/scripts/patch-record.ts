// 첫 구역에서 지정한 태그의 n번째(0부터) 레코드 페이로드를 고쳐 새 파일로 저장한다. 코덱을 거치지 않고 원시
// 레코드만 고친다. 다시 읽어 고친 레코드 말고는 Section0 레코드와 다른 스트림이 기반과 같은지 확인한다.
//
// 사용: npx tsx docs/experiments/scripts/patch-record.ts <기반> <출력> <태그 이름|번호>[#n] <편집…>
//   @<오프셋>=<16진수>  오프셋부터 덮어쓴다. 끝을 넘으면 늘린다.
//   +<16진수>           끝에 붙인다.
//   -<n>                끝에서 n바이트를 지운다.
//   cut<오프셋>:<n>     오프셋부터 n바이트를 지운다.
import { readFileSync, writeFileSync } from 'node:fs'
import CFB from 'cfb'
import { parseRecords, serializeRecords, type HwpRecord } from '../../../packages/hwp/src/record.ts'
import { maybeInflate, maybeDeflate } from '../../../packages/hwp/src/compress.ts'
import { SectionTag } from '../../../packages/hwp/src/tags.ts'

const [input, output, target, ...edits] = process.argv.slice(2) as [string, string, string, ...string[]]
const [tagName, nth = '0'] = target.split('#') as [string, string?]
const tag = /^\d+$/.test(tagName) ? Number(tagName) : (SectionTag as unknown as Record<string, number>)[tagName]
if (tag === undefined) throw new Error(`태그를 알 수 없음: ${tagName}`)
const STREAM = '/BodyText/Section0'
const hex = (b: Uint8Array) => Buffer.from(b).toString('hex')

function open(path: string) {
  const container = CFB.read(readFileSync(path), { type: 'buffer' })
  const compressed = ((CFB.find(container, 'FileHeader')!.content as Uint8Array)[36]! & 1) === 1
  const entry = CFB.find(container, STREAM)!
  const records = parseRecords(maybeInflate(new Uint8Array(entry.content as Uint8Array), compressed))
  return { container, compressed, entry, records }
}

function apply(payload: Uint8Array, op: string): Uint8Array {
  let m: RegExpMatchArray | null
  if ((m = op.match(/^@(\d+)=([0-9a-f]*)$/i))) {
    const offset = Number(m[1]), bytes = Buffer.from(m[2]!, 'hex')
    const out = new Uint8Array(Math.max(payload.length, offset + bytes.length))
    out.set(payload)
    out.set(bytes, offset)
    return out
  }
  if ((m = op.match(/^\+([0-9a-f]+)$/i))) return Uint8Array.from([...payload, ...Buffer.from(m[1]!, 'hex')])
  if ((m = op.match(/^-(\d+)$/))) return payload.slice(0, payload.length - Number(m[1]))
  if ((m = op.match(/^cut(\d+):(\d+)$/))) {
    const at = Number(m[1]), n = Number(m[2])
    return Uint8Array.from([...payload.subarray(0, at), ...payload.subarray(at + n)])
  }
  throw new Error(`편집을 알 수 없음: ${op}`)
}

function patch(records: HwpRecord[]): HwpRecord {
  const record = records.filter((r) => r.tagId === tag)[Number(nth)]
  if (!record) throw new Error(`${tagName}#${nth} 없음`)
  for (const edit of edits) record.payload = apply(record.payload, edit)
  return record
}

const base = open(input)
const beforeHex = hex(base.records.filter((r) => r.tagId === tag)[Number(nth)]?.payload ?? new Uint8Array())
const record = patch(base.records)
console.log(`${tagName}#${nth} ${beforeHex} → ${hex(record.payload)}`)
base.entry.content = maybeDeflate(serializeRecords(base.records), base.compressed) as any
base.entry.size = (base.entry.content as Uint8Array).length
writeFileSync(output, CFB.write(base.container, { type: 'buffer' }) as Uint8Array)

const expected = open(input)
patch(expected.records)
const written = open(output)
const recordsOk =
  written.records.length === expected.records.length &&
  written.records.every((r, i) => r.tagId === expected.records[i]!.tagId && r.level === expected.records[i]!.level && hex(r.payload) === hex(expected.records[i]!.payload))
const streamsOk = expected.container.FullPaths.every((path, i) => {
  const entry = expected.container.FileIndex[i]!
  if (entry.type !== 2 || path.endsWith('/Section0')) return true
  const other = CFB.find(written.container, path)
  return other !== null && Buffer.compare(Buffer.from(entry.content as Uint8Array), Buffer.from(other.content as Uint8Array)) === 0
})
console.log(`check: Section0 레코드 ${recordsOk ? '일치' : '불일치'}, 다른 스트림 ${streamsOk ? '일치' : '불일치'}`)
if (!recordsOk || !streamsOk) process.exit(1)
