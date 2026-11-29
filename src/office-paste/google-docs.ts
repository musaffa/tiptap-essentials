/**
 * What Google Docs' HTML holds that a body would read wrong. Docs parts its
 * paragraphs by blank lines alone unless told otherwise, and writes each
 * blank line as a line break between two blocks: the first of a run is the
 * gap the page draws between paragraphs anyway, and each further one an
 * empty paragraph, a line of space as it was in Docs.
 */
export function fromGoogleDocs(doc: Document) {
  const wrapper = doc.querySelector('b[id^="docs-internal-guid-"]');

  for (const parent of [doc.body, wrapper]) {
    let run: Element[] = [];
    const close = () => {
      for (const [index, lineBreak] of run.entries()) {
        if (index === 0) {
          lineBreak.remove();
        } else {
          lineBreak.replaceWith(doc.createElement('p'));
        }
      }
      run = [];
    };

    for (const child of Array.from(parent?.children ?? [])) {
      if (child.tagName === 'BR') {
        run.push(child);
      } else {
        close();
      }
    }
    close();
  }

  // Docs writes a page break as a divider it hides.
  for (const divider of Array.from(doc.querySelectorAll('hr[style]'))) {
    if (/page-break/i.test(divider.getAttribute('style') ?? '')) {
      divider.remove();
    }
  }
}
