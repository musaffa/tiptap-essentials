/**
 * A pasted link as a body writes one. A browser copies a link's underline
 * with it — Word, LibreOffice and a page's stylesheet as a rule for every
 * link, Google Docs and Chrome as each link's own style — which a body would
 * keep as an underline over the link's text, staying once the link is gone.
 * And another site's link keeps neither its new tab, against the body's
 * rule that a link opens where its author asks, nor its `rel` or classes:
 * only the editor's own classes, a card's and a note's, are read.
 */
export function linksAsWritten(doc: Document) {
  for (const style of Array.from(doc.querySelectorAll('style'))) {
    style.textContent = withoutLinkUnderlines(style.textContent ?? '');
  }

  for (const link of Array.from(doc.querySelectorAll('a'))) {
    for (const element of [
      link as HTMLElement,
      ...Array.from(link.querySelectorAll<HTMLElement>('[style]'))
    ]) {
      const { style } = element;
      if (/underline/.test(`${style.textDecoration} ${style.textDecorationLine}`)) {
        style.removeProperty('text-decoration');
        style.removeProperty('text-decoration-line');
      }
    }
    for (const underline of Array.from(link.querySelectorAll('u'))) {
      underline.replaceWith(...Array.from(underline.childNodes));
    }

    link.removeAttribute('target');
    link.removeAttribute('rel');
    const kept = Array.from(link.classList).filter(
      (name) => name.startsWith('tiptap-') || name === 'footnote-ref'
    );
    if (kept.length > 0) {
      link.setAttribute('class', kept.join(' '));
    } else {
      link.removeAttribute('class');
    }
  }
}

// A stylesheet with the underline taken out of its rules for links.
function withoutLinkUnderlines(css: string) {
  return css.replace(/([^{}]+)\{([^{}]*)\}/g, (rule, selectors: string, body: string) =>
    /(?:^|[\s,>+~])a(?::|\b|$)|MsoHyperlink/i.test(selectors)
      ? `${selectors}{${body
          .replace(/text-decoration(?:-line)?\s*:\s*underline[^;]*;?/gi, '')
          .replace(/text-underline\s*:[^;]*;?/gi, '')}}`
      : rule
  );
}
