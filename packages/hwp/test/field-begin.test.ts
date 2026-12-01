import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { type Control, type FieldBeginControl, FieldKind, type HwpDocument, walkControls } from '@js-hwp/core'
import CFB from 'cfb'
import { describe, expect, it } from 'vitest'
import { maybeInflate } from '../src/compress.js'
import { parseHwp, serializeHwp } from '../src/document.js'
import { parseRecords } from '../src/record.js'
import { SectionTag } from '../src/tags.js'

// 명세 4.3.10.15 필드 시작(표 152, 153) 표본(정정 120, E64). resaved/는 한글이 다시 저장한 파일이다.
const dir = join(__dirname, '../../../docs/experiments/field-begin')
const bytesOf = (name: string): Uint8Array => new Uint8Array(readFileSync(join(dir, `${name}.hwp`)))
const read = (name: string): HwpDocument => parseHwp(bytesOf(name))
const hex = (b: Uint8Array | undefined) => (b ? Buffer.from(b).toString('hex') : undefined)
const ofType = <T extends Control['type']>(doc: HwpDocument, type: T) =>
  [...walkControls(doc)].filter((c): c is Extract<Control, { type: T }> => c.type === type)
const fields = (doc: HwpDocument): FieldBeginControl[] => ofType(doc, 'fieldBegin')

const sections = (bytes: Uint8Array): string[] => {
  const c = CFB.read(bytes, { type: 'buffer' })
  const compressed = ((CFB.find(c, 'FileHeader')!.content as Uint8Array)[36]! & 1) === 1
  const out: string[] = []
  for (let i = 0; ; i++) {
    const entry = CFB.find(c, `/BodyText/Section${i}`)
    if (!entry) return out
    out.push(Buffer.from(maybeInflate(new Uint8Array(entry.content as Uint8Array), compressed)).toString('hex'))
  }
}
const records = (bytes: Uint8Array) => {
  const c = CFB.read(bytes, { type: 'buffer' })
  const compressed = ((CFB.find(c, 'FileHeader')!.content as Uint8Array)[36]! & 1) === 1
  return parseRecords(maybeInflate(new Uint8Array(CFB.find(c, '/BodyText/Section0')!.content as Uint8Array), compressed))
}
const ctrlIdOf = (p: Uint8Array) => String.fromCharCode(p[3]!, p[2]!, p[1]!, p[0]!)
const fieldHeaders = (bytes: Uint8Array) =>
  records(bytes).filter((r) => r.tagId === SectionTag.CtrlHeader && ctrlIdOf(r.payload).startsWith('%'))

const files = [
  ...readdirSync(dir).filter((f) => f.endsWith('.hwp')),
  ...readdirSync(join(dir, 'resaved'))
    .filter((f) => f.endsWith('.hwp'))
    .map((f) => `resaved/${f}`),
]

describe('필드 시작 (4.3.10.15)', () => {
  it.each(files)('%s의 구역 스트림을 바이트 그대로 다시 쓴다', (file) => {
    const bytes = new Uint8Array(readFileSync(join(dir, file)))
    expect(sections(serializeHwp(parseHwp(bytes)))).toEqual(sections(bytes))
  })

  it('한글이 COM으로 넣은 필드의 종류·명령·속성을 읽는다', () => {
    const got = fields(read('com-clickhere-summary-path-link-bookmark-memo')).map((f) => ({
      kind: f.fieldKind,
      command: f.command,
      name: f.name,
      editable: f.editable,
      dirty: f.dirty,
      hyperlinkUpdate: f.hyperlinkUpdate,
      zOrder: f.zOrder,
      ctrlId: f.ctrlId,
      extra: f.extraProperties,
    }))
    const base = { name: undefined, editable: undefined, dirty: undefined, hyperlinkUpdate: undefined, zOrder: undefined, ctrlId: undefined, extra: undefined }
    expect(got).toEqual([
      { ...base, kind: FieldKind.ClickHere, command: 'Clickhere:set:47:Direction:wstring:3:도움말 HelpState:wstring:2:메모  ', name: '이름', editable: true },
      { ...base, kind: FieldKind.Summary, command: '$createtime', editable: true },
      { ...base, kind: FieldKind.Path, command: '$F' },
      { ...base, kind: FieldKind.Path, command: '$P$F' },
      { ...base, kind: FieldKind.HyperLink, command: 'https://example.com;1;0;0;', dirty: true, hyperlinkUpdate: 5 },
      { ...base, kind: FieldKind.Bookmark, command: undefined, name: '블록' },
      { ...base, kind: FieldKind.Memo, command: expect.stringMatching(/^MEMO\//), editable: true, dirty: true, zOrder: 1 },
    ])
    expect(fields(read('com-clickhere-summary-path-link-bookmark-memo')).every((f) => f.instanceId! > 0)).toBe(true)
  })

  it('메일 머지·계산식·날짜·사용자 정보·문서 날짜·상호 참조를 읽는다', () => {
    const kinds = (name: string) => fields(read(name)).map((f) => [f.fieldKind, f.command])
    expect(kinds('base')).toEqual([
      [FieldKind.MailMerge, '이름'],
      [FieldKind.HyperLink, '?북;0;0;0;'],
      [FieldKind.Formula, '=SUM(A1:A2);3'],
    ])
    expect(kinds('com-date-docinfo')).toEqual([
      [FieldKind.Date, ':1년 2월 3일'],
      [FieldKind.Summary, '$author'],
      [FieldKind.Summary, '$createtime'],
    ])
    // 문서 날짜 안에 문서 요약이 든 겹친 필드다.
    expect(kinds('dialog-userinfo-docdate-crossref')).toEqual([
      [FieldKind.UserInfo, '$UserName'],
      [FieldKind.DocDate, '\\:1년 2월 3일;0;'],
      [FieldKind.Summary, '$title'],
      [FieldKind.CrossRef, '?표적;0;0;0;'],
    ])
    // 메일 머지와 상호 참조는 명세에 없는 bit 1이 켜져 있다.
    expect(fields(read('base'))[0]!.unknownBits).toBe(0x2)
  })

  it('겹친 필드의 끝을 안쪽부터 짝짓는다', () => {
    const items = read('dialog-userinfo-docdate-crossref').sections[0]!.paragraphs[0]!.runs.flatMap((r) => r.items)
    const order = items.flatMap((i) => (i.type === 'fieldBegin' ? [`b${i.fieldKind}:${i.id}`] : i.type === 'fieldEnd' ? [`e${i.id}`] : []))
    const [usr, ddt, smr] = fields(read('dialog-userinfo-docdate-crossref'))
    expect(order.slice(0, 6)).toEqual([`b${FieldKind.UserInfo}:${usr!.id}`, `e${usr!.id}`, `b${FieldKind.DocDate}:${ddt!.id}`, `b${FieldKind.Summary}:${smr!.id}`, `e${smr!.id}`, `e${ddt!.id}`])
  })

  it('하이퍼링크로 이동하면 업데이트 종류가 열어본 링크(2)가 된다', () => {
    expect(fields(read('base'))[1]).toMatchObject({ hyperlinkUpdate: 5, dirty: true })
    expect(fields(read('com-link-jumped'))[1]).toMatchObject({ hyperlinkUpdate: 2, dirty: true })
  })

  it('명세 밖 비트, 기타 속성, zorder 뒤 바이트를 보존한다', () => {
    expect(fields(read('hlk-props-high'))[1]!.editable).toBeUndefined()
    expect(fields(read('hlk-props-high'))[1]).toMatchObject({ dirty: true, hyperlinkUpdate: 0xf, unknownBits: 0xffff07fe })
    expect(fields(read('hlk-extra-ff'))[1]!.extraProperties).toBe(0xff)
    expect(hex(fields(read('hlk-tail-8'))[1]!.trailing)).toBe('0102030405060708')
  })

  it('zorder까지 닿지 않는 필드 레코드는 unknown으로 보존하고 끝 문자를 남긴다', () => {
    for (const name of ['hlk-no-tail', 'mmg-short']) {
      const doc = read(name)
      const unknown = ofType(doc, 'unknown').filter((c) => c.ctrlId.startsWith('%'))
      expect(unknown).toHaveLength(1)
      expect(unknown[0]!.charCode).toBe(0x03)
      expect(ofType(doc, 'fieldEnd')).toHaveLength(3)
    }
  })

  it('한글은 zorder가 없으면 0을 채우고 뒤 바이트와 범위 밖 기타 속성은 버린다', () => {
    const header = (name: string) => hex(fieldHeaders(bytesOf(`resaved/resaved-${name}`)).find((r) => ctrlIdOf(r.payload) === '%hlk')!.payload)
    const base = header('base')
    expect(header('hlk-no-tail')).toBe(base)
    expect(header('hlk-tail-8')).toBe(base)
    expect(header('hlk-extra-ff')).toBe(base)
  })

  it('교정 부호와 메모는 CTRL_HEADER가 %unk이고 종류는 텍스트 쪽 ctrlId로 정한다', () => {
    const doc = parseHwp(new Uint8Array(readFileSync(join(__dirname, '../../../docs/experiments/range-tag-highlight/proofread-all.hwp'))))
    const got = fields(doc).map((f) => [f.fieldKind, f.zOrder ?? 0, f.ctrlId])
    expect(got.slice(0, 4)).toEqual([
      [FieldKind.RevisionChange, 1, undefined],
      [FieldKind.RevisionSimpleChange, 2, undefined],
      [FieldKind.RevisionClipping, 3, undefined],
      [FieldKind.RevisionDelete, 4, undefined],
    ])
    expect(new Set(fields(doc).map((f) => f.fieldKind))).toEqual(
      new Set([
        FieldKind.RevisionChange, FieldKind.RevisionSimpleChange, FieldKind.RevisionClipping, FieldKind.RevisionDelete,
        FieldKind.RevisionAttach, FieldKind.RevisionLineAttach, FieldKind.RevisionLineLink, FieldKind.RevisionSawtooth,
        FieldKind.RevisionThinking, FieldKind.RevisionPraise, FieldKind.RevisionLine, FieldKind.RevisionTransfer,
        FieldKind.RevisionLineTransfer, FieldKind.RevisionSplit, FieldKind.RevisionRightMove, FieldKind.RevisionLeftMove,
        FieldKind.RevisionSign,
      ]),
    )
  })

  describe('새 필드', () => {
    const write = (begin: Omit<FieldBeginControl, 'type' | 'id'>) => {
      const doc = read('base')
      const items = doc.sections[0]!.paragraphs[1]!.runs[0]!.items
      items.unshift({ type: 'fieldBegin', id: 1000, ...begin }, { type: 'text', value: 'x' }, { type: 'fieldEnd', id: 1000 })
      return serializeHwp(doc)
    }

    it('종류의 기본값으로 CTRL_HEADER와 텍스트 쪽 ctrlId를 쓴다', () => {
      const cases: [FieldKind, string, string, number][] = [
        [FieldKind.ClickHere, '%clk', '%clk', 9],
        [FieldKind.Date, '%dte', '%dte', 8],
        [FieldKind.Bookmark, '%bmk', '%bmk', 2],
        [FieldKind.HyperLink, '%hlk', '%hlk', 0],
        [FieldKind.Memo, '%unk', '%%me', 0],
        [FieldKind.RevisionClipping, '%unk', '%%*C', 0],
        [FieldKind.RevisionSign, '%unk', '%sig', 0],
        [FieldKind.TableOfContents, '%toc', '%toc', 0],
      ]
      for (const [kind, header, text, extra] of cases) {
        const bytes = write({ fieldKind: kind, command: 'c' })
        const first = fieldHeaders(bytes)[0]!.payload
        expect(ctrlIdOf(first)).toBe(header)
        expect(first[8]).toBe(extra)
        expect(first.length).toBe(4 + 4 + 1 + 2 + 2 + 4 + 4)
        const begin = fields(parseHwp(bytes))[0]!
        expect(begin).toMatchObject({ fieldKind: kind, command: 'c' })
        expect(begin.ctrlId).toBeUndefined()
        expect(begin.textData).toBeUndefined()
        const para = records(bytes).find((r) => r.tagId === SectionTag.ParaText && Buffer.from(r.payload).includes(Buffer.from([0x03, 0x00])))!
        const view = new DataView(para.payload.buffer, para.payload.byteOffset)
        const at = Buffer.from(para.payload).indexOf(Buffer.from([0x03, 0x00]))
        expect(ctrlIdOf(new Uint8Array([view.getUint8(at + 2), view.getUint8(at + 3), view.getUint8(at + 4), view.getUint8(at + 5)]))).toBe(text)
      }
    })

    it('이름을 CTRL_DATA 파라미터 셋으로 쓰고 다시 읽는다', () => {
      const bytes = write({ fieldKind: FieldKind.ClickHere, name: '필드' })
      const recs = records(bytes)
      const at = recs.findIndex((r) => r.tagId === SectionTag.CtrlHeader && ctrlIdOf(r.payload) === '%clk')
      expect(recs[at + 1]!.tagId).toBe(SectionTag.CtrlData)
      expect(hex(recs[at + 1]!.payload)).toBe('1b020100000000400100020044d5dcb4')
      expect(fields(parseHwp(bytes))[0]!.name).toBe('필드')
    })

    it('속성 비트를 쓰고 범위를 검사한다', () => {
      const bytes = write({ fieldKind: FieldKind.HyperLink, editable: true, dirty: true, hyperlinkUpdate: 2, unknownBits: 0x10000 })
      const p = fieldHeaders(bytes)[0]!.payload
      expect(new DataView(p.buffer, p.byteOffset).getUint32(4, true)).toBe(0x19001)
      expect(() => write({ fieldKind: FieldKind.HyperLink, hyperlinkUpdate: 16 })).toThrow(RangeError)
      expect(() => write({ fieldKind: FieldKind.HyperLink, extraProperties: 256 })).toThrow(RangeError)
      expect(() => write({ fieldKind: FieldKind.HyperLink, zOrder: -1 })).toThrow(RangeError)
      expect(() => write({ fieldKind: 99 as FieldKind })).toThrow(RangeError)
    })
  })
})
