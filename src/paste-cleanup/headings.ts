import { retag, unwrap } from '../office-paste/dom.js';

const BOLD = /^(?:bold(?:er)?|[5-9]\d{2,})$/;

/**
 * A paste's headings as a body takes them. Where the editor's heading levels
 * leave out the first — a page's title being its one — a paste holding a
 * Heading 1 has each heading moved down a level, so that its Heading 1 and
 * Heading 2 stay apart; one at the last level stays there.
 */
export function lowerHeadings(doc: Document, levels: number[]) {
  if (levels.length === 0 || levels.includes(1) || !doc.querySelector('h1')) {
    return;
  }

  const deepest = Math.max(...levels);
  for (const heading of Array.from(doc.querySelectorAll('h1, h2, h3, h4, h5'))) {
    const level = Number(heading.tagName.slice(1));
    retag(heading, `h${Math.min(level + 1, deepest)}`);
  }
}

/**
 * A heading bold throughout as a heading alone: a browser copies the weight
 * a page draws its headings in, which a body would keep as bold over the
 * whole of it. A heading bold in part keeps its bold.
 */
export function unboldHeadings(doc: Document) {
  for (const heading of Array.from(
    doc.querySelectorAll<HTMLElement>('h1, h2, h3, h4, h5, h6')
  )) {
    const texts = textsOf(heading).filter((text) => text.data.trim() !== '');
    if (texts.length === 0 || !texts.every((text) => isBold(text, heading))) {
      continue;
    }

    for (const bold of Array.from(heading.querySelectorAll('b, strong'))) {
      unwrap(bold);
    }
    for (const element of [
      heading,
      ...Array.from(heading.querySelectorAll<HTMLElement>('[style]'))
    ]) {
      element.style.removeProperty('font-weight');
    }
  }
}

function textsOf(element: Element) {
  const texts: Text[] = [];
  const walker = element.ownerDocument.createTreeWalker(element, 4 /* text */);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    texts.push(node as Text);
  }
  return texts;
}

// Whether a text is bold, by the nearest element inside its heading, the
// heading itself among them, that sets its weight.
function isBold(text: Text, heading: HTMLElement) {
  for (
    let element = text.parentElement;
    element && element !== heading.parentElement;
    element = element.parentElement
  ) {
    const weight = (element as HTMLElement).style?.fontWeight ?? '';
    if (weight) {
      return BOLD.test(weight);
    }
    if (element.tagName === 'B' || element.tagName === 'STRONG') {
      return true;
    }
  }
  return false;
}
