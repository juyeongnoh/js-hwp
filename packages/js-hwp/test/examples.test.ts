import { describe, expect, it } from 'vitest'
import {
  createDocument,
  createHeaderFooter,
  createHyperlink,
  createParagraph,
  createTable,
  documentText,
  open,
  save,
  tableToArray,
  tables,
} from '../src/index.js'

// README와 예제는 사람들이 복사해가는 문서이므로, 거기서 하는 API 호출이 계속 동작해야
// 한다. 이 테스트가 파일 입출력 없이 같은 호출을 돌린다.
describe('예제의 API 호출', () => {
  it('새 문서를 만든다', () => {
    const doc = createDocument({ meta: { title: 't', author: 'a', keywords: ['k'] } })
    const table = createTable(doc, [['h1', 'h2'], ['a', 'b']], { header: true, caption: '표 1' })
    doc.sections[0]!.paragraphs.push(
      createParagraph(doc, [createHeaderFooter(doc, 'header', [{ text: 'h', style: { size: 9, color: '#808080' } }])]),
      createParagraph(doc, '1. 개요', { styleName: '개요 1', textStyle: { bold: true, size: 16 } }),
      createParagraph(doc, '본문', { paragraphStyle: { spaceAfter: 6 } }),
      createParagraph(doc, [
        'a ',
        { text: 'b', style: { bold: true } },
        { type: 'footnote', paragraphs: [createParagraph(doc, 'note')] },
      ]),
      createParagraph(doc, [table]),
      createParagraph(doc, ['see ', createHyperlink('portal', 'https://example.com')], { pageBreak: true }),
    )

    const back = open(save(doc))
    expect(documentText(back)).toContain('본문')
    expect(documentText(back)).toContain('see portal')
    expect(tables(back).map(tableToArray)).toEqual([[['h1', 'h2'], ['a', 'b']]])
  })
})
