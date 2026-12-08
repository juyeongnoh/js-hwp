import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { BinDataType, type Control, type HwpDocument, type VideoControl, VideoKind, walkControls } from '@js-hwp/core'
import CFB from 'cfb'
import { describe, expect, it } from 'vitest'
import { readVideoShape, writeVideoShape } from '../src/bodytext.js'
import { maybeInflate } from '../src/compress.js'
import { binDataStreamIds } from '../src/docinfo.js'
import { parseHwp, serializeHwp } from '../src/document.js'
import { buildRecordTree, parseRecords, type RecordNode } from '../src/record.js'
import { DocInfoTag, SectionTag } from '../src/tags.js'

// 명세 4.3.9.8 동영상 개체(표 122~126) 표본(정정 123, 124, E66). local-embed.hwp는 영상을 통째로 품고 있어
// 레포에 넣지 않는다. README대로 만들어 두면 그 파일도 검사한다.
const dir = join(__dirname, '../../../docs/experiments/shape-video')
const pathOf = (name: string) => join(dir, `${name}.hwp`)
const bytesOf = (name: string): Uint8Array => new Uint8Array(readFileSync(pathOf(name)))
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
/**
 * BinData 스트림 이름과 압축을 푼 내용. deflate 출력은 한글과 달라 압축된 바이트는 비교하지 않는다. 항목별 압축
 * 설정은 BIN_DATA 레코드로 비교한다. 압축하지 않는 항목(mp4, YouTube jpg)은 풀리지 않아 원본 그대로다.
 */
const binStreams = (bytes: Uint8Array): Record<string, string> => {
  const { c } = open(bytes)
  const out: Record<string, string> = {}
  c.FullPaths.forEach((p, i) => {
    const e = c.FileIndex[i]!
    if (e.type !== 2 || !p.includes('/BinData/')) return
    const raw = new Uint8Array(e.content as Uint8Array)
    let data = raw
    try {
      data = maybeInflate(raw, true)
    } catch {
      // 압축하지 않은 항목
    }
    out[p.replace(/^[^/]*/, '')] = hex(data)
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
const videoRecords = (bytes: Uint8Array): Uint8Array[] => {
  const out: Uint8Array[] = []
  const walk = (n: RecordNode): void => {
    if (n.tagId === SectionTag.VideoData) out.push(n.payload)
    n.children.forEach(walk)
  }
  buildRecordTree(parseRecords(section0(bytes))).forEach(walk)
  return out
}
const videos = (doc: HwpDocument): VideoControl[] =>
  [...walkControls(doc)].filter((c: Control): c is VideoControl => c.type === 'video')
const video = (name: string): VideoControl => {
  const [first, ...rest] = videos(parseHwp(bytesOf(name)))
  expect(rest).toEqual([])
  return first!
}

const committed = ['local-link', 'web-youtube']
const embedded = existsSync(pathOf('local-embed'))

describe('동영상 개체 (4.3.9.8)', () => {
  it.each([...committed, ...(embedded ? ['local-embed'] : [])])(
    '%s의 구역 스트림, BIN_DATA, BinData 스트림을 그대로 다시 쓴다',
    (name) => {
      const bytes = bytesOf(name)
      const out = serializeHwp(parseHwp(bytes))
      expect(hex(section0(out))).toBe(hex(section0(bytes)))
      expect(binDataRecords(out)).toEqual(binDataRecords(bytes))
      expect(binStreams(out)).toEqual(binStreams(bytes))
    },
  )

  it('VIDEO_DATA는 SHAPE_COMPONENT $vid의 자식이고, SHAPE_COMPONENT에는 선·채우기·그림자가 없다', () => {
    const v = video('local-link')
    expect(v.line).toBeUndefined()
    expect(v.fill).toBeUndefined()
    expect(v.shadow).toBeUndefined()
    expect(v.trailing).toBeUndefined()
    expect(v.placement.description).toBe('동영상입니다.')
  })

  it('local-link: 로컬 동영상은 타입 0, 영상과 썸네일의 BinData 순번', () => {
    expect(videoRecords(bytesOf('local-link')).map(hex)).toEqual(['0000000001000200'])
    expect(video('local-link')).toMatchObject({
      videoKind: VideoKind.Local,
      videoBinDataId: 0,
      thumbnailBinDataId: 1,
    })
    expect(video('local-link').videoTrailing).toBeUndefined()
  })

  it('local-link: 문서에 포함하지 않으면 영상은 LINK 항목이고, 썸네일 BMP는 BIN0001이다', () => {
    const doc = parseHwp(bytesOf('local-link'))
    expect(doc.binData.map((b) => b.type)).toEqual([BinDataType.Link, BinDataType.Embedding])
    expect(doc.binData[0]!.relativePath).toBe('flower.mp4')
    // 개체는 레코드 순번(2)으로 가리키지만 레코드 안 ID와 스트림 이름은 링크가 아닌 항목만 센 1이다(정정 123).
    expect(binDataRecords(bytesOf('local-link'))[1]).toBe('01000100030062006d007000')
    expect(Object.keys(binStreams(bytesOf('local-link')))).toEqual(['/BinData/BIN0001.bmp'])
  })

  it.runIf(embedded)('local-embed: 문서에 포함하면 영상은 압축하지 않는 EMBEDDING 항목이다', () => {
    expect(video('local-embed')).toMatchObject({ videoKind: VideoKind.Local, videoBinDataId: 0, thumbnailBinDataId: 1 })
    const doc = parseHwp(bytesOf('local-embed'))
    expect(doc.binData[0]).toMatchObject({ type: BinDataType.Embedding, extension: 'mp4', compressed: false })
    expect(hex(doc.binData[0]!.data!.subarray(4, 8))).toBe(hex(Buffer.from('ftyp')))
    expect(doc.binData[1]).toMatchObject({ type: BinDataType.Embedding, extension: 'bmp', compressed: undefined })
  })

  it('web-youtube: 웹 동영상은 타입 1, 글자 수 UINT16 뒤에 태그, 썸네일 BinData 순번', () => {
    const tag =
      '<iframe width="560" height="315" src="https://www.youtube.com/embed/aqz-KE-bpKQ" frameborder="0" allowfullscreen></iframe>'
    const [payload] = videoRecords(bytesOf('web-youtube'))
    // 명세 표 126은 WCHAR array[len]만 적었지만 앞에 글자 수가 있다(정정 124). 4 + 2 + 2×122 + 2.
    expect(payload!.length).toBe(252)
    expect(hex(payload!.subarray(0, 6))).toBe('010000007a00')
    expect(video('web-youtube')).toMatchObject({ videoKind: VideoKind.Web, webTag: tag, thumbnailBinDataId: 0 })
    const doc = parseHwp(bytesOf('web-youtube'))
    expect(doc.binData).toHaveLength(1)
    expect(doc.binData[0]).toMatchObject({ type: BinDataType.Embedding, extension: 'jpg', compressed: false })
    // 레포의 파일은 YouTube 썸네일을 직접 그린 그림으로 바꿔 한글로 다시 저장한 것이다. 한글은 썸네일을 다시
    // 받지 않았다(README "썸네일 바꾸기").
    expect(hex(doc.binData[0]!.data!)).toBe(hex(readFileSync(join(dir, 'thumb-placeholder.jpg'))))
  })

  it('FileHeader bit 16(비디오 컨트롤)은 동영상이 있을 때 켠다', () => {
    const videoBit = (bytes: Uint8Array) => ((CFB.find(open(bytes).c, 'FileHeader')!.content as Uint8Array)[38]! & 1) === 1
    for (const name of committed) {
      expect(videoBit(bytesOf(name))).toBe(true)
      expect(videoBit(serializeHwp(parseHwp(bytesOf(name))))).toBe(true)
    }
    const doc = parseHwp(bytesOf('local-link'))
    for (const section of doc.sections)
      for (const p of section.paragraphs)
        for (const run of p.runs) run.items = run.items.filter((i) => i.type !== 'video')
    expect(videos(doc)).toEqual([])
    expect(videoBit(serializeHwp(doc))).toBe(false)
  })
})

describe('VIDEO_DATA 읽기·쓰기', () => {
  const local = videoRecords(bytesOf('local-link'))[0]!
  const web = videoRecords(bytesOf('web-youtube'))[0]!
  const roundTrip = (payload: Uint8Array) => {
    const v = readVideoShape(payload)!
    expect(v).toBeDefined()
    expect(hex(writeVideoShape(v).finish())).toBe(hex(payload))
    return v
  }

  it('로컬·웹 레코드와 뒤 바이트가 붙은 레코드를 그대로 다시 쓴다', () => {
    roundTrip(local)
    roundTrip(web)
    expect(hex(roundTrip(Uint8Array.from([...local, 9, 8])).videoTrailing!)).toBe('0908')
    expect(hex(roundTrip(Uint8Array.from([...web, 7])).videoTrailing!)).toBe('07')
  })

  it('빈 태그도 읽고 쓴다', () => {
    roundTrip(Uint8Array.from([1, 0, 0, 0, 0, 0, 1, 0]))
  })

  it('짧거나, 타입이 0·1이 아니거나, BinData ID가 0이면 읽지 않는다', () => {
    expect(readVideoShape(local.slice(0, 3))).toBeUndefined()
    expect(readVideoShape(local.slice(0, 7))).toBeUndefined()
    expect(readVideoShape(web.slice(0, 5))).toBeUndefined()
    expect(readVideoShape(web.slice(0, 251))).toBeUndefined()
    expect(readVideoShape(Uint8Array.from([2, 0, 0, 0, 1, 0, 2, 0]))).toBeUndefined()
    expect(readVideoShape(Uint8Array.from([0, 0, 0, 0, 0, 0, 2, 0]))).toBeUndefined()
    expect(readVideoShape(Uint8Array.from([0, 0, 0, 0, 1, 0, 0, 0]))).toBeUndefined()
    const noThumb = web.slice()
    noThumb[250] = 0
    noThumb[251] = 0
    expect(readVideoShape(noThumb)).toBeUndefined()
  })

  it('모델 값의 범위를 검사한다', () => {
    const l = readVideoShape(local)!
    const w = readVideoShape(web)!
    expect(() => writeVideoShape({ ...l, videoBinDataId: -1 } as typeof l)).toThrow(RangeError)
    expect(() => writeVideoShape({ ...l, thumbnailBinDataId: 0xffff } as typeof l)).toThrow(RangeError)
    expect(() => writeVideoShape({ ...w, webTag: 'x'.repeat(0x10000) } as typeof w)).toThrow(RangeError)
    expect(() => writeVideoShape({ ...l, videoKind: 2 } as unknown as typeof l)).toThrow(RangeError)
  })
})

describe('BinData ID (정정 123)', () => {
  const link = { type: BinDataType.Link, absolutePath: 'a', relativePath: 'a' }
  const embed = (id?: string) => ({ type: BinDataType.Embedding, extension: 'png', ...(id ? { id } : {}) })

  it('파일에서 읽은 BIN%04X ID를 그대로 쓴다', () => {
    expect(binDataStreamIds([link, embed('BIN0001')])).toEqual([0, 1])
    expect(binDataStreamIds([embed('BIN0003'), embed('bin0001')])).toEqual([3, 1])
  })

  it('ID가 없거나 다른 꼴이면 순번 + 1을, 겹치면 비어 있는 가장 작은 수를 쓴다', () => {
    expect(binDataStreamIds([embed(), embed()])).toEqual([1, 2])
    expect(binDataStreamIds([embed('image1'), embed('BIN0001')])).toEqual([2, 1])
    expect(binDataStreamIds([embed('BIN0002'), embed()])).toEqual([2, 1])
    expect(binDataStreamIds([embed('BIN0001'), embed('BIN0001')])).toEqual([1, 2])
  })

  it('local-link 썸네일 스트림을 BIN0002가 아니라 BIN0001로 다시 쓴다', () => {
    const out = serializeHwp(parseHwp(bytesOf('local-link')))
    expect(Object.keys(binStreams(out))).toEqual(['/BinData/BIN0001.bmp'])
  })
})
