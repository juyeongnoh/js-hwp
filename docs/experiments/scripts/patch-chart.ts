// 차트 OLE 개체의 BinData(UINT32 길이 + Compound File) 안 스트림을 고쳐 새 파일로 저장한다.
// 한글이 어느 스트림(OOXMLChartContents, Contents, OlePres000)으로 그리고 편집하는지 볼 때 쓴다.
// 사용: npx tsx docs/experiments/scripts/patch-chart.ts <기반.hwp> <출력.hwp> <패치>...
//   ooxml:<찾을 글자>=<바꿀 글자>   OOXMLChartContents의 첫 일치를 바꾼다
//   contents:<16진 찾기>=<16진 바꾸기>  Contents의 첫 일치를 바꾼다
//   drop:<스트림 이름>              스트림을 지운다
// 스트림 이름 앞의 OLE 제어 문자(미리보기 OlePres000 앞의 0x02)는 빼고 비교한다.
import { readFileSync, writeFileSync } from 'node:fs'
import CFB from 'cfb'
import { parseHwp, serializeHwp } from '../../../packages/hwp/src/index.ts'

const [input, output, ...patches] = process.argv.slice(2) as [string, string, ...string[]]
const doc = parseHwp(new Uint8Array(readFileSync(input)))
const item = doc.binData.find((b) => b.extension === 'OLE')
if (!item?.data) throw new Error('OLE BinData 없음')
const inner = CFB.read(Buffer.from(item.data.subarray(4)), { type: 'buffer' })
const entry = (name: string) => {
  const e = inner.FileIndex.find((f) => f.name.replace(/^[\x01-\x05]/, '') === name)
  if (!e) throw new Error(`${name} 없음`)
  return e
}
const replace = (e: CFB.CFB$Entry, from: Buffer, to: Buffer) => {
  const buf = Buffer.from(e.content as Uint8Array)
  const at = buf.indexOf(from)
  if (at < 0) throw new Error(`${e.name}에 ${from.toString('hex')} 없음`)
  const next = Buffer.concat([buf.subarray(0, at), to, buf.subarray(at + from.length)])
  e.content = next as any
  e.size = next.length
  console.log(`${e.name} @${at}: ${from.length}B → ${to.length}B`)
}
for (const p of patches) {
  const [kind, rest] = [p.slice(0, p.indexOf(':')), p.slice(p.indexOf(':') + 1)]
  if (kind === 'drop') {
    const i = inner.FileIndex.findIndex((f) => f.name.replace(/^[\x01-\x05]/, '') === rest)
    if (i < 0) throw new Error(`${rest} 없음`)
    CFB.utils.cfb_del(inner, inner.FullPaths[i]!)
    console.log(`drop ${rest}`)
    continue
  }
  const [a, b] = rest.split('=') as [string, string]
  if (kind === 'ooxml') replace(entry('OOXMLChartContents'), Buffer.from(a, 'utf8'), Buffer.from(b, 'utf8'))
  else if (kind === 'contents') replace(entry('Contents'), Buffer.from(a, 'hex'), Buffer.from(b, 'hex'))
  else throw new Error(`패치를 알 수 없음: ${p}`)
}
const cfb = new Uint8Array(CFB.write(inner, { type: 'buffer' }) as Uint8Array)
const data = new Uint8Array(4 + cfb.length)
new DataView(data.buffer).setUint32(0, cfb.length, true)
data.set(cfb, 4)
item.data = data
writeFileSync(output, serializeHwp(doc))
