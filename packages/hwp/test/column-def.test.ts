import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { ColumnDirection, ColumnKind, LineStyle, type HwpDocument } from '@js-hwp/core'
import CFB from 'cfb'
import { describe, expect, it } from 'vitest'
import { maybeInflate } from '../src/compress.js'
import { parseHwp, serializeHwp } from '../src/document.js'
import { parseRecords } from '../src/record.js'
import { SectionTag } from '../src/tags.js'

// 단 설정 대화상자로 바꿔 저장한 표본(정정 111, E60).
const dir = join(__dirname, '../../../docs/experiments/column-def')
const bytesOf = (name: string): Uint8Array => new Uint8Array(readFileSync(join(dir, `${name}.hwp`)))
const read = (name: string): HwpDocument => parseHwp(bytesOf(name))
const columnDef = (name: string) => read(name).sections[0]!.columnDef!

const section0 = (bytes: Uint8Array): Buffer => {
  const c = CFB.read(bytes, { type: 'buffer' })
  const compressed = ((CFB.find(c, 'FileHeader')!.content as Uint8Array)[36]! & 1) === 1
  return Buffer.from(maybeInflate(new Uint8Array(CFB.find(c, '/BodyText/Section0')!.content as Uint8Array), compressed))
}

/** 첫 `cold` 페이로드에서 ctrlId 뒤를 16진수로. */
const coldHex = (bytes: Uint8Array): string => {
  const record = parseRecords(section0(bytes)).find(
    (r) => r.tagId === SectionTag.CtrlHeader && Buffer.from(r.payload.subarray(0, 4)).toString('hex') === '646c6f63',
  )!
  return Buffer.from(record.payload.subarray(4)).toString('hex')
}

describe('단 정의 표본 왕복', () => {
  const names = readdirSync(dir)
    .filter((f) => f.endsWith('.hwp'))
    .map((f) => f.slice(0, -4))

  it.each(names)('%s: 구역 스트림이 바이트 그대로', (name) => {
    const bytes = bytesOf(name)
    expect(section0(serializeHwp(parseHwp(bytes)))).toEqual(section0(bytes))
  })
})

describe('단 정의 필드 (정오표 E60)', () => {
  it('1단도 모델에 남긴다', () => {
    expect(columnDef('base')).toEqual({ count: 1, kind: ColumnKind.Normal, direction: ColumnDirection.Left, sameWidth: true, gap: 0 })
  })

  it('단 개수, 종류, 방향', () => {
    expect(columnDef('two')).toMatchObject({ count: 2, gap: 2268, sameWidth: true })
    expect(columnDef('direction-right').direction).toBe(ColumnDirection.Right)
    expect(columnDef('direction-facing').direction).toBe(ColumnDirection.Both)
    expect(columnDef('kind-distribute').kind).toBe(ColumnKind.Distribute)
    expect(columnDef('kind-parallel').kind).toBe(ColumnKind.Parallel)
  })

  it('너비가 다르면 너비·간격이 32768 비율로 번갈아 오고 마지막 간격은 없다', () => {
    const three = columnDef('widths-3')
    expect(three.sameWidth).toBe(false)
    expect(three.gap).toBe(2268)
    expect(three.columns).toEqual([
      { width: 10922, gap: 1310 },
      { width: 8737, gap: 2184 },
      { width: 9615 },
    ])
    expect(columnDef('widths-2').columns).toEqual([{ width: 19660, gap: 1747 }, { width: 11361 }])
  })

  it('둘째 속성(bit 16~31)은 unknownBits로 보존한다', () => {
    expect(columnDef('widths-3').unknownBits).toBeUndefined()
    expect(columnDef('widths-3-word18-2000').unknownBits).toBe(0x2000 << 16)
    expect(columnDef('widths-2').unknownBits).toBe(0x2000 << 16)
  })

  it('구분선 종류·굵기·색', () => {
    expect(columnDef('widths-3').separator).toBeUndefined()
    expect(columnDef('separator-default').separator).toEqual({ style: LineStyle.Solid, width: 1, color: { r: 0, g: 0, b: 0, unknown: 0 } })
    expect(columnDef('separator-style').separator).toEqual({ style: LineStyle.Dotted, width: 6, color: { r: 255, g: 0, b: 0, unknown: 0 } })
    expect(columnDef('equal-separator')).toMatchObject({ count: 3, sameWidth: true, gap: 1417, separator: { style: LineStyle.Dotted } })
  })
})

describe('단 정의 쓰기', () => {
  it('모델에서 바꾼 값을 표 138 배치로 쓴다', () => {
    const doc = read('two')
    doc.sections[0]!.columnDef = {
      count: 3,
      kind: ColumnKind.Normal,
      direction: ColumnDirection.Right,
      sameWidth: false,
      gap: 2268,
      columns: [{ width: 8738, gap: 2185 }, { width: 10923, gap: 1092 }, { width: 9830 }],
      separator: { style: LineStyle.Dashed, width: 3, color: { r: 0, g: 128, b: 0, unknown: 0 } },
    }
    // 한글 2024가 이 파일의 단 설정을 40/10, 50/5, 45mm, 오른쪽부터, 파선 0.2mm 초록으로 보여 줬다.
    // 속성 0x040C, 간격 2268, 너비·간격 5개, 둘째 속성 0, 종류 2, 굵기 3, 색 0x008000.
    expect(coldHex(serializeHwp(doc))).toBe('0c04dc0822228908ab2a440466260000020300800000')
  })

  it('놓일 수 없는 값은 쓰지 않는다', () => {
    const doc = read('widths-3')
    const def = doc.sections[0]!.columnDef!
    def.columns = def.columns!.slice(0, 2)
    expect(() => serializeHwp(doc)).toThrow(/단 개수\(3\)만큼/)
    def.columns = [{ width: 1, gap: 1 }, { width: 1, gap: 1 }, { width: 1, gap: 5 }]
    expect(() => serializeHwp(doc)).toThrow(/마지막 단의 간격/)
    def.count = 0
    expect(() => serializeHwp(doc)).toThrow(/단 개수는 1~255/)
  })
})
