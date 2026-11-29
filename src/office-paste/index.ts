import { Extension } from '@tiptap/core';
import { Plugin, PluginKey } from '@tiptap/pm/state';
import { unwrap, writtenStyle } from './dom.js';
import { fromGoogleDocs } from './google-docs.js';
import { officeSource } from './source.js';
import { fromWord } from './word.js';
import { fromWordOnline } from './word-online.js';

export { officeSource } from './source.js';
export type { OfficeSource } from './source.js';

const FROM = {
  word: fromWord,
  wordOnline: fromWordOnline,
  googleDocs: fromGoogleDocs
};

/**
 * A paste from Word, Word Online or Google Docs read as it looked there: what
 * each writes that a body would read wrong put right, in a document of its
 * own, before ProseMirror reads it. Any other paste is left to PasteCleanup.
 */
export const OfficePaste = Extension.create({
  name: 'officePaste',

  // Ahead of the paste's other readers, the image's refusal among them, so
  // that each reads what Word or Docs wrote as it was put right.
  priority: 1000,

  addProseMirrorPlugins() {
    return [
      new Plugin({
        key: new PluginKey('officePaste'),
        props: {
          transformPastedHTML(html) {
            const source = officeSource(html);
            if (!source) {
              return html;
            }

            // Read into a document of its own: in one the page's document
            // made, a pasted image would load, and run its `onerror`.
            const doc = new DOMParser().parseFromString(html, 'text/html');
            FROM[source](doc);
            dropHidden(doc);
            unlinkPlacesInDocument(doc);

            return doc.documentElement.outerHTML;
          }
        }
      })
    ];
  }
});

// Text the document hid, as Word hides a contents entry's page number.
function dropHidden(doc: Document) {
  for (const element of Array.from(doc.querySelectorAll('[style]'))) {
    const style = writtenStyle(element);
    const hide = style.get('mso-hide');

    if (style.get('display') === 'none' || (hide && hide !== 'none')) {
      element.remove();
    }
  }
}

// A link to a place only the document had — its contents, a bookmark, a note
// or comment of its own — which nothing in a body answers.
function unlinkPlacesInDocument(doc: Document) {
  for (const link of Array.from(doc.querySelectorAll('a[href^="#"]'))) {
    unwrap(link);
  }
}
