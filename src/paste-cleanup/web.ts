/**
 * Chrome writes the alignment a page computes for every block into a copy,
 * `text-align: start` on nearly each one: start and left, the alignment a
 * block has anyway, are dropped, so the toolbar shows none set.
 */
export function dropStartAlignment(doc: Document) {
  for (const element of Array.from(doc.querySelectorAll<HTMLElement>('[style]'))) {
    if (/^(?:start|left)$/.test(element.style.textAlign)) {
      element.style.removeProperty('text-align');
    }
  }
}

/**
 * A page's buttons, and the labels a chat app draws over its code, copied as
 * text: "Share", "Copy", "bash". ChatGPT draws a code block's label inside
 * its `pre`, ahead of the code; Claude beside the box holding the `pre`.
 */
export function dropControls(doc: Document) {
  for (const button of Array.from(doc.querySelectorAll('button'))) {
    button.remove();
  }

  for (const pre of Array.from(doc.querySelectorAll('pre'))) {
    const code = pre.querySelector('code');
    if (code) {
      for (const element of Array.from(pre.querySelectorAll('*'))) {
        if (
          element.isConnected &&
          !element.contains(code) &&
          precedes(element, code)
        ) {
          element.remove();
        }
      }
    }

    let box: Element = pre;
    for (
      let depth = 0;
      depth < 3 && box.parentElement && box.parentElement !== doc.body;
      depth++
    ) {
      box = box.parentElement;
      for (const sibling of Array.from(box.children)) {
        if (!sibling.contains(pre) && precedes(sibling, pre) && isLabel(sibling)) {
          sibling.remove();
        }
      }
    }
  }
}

/** Wikipedia's citation markers, links to the notes of a page left behind. */
export function dropCitations(doc: Document) {
  for (const marker of Array.from(doc.querySelectorAll('sup.reference'))) {
    marker.remove();
  }
}

/**
 * KaTeX's maths drawn once: a page writes it three times, as MathML, as the
 * TeX it came from and as what is drawn, and a copy holds all three.
 */
export function keepDrawnMaths(doc: Document) {
  for (const hidden of Array.from(doc.querySelectorAll('.katex-mathml'))) {
    hidden.remove();
  }
}

/** A table of one cell — one copied from Excel — as the text it holds. */
export function unwrapOneCellTables(doc: Document) {
  for (const table of Array.from(doc.querySelectorAll('table'))) {
    const cells = table.querySelectorAll('td, th');
    const cell = cells[0];
    if (cells.length === 1 && cell) {
      table.replaceWith(...Array.from(cell.childNodes));
    }
  }
}

/**
 * A blank line from a page or a mail as one from Word: an empty paragraph,
 * which the page draws a line tall. A page writes one as a paragraph holding
 * a no-break space; Gmail and Outlook as a box holding a line break.
 */
export function blankLinesAsEmpty(doc: Document) {
  for (const paragraph of Array.from(doc.querySelectorAll('p'))) {
    if (
      paragraph.childElementCount === 0 &&
      (paragraph.textContent ?? '') !== '' &&
      (paragraph.textContent ?? '').trim() === ''
    ) {
      paragraph.textContent = '';
    }
  }

  for (const box of Array.from(doc.querySelectorAll('div'))) {
    const only = box.firstElementChild;
    if (
      box.childElementCount === 1 &&
      only?.tagName === 'BR' &&
      (box.textContent ?? '').trim() === ''
    ) {
      box.replaceWith(doc.createElement('p'));
    }
  }
}

function precedes(element: Element, other: Element) {
  return Boolean(element.compareDocumentPosition(other) & 4 /* following */);
}

function isLabel(element: Element) {
  return /^[\w+#.-]{1,20}$/.test((element.textContent ?? '').trim());
}
