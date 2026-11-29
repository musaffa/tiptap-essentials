import { Fragment, Slice, type Node } from '@tiptap/pm/model';
import type { EditorView } from '@tiptap/pm/view';

/**
 * A paste's notes merged into the body's own. A paste holding notes —
 * Word's, as OfficePaste reads them, a copied body's, Markdown's — carries
 * them as a list after its text, which a body holds only at its end, so a
 * paste inside a paragraph would put nothing in: the list is taken off, the
 * rest put in, and its notes added to the body's list, which tiptap-footnotes
 * numbers by where their references stand. A note the body holds already,
 * copied from it with its reference, is left to tiptap-footnotes, which gives
 * the copy a note of its own.
 */
export function pasteWithNotes(view: EditorView, slice: Slice) {
  const { schema, doc } = view.state;
  const listType = schema.nodes['footnotes'];
  if (!listType) {
    return false;
  }

  const blocks: Node[] = [];
  const notes: Node[] = [];
  slice.content.forEach((node) => {
    if (node.type === listType) {
      node.forEach((note) => notes.push(note));
    } else {
      blocks.push(node);
    }
  });
  if (notes.length === 0) {
    return false;
  }

  const held = new Set<unknown>();
  if (doc.lastChild?.type === listType) {
    doc.lastChild.forEach((note) => held.add(note.attrs['data-id']));
  }

  const content = Fragment.fromArray(blocks);
  const open = Slice.maxOpen(content);
  const tr = view.state.tr.replaceSelection(
    new Slice(content, Math.min(slice.openStart, open.openStart), open.openEnd)
  );

  const added = notes.filter((note) => !held.has(note.attrs['data-id']));
  if (added.length > 0) {
    const last = tr.doc.lastChild;
    if (last?.type === listType) {
      tr.insert(tr.doc.content.size - 1, added);
    } else {
      tr.insert(tr.doc.content.size, listType.create(null, added));
    }
  }

  view.dispatch(
    tr.scrollIntoView().setMeta('paste', true).setMeta('uiEvent', 'paste')
  );
  return true;
}
