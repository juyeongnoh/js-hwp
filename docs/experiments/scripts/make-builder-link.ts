// 이 저장소의 빌더로 하이퍼링크 하나가 든 문서를 만들어 저장한다. 한글이 빌더가 쓴 필드를 어떻게 다시 저장하는지 볼 때 쓴다.
// 사용: npx tsx docs/experiments/scripts/make-builder-link.ts <출력.hwp>
import { writeFileSync } from 'node:fs'
import { DocumentBuilder } from '../../../packages/core/src/index.ts'
import { serializeHwp } from '../../../packages/hwp/src/document.ts'

writeFileSync(
  process.argv[2]!,
  serializeHwp(new DocumentBuilder().paragraph((p) => p.text('A ').link('링크', 'https://example.com;1;0;0;').text(' B')).build()),
)
