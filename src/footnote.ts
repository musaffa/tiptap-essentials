import { Slice, type Node } from '@tiptap/pm/model';
import { Plugin, PluginKey } from '@tiptap/pm/state';
import * as footnotes from "tiptap-footnotes";

/**
 * tiptap-footnotes' note, leaving Tab to move the focus out of the text, as
 * it does everywhere else in the editor, where tiptap-footnotes' would move
 * the cursor from the body's last block into its notes and from one note to
 * the next.
 *
 * A copy holding a note's reference carries the note's text after its own,
 * as the body's notes list, so that pasted into another editor, or another
 * tab, the note arrives with its text; tiptap-footnotes keeps a copy's notes
 * only for a paste in the editor it was copied from.
 */
export const Footnote: typeof footnotes.Footnote = footnotes.Footnote.extend({
  addKeyboardShortcuts() {
    const {
      Tab: _tab,
      "Shift-Tab": _shiftTab,
      ...keys
    } = this.parent?.() ?? {};

    return keys;
  },

  addProseMirrorPlugins() {
    return [
      ...(this.parent?.() ?? []),
      new Plugin({
        key: new PluginKey("copiedNotes"),
        props: {
          transformCopied(slice, view) {
            const { schema, doc } = view.state;
            const listType = schema.nodes["footnotes"];
            const referenceType = schema.nodes["footnoteReference"];
            const list = doc.lastChild;
            if (!listType || !referenceType || list?.type !== listType) {
              return slice;
            }

            const ids = new Set<unknown>();
            let holdsList = false;
            slice.content.descendants((node) => {
              if (node.type === listType) {
                holdsList = true;
              } else if (node.type === referenceType) {
                ids.add(node.attrs["data-id"]);
              }
              return !holdsList;
            });

            const notes: Node[] = [];
            list.forEach((note) => {
              if (ids.has(note.attrs["data-id"])) {
                notes.push(note);
              }
            });
            if (holdsList || notes.length === 0) {
              return slice;
            }

            return new Slice(
              slice.content.addToEnd(listType.create(null, notes)),
              slice.openStart,
              0
            );
          },
        },
      }),
    ];
  },
});
