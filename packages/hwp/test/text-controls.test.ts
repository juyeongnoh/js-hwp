import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { type Control, DocumentBuilder, type HwpDocument, walkControls } from '@js-hwp/core'
import CFB from 'cfb'
import { describe, expect, it } from 'vitest'
import { maybeInflate } from '../src/compress.js'
import { parseHwp, serializeHwp } from '../src/document.js'
import { buildRecordTree, parseRecords, type RecordNode } from '../src/record.js'
import { SectionTag } from '../src/tags.js'

// 명세 4.3.10.5~4.3.10.14 컨트롤 표본(정정 114~116, E63). resaved/는 한글이 다시 저장한 파일이다.
const dir = join(__dirname, '../../../docs/experiments/text-controls')
const bytesOf = (name: string): Uint8Array => new Uint8Array(readFileSync(join(dir, `${name}.hwp`)))
const read = (name: string): HwpDocument => parseHwp(bytesOf(name))
const hex = (b: Uint8Array | undefined) => (b ? Buffer.from(b).toString('hex') : undefined)
const ofType = <T extends Control['type']>(doc: HwpDocument, type: T) =>
  [...walkControls(doc)].filter((c): c is Extract<Control, { type: T }> => c.type === type)
const unknownIds = (doc: HwpDocument) =>
  [...walkControls(doc)].flatMap((c) => (c.type === 'unknown' ? [c.ctrlId] : []))

const sectionRoots = (bytes: Uint8Array): RecordNode[] => {
  const c = CFB.read(bytes, { type: 'buffer' })
  const compressed = ((CFB.find(c, 'FileHeader')!.content as Uint8Array)[36]! & 1) === 1
  const out: RecordNode[] = []
  for (let i = 0; ; i++) {
    const entry = CFB.find(c, `/BodyText/Section${i}`)
    if (!entry) return out
    out.push(...buildRecordTree(parseRecords(maybeInflate(new Uint8Array(entry.content as Uint8Array), compressed))))
  }
}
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
/** 구역의 CTRL_HEADER 중 ctrlId가 `id`인 것의 페이로드(ctrlId 뒤)와 CTRL_DATA. */
const ctrlHeaders = (bytes: Uint8Array, id: string): string[] => {
  const out: string[] = []
  const visit = (n: RecordNode) => {
    if (n.tagId === SectionTag.CtrlHeader) {
      const p = n.payload
      if (String.fromCharCode(p[3]!, p[2]!, p[1]!, p[0]!) === id) {
        const data = n.children.find((c) => c.tagId === SectionTag.CtrlData)
        out.push(hex(p.subarray(4))! + (data ? ` | ${hex(data.payload)}` : ''))
      }
    }
    n.children.forEach(visit)
  }
  sectionRoots(bytes).forEach(visit)
  return out
}

describe('글자 컨트롤 표본 왕복', () => {
  const names = [
    ...readdirSync(dir).filter((f) => f.endsWith('.hwp')),
    ...readdirSync(join(dir, 'resaved')).filter((f) => f.endsWith('.hwp')).map((f) => `resaved/${f}`),
  ].map((f) => f.slice(0, -4))

  it.each(names)('%s: 구역 스트림이 바이트 그대로', (name) => {
    const bytes = bytesOf(name)
    expect(sections(serializeHwp(parseHwp(bytes)))).toEqual(sections(bytes))
  })

  it('한글이 만든 표본의 컨트롤을 모두 모델로 읽는다', () => {
    for (const name of ['base', 'com-various', 'com-compose-types', 'com-dutmal-values', 'com-hidden-comment'])
      expect(unknownIds(read(name)).filter((id) => id !== 'cold'), name).toEqual([])
  })
})

describe('자동 번호(atno)', () => {
  it('ctrlId 뒤 12바이트를 필드로 읽는다', () => {
    expect(ofType(read('base'), 'autoNumber')).toEqual([
      { type: 'autoNumber', numberKind: 0, numberFormat: 0, number: 1 },
    ])
    expect(ofType(read('atno-decor'), 'autoNumber')[0]).toMatchObject({ userChar: '@', prefix: '[', suffix: ']' })
    expect(ofType(read('atno-format-sup'), 'autoNumber')[0]).toMatchObject({ numberFormat: 4, supscript: true })
    expect(ofType(read('atno-high-bits'), 'autoNumber')[0]!.unknownBits).toBe(0xffffe000)
    expect(hex(ofType(read('atno-trailing'), 'autoNumber')[0]!.trailing)).toBe('abcd1234')
  })

  it('번호 0도 그대로 쓴다', () => {
    const doc = read('base')
    ofType(doc, 'autoNumber')[0]!.number = 0
    expect(ctrlHeaders(serializeHwp(doc), 'atno')).toEqual(['000000000000000000000000'])
  })
})

describe('새 번호 지정(nwno)', () => {
  it('번호 종류와 번호를 읽는다', () => {
    expect(ofType(read('base'), 'newNumber')).toEqual([{ type: 'newNumber', numberKind: 0, startNumber: 1 }])
    // 대화상자: 미주 번호, 시작 번호 0.
    expect(ofType(read('com-various'), 'newNumber')).toEqual([{ type: 'newNumber', numberKind: 2, startNumber: 0 }])
    expect(ofType(read('nwno-kind-6'), 'newNumber')[0]!.numberKind).toBe(6)
    expect(ofType(read('nwno-high-bits'), 'newNumber')[0]).toMatchObject({ numberKind: 0, unknownBits: 0xfffffff0 })
  })
})

describe('쪽 번호 위치(pgnp)', () => {
  it('대화상자 값을 읽는다', () => {
    expect(ofType(read('base'), 'pageNumberPosition')).toEqual([
      { type: 'pageNumberPosition', numberFormat: 0, position: 5, sideChar: '-' },
    ])
    // A,B,C, 바깥쪽 아래, 줄표 넣기 끔. 시작 번호 5는 nwno로 따로 들어간다.
    expect(ofType(read('dialog-page-number-latin'), 'pageNumberPosition').at(-1)).toEqual({
      type: 'pageNumberPosition',
      numberFormat: 4,
      position: 8,
    })
    expect(ofType(read('dialog-page-number-ideograph'), 'pageNumberPosition')[0]!.numberFormat).toBe(13)
  })

  it('대화상자가 만들지 않는 사용자 기호와 장식 문자, 위쪽 비트를 읽는다', () => {
    expect(ofType(read('pgnp-decor'), 'pageNumberPosition')[0]).toMatchObject({ userChar: '@', prefix: '[', suffix: ']' })
    expect(ofType(read('pgnp-side-char'), 'pageNumberPosition')[0]).toMatchObject({ sideChar: '*' })
    expect(ofType(read('pgnp-format-user'), 'pageNumberPosition')[0]).toMatchObject({ numberFormat: 0x81, userChar: '@' })
    expect(ofType(read('pgnp-high-bits'), 'pageNumberPosition')[0]).toMatchObject({ position: 0, unknownBits: 0xfffff000 })
  })
})

describe('홀/짝수 조정(pgct)', () => {
  it('적용 쪽과 위쪽 비트를 읽는다', () => {
    expect(['pgct-both', 'pgct-even', 'pgct-odd'].map((n) => ofType(read(n), 'pageOddEvenAdjust')[0]!.pageStartsOn)).toEqual([0, 1, 2])
    expect(ofType(read('pgct-high-bits'), 'pageOddEvenAdjust')[0]).toEqual({
      type: 'pageOddEvenAdjust',
      pageStartsOn: 0,
      unknownBits: 0xfffffffc,
    })
  })
})

describe('찾아보기 표식(idxm)', () => {
  it('두 낱말과 뒤 4바이트를 읽는다', () => {
    expect(ofType(read('base'), 'indexMark')).toEqual([
      { type: 'indexMark', keyword1: '사과', keyword2: '배', trailing: Uint8Array.of(0xff, 0xff, 0xff, 0xff) },
    ])
    expect(hex(ofType(read('resaved/resaved-base'), 'indexMark')[0]!.trailing)).toBe('00000000')
    expect(hex(ofType(read('idxm-tail-short'), 'indexMark')[0]!.trailing)).toBe('ffff')
  })

  it('새 표식은 한글처럼 FF FF FF FF를 붙인다', () => {
    const doc = read('base')
    delete ofType(doc, 'indexMark')[0]!.trailing
    expect(ctrlHeaders(serializeHwp(doc), 'idxm')).toEqual(ctrlHeaders(bytesOf('base'), 'idxm'))
  })
})

describe('책갈피(bokm)', () => {
  it('CTRL_DATA 파라미터 셋에서 이름을 읽는다', () => {
    expect(ofType(read('base'), 'bookmark')).toEqual([{ type: 'bookmark', name: '책갈피' }])
    expect(hex(ofType(read('bokm-data-extra'), 'bookmark')[0]!.ctrlDataTrailing)).toBe('abcd')
    expect(hex(ofType(read('bokm-header-extra'), 'bookmark')[0]!.trailing)).toBe('abcd1234')
  })

  it('빌더의 책갈피를 한글과 같은 CTRL_DATA로 쓴다', () => {
    const doc = new DocumentBuilder().paragraph((p) => p.bookmark('책갈피').text('x')).build()
    expect(ctrlHeaders(serializeHwp(doc), 'bokm')).toEqual(ctrlHeaders(bytesOf('base'), 'bokm'))
  })

  it('파라미터 셋으로 읽히지 않는 CTRL_DATA는 그대로 보존한다', () => {
    const doc = read('base')
    const [bookmark] = ofType(doc, 'bookmark')
    bookmark!.ctrlData = Uint8Array.of(1, 2, 3)
    const again = ofType(parseHwp(serializeHwp(doc)), 'bookmark')[0]!
    expect([again.name, hex(again.ctrlData)]).toEqual(['', '010203'])
  })
})

describe('글자 겹침(tcps)', () => {
  it('레코드의 겹칠 글자와 필드를 읽는다', () => {
    expect(ofType(read('base'), 'compose')).toEqual([
      {
        type: 'compose',
        chars: '①',
        circleType: 1,
        charSize: -3,
        composeType: 0,
        charShapeIds: [7, -1, -1, -1, -1, -1, -1, -1, -1, -1],
      },
    ])
    // 대화상자: "12", 반전 사각형, 150%, 모양 안에 글자 겹치기.
    expect(ofType(read('dialog-compose-overlap'), 'compose')[0]).toMatchObject({
      chars: '\u{F02D7}\u{F02E2}',
      circleType: 4,
      charSize: 2,
      composeType: 1,
    })
    expect(ofType(read('com-compose-types'), 'compose').slice(0, 14).map((c) => c.circleType)).toEqual(
      Array.from({ length: 14 }, (_, i) => i),
    )
    expect(ofType(read('tcps-cnt-2'), 'compose')[0]!.charShapeIds).toEqual([7, -1])
  })
})

describe('덧말(tdut)', () => {
  it('대화상자 값을 읽는다', () => {
    expect(ofType(read('base'), 'dutmal')).toEqual([
      { type: 'dutmal', mainText: '본말', subText: '덧말', position: 0, fontSizeRatio: 0, styleId: 0, align: 3 },
    ])
    // 아래, 덧말 스타일 "본문".
    expect(ofType(read('dialog-dutmal-style-body'), 'dutmal').at(-1)).toMatchObject({
      position: 1,
      applyStyle: true,
      styleId: 1,
      align: 3,
    })
    // 덧말 스타일 "바탕글"(ID 0)도 option bit 2를 켠다.
    expect(ofType(read('dialog-dutmal-style-batang'), 'dutmal').at(-1)).toMatchObject({ applyStyle: true, styleId: 0 })
    expect(ofType(read('tdut-option-ff'), 'dutmal')[0]).toMatchObject({ applyStyle: true, unknownOptionBits: 0xfffffffb })
  })
})

describe('숨은 설명(tcmt)', () => {
  it('한글이 쓰는 제어 문자 0x17은 모델에 두지 않고, 0x0F는 그대로 둔다', () => {
    expect(ofType(read('base'), 'hiddenComment')[0]!.charCode).toBeUndefined()
    expect(ofType(read('tcmt-char-0f'), 'hiddenComment')[0]!.charCode).toBe(0x0f)
  })
})

describe('해석할 수 없는 레코드', () => {
  it.each([
    ['atno', '00000000'],
    ['nwno', '0000'],
    ['pghd', '0100'],
    ['pgct', ''],
    ['pgnp', '000500000000'],
    ['idxm', '0500ac00'],
    ['tcps', '01006024'],
    ['tdut', '0200f8bcd0b9'],
  ])('짧은 %s는 원본 그대로 보존한다', (id, rest) => {
    const doc = new DocumentBuilder().paragraph((p) => p.text('x')).build()
    const payload = Uint8Array.from([...[3, 2, 1, 0].map((i) => id.charCodeAt(i)), ...Buffer.from(rest, 'hex')])
    doc.sections[0]!.paragraphs[0]!.runs[0]!.items.unshift({ type: 'unknown', ctrlId: id, raw: payload, charCode: 0x15 })
    const again = parseHwp(serializeHwp(doc))
    expect(unknownIds(again)).toContain(id)
    expect(ctrlHeaders(serializeHwp(again), id)).toEqual([rest])
  })
})

describe('모델에서 쓰기', () => {
  it('한글이 만든 레코드와 같은 바이트로 쓴다', () => {
    const doc = read('base')
    const fresh = new DocumentBuilder().paragraph((p) => p.text('x')).build()
    const items = fresh.sections[0]!.paragraphs[0]!.runs[0]!.items
    for (const type of ['autoNumber', 'newNumber', 'pageHiding', 'pageNumberPosition', 'indexMark', 'compose', 'dutmal'] as const)
      items.push(...ofType(doc, type).map((c) => structuredClone(c)))
    const out = serializeHwp(fresh)
    for (const id of ['atno', 'nwno', 'pghd', 'pgnp', 'idxm', 'tcps', 'tdut'])
      expect(ctrlHeaders(out, id), id).toEqual(ctrlHeaders(bytesOf('base'), id))
  })

  it('필드에 담기지 않는 값을 거부한다', () => {
    const write = (control: Control) => {
      const doc = new DocumentBuilder().paragraph((p) => p.text('x')).build()
      doc.sections[0]!.paragraphs[0]!.runs[0]!.items.push(control)
      return () => serializeHwp(doc)
    }
    expect(write({ type: 'newNumber', numberKind: 16, startNumber: 1 })).toThrow(RangeError)
    expect(write({ type: 'newNumber', numberKind: 0, startNumber: 65536 })).toThrow(RangeError)
    expect(write({ type: 'pageNumberPosition', numberFormat: 0, position: 16 })).toThrow(RangeError)
    expect(write({ type: 'autoNumber', numberKind: 0, numberFormat: 0, prefix: '[[' })).toThrow(RangeError)
    expect(write({ type: 'compose', chars: '1', circleType: 1, charSize: 200, composeType: 0, charShapeIds: [] })).toThrow(RangeError)
  })
})
