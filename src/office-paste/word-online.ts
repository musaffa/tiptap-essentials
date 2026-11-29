import { nextElement, unwrap } from './dom.js';

/**
 * What Word Online's HTML holds that a body would read wrong. It closes each
 * paragraph with a no-break space of its own, and writes each list item as a
 * list of its own, in a box, numbered on from the one before: neighbouring
 * lists of one list are joined, an item of a deeper level going in a list
 * inside the item before it.
 */
export function fromWordOnline(doc: Document) {
  for (const closing of Array.from(doc.querySelectorAll('span.EOP'))) {
    closing.remove();
  }
  for (const box of Array.from(
    doc.querySelectorAll('div.ListContainerWrapper')
  )) {
    unwrap(box);
  }

  for (const list of Array.from(doc.querySelectorAll('ol, ul'))) {
    if (!list.isConnected) {
      continue;
    }

    let next = nextElement(list);
    while (
      next &&
      next.tagName === list.tagName &&
      listOf(next) === listOf(list)
    ) {
      for (const item of Array.from(next.children)) {
        place(list, item);
      }
      const after = nextElement(next);
      next.remove();
      next = after;
    }
  }
}

function listOf(list: Element) {
  return list.querySelector(':scope > li')?.getAttribute('data-listid') ?? null;
}

function levelOf(item: Element | null) {
  return Number(item?.getAttribute('data-aria-level')) || 1;
}

function place(top: Element, item: Element) {
  let list = top;

  for (
    let level = levelOf(top.firstElementChild);
    level < levelOf(item);
    level++
  ) {
    const holder = list.lastElementChild;
    if (!holder) {
      break;
    }

    list =
      Array.from(holder.children)
        .reverse()
        .find((child) => child.tagName === 'OL' || child.tagName === 'UL') ??
      holder.appendChild(top.ownerDocument.createElement(top.tagName));
  }

  list.append(item);
}
