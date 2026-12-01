import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import {
  BinDataType,
  type Control,
  type GroupChild,
  type HwpDocument,
  OleDrawAspect,
  type OleControl,
  OleObjectKind,
  rgb,
  walkControls,
} from '@js-hwp/core'
import CFB from 'cfb'
import { describe, expect, it } from 'vitest'
import { readOleShape, writeOleShape } from '../src/bodytext.js'
import { maybeInflate } from '../src/compress.js'
import { parseHwp, serializeHwp } from '../src/document.js'
import { buildRecordTree, parseRecords, type RecordNode } from '../src/record.js'
import { DocInfoTag, SectionTag } from '../src/tags.js'

// 명세 4.3.9.5 OLE 개체(표 117~119) 표본(정정 121, E65). resaved/는 한글이 다시 저장한 파일이다.
const dir = join(__dirname, '../../../docs/experiments/shape-ole')
const bytesOf = (name: string): Uint8Array => new Uint8Array(readFileSync(join(dir, `${name}.hwp`)))
const hex = (b: Uint8Array) => Buffer.from(b).toString('hex')

const open = (bytes: Uint8Array) => {
  const c = CFB.read(bytes, { type: 'buffer' })
  const compressed = ((CFB.find(c, 'FileHeader')!.content as Uint8Array)[36]! & 1) === 1
  return { c, compressed }
}
const section0 = (bytes: Uint8Array): Uint8Array => {
  const { c, compressed } = open(bytes)
  return maybeInflate(new Uint8Array(CFB.find(c, '/BodyText/Section0')!.content as Uint8Array), compressed)
}
/** BinData 스트림 이름과 풀어 놓은 내용. OLE 항목은 저장소 기본값(압축)을 따른다. */
const binStreams = (bytes: Uint8Array): Record<string, string> => {
  const { c, compressed } = open(bytes)
  const out: Record<string, string> = {}
  c.FullPaths.forEach((p, i) => {
    const e = c.FileIndex[i]!
    if (e.type === 2 && p.includes('/BinData/'))
      out[p.replace(/^[^/]*/, '')] = hex(maybeInflate(new Uint8Array(e.content as Uint8Array), compressed))
  })
  return out
}
const binDataRecords = (bytes: Uint8Array): string[] => {
  const { c, compressed } = open(bytes)
  const docInfo = maybeInflate(new Uint8Array(CFB.find(c, 'DocInfo')!.content as Uint8Array), compressed)
  return parseRecords(docInfo)
    .filter((r) => r.tagId === DocInfoTag.BinData)
    .map((r) => hex(r.payload))
}
const oleRecords = (bytes: Uint8Array): Uint8Array[] => {
  const out: Uint8Array[] = []
  const walk = (n: RecordNode): void => {
    if (n.tagId === SectionTag.ShapeComponentOle) out.push(n.payload)
    n.children.forEach(walk)
  }
  buildRecordTree(parseRecords(section0(bytes))).forEach(walk)
  return out
}

/** 문서의 OLE. 묶음 안 OLE(`placement`가 없다)도 넣는다. */
const oles = (doc: HwpDocument): Omit<OleControl, 'placement'>[] => {
  const out: Omit<OleControl, 'placement'>[] = []
  const visit = (c: Control | GroupChild): void => {
    if (c.type === 'ole') out.push(c)
    else if (c.type === 'container') c.children.forEach(visit)
  }
  for (const c of walkControls(doc)) visit(c)
  return out
}
const ole = (name: string) => {
  const [first, ...rest] = oles(parseHwp(bytesOf(name)))
  expect(rest).toEqual([])
  return first!
}

const files = [
  ...readdirSync(dir).filter((f) => f.endsWith('.hwp')),
  ...readdirSync(join(dir, 'resaved'))
    .filter((f) => f.endsWith('.hwp'))
    .map((f) => `resaved/${f}`),
]

/** 한글이 만든 OLE의 테두리: 검정, 굵기 0, 속성 0(선 없음). */
const noBorder = {
  color: rgb(0, 0, 0),
  width: 0,
  style: 0,
  endCap: 0,
  startArrow: 0,
  endArrow: 0,
  startArrowSize: 0,
  endArrowSize: 0,
  startArrowFill: false,
  endArrowFill: false,
}

describe('OLE 개체 (4.3.9.5)', () => {
  it.each(files)('%s의 구역 스트림, BIN_DATA, BinData 스트림을 그대로 다시 쓴다', (file) => {
    const bytes = new Uint8Array(readFileSync(join(dir, file)))
    const out = serializeHwp(parseHwp(bytes))
    expect(hex(section0(out))).toBe(hex(section0(bytes)))
    expect(binDataRecords(out)).toEqual(binDataRecords(bytes))
    expect(binStreams(out)).toEqual(binStreams(bytes))
  })

  it('한글이 만든 OLE 레코드는 30바이트다(명세 24바이트)', () => {
    for (const name of ['chart', 'hancell', 'hancell-icon', 'link', 'link-line', 'group'])
      expect(oleRecords(bytesOf(name)).map((p) => p.length)).toEqual([30])
  })

  it('chart: 차트는 개체 종류 0(Unknown), extent 7200×7200, 인스턴스 ID 0', () => {
    expect(ole('chart')).toMatchObject({
      drawAspect: OleDrawAspect.Content,
      baseline: 0,
      objectKind: OleObjectKind.Unknown,
      extent: { width: 7200, height: 7200 },
      binDataId: 0,
      border: noBorder,
      oleInstanceId: 0,
    })
    expect(ole('chart').hasMoniker).toBeUndefined()
    expect(ole('chart').oleUnknownBits).toBeUndefined()
  })

  it('chart-inline: 글자처럼 취급해도 베이스라인은 0', () => {
    expect(ole('chart-inline').baseline).toBe(0)
  })

  it('hancell: 한셀 시트 새로 만들기는 Embedded, extent는 개체 크기, 인스턴스 ID는 HWPX instid', () => {
    expect(ole('hancell')).toMatchObject({
      drawAspect: OleDrawAspect.Content,
      objectKind: OleObjectKind.Embedded,
      extent: { width: 41550, height: 13150 },
      binDataId: 0,
      border: noBorder,
      oleInstanceId: 188292633,
    })
  })

  it('hancell-icon: 아이콘으로 표시는 표시 방식 4, extent가 아이콘 크기', () => {
    expect(ole('hancell-icon')).toMatchObject({
      drawAspect: OleDrawAspect.Icon,
      objectKind: OleObjectKind.Embedded,
      extent: { width: 7200, height: 6350 },
    })
  })

  it('link: 파일로부터 만들기 + 연결은 Link, moniker 비트는 꺼져 있다', () => {
    const o = ole('link')
    expect(o).toMatchObject({ drawAspect: OleDrawAspect.Content, objectKind: OleObjectKind.Link })
    expect(o.hasMoniker).toBeUndefined()
  })

  it('link-line: 선 탭의 색·굵기·종류는 표 87 테두리로, 투명도는 저장하지 않는다', () => {
    expect(ole('link-line').border).toEqual({
      ...noBorder,
      color: rgb(255, 0, 0),
      width: 283,
      style: 2,
      startArrowFill: true,
      endArrowFill: true,
    })
  })

  it('group: 묶음 안 OLE도 같은 레코드다', () => {
    const doc = parseHwp(bytesOf('group'))
    const container = [...walkControls(doc)].find((c) => c.type === 'container')
    expect(container?.type === 'container' && container.children.map((c) => c.type)).toEqual(['ole', 'rectangle'])
    expect(ole('group')).toMatchObject({ groupLevel: 1, objectKind: OleObjectKind.Link })
  })

  it('patch: 베이스라인·moniker·명세 밖 비트, 개체 종류 3·4, 표시 방식 2를 읽는다', () => {
    expect(ole('props-baseline-moniker')).toMatchObject({ hasMoniker: true, baseline: 50, drawAspect: 1, objectKind: 1 })
    expect(ole('props-high')).toMatchObject({ oleUnknownBits: 0xffc00000, objectKind: 1 })
    expect(ole('kind-static').objectKind).toBe(OleObjectKind.Static)
    expect(ole('kind-equation').objectKind).toBe(OleObjectKind.Equation)
    expect(ole('aspect-thumbnail').drawAspect).toBe(OleDrawAspect.Thumbnail)
  })

  it('patch: 30바이트 뒤 바이트는 oleTrailing, 26바이트는 인스턴스 ID 없이 읽는다', () => {
    expect(hex(ole('tail-8').oleTrailing!)).toBe('0102030405060708')
    const short = ole('no-instance-id')
    expect(short.oleInstanceId).toBeUndefined()
    expect(short.oleTrailing).toBeUndefined()
  })

  it('한글은 다시 저장할 때 뒤 바이트를 버리고, 없는 인스턴스 ID를 새로 매긴다', () => {
    expect(oleRecords(bytesOf('resaved/resaved-tail-8')).map(hex)).toEqual(oleRecords(bytesOf('hancell')).map(hex))
    const resaved = oles(parseHwp(bytesOf('resaved/resaved-no-instance-id')))[0]!
    expect(resaved.oleInstanceId).toBeGreaterThan(0)
    expect(resaved.oleInstanceId).not.toBe(188292633)
  })

  it('명세 배치 24바이트는 모델로 읽지 않고, 한글은 그것을 30바이트 배치로 읽는다', () => {
    expect(oles(parseHwp(bytesOf('spec-24')))).toEqual([])
    // 속성 UINT32로 읽어 extent x 앞 2바이트가 속성 위 16비트에 들어가고, BinData ID가 0이 된다.
    expect(oleRecords(bytesOf('resaved/resaved-spec-24')).map(hex)).toEqual([
      '01004ea200005e330000010000000000000000000000000000000fd33a0b',
    ])
    expect(oles(parseHwp(bytesOf('resaved/resaved-spec-24')))).toEqual([])
  })
})

describe('OLE의 BinData (표 17)', () => {
  it('한글이 넣은 OLE는 STORAGE(2)이고 명세에 없는 확장자 OLE를 쓴다', () => {
    const bytes = bytesOf('hancell')
    expect(binDataRecords(bytes)).toEqual(['0200010003004f004c004500'])
    const doc = parseHwp(bytes)
    expect(doc.binData).toHaveLength(1)
    expect(doc.binData[0]).toMatchObject({ type: BinDataType.Storage, extension: 'OLE', compressed: undefined })
    // 풀면 뒤 길이 UINT32 다음에 Compound File이다(명세에 없다).
    const data = doc.binData[0]!.data!
    expect(new DataView(data.buffer, data.byteOffset).getUint32(0, true)).toBe(data.length - 4)
    expect(hex(data.subarray(4, 12))).toBe('d0cf11e0a1b11ae1')
    expect(Object.keys(binStreams(serializeHwp(doc)))).toEqual(['/BinData/BIN0001.OLE'])
  })

  it('확장자가 없는 STORAGE 레코드는 확장자 없이 쓴다', () => {
    const doc = parseHwp(bytesOf('hancell'))
    delete doc.binData[0]!.extension
    expect(binDataRecords(serializeHwp(doc))).toEqual(['02000100'])
  })
})

describe('OLE 레코드 읽기·쓰기', () => {
  const hancell = oleRecords(bytesOf('hancell'))[0]!
  const roundTrip = (payload: Uint8Array) => {
    const o = readOleShape(payload)!
    expect(hex(writeOleShape(o).finish())).toBe(hex(payload))
    return o
  }

  it('30바이트, 26바이트, 더 긴 레코드를 그대로 다시 쓴다', () => {
    roundTrip(hancell)
    roundTrip(hancell.slice(0, 26))
    roundTrip(Uint8Array.from([...hancell, 9, 9, 9]))
  })

  it('26바이트보다 짧거나 BinData ID가 0이면 읽지 않는다', () => {
    expect(readOleShape(hancell.slice(0, 25))).toBeUndefined()
    const zero = hancell.slice()
    zero[12] = 0
    zero[13] = 0
    expect(readOleShape(zero)).toBeUndefined()
  })

  it('모델 값을 비트 필드에 담기는지 검사한다', () => {
    const o = readOleShape(hancell)!
    expect(() => writeOleShape({ ...o, drawAspect: 256 })).toThrow(RangeError)
    expect(() => writeOleShape({ ...o, baseline: 128 })).toThrow(RangeError)
    expect(() => writeOleShape({ ...o, objectKind: 64 })).toThrow(RangeError)
    expect(() => writeOleShape({ ...o, binDataId: -1 })).toThrow(RangeError)
    expect(() => writeOleShape({ ...o, binDataId: 0xffff })).toThrow(RangeError)
    expect(() => writeOleShape({ ...o, oleInstanceId: undefined, oleTrailing: new Uint8Array(1) })).toThrow(RangeError)
  })

  it('oleUnknownBits는 아는 비트를 덮지 않는다', () => {
    const o = readOleShape(hancell)!
    const written = readOleShape(writeOleShape({ ...o, oleUnknownBits: 0xffffffff }).finish())!
    expect(written).toMatchObject({ oleUnknownBits: 0xffc00000, drawAspect: 1, objectKind: 1, baseline: 0 })
    expect(written.hasMoniker).toBeUndefined()
  })

  it('edit-border: 모델에서 고친 테두리를 한글이 그리고, 다시 저장해도 그대로다', () => {
    // 파랑 1mm 실선. 한글 2024가 파랑 테두리로 그렸다(README).
    const payload = '010001004ea200005e33000001000000ff001b01000001000000191e390b'
    expect(oleRecords(bytesOf('edit-border')).map(hex)).toEqual([payload])
    expect(oleRecords(bytesOf('resaved/resaved-edit-border-icon')).map(hex)).toEqual([
      '040001004ea200005e33000001000000ff001b01000001000000191e390b',
    ])
  })
})
