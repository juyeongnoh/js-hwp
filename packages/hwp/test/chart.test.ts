import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { type ChartData, type HwpDocument, type OleControl, walkControls } from '@js-hwp/core'
import { describe, expect, it } from 'vitest'
import { isChart, readChart, readChartXml, readOleStorage, setChartData, setChartDataXml } from '../src/chart.js'
import { parseHwp, serializeHwp } from '../src/document.js'
import { parseXml, serializeXml } from '../src/xml.js'

// 명세 4.3.9.6 차트 개체(E67, `experiments/shape-chart`). base-chart.hwp는 한글 2024 입력 › 차트 › 세로 막대형이다.
// edit-*.hwp는 이 코덱으로 데이터를 고친 파일이고, resaved/에 한글이 다시 저장한 결과가 있다.
const dir = join(__dirname, '../../../docs/experiments/shape-chart')
const load = (name: string): HwpDocument => parseHwp(new Uint8Array(readFileSync(join(dir, `${name}.hwp`))))
const oleOf = (doc: HwpDocument): OleControl => [...walkControls(doc)].find((c): c is OleControl => c.type === 'ole')!
const ooxmlOf = (doc: HwpDocument): string => {
  const { cfb } = readOleStorage(doc.binData[oleOf(doc).binDataId]!.data!)
  const e = cfb.FileIndex.find((x) => x.name === 'OOXMLChartContents')!
  return Buffer.from(Uint8Array.from(e.content as ArrayLike<number>)).toString('utf8')
}

const BASE: ChartData = {
  categories: ['항목 1', '항목 2', '항목 3', '항목 4'],
  series: [
    { name: '계열 1', values: [4.3, 2.5, 3.5, 4.5] },
    { name: '계열 2', values: [2.4, 4.4, 1.8, 2.8] },
    { name: '계열 3', values: [2, 2, 3, 5] },
  ],
}

describe('차트 읽기', () => {
  it('한글이 넣은 차트의 데이터, 종류, 제목', () => {
    const doc = load('base-chart')
    expect(isChart(doc, oleOf(doc))).toBe(true)
    const chart = readChart(doc, oleOf(doc))!
    expect(chart.kinds).toEqual(['barChart'])
    expect({ categories: chart.categories, series: chart.series }).toEqual(BASE)
    // 제목 요소에 글자가 없다. 한글은 "차트 제목"을 그린다.
    expect(chart.title).toBeUndefined()
  })

  it('한셀 OLE 개체는 차트가 아니다', () => {
    const doc = parseHwp(new Uint8Array(readFileSync(join(dir, '../shape-ole/hancell.hwp'))))
    expect(isChart(doc, oleOf(doc))).toBe(false)
    expect(readChart(doc, oleOf(doc))).toBeUndefined()
  })

  it('빈 칸과 제목 글자', () => {
    const xml = ooxmlOf(load('edit-empty-cell'))
    expect(readChartXml(xml).series.map((s) => s.values)).toEqual([
      [null, 2.5, 3.5, 4.5],
      [2.4, null, 1.8, 2.8],
      [2, 2, null, 5],
    ])
    const titled = xml.replace(
      '<c:title><c:layout/>',
      '<c:title><c:tx><c:rich><a:bodyPr/><a:p><a:r><a:t>매출 &amp; 비용</a:t></a:r></a:p></c:rich></c:tx><c:layout/>',
    )
    expect(readChartXml(titled).title).toBe('매출 & 비용')
  })
})

describe('원본 보존', () => {
  it('XML 트리는 원문을 그대로 되돌린다', () => {
    const xml = ooxmlOf(load('base-chart'))
    expect(serializeXml(parseXml(xml))).toBe(xml)
  })

  it('고치지 않은 차트는 BinData 바이트가 그대로다', () => {
    const doc = load('base-chart')
    const before = doc.binData[0]!.data!
    const back = parseHwp(serializeHwp(doc))
    expect(Buffer.compare(Buffer.from(back.binData[0]!.data!), Buffer.from(before))).toBe(0)
  })

  it('같은 데이터를 설정하면 BinData를 다시 쓰지 않는다', () => {
    const doc = load('base-chart')
    const before = doc.binData[0]!.data
    setChartData(doc, oleOf(doc), BASE)
    expect(doc.binData[0]!.data).toBe(before)
  })

  it('고친 계열 밖의 XML은 원문 그대로다', () => {
    const xml = ooxmlOf(load('base-chart'))
    const out = setChartDataXml(xml, { ...BASE, series: [{ ...BASE.series[0]!, values: [9, 2.5, 3.5, 4.5] }, ...BASE.series.slice(1)] })
    expect(out).toBe(xml.replace('<c:v>4.3</c:v>', '<c:v>9</c:v>'))
  })
})

describe('차트 데이터 고치기', () => {
  // make-chart-edit.ts가 만든 파일. 한글이 그대로 그렸고, 다시 저장해도 OOXMLChartContents를 바꾸지 않았다.
  const edits: Record<string, ChartData> = {
    'edit-values': { ...BASE, series: BASE.series.map((s, i) => ({ ...s, values: [1, 2, 3, 4].map((j) => (i + 1) * j) })) },
    'edit-names': {
      categories: ['1분기', '2분기 & <상반기>', '3분기', '4분기'],
      series: BASE.series.map((s, i) => ({ ...s, name: ['매출', '비용', '이익'][i]! })),
    },
    'edit-add-series': {
      ...BASE,
      series: [...BASE.series, { name: '계열 4', values: [1, 6, 2, 7] }, { name: '계열 5', values: [3, 3, 3, 3] }],
    },
    'edit-remove-series': { ...BASE, series: BASE.series.slice(0, 1) },
    'edit-add-category': {
      categories: [...BASE.categories, '항목 5', '항목 6'],
      series: BASE.series.map((s) => ({ ...s, values: [...s.values, 8, 1.25] })),
    },
    'edit-remove-category': {
      categories: BASE.categories.slice(0, 2),
      series: BASE.series.map((s) => ({ ...s, values: s.values.slice(0, 2) })),
    },
  }

  for (const [name, data] of Object.entries(edits)) {
    it(`${name}: 코덱 결과가 표본, 한글이 다시 저장한 OOXML과 같다`, () => {
      const doc = load('base-chart')
      setChartData(doc, oleOf(doc), data)
      const back = parseHwp(serializeHwp(doc))
      expect(readChart(back, oleOf(back))).toMatchObject(data)
      expect(ooxmlOf(back)).toBe(ooxmlOf(load(name)))
      expect(ooxmlOf(back)).toBe(ooxmlOf(load(`resaved/resaved-${name}`)))
    })
  }

  it('계열을 늘리면 idx·order를 이어 매기고 참조 범위를 열로 늘린다', () => {
    const xml = setChartDataXml(ooxmlOf(load('base-chart')), edits['edit-add-series']!)
    expect(xml).toContain('<c:idx val="4"/><c:order val="4"/><c:tx><c:strRef><c:f>Sheet1!$F$1</c:f>')
    expect(xml).toContain('<c:f>Sheet1!$F$2:$F$5</c:f>')
  })

  it('항목을 늘리면 모든 계열의 항목·값 범위와 개수를 바꾼다', () => {
    const xml = setChartDataXml(ooxmlOf(load('base-chart')), edits['edit-add-category']!)
    expect(xml.match(/Sheet1!\$A\$2:\$A\$7/g)).toHaveLength(3)
    expect(xml.match(/<c:ptCount val="6"\/>/g)).toHaveLength(6)
  })

  it('한글 데이터 편집 창이 만들 수 없는 값은 받지 않는다', () => {
    const doc = load('base-chart')
    const ole = oleOf(doc)
    expect(() => setChartData(doc, ole, { categories: [], series: [{ name: 'a', values: [] }] })).toThrow(RangeError)
    expect(() => setChartData(doc, ole, { categories: ['a'], series: [] })).toThrow(RangeError)
    expect(() => setChartData(doc, ole, { categories: ['a'], series: [{ name: 'a', values: [1, 2] }] })).toThrow(RangeError)
    expect(() => setChartData(doc, ole, { categories: ['a'], series: [{ name: 'a', values: [Number.NaN] }] })).toThrow(RangeError)
    expect(() => setChartData(doc, ole, { categories: ['a'], series: [{ name: 'a', values: [Infinity] }] })).toThrow(RangeError)
  })

  it('차트가 아닌 OLE 개체는 고치지 않는다', () => {
    const doc = parseHwp(new Uint8Array(readFileSync(join(dir, '../shape-ole/hancell.hwp'))))
    expect(() => setChartData(doc, oleOf(doc), BASE)).toThrow()
  })
})
