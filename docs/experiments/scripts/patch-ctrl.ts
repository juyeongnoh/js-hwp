// 첫 구역에서 지정한 ctrlId의 n번째(0부터) CTRL_HEADER 페이로드, 또는 그 바로 아래 CTRL_DATA를 고쳐 새 파일로
// 저장한다. 코덱을 거치지 않고 원시 레코드만 고친다. 다시 읽어 고친 레코드(이름을 바꾸면 그 문단의 PARA_TEXT도)
// 말고는 Section0 레코드와 다른 스트림이 기반과 같은지 확인한다. 레코드 길이가 바뀌면 레코드 헤더도 다시 쓴다.
//
// 사용: npx tsx docs/experiments/scripts/patch-ctrl.ts <기반> <출력> <ctrlId>[#n] <편집…>
//   @<오프셋>=<16진수>        CTRL_HEADER 페이로드(ctrlId 포함) 오프셋부터 덮어쓴다. 끝을 넘으면 늘린다.
//   +<16진수>                 CTRL_HEADER 끝에 붙인다.
//   -<n>                      CTRL_HEADER 끝에서 n바이트를 지운다.
//   data@<오프셋>=<16진수>    CTRL_DATA 페이로드를 덮어쓴다(data+, data-도 같다).
//   rename=<ctrlId>           CTRL_HEADER의 ctrlId와 PARA_TEXT의 제어 문자 뒤 ctrlId를 바꾼다.
//   char=<16진수>             PARA_TEXT에서 이 컨트롤의 제어 문자 코드(앞뒤 두 곳)를 바꾼다.
import { readFileSync, writeFileSync } from 'node:fs'
import CFB from 'cfb'
import { parseRecords, serializeRecords, type HwpRecord } from '../../../packages/hwp/src/record.ts'
import { maybeInflate, maybeDeflate } from '../../../packages/hwp/src/compress.ts'
import { SectionTag } from '../../../packages/hwp/src/tags.ts'

const [input, output, target, ...edits] = process.argv.slice(2) as [string, string, string, ...string[]]
const [rawId, nth = '0'] = target.split('#') as [string, string?]
const wantId = rawId.padEnd(4, ' ')
const STREAM = '/BodyText/Section0'
const idOf = (p: Uint8Array) => String.fromCharCode(p[3]!, p[2]!, p[1]!, p[0]!)
const idBytes = (id: string) => [3, 2, 1, 0].map((i) => id.charCodeAt(i))
const hex = (b: Uint8Array) => Buffer.from(b).toString('hex')

function open(path: string) {
  const container = CFB.read(readFileSync(path), { type: 'buffer' })
  const compressed = ((CFB.find(container, 'FileHeader')!.content as Uint8Array)[36]! & 1) === 1
  const entry = CFB.find(container, STREAM)!
  const records = parseRecords(maybeInflate(new Uint8Array(entry.content as Uint8Array), compressed))
  return { container, compressed, entry, records }
}

/** 대상 CTRL_HEADER, 그 CTRL_DATA, 그것이 속한 문단의 PARA_TEXT 위치. */
function locate(records: HwpRecord[]) {
  const index = records.filter((r) => r.tagId === SectionTag.CtrlHeader && idOf(r.payload) === wantId)[Number(nth)]
  if (!index) throw new Error(`${wantId}#${nth} 없음`)
  const at = records.indexOf(index)
  let data: number | undefined
  for (let i = at + 1; i < records.length && records[i]!.level > index.level; i++)
    if (records[i]!.tagId === SectionTag.CtrlData && records[i]!.level === index.level + 1) data = i
  let text: number | undefined
  for (let i = at - 1; i >= 0; i--) {
    const r = records[i]!
    if (r.tagId === SectionTag.ParaText && r.level === index.level) text = i
    if (r.tagId === SectionTag.ParaHeader && r.level === index.level - 1) break
  }
  return { at, data, text }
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
  throw new Error(`편집을 알 수 없음: ${op}`)
}

function patch(records: HwpRecord[]) {
  const { at, data, text } = locate(records)
  const header = records[at]!
  const before = { header: hex(header.payload), data: data === undefined ? '' : hex(records[data]!.payload) }
  for (const edit of edits) {
    if (edit.startsWith('data')) {
      if (data === undefined) throw new Error('CTRL_DATA 없음')
      records[data]!.payload = apply(records[data]!.payload, edit.slice(4))
    } else if (edit.startsWith('rename=') || edit.startsWith('char=')) {
      if (text === undefined) throw new Error('PARA_TEXT 없음')
      const t = records[text]!.payload.slice()
      const v = new DataView(t.buffer)
      const oldId = idOf(header.payload)
      // 이 문단에서 oldId인 제어 문자 중 같은 순번의 것을 찾는다.
      const sameBefore = records.slice(0, at).filter((r, i) => i > text && r.tagId === SectionTag.CtrlHeader && r.level === header.level && idOf(r.payload) === oldId).length
      let seen = 0
      for (let i = 0; i * 2 < t.length; i++) {
        const c = v.getUint16(i * 2, true)
        if (c >= 32 || [0x0a, 0x0d, 0x18, 0x19, 0x1e, 0x1f].includes(c)) continue
        const id = String.fromCharCode(t[i * 2 + 5]!, t[i * 2 + 4]!, t[i * 2 + 3]!, t[i * 2 + 2]!)
        if (id === oldId && seen++ === sameBefore) {
          if (edit.startsWith('rename=')) t.set(idBytes(edit.slice(7).padEnd(4, ' ')), i * 2 + 2)
          else {
            const code = parseInt(edit.slice(5), 16)
            v.setUint16(i * 2, code, true)
            v.setUint16((i + 7) * 2, code, true)
            // 문단 머리의 컨트롤 마스크(오프셋 4)에 새 문자 코드의 비트를 켠다. 옛 비트는 다른 컨트롤이 쓸 수 있어 둔다.
            const para = records.slice(0, text).findLast((r) => r.tagId === SectionTag.ParaHeader && r.level === header.level - 1)!
            const p = para.payload.slice()
            const pv = new DataView(p.buffer)
            pv.setUint32(4, (pv.getUint32(4, true) | (1 << code)) >>> 0, true)
            para.payload = p
          }
          break
        }
        i += 7
      }
      records[text]!.payload = t
      if (edit.startsWith('rename=')) header.payload = apply(header.payload, `@0=${Buffer.from(idBytes(edit.slice(7).padEnd(4, ' '))).toString('hex')}`)
    } else header.payload = apply(header.payload, edit)
  }
  return { before, at, data, text }
}

const base = open(input)
const { before, at, data } = patch(base.records)
console.log(`${wantId}#${nth} ${before.header} → ${hex(base.records[at]!.payload)}`)
if (data !== undefined && before.data !== hex(base.records[data]!.payload))
  console.log(`  CTRL_DATA ${before.data} → ${hex(base.records[data]!.payload)}`)

base.entry.content = maybeDeflate(serializeRecords(base.records), base.compressed) as any
base.entry.size = (base.entry.content as Uint8Array).length
writeFileSync(output, CFB.write(base.container, { type: 'buffer' }) as Uint8Array)

const expected = open(input)
patch(expected.records)
const written = open(output)
const same = (a: HwpRecord[], b: HwpRecord[]) =>
  a.length === b.length && a.every((r, i) => r.tagId === b[i]!.tagId && r.level === b[i]!.level && hex(r.payload) === hex(b[i]!.payload))
const recordsOk = same(written.records, expected.records)
const streamsOk = expected.container.FullPaths.every((path, i) => {
  const entry = expected.container.FileIndex[i]!
  if (entry.type !== 2 || path.endsWith('/Section0')) return true
  const other = CFB.find(written.container, path)
  return other !== null && Buffer.compare(Buffer.from(entry.content as Uint8Array), Buffer.from(other.content as Uint8Array)) === 0
})
console.log(`check: Section0 레코드 ${recordsOk ? '일치' : '불일치'}, 다른 스트림 ${streamsOk ? '일치' : '불일치'}`)
if (!recordsOk || !streamsOk) process.exit(1)
