import {
  isBlank,
  removeConditional,
  styledWith,
  unwrap,
  writtenStyle
} from './dom.js';
import { convertBijoyText } from './bijoy.js';
import { readWordLists } from './word-lists.js';
import { readWordNotes } from './word-notes.js';

/**
 * What Word's HTML holds that a body would read wrong, put right in the
 * document a paste was read into.
 */
export function fromWord(doc: Document) {
  // First, while each text still stands in the element that names its font.
  convertBijoyText(doc);
  readWordNotes(doc);
  dropComments(doc);
  dropTrackedChanges(doc);
  dropPageBreaks(doc);
  // Word writes a line break closing a paragraph twice, the second for a
  // reader that would otherwise draw no line after it.
  removeConditional(doc, '[if !supportLineBreakNewLine]');
  readWordLists(doc);

  // A tab, and a run of spaces Word keeps apart, each one space.
  for (const run of [
    ...styledWith(doc, 'mso-tab-count'),
    ...styledWith(doc, 'mso-spacerun')
  ]) {
    run.replaceWith(doc.createTextNode(' '));
  }

  // Word closes every paragraph with a no-break space in an `o:p`, which
  // left a space at its end, and a blank line a paragraph holding one.
  for (const closing of Array.from(doc.getElementsByTagName('o:p'))) {
    closing.remove();
  }
}

function dropComments(doc: Document) {
  for (const element of [
    ...Array.from(doc.querySelectorAll('a.msocomanchor, hr.msocomoff')),
    ...styledWith(doc, 'mso-element').filter((div) =>
      /^comment-list$/i.test(writtenStyle(div).get('mso-element') ?? '')
    ),
    ...styledWith(doc, 'mso-special-character').filter((span) =>
      /^comment$/i.test(writtenStyle(span).get('mso-special-character') ?? '')
    )
  ]) {
    element.remove();
  }

  for (const commented of [
    ...Array.from(doc.querySelectorAll('span.MsoCommentReference')),
    ...styledWith(doc, 'mso-comment-reference')
  ]) {
    if (commented.isConnected) {
      unwrap(commented);
    }
  }
}

// What tracked changes deleted goes, and what they inserted stays as text.
function dropTrackedChanges(doc: Document) {
  for (const deleted of Array.from(doc.querySelectorAll('del'))) {
    deleted.remove();
  }
  for (const inserted of Array.from(doc.querySelectorAll('ins'))) {
    unwrap(inserted);
  }
}

// A page or section break goes, with a paragraph it alone stood in.
function dropPageBreaks(doc: Document) {
  for (const pageBreak of Array.from(doc.querySelectorAll('br[style]'))) {
    if (!/page-break-(?:before|after)|section-break/i.test(pageBreak.getAttribute('style') ?? '')) {
      continue;
    }

    const paragraph = pageBreak.closest('p');
    pageBreak.remove();
    if (paragraph && isBlank(paragraph) && !paragraph.querySelector('br')) {
      paragraph.remove();
    }
  }
}
