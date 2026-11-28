import type { Editor } from '@tiptap/core';
import { NodeSelection } from '@tiptap/pm/state';

/** The body's first node of a type, selected whole. */
export function selectNode(editor: Editor, type: string) {
  let at = -1;
  editor.state.doc.descendants((node, pos) => {
    if (at < 0 && node.type.name === type) {
      at = pos;
    }
    return at < 0;
  });
  editor.view.dispatch(
    editor.state.tr.setSelection(NodeSelection.create(editor.state.doc, at))
  );
  return editor;
}

/** The attributes of the body's first node of a type, none where it has none. */
export function nodeAttributes(editor: Editor, type: string) {
  let attributes: Record<string, unknown> | null = null;
  editor.state.doc.descendants((node) => {
    if (attributes === null && node.type.name === type) {
      attributes = node.attrs;
    }
    return attributes === null;
  });
  return attributes as Record<string, unknown> | null;
}
