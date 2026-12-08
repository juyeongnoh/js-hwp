// OLE 개체를 모델에서 고쳐 쓴다. 한글이 여는지, 다시 저장하면 무엇을 바꾸는지 볼 때 쓴다.
// 사용: npx tsx docs/experiments/scripts/make-ole-edit.ts <기반.hwp> <출력.hwp> <border|icon>...
//   border  테두리를 파랑, 1mm(283), 실선(1)으로
//   icon    표시 방식을 아이콘(4)으로
import { readFileSync, writeFileSync } from 'node:fs'
import { walkControls, OleDrawAspect, rgb } from '../../../packages/core/src/index.ts'
import { parseHwp, serializeHwp } from '../../../packages/hwp/src/index.ts'

const [input, output, ...edits] = process.argv.slice(2) as [string, string, ...string[]]
const doc = parseHwp(new Uint8Array(readFileSync(input)))
const ole = [...walkControls(doc)].find((c) => c.type === 'ole')
if (!ole || ole.type !== 'ole') throw new Error('OLE 개체 없음')
for (const edit of edits) {
  if (edit === 'border') ole.border = { ...ole.border, color: rgb(0, 0, 255), width: 283, style: 1 }
  else if (edit === 'icon') ole.drawAspect = OleDrawAspect.Icon
  else throw new Error(`편집을 알 수 없음: ${edit}`)
}
writeFileSync(output, serializeHwp(doc))
const back = [...walkControls(parseHwp(new Uint8Array(readFileSync(output))))].find((c) => c.type === 'ole')!
console.log(JSON.stringify(back.type === 'ole' && { border: back.border, drawAspect: back.drawAspect }))
