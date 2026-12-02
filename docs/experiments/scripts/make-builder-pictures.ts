// createPicture로 그림 문서를 만든다. 한글이 여는지, 다시 저장하면 값을 바꾸는지 보려는 파일이다.
// 그림은 experiments/shape-picture/quadrants.png(120×80)다.
// 사용: npx tsx docs/experiments/scripts/make-builder-pictures.ts
import { readFileSync, writeFileSync } from 'node:fs'
import { serializeHwp } from '../../../packages/hwp/src/index.ts'
import { createDocument, createParagraph, createPicture, type PictureOptions } from '../../../packages/core/src/index.ts'

const dir = 'docs/experiments/builder-picture'
const png = new Uint8Array(readFileSync('docs/experiments/shape-picture/quadrants.png'))

const files: [string, string, PictureOptions][] = [
  ['inline.hwp', '인라인 그림', {}],
  ['floating.hwp', '떠 있는 그림', { inline: false }],
  ['caption.hwp', '캡션 있는 그림', { caption: '그림 1. 네 색' }],
  ['resized.hwp', '크기를 바꾼 그림', { width: '60mm', alt: '네 색 사각형' }],
]
for (const [name, title, options] of files) {
  const doc = createDocument()
  doc.sections[0]!.paragraphs.push(createParagraph(doc, title), createParagraph(doc, [createPicture(doc, png, options)]))
  writeFileSync(`${dir}/${name}`, serializeHwp(doc))
  console.log(name)
}
