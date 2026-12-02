import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { createHeaderFooter, HeaderFooterApplyTo, walkControls, type HeaderFooterControl, type HwpDocument } from '@js-hwp/core'
import { docWith } from './helpers.js'
import CFB from 'cfb'
import { describe, expect, it } from 'vitest'
import { maybeInflate } from '../src/compress.js'
import { parseHwp, serializeHwp } from '../src/document.js'

// 머리말/꼬리말 대화상자로 만든 표본(정정 112, E61).
const dir = join(__dirname, '../../../docs/experiments/header-footer')
const bytesOf = (name: string): Uint8Array => new Uint8Array(readFileSync(join(dir, `${name}.hwp`)))
const read = (name: string): HwpDocument => parseHwp(bytesOf(name))
const headerFooters = (doc: HwpDocument): HeaderFooterControl[] =>
  [...walkControls(doc)].filter((c): c is HeaderFooterControl => c.type === 'header' || c.type === 'footer')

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

describe('머리말/꼬리말 표본 왕복', () => {
  const names = readdirSync(dir)
    .filter((f) => f.endsWith('.hwp'))
    .map((f) => f.slice(0, -4))

  it.each(names)('%s: 구역 스트림이 바이트 그대로', (name) => {
    const bytes = bytesOf(name)
    expect(sections(serializeHwp(parseHwp(bytes)))).toEqual(sections(bytes))
  })
})

describe('머리말/꼬리말 필드 (정오표 E61)', () => {
  it('위치는 0 양쪽, 1 짝수 쪽, 2 홀수 쪽이고 id는 문서 전체에서 1부터 이어진다', () => {
    expect(headerFooters(read('two-sections')).map((c) => [c.type, c.applyTo, c.id, c.trailing, c.unknownBits])).toEqual([
      ['header', HeaderFooterApplyTo.Both, 1, undefined, undefined],
      ['footer', HeaderFooterApplyTo.Both, 2, undefined, undefined],
      ['header', HeaderFooterApplyTo.Odd, 3, undefined, undefined],
      ['header', HeaderFooterApplyTo.Even, 4, undefined, undefined],
      ['header', HeaderFooterApplyTo.Both, 5, undefined, undefined],
    ])
  })

  it('텍스트 영역 폭·높이는 LIST_HEADER 뒤 바이트로 보존한다', () => {
    const [head, foot] = headerFooters(read('margins-changed'))
    const view = (b: Uint8Array) => new DataView(b.buffer, b.byteOffset, b.byteLength)
    expect([view(head!.listTrailing!).getUint32(0, true), view(head!.listTrailing!).getUint32(4, true)]).toEqual([45355, 5669])
    expect([view(foot!.listTrailing!).getUint32(0, true), view(foot!.listTrailing!).getUint32(4, true)]).toEqual([45355, 4252])
  })
})

describe('새 머리말/꼬리말', () => {
  it('한글처럼 1부터 id를 매기고 이미 있는 id 뒤로 잇는다', () => {
    const add = (doc: HwpDocument, type: 'header' | 'footer') =>
      doc.sections[0]!.paragraphs[0]!.runs[0]!.items.unshift(createHeaderFooter(doc, type, '글'))
    const doc = docWith('본문')
    add(doc, 'header')
    add(doc, 'footer')
    expect(headerFooters(doc).map((c) => c.id).sort()).toEqual([1, 2])
    const existing = read('two-sections')
    add(existing, 'footer')
    expect(Math.max(...headerFooters(parseHwp(serializeHwp(existing))).map((c) => c.id ?? 0))).toBe(6)
  })
})
