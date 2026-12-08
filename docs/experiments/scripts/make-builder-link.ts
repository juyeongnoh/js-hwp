// 이 저장소의 생성 함수로 하이퍼링크 하나가 든 문서를 만들어 저장한다. 한글이 그 필드를 어떻게 다시 저장하는지 볼 때 쓴다.
// 사용: npx tsx docs/experiments/scripts/make-builder-link.ts <출력.hwp>
import { writeFileSync } from 'node:fs'
import { createDocument, createHyperlink, createParagraph } from '../../../packages/core/src/index.ts'
import { serializeHwp } from '../../../packages/hwp/src/document.ts'

const doc = createDocument()
doc.sections[0]!.paragraphs.push(createParagraph(doc, ['A ', createHyperlink('링크', 'https://example.com;1;0;0;'), ' B']))
writeFileSync(process.argv[2]!, serializeHwp(doc))
