import { nextElement, removeConditional, writtenStyle } from './dom.js';

interface ListItem {
  paragraph: Element;
  list: string;
  level: number;
  marker: string;
}

/**
 * Word's lists as lists. Word writes each item as a paragraph naming, in its
 * style, the list it belongs to and its level — `mso-list: l0 level2 lfo1` —
 * and leading with its bullet or number as text, `·` or `2.`, between
 * comments a reader that draws lists is told to skip. Paragraphs following
 * one another become one list, a deeper level a list inside the item before
 * it; the first item's number gives an ordered list its kind and start.
 *
 * A heading Word numbers is written the same way, and keeps its number, one
 * space after it rather than the run of spaces Word draws it with.
 */
export function readWordLists(doc: Document) {
  for (const heading of Array.from(
    doc.querySelectorAll('h1, h2, h3, h4, h5, h6')
  )) {
    if (listStyle(heading)) {
      const marker = takeMarker(heading);
      if (marker) {
        heading.prepend(doc.createTextNode(`${marker} `));
      }
    }
  }

  for (const run of itemRuns(doc)) {
    let lists: Element[] = [];
    let current: string | null = null;

    for (const { paragraph, list: name, level, marker } of run) {
      if (level === 1 && name !== current) {
        lists = [];
        current = name;
      }
      lists = lists.slice(0, level);

      while (lists.length < level) {
        const list = listFor(doc, marker);
        const parent = lists.at(-1);

        if (parent) {
          (parent.lastElementChild ?? parent.appendChild(doc.createElement('li'))).append(list);
        } else {
          paragraph.before(list);
        }
        lists.push(list);
      }

      const item = doc.createElement('li');
      item.append(...Array.from(paragraph.childNodes));
      lists.at(-1)?.append(item);
      paragraph.remove();
    }
  }
}

// The list paragraphs, in runs of those standing one after another, each
// with its marker taken out of it.
function itemRuns(doc: Document): ListItem[][] {
  const paragraphs = Array.from(doc.querySelectorAll('p')).filter(listStyle);
  const runs: ListItem[][] = [];
  let previous: Element | null = null;

  for (const paragraph of paragraphs) {
    const [list, level] = listStyle(paragraph) ?? ['', 1];
    const item = { paragraph, list, level, marker: '' };

    if (previous && nextElement(previous) === paragraph) {
      runs.at(-1)?.push(item);
    } else {
      runs.push([item]);
    }
    previous = paragraph;
  }

  for (const item of runs.flat()) {
    item.marker = takeMarker(item.paragraph);
  }

  return runs;
}

// The list a paragraph is an item of, by its list and the override Word
// numbers that run of it by, and its level; none for a paragraph of no list.
function listStyle(element: Element): [string, number] | null {
  const list = writtenStyle(element).get('mso-list');
  if (!list || /^ignore$/i.test(list)) {
    return null;
  }

  const id = /\bl\d+\b/.exec(list)?.[0] ?? '';
  const override = /\blfo\d+\b/.exec(list)?.[0] ?? '';
  const level = Number(/\blevel(\d+)\b/.exec(list)?.[1] ?? 1);

  return [`${id} ${override}`, Math.max(level, 1)];
}

// Takes an item's bullet or number out of it, and gives it.
function takeMarker(element: Element) {
  const ignored = Array.from(element.querySelectorAll('[style]')).find(
    (span) => /^ignore$/i.test(writtenStyle(span).get('mso-list') ?? '')
  );
  const marker = (ignored?.textContent ?? '').replace(/\s+/g, ' ').trim();

  removeConditional(element, '[if !supportLists]');

  if (ignored?.isConnected) {
    let outermost: Element = ignored;
    while (outermost.parentElement && outermost.parentElement !== element) {
      outermost = outermost.parentElement;
    }
    outermost.remove();
  }

  return marker.split(' ')[0] ?? '';
}

function listFor(doc: Document, marker: string) {
  const ordered = /^\(?([0-9]+|[a-z]+|[A-Z]+)[.)]$/.exec(marker)?.[1];
  const numbering = ordered ? numberingOf(ordered) : null;

  if (!numbering) {
    return doc.createElement('ul');
  }

  const list = doc.createElement('ol');
  if (numbering.type !== '1') {
    list.setAttribute('type', numbering.type);
  }
  if (numbering.start > 1) {
    list.setAttribute('start', String(numbering.start));
  }
  return list;
}

// A Roman numeral is read as one where it is more than a letter, or is i:
// "c." starts a list lettered from c far more often than one from 100.
function numberingOf(value: string): { type: string; start: number } | null {
  if (/^\d+$/.test(value)) {
    return { type: '1', start: Number(value) };
  }

  const lower = value === value.toLowerCase();
  const roman = romanValue(value.toLowerCase());
  if (roman !== null && (value.length > 1 || /^i$/i.test(value))) {
    return { type: lower ? 'i' : 'I', start: roman };
  }
  if (value.length === 1) {
    return {
      type: lower ? 'a' : 'A',
      start: value.toLowerCase().charCodeAt(0) - 96
    };
  }
  return null;
}

const ROMAN: Record<string, number> = {
  i: 1,
  v: 5,
  x: 10,
  l: 50,
  c: 100,
  d: 500,
  m: 1000
};

function romanValue(numeral: string): number | null {
  if (!/^m{0,4}(cm|cd|d?c{0,3})(xc|xl|l?x{0,3})(ix|iv|v?i{0,3})$/.test(numeral)) {
    return null;
  }

  let value = 0;
  for (let index = 0; index < numeral.length; index++) {
    const digit = ROMAN[numeral[index] ?? ''] ?? 0;
    const next = ROMAN[numeral[index + 1] ?? ''] ?? 0;
    value += digit < next ? -digit : digit;
  }
  return value || null;
}
