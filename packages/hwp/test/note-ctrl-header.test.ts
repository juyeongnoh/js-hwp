import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { walkControls, type HwpDocument, type NoteControl } from '@js-hwp/core'
import CFB from 'cfb'
import { describe, expect, it } from 'vitest'
import { maybeInflate } from '../src/compress.js'
import { parseHwp, serializeHwp } from '../src/document.js'

// 각주/미주 CTRL_HEADER 표본(정정 113, E62). resaved/는 한글이 다시 저장한 파일이다.
const dir = join(__dirname, '../../../docs/experiments/note-ctrl-header')
const bytesOf = (name: string): Uint8Array => new Uint8Array(readFileSync(join(dir, `${name}.hwp`)))
const read = (name: string): HwpDocument => parseHwp(bytesOf(name))
const notes = (doc: HwpDocument): NoteControl[] =>
  [...walkControls(doc)].filter((c): c is NoteControl => c.type === 'footnote' || c.type === 'endnote')
const hex = (b: Uint8Array | undefined) => (b ? Buffer.from(b).toString('hex') : undefined)

const sections = (bytes: Uint8Array): Buffer[] => {
  const c = CFB.read(bytes, { type: 'buffer' })
  const compressed = ((CFB.find(c, 'FileHeader')!.content as Uint8Array)[36]! & 1) === 1
  const out: Buffer[] = []
  for (let i = 0; ; i++) {
    const entry = CFB.find(c, `/BodyText/Section${i}`)
    if (!entry) return out
    out.push(Buffer.from(maybeInflate(new Uint8Array(entry.content as Uint8Array), compressed)))
  }
}

describe('각주/미주 표본 왕복', () => {
  const names = [
    ...readdirSync(dir).filter((f) => f.endsWith('.hwp')),
    ...readdirSync(join(dir, 'resaved')).filter((f) => f.endsWith('.hwp')).map((f) => `resaved/${f}`),
  ].map((f) => f.slice(0, -4))

  it.each(names)('%s: 구역 스트림이 바이트 그대로', (name) => {
    const bytes = bytesOf(name)
    expect(sections(serializeHwp(parseHwp(bytes)))).toEqual(sections(bytes))
  })
})

describe('각주/미주 CTRL_HEADER (정오표 E62)', () => {
  it('ctrlId 뒤 12바이트는 번호 표시, 다음 UINT32는 instId다', () => {
    expect(notes(read('base')).map((n) => [n.type, hex(n.numberCache), n.instanceId, n.trailing])).toEqual([
      ['footnote', '010000000000290000000000', 1262034424, undefined],
      ['endnote', '010000000000290000000000', 1262034425, undefined],
    ])
    // 사용자 기호 `#`, flag 0x181(번호 모양 0x81, 쪽마다 새로 시작).
    expect(hex(notes(read('hash'))[0]!.numberCache)).toBe('010023000000000081010000')
  })

  it('LIST_HEADER는 헤더 8바이트 뒤 0 8바이트를 보존한다', () => {
    expect(notes(read('base')).map((n) => hex(n.listTrailing))).toEqual(['0000000000000000', '0000000000000000'])
  })

  it('16바이트가 안 되는 CTRL_HEADER는 해석하지 않고 그대로 보존한다', () => {
    const doc = read('base')
    const [foot] = notes(doc)
    delete foot!.instanceId
    foot!.numberCache = undefined
    foot!.trailing = new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8])
    const again = notes(parseHwp(serializeHwp(doc)))[0]!
    expect([again.numberCache, again.instanceId, hex(again.trailing)]).toEqual([undefined, undefined, '0102030405060708'])
  })

  it('번호 표시 없이 instId만 있으면 번호 표시를 0으로 채운다', () => {
    const doc = read('base')
    const [foot] = notes(doc)
    foot!.numberCache = undefined
    foot!.instanceId = 7
    const again = notes(parseHwp(serializeHwp(doc)))[0]!
    expect([hex(again.numberCache), again.instanceId]).toEqual(['000000000000000000000000', 7])
  })
})
