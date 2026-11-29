import { writtenStyle } from './dom.js';

/**
 * Word's footnotes and endnotes as the body's own notes. Word writes each
 * reference as a link to its note, `#_ftn1`, and the notes after the text,
 * under a short divider, each leading with its number linking back. Each
 * reference becomes tiptap-footnotes' and each note an item of its list at
 * the paste's end, sharing an id, which the paste merges into the body's
 * notes (PasteCleanup) and tiptap-footnotes numbers. A note whose reference
 * was not copied goes with Word's list of them.
 */
export function readWordNotes(doc: Document) {
  const notes = Array.from(doc.querySelectorAll('div[id]')).filter((div) =>
    /^(?:footnote|endnote)$/i.test(writtenStyle(div).get('mso-element') ?? '')
  );
  const list = doc.createElement('ol');
  list.className = 'footnotes';

  for (const note of notes) {
    const reference = Array.from(doc.querySelectorAll('a[href]')).find(
      (link) =>
        link.getAttribute('href') === `#_${note.id}` && !note.contains(link)
    );
    if (!reference) {
      continue;
    }

    const id = crypto.randomUUID();
    const sup = doc.createElement('sup');
    const anchor = sup.appendChild(doc.createElement('a'));
    anchor.className = 'footnote-ref';
    anchor.setAttribute('data-id', id);
    anchor.textContent = String(list.children.length + 1);

    // Word draws a reference raised by the span it sits in, which would raise
    // the note's own number twice over.
    const raised = reference.parentElement;
    if (raised && /Mso(?:Foot|End)noteReference/.test(raised.className)) {
      raised.replaceWith(sup);
    } else {
      reference.replaceWith(sup);
    }

    for (const back of Array.from(note.querySelectorAll('a[href]'))) {
      if (/^#_(?:ftn|edn)ref/.test(back.getAttribute('href') ?? '')) {
        back.remove();
      }
    }

    const item = doc.createElement('li');
    item.setAttribute('data-id', id);
    item.append(...Array.from(note.childNodes));
    list.append(item);
  }

  for (const div of Array.from(doc.querySelectorAll('div[style]'))) {
    if (
      /^(?:footnote|endnote)-list$/i.test(
        writtenStyle(div).get('mso-element') ?? ''
      )
    ) {
      div.remove();
    }
  }

  if (list.children.length > 0) {
    doc.body.append(list);
  }
}
