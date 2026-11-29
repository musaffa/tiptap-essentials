import { Document as TiptapDocument } from '@tiptap/extension-document';

export interface DocumentOptions {
  /** Whether it holds the `topLevel` nodes besides its blocks. */
  topLevel: boolean;
  /** Whether it ends with tiptap-footnotes' list of notes. */
  footnotes: boolean;
}

/**
 * Tiptap's document, holding the `topLevel` nodes besides its blocks: those
 * that stand at its own level and nowhere else, as a figure does, which in a
 * table's cell, a list item or a quote would float inside it. Its notes, where
 * it takes them, come after everything else.
 */
export const Document = TiptapDocument.extend<DocumentOptions>({
  addOptions() {
    return { topLevel: true, footnotes: false };
  },

  content() {
    const body = this.options.topLevel ? '(block | topLevel)+' : 'block+';

    return this.options.footnotes ? `${body} footnotes?` : body;
  }
});
