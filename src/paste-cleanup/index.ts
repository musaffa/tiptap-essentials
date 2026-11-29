import { Extension, type Editor } from '@tiptap/core';
import { Plugin, PluginKey } from '@tiptap/pm/state';
import { coloursOntoPalettes, rgbOf, type Palettes } from './colours.js';
import { emojiAsText } from './emoji.js';
import { lowerHeadings, unboldHeadings } from './headings.js';
import { linksAsWritten } from './links.js';
import { pasteWithNotes } from './notes.js';
import {
  blankLinesAsEmpty,
  dropCitations,
  dropControls,
  dropStartAlignment,
  keepDrawnMaths,
  unwrapOneCellTables
} from './web.js';

/**
 * A paste from anywhere outside the editor read as a body writes it: what a
 * page, a mail, a chat app or a spreadsheet writes that a body would read
 * wrong put right, in a document of its own, before ProseMirror reads it; a
 * paste's notes merged into the body's. A copy from an editor — this one, or
 * another on the site — is the body's own already, and is left as it is but
 * for its notes.
 */
export const PasteCleanup = Extension.create({
  name: 'pasteCleanup',

  // After OfficePaste, and ahead of the image's refusal, which then counts
  // the pictures left once emoji are text.
  priority: 999,

  addProseMirrorPlugins() {
    const { editor } = this;

    return [
      new Plugin({
        key: new PluginKey('pasteCleanup'),
        props: {
          transformPastedHTML(html) {
            if (html.includes('data-pm-slice')) {
              return html;
            }

            // Read into a document of its own: in one the page's document
            // made, a pasted image would load, and run its `onerror`.
            const doc = new DOMParser().parseFromString(html, 'text/html');
            emojiAsText(doc);
            linksAsWritten(doc);
            lowerHeadings(doc, headingLevels(editor));
            unboldHeadings(doc);
            dropStartAlignment(doc);
            dropControls(doc);
            dropCitations(doc);
            keepDrawnMaths(doc);
            unwrapOneCellTables(doc);
            blankLinesAsEmpty(doc);
            coloursOntoPalettes(doc, palettes(editor));

            return doc.documentElement.outerHTML;
          },

          handlePaste: (view, _event, slice) => pasteWithNotes(view, slice)
        }
      })
    ];
  }
});

function optionsOf(editor: Editor, name: string): Record<string, unknown> {
  return (
    editor.extensionManager.extensions.find((extension) => extension.name === name)
      ?.options ?? {}
  );
}

function headingLevels(editor: Editor) {
  return (optionsOf(editor, 'heading')['levels'] as number[] | undefined) ?? [];
}

/**
 * The palettes' colours and the sizes as the page draws them, measured on an
 * element put beside the editor's for the purpose: a body's values are the
 * page's custom properties, `var(--tiptap-text-red)`, whose colours and sizes
 * only the page's stylesheet holds, as hex, `rem` or a formula.
 */
function palettes(editor: Editor): Palettes {
  const box = editor.view.dom.parentElement ?? editor.view.dom;
  const probe = box.ownerDocument.createElement('span');
  box.append(probe);

  const drawn = (property: 'color' | 'font-size', value: string) => {
    probe.style.setProperty(property, value);
    const measured = getComputedStyle(probe).getPropertyValue(property);
    probe.style.removeProperty(property);
    return measured;
  };
  const palette = (values: unknown) =>
    new Map(
      ((values as string[] | null | undefined) ?? []).flatMap((value) => {
        const rgb = rgbOf(drawn('color', value));
        return rgb ? [[value, rgb] as const] : [];
      })
    );

  const own = parseFloat(getComputedStyle(editor.view.dom).fontSize);
  const sizes = new Map(
    (
      (optionsOf(editor, 'fontSize')['fontSizes'] as string[] | undefined) ?? []
    ).flatMap((value) => {
      const pixels = parseFloat(drawn('font-size', value));
      return Number.isFinite(pixels) && pixels !== own
        ? [[Math.round(pixels * 2) / 2, value] as const]
        : [];
    })
  );
  const text = palette(optionsOf(editor, 'color')['colors']);
  const highlight = palette(optionsOf(editor, 'highlight')['colors']);
  probe.remove();

  return { text, highlight, sizes };
}
