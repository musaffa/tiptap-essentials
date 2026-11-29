/**
 * An element's `style` as written, its properties lowercased. Read from the
 * attribute rather than the element's `style`, which drops what a browser
 * does not know, Office's own `mso-` properties among it.
 */
export function writtenStyle(element: Element): Map<string, string> {
  const style = new Map<string, string>();

  for (const declaration of (element.getAttribute('style') ?? '').split(';')) {
    const colon = declaration.indexOf(':');
    if (colon > 0) {
      style.set(
        declaration.slice(0, colon).trim().toLowerCase(),
        declaration.slice(colon + 1).trim()
      );
    }
  }

  return style;
}

/**
 * Takes a property out of an element's `style` as written, leaving Office's
 * own, which the element's `style` would drop, as they are.
 */
export function removeWrittenProperty(element: Element, property: string) {
  const kept = (element.getAttribute('style') ?? '')
    .split(';')
    .filter((declaration) => {
      const name = declaration.slice(0, declaration.indexOf(':')).trim();
      return declaration.trim() !== '' && name.toLowerCase() !== property;
    });

  if (kept.length > 0) {
    element.setAttribute('style', kept.join(';'));
  } else {
    element.removeAttribute('style');
  }
}

/** The elements under `root` whose written style holds `property`. */
export function styledWith(root: ParentNode, property: string): Element[] {
  return Array.from(root.querySelectorAll('[style]')).filter((element) =>
    writtenStyle(element).has(property)
  );
}

/** Puts an element's children in its place. */
export function unwrap(element: Element) {
  element.replaceWith(...Array.from(element.childNodes));
}

/** The element as one of another tag, its attributes and children kept. */
export function retag(element: Element, tag: string) {
  const retagged = element.ownerDocument.createElement(tag);

  for (const { name, value } of Array.from(element.attributes)) {
    retagged.setAttribute(name, value);
  }
  retagged.append(...Array.from(element.childNodes));
  element.replaceWith(retagged);

  return retagged;
}

/**
 * Takes out what stands between one of Office's conditional comments and the
 * `[endif]` closing it, with both: `[if !supportLists]` holds a list item's
 * bullet, drawn by Word for a reader that cannot draw lists.
 */
export function removeConditional(root: Node, condition: string) {
  const document = root.ownerDocument ?? (root as Document);
  const walker = document.createTreeWalker(root, 128 /* comments */);
  const opening: Comment[] = [];

  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if ((node as Comment).data.trim() === condition) {
      opening.push(node as Comment);
    }
  }

  for (const comment of opening) {
    let node: ChildNode | null = comment;

    while (node) {
      const next: ChildNode | null = node.nextSibling;
      const closes =
        node !== comment &&
        node.nodeType === 8 &&
        (node as Comment).data.trim() === '[endif]';

      node.remove();
      if (closes) {
        break;
      }
      node = next;
    }
  }
}

/** Whether an element holds no text and nothing drawn but space. */
export function isBlank(element: Element) {
  return (
    (element.textContent ?? '').trim() === '' &&
    !element.querySelector('img, picture, iframe, video, hr, table')
  );
}

/**
 * The element following this one, past whitespace and comments; none where
 * text stands between them.
 */
export function nextElement(element: Element): Element | null {
  let node = element.nextSibling;

  while (node) {
    if (node.nodeType === 1) {
      return node as Element;
    }
    if (node.nodeType === 3 && (node.textContent ?? '').trim() !== '') {
      return null;
    }
    node = node.nextSibling;
  }

  return null;
}
