import { createDocument, createParagraph, type HwpDocument, type Paragraph, type ParagraphContent } from '../src/index.js'

type Block = ParagraphContent | ((doc: HwpDocument) => ParagraphContent | Paragraph)

/** `blocks`를 문단으로 가진 새 문서. 문서가 있어야 만들 수 있는 문단과 개체는 함수로 넘긴다. */
export function docWith(...blocks: Block[]): HwpDocument {
  const doc = createDocument()
  for (const block of blocks) {
    const made = typeof block === 'function' ? block(doc) : block
    doc.sections[0]!.paragraphs.push(typeof made === 'string' || Array.isArray(made) ? createParagraph(doc, made) : made)
  }
  return doc
}
