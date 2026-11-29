import * as footnotes from "tiptap-footnotes";

/**
 * tiptap-footnotes' note, leaving Tab to move the focus out of the text, as
 * it does everywhere else in the editor, where tiptap-footnotes' would move
 * the cursor from the body's last block into its notes and from one note to
 * the next.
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
});
