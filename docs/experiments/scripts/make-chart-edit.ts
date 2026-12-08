// 차트 데이터를 코덱(setChartData)으로 고쳐 쓴다. 한글이 그대로 그리는지, 다시 저장하면 무엇을 바꾸는지 볼 때 쓴다.
// 사용: npx tsx docs/experiments/scripts/make-chart-edit.ts <기반.hwp> <출력 폴더>
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { walkControls, type ChartData, type OleControl } from '../../../packages/core/src/index.ts'
import { parseHwp, readChart, serializeHwp, setChartData } from '../../../packages/hwp/src/index.ts'

const [input, outDir] = process.argv.slice(2) as [string, string]
const edits: Record<string, (d: ChartData) => ChartData> = {
  'edit-values': (d) => ({ ...d, series: d.series.map((s, i) => ({ ...s, values: s.values.map((_, j) => (i + 1) * (j + 1)) })) }),
  'edit-names': (d) => ({ categories: ['1분기', '2분기 & <상반기>', '3분기', '4분기'], series: d.series.map((s, i) => ({ ...s, name: ['매출', '비용', '이익'][i]! })) }),
  'edit-add-series': (d) => ({ ...d, series: [...d.series, { name: '계열 4', values: [1, 6, 2, 7] }, { name: '계열 5', values: [3, 3, 3, 3] }] }),
  'edit-remove-series': (d) => ({ ...d, series: d.series.slice(0, 1) }),
  'edit-add-category': (d) => ({ categories: [...d.categories, '항목 5', '항목 6'], series: d.series.map((s) => ({ ...s, values: [...s.values, 8, 1.25] })) }),
  'edit-remove-category': (d) => ({ categories: d.categories.slice(0, 2), series: d.series.map((s) => ({ ...s, values: s.values.slice(0, 2) })) }),
  'edit-empty-cell': (d) => ({ ...d, series: d.series.map((s, i) => ({ ...s, values: s.values.map((v, j) => (i === j ? null : v)) })) }),
  'edit-negative': (d) => ({ ...d, series: d.series.map((s) => ({ ...s, values: s.values.map((v) => Math.round((2 - (v ?? 0)) * 10) / 10) })) }),
}
for (const [name, edit] of Object.entries(edits)) {
  const doc = parseHwp(new Uint8Array(readFileSync(input)))
  const ole = [...walkControls(doc)].find((c): c is OleControl => c.type === 'ole')!
  const next = edit(readChart(doc, ole)!)
  setChartData(doc, ole, next)
  const out = join(outDir, `${name}.hwp`)
  writeFileSync(out, serializeHwp(doc))
  const back = parseHwp(new Uint8Array(readFileSync(out)))
  const got = readChart(back, [...walkControls(back)].find((c): c is OleControl => c.type === 'ole')!)!
  const ok = JSON.stringify({ c: got.categories, s: got.series }) === JSON.stringify({ c: next.categories, s: next.series })
  console.log(name, ok ? 'ok' : 'MISMATCH', JSON.stringify(got.series.map((s) => s.values)))
}
