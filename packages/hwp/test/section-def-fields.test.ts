import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import {
  GutterKind,
  NoteNumbering,
  NotePlacement,
  NoteSeparatorLength,
  type HwpDocument,
} from '@js-hwp/core'
import CFB from 'cfb'
import { describe, expect, it } from 'vitest'
import { maybeInflate } from '../src/compress.js'
import { parseHwp, serializeHwp } from '../src/document.js'
import { buildRecordTree, parseRecords } from '../src/record.js'
import { SectionTag } from '../src/tags.js'

// 구역 설정·편집 용지·주석 모양·바탕쪽 대화상자로 바꿔 저장한 표본(정오표 E57~E59).
const dir = join(__dirname, '../../../docs/experiments/section-def-fields')
const bytesOf = (name: string): Uint8Array => new Uint8Array(readFileSync(join(dir, `${name}.hwp`)))
const read = (name: string): HwpDocument => parseHwp(bytesOf(name))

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

/** 구역 첫 문단 바로 아래의 LIST_HEADER 페이로드. */
const paragraphListHeaders = (bytes: Uint8Array): string[] =>
  buildRecordTree(parseRecords(sections(bytes)[0]!))[0]!
    .children.filter((n) => n.tagId === SectionTag.ListHeader)
    .map((n) => Buffer.from(n.payload).toString('hex'))

describe('구역 정의 표본 왕복', () => {
  const names = readdirSync(dir)
    .filter((f) => f.endsWith('.hwp'))
    .map((f) => f.slice(0, -4))

  it.each(names)('%s: 구역 스트림이 바이트 그대로', (name) => {
    const bytes = bytesOf(name)
    expect(sections(serializeHwp(parseHwp(bytes)))).toEqual(sections(bytes))
  })
})

describe('구역 설정·편집 용지 (정오표 E57)', () => {
  it('개체 시작 번호는 사용자 값 그대로, 속성 비트는 바뀌지 않는다', () => {
    expect(read('start-numbers').sections[0]!.properties!.startNumbers).toEqual({ picture: 3, table: 5, equation: 7 })
    expect(read('start-numbers-max').sections[0]!.properties!.startNumbers).toEqual({ picture: 65535, table: 1, equation: 7 })
    expect(read('start-numbers').sections[0]!.properties!.unknownBits).toBeUndefined()
  })

  it('번호 문단 모양은 1부터 센다: 두 구역이 각자 고른 개요 번호를 가리킨다', () => {
    const doc = read('outline-two-sections')
    expect(doc.sections.map((s) => s.properties!.outlineNumberingId)).toEqual([1, 0])
    expect(doc.numberings[1]!.levels[0]!.format).toBe('^1.')
    expect(doc.numberings[0]!.levels[0]!.format).toBe('^1')
  })

  it('제본과 용지 방향', () => {
    const facing = read('gutter-facing').sections[1]!.pageDef
    expect(facing.gutterKind).toBe(GutterKind.LeftRight)
    expect([facing.margins.left, facing.margins.right, facing.margins.gutter]).toEqual([7086, 9921, 1417])
    expect(read('gutter-top').sections[1]!.pageDef.gutterKind).toBe(GutterKind.TopBottom)
    const landscape = read('landscape').sections[1]!.pageDef
    expect(landscape.landscape).toBe(true)
    expect([landscape.width, landscape.height]).toEqual([59528, 84186])
    expect(landscape.unknownBits).toBeUndefined()
  })

  it('줄 격자와 글자 격자는 줄맞춤 간격, 원고지 정서법은 bit 22', () => {
    expect(read('line-grid').sections[1]!.properties).toMatchObject({ lineGrid: 1600, charGrid: 0 })
    expect(read('line-char-grid').sections[1]!.properties).toMatchObject({ lineGrid: 1600, charGrid: 2000 })
    const rule = read('manuscript-rule-no-grid').sections[0]!.properties!
    expect(rule.manuscriptRule).toBe(true)
    expect(rule.unknownBits).toBeUndefined()
  })
})

describe('각주/미주 모양 (정오표 E58)', () => {
  const foot = (name: string) => read(name).sections[0]!.footnoteShape!
  const end = (name: string) => read(name).sections[0]!.endnoteShape!

  it('속성 비트', () => {
    expect(foot('foot-small')).toMatchObject({ superscript: true })
    expect(foot('foot-beneath-text')).toMatchObject({ superscript: true, beneathText: true })
    expect(foot('foot-placement-span').placement).toBe(NotePlacement.MergedColumn)
    expect(foot('foot-placement-right').placement).toBe(NotePlacement.RightMostColumn)
    expect(foot('foot-restart-section')).toMatchObject({ numbering: NoteNumbering.RestartEachSection, startNumber: 3 })
    expect(foot('foot-restart-page')).toMatchObject({ numbering: NoteNumbering.RestartEachPage, startNumber: 3 })
    expect(end('end-section-end').placement).toBe(NotePlacement.MergedColumn)
    expect(end('end-small-restart')).toMatchObject({
      superscript: true,
      numbering: NoteNumbering.RestartEachSection,
      startNumber: 4,
    })
    expect(foot('foot-restart-page').unknownBits).toBeUndefined()
  })

  it('장식 문자와 여백은 위, 아래, 사이 순서', () => {
    expect(foot('foot-decor-margins')).toMatchObject({
      prefix: '[',
      suffix: ']',
      aboveSpacing: 1133,
      belowSpacing: 708,
      betweenSpacing: 425,
    })
  })

  it('기호 번호 모양은 0x80, 나머지 반복 기호는 0x81과 사용자 기호', () => {
    const symbols4 = foot('foot-format-symbols4')
    expect([symbols4.numberFormat, symbols4.userChar, symbols4.prefix, symbols4.suffix]).toEqual([
      0x80,
      undefined,
      undefined,
      undefined,
    ])
    expect(foot('foot-format-stars')).toMatchObject({ numberFormat: 0x81, userChar: '*' })
    expect(foot('foot-format-hash')).toMatchObject({ numberFormat: 0x81, userChar: '#' })
    expect(foot('foot-format-user-symbol')).toMatchObject({ numberFormat: 0x81, userChar: '@' })
  })

  it('구분선 길이: 목록 값은 음수, 사용자는 HWPUNIT, 없으면 0', () => {
    expect(foot('notes-base').separatorLength).toBe(NoteSeparatorLength.FiveCm)
    expect(foot('foot-sep-2cm').separatorLength).toBe(NoteSeparatorLength.TwoCm)
    expect(foot('foot-sep-third').separatorLength).toBe(NoteSeparatorLength.OneThirdColumn)
    expect(foot('foot-sep-column').separatorLength).toBe(NoteSeparatorLength.Column)
    expect(foot('foot-sep-user-30mm').separatorLength).toBe(8503)
    expect(foot('foot-no-separator')).toMatchObject({ separatorLength: 0, separatorStyle: 0 })
    expect(foot('foot-sep-style')).toMatchObject({ separatorStyle: 3, separatorWidth: 6 })
    expect(end('notes-base').separatorLength).toBe(14692344)
    expect(end('end-section-end').separatorLength).toBe(42520)
  })
})

describe('바탕쪽 (정오표 E59)', () => {
  it('양쪽, 짝수 쪽, 홀수 쪽은 구역 정의 bit 29~31과 짝지어 읽는다', () => {
    const section = read('master-odd-even').sections[0]!
    expect(section.masterPages!.map((m) => m.kind)).toEqual(['both', 'even', 'odd'])
    expect(section.masterPages![0]!.printOnTop).toBe(true)
    expect(section.properties!.unknownBits).toBeUndefined()
    expect(section.properties!.hideFirstMasterPage).toBe(true)
    expect(read('master-odd-only').sections[0]!.masterPages!.map((m) => m.kind)).toEqual(['odd'])
  })

  it('마지막 쪽과 임의의 쪽은 구역 첫 문단 아래에서 읽는다', () => {
    const extras = read('master-optional-1-3-5').sections[0]!.extraMasterPages!
    expect(extras.map((m) => [m.kind, m.pageNumber, m.overlap])).toEqual([
      ['lastPage', undefined, true],
      ['page', 1, undefined],
      ['page', 3, undefined],
      ['page', 5, undefined],
    ])
  })

  it('필드를 바꾸면 오프셋 18·22와 구역 정의의 개수가 바뀐다', () => {
    const doc = read('master-optional-3')
    const section = doc.sections[0]!
    const [last, page3] = section.extraMasterPages!
    last!.overlap = undefined
    last!.printOnTop = true
    page3!.pageNumber = 9
    section.extraMasterPages = [last!, page3!, { ...page3!, pageNumber: 10 }]
    const bytes = serializeHwp(doc)
    expect(paragraphListHeaders(bytes).map((h) => h.slice(32, 48))).toEqual([
      '0000030000000200',
      '00000c0000000000',
      '00000d0000000000',
    ])
    const reread = parseHwp(bytes).sections[0]!
    expect(reread.extraMasterPages!.map((m) => m.pageNumber)).toEqual([undefined, 9, 10])
    expect(reread.properties!.trailing![0]).toBe(3)
  })

  it('바탕쪽 종류를 바꾸면 구역 정의 비트도 바뀐다', () => {
    const doc = read('master-odd-only')
    doc.sections[0]!.masterPages![0]!.kind = 'even'
    expect(parseHwp(serializeHwp(doc)).sections[0]!.masterPages![0]!.kind).toBe('even')
  })

  it('놓일 수 없는 종류와 쪽 번호는 쓰지 않는다', () => {
    const doc = read('master-optional-3')
    doc.sections[0]!.extraMasterPages![1]!.pageNumber = 0
    expect(() => serializeHwp(doc)).toThrow(/쪽 번호/)
    doc.sections[0]!.extraMasterPages![1]!.kind = 'both'
    expect(() => serializeHwp(doc)).toThrow(/마지막 쪽이나 임의의 쪽/)
    const odd = read('master-odd-only')
    odd.sections[0]!.masterPages![0]!.kind = 'lastPage'
    expect(() => serializeHwp(odd)).toThrow(/양쪽, 짝수 쪽, 홀수 쪽/)
  })
})
